import {Context,fail,now,parse} from './core.js';
import {fields,version} from './journey-core.js';
import {purgeAccountData} from './account-deletion-purge.js';
import {accountDeletionBlocker,cancelBlockedDeletion} from './account-deletion-state.js';
export {accountDeletionBlocker} from './account-deletion-state.js';
export const ACCOUNT_DELETION_NOTICE='15天内可以主动撤回。期满清理本人的旅行正文、媒体、偏好、会话和分享授权；交易金额、状态、必要流水编号与关联结构会去标识保留，他人创作的记录不会删除。仅用于通知设备清除旧资料、不能登录的会话哈希回执在注销完成后最多保留30天。此操作不承诺已交付第三方或独立备份中的副本即时消失。';
const view=row=>row?Object.fromEntries(['id','version','status','requested_at','delete_after','reason'].map(key=>[key,row[key]])):null;
async function state(c,row){row??=await c.one('SELECT * FROM account_deletions WHERE customer_id=?',c.user.id);const config=parse((await c.one("SELECT value FROM content_config WHERE key='home'"))?.value);return {request:view(row),can_cancel:row?.status==='pending'&&row.delete_after>now(),retention_notice:ACCOUNT_DELETION_NOTICE,support_phone:typeof config.support_phone==='string'?config.support_phone:''};}
export function installAccountDeletionRoutes(add){
 add('GET','/me/deletion','','本人15天注销安排与可撤回状态、实际支持电话和最小保留范围。',c=>state(c));
 for(const path of ['/me/deletion','/me/deactivate'])add('POST',path,'confirm!:string reason:string','安排15天后注销，原因可跳过。未结订单、服务或未解除工作身份会阻止安排；不会立即停用账号。旧/me/deactivate为兼容别名。',async(c,b)=>{
  fields(b,'confirm reason');if(b.confirm!=='注销账号')fail(422,'CONFIRMATION_REQUIRED','请输入“注销账号”确认');
  const reason=b.reason??'skip';if(!['service_problem','mood','other','skip'].includes(reason))fail(422,'DELETION_REASON','请选择原因或跳过');
  const prior=await c.one('SELECT * FROM account_deletions WHERE customer_id=?',c.user.id);if(prior?.status==='pending')return state(c,prior);
  const blocker=await accountDeletionBlocker(c,c.user.id);if(blocker)fail(409,blocker.code,blocker.message);
  c.guard("SELECT status='active' FROM customers WHERE id=?",c.user.id);
  for(const table of ['orders','tour_orders','service_bookings'])c.guard(`SELECT NOT EXISTS(SELECT 1 FROM ${table} WHERE customer_id=? AND status NOT IN ('completed','cancelled'))`,c.user.id);
  c.guard("SELECT NOT EXISTS(SELECT 1 FROM service_demands WHERE customer_id=? AND status NOT IN ('completed','customer_cancelled','cancelled'))",c.user.id);
  c.guard('SELECT NOT EXISTS(SELECT 1 FROM staff WHERE customer_id=? AND active=1) AND NOT EXISTS(SELECT 1 FROM supplier_members WHERE customer_id=? AND active=1)',c.user.id,c.user.id);
  c.guard("SELECT NOT EXISTS(SELECT 1 FROM payment_intents WHERE customer_id=? AND status NOT IN ('succeeded','closed')) AND NOT EXISTS(SELECT 1 FROM payment_refund_intents r JOIN payment_intents p ON p.id=r.payment_intent_id WHERE p.customer_id=? AND r.status NOT IN ('succeeded','closed'))",c.user.id,c.user.id);
  const at=now(),data={status:'pending',reason,requested_at:at,delete_after:new Date(Date.parse(at)+15*86400000).toISOString(),started_at:null,completed_at:null,attempts:0,next_attempt_at:null,last_error:null};
  const row=prior?c.update('account_deletions',prior,data):c.insert('account_deletions',{customer_id:c.user.id,...data});
  c.add("INSERT OR IGNORE INTO account_deletion_revocations(id,created_at,updated_at,token_hash,customer_id,expires_at) SELECT 'adr_'||lower(hex(randomblob(16))),?,?,token_hash,customer_id,? FROM sessions WHERE customer_id=?",at,at,new Date(Date.parse(data.delete_after)+30*86400000).toISOString(),c.user.id);
  c.audit('account.deletion_requested','customer',c.user.id);return state(c,row);
 },{reauthorizeReplay:async(c,b,p,response)=>Object.assign(response,await state(c))});
 add('POST','/me/deletion/cancel','version!:integer','在15天缓冲期结束前主动撤回注销；过期后不能撤销已开始的数据清理。',async(c,b)=>{
  fields(b,'version');const row=await c.one('SELECT * FROM account_deletions WHERE customer_id=?',c.user.id);if(!row)fail(404,'NOT_FOUND','没有待撤回的注销安排');version(row,b);
  if(row.status!=='pending'||row.delete_after<=now())fail(409,'DELETION_NOT_CANCELLABLE','注销缓冲期已结束或安排已撤回');
  c.guard("SELECT status='pending' AND delete_after>? FROM account_deletions WHERE id=?",now(),row.id);const updated=c.update('account_deletions',row,{status:'cancelled',reason:'skip',next_attempt_at:null,last_error:null});c.add('DELETE FROM account_deletion_revocations WHERE customer_id=?',c.user.id);c.audit('account.deletion_cancelled','customer',c.user.id);return state(c,updated);
 },{reauthorizeReplay:async(c,b,p,response)=>Object.assign(response,await state(c))});
}
export async function runAccountDeletionMaintenance(env,{at=now(),limit=20}={}){
 const c=new Context(new Request('http://account-deletion.local'),env);c.user={id:'system:account-deletion'};
 await c.stmt('DELETE FROM account_deletion_revocations WHERE terminal_at IS NOT NULL AND expires_at<=?',at).run();
 const rows=await c.all("SELECT * FROM account_deletions WHERE status IN ('pending','processing') AND delete_after<=? AND (next_attempt_at IS NULL OR next_attempt_at<=?) ORDER BY delete_after LIMIT ?",at,at,limit);let completed=0,retrying=0;
 for(const row of rows){try{
  const blocker=await accountDeletionBlocker(c,row.customer_id);if(blocker){if(await cancelBlockedDeletion(c,row,at))continue;throw new Error(blocker.code);}
  if(row.status==='pending'){
   const x=new Context(c.request,env);x.user=c.user;x.guard("SELECT status='pending' AND version=? AND delete_after<=? FROM account_deletions WHERE id=?",row.version,at,row.id);x.add("UPDATE account_deletions SET status='processing',started_at=?,updated_at=?,version=version+1 WHERE id=?",at,at,row.id);x.add("UPDATE customers SET status='deactivated',version=version+1,updated_at=? WHERE id=?",at,row.customer_id);x.add('DELETE FROM sessions WHERE customer_id=?',row.customer_id);await x.commit();
  }
  await purgeAccountData(env,row.customer_id,{at});
  const finish=new Context(c.request,env);finish.user=c.user;
  finish.guard('SELECT NOT EXISTS(SELECT 1 FROM account_media_writes WHERE customer_id=?)',row.customer_id);
  finish.add("UPDATE account_deletions SET status='completed',reason='skip',completed_at=?,updated_at=?,version=version+1,last_error=NULL,next_attempt_at=NULL WHERE id=? AND status='processing'",at,at,row.id);
  finish.add('UPDATE account_deletion_revocations SET terminal_at=?,expires_at=?,updated_at=?,version=version+1 WHERE customer_id=?',at,new Date(Date.parse(at)+30*86400000).toISOString(),at,row.customer_id);
  await finish.commit();completed++;
 }catch(error){retrying++;await c.stmt("UPDATE account_deletions SET attempts=attempts+1,next_attempt_at=?,last_error=?,updated_at=? WHERE id=? AND status IN ('pending','processing')",new Date(Date.parse(at)+60000).toISOString(),String(error.message||error).slice(0,160),at,row.id).run();}}
 return {processed:rows.length,completed,retrying};
}
