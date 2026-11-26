import {fail,now,str,num} from './core.js';
import {fields,version,journeyAccess,guardJourneyAccess,activeParticipantSql,pageParams,cursorWhere,paged} from './journey-core.js';

const missing=()=>fail(404,'NOT_FOUND','记录不存在');
const changed=()=>fail(409,'COLLAB_CHANGED','关系或邀请已变化，请刷新后再操作');
const role=value=>{if(!['editor','viewer'].includes(value))fail(422,'JOURNEY_ROLE','请选择编辑者或查看者');return value;};
const expires=body=>new Date(Date.now()+num(body.expires_in_hours??168,'有效小时',1,720)*3600000).toISOString();
const effective=row=>row.status==='pending'&&row.expires_at<=now()?'expired':row.status;

// Withdrawal and its history are in the caller's transaction. No original text
// is rewritten. Rejoining can never revive the old sharing grant.
export function withdrawJourneyAuthor(c,journeyId,authorId=null){
 const at=now(),filter='journey_id=? AND deleted_at IS NULL'+(authorId?' AND author_id=?':''),args=[journeyId,...(authorId?[authorId]:[])];
 c.add(`INSERT INTO moment_revisions(id,created_at,updated_at,version,moment_id,author_id,revision_number,text,snapshot,kind) SELECT 'mre_'||lower(hex(randomblob(16))),?,?,1,id,author_id,version+1,text,json_object('id',id,'journey_id',journey_id,'author_id',author_id,'version',version+1,'text',text,'original_text',original_text,'emotion',emotion,'place',json(place),'companions',json(companions),'media_ids',json(media_ids),'occurred_at',occurred_at,'local_date',local_date,'timezone',timezone,'time_precision',time_precision,'intentional_blank',json(CASE WHEN intentional_blank=1 THEN 'true' ELSE 'false' END),'visibility','private','created_at',created_at,'recorded_at',created_at,'updated_at',?),'collaboration_revoked' FROM moments WHERE ${filter} AND visibility='members'`,at,at,at,...args);
 c.add(`UPDATE moments SET visibility='private',version=version+1,updated_at=? WHERE ${filter} AND visibility='members'`,at,...args);
 c.add("UPDATE journey_days SET visibility='private',version=version+1,updated_at=? WHERE journey_id=? AND deleted_at IS NULL AND visibility='members'"+(authorId?' AND created_by=?':''),at,journeyId,...(authorId?[authorId]:[]));
 c.add("UPDATE journey_companions SET status='revoked',customer_id=NULL,version=version+1,updated_at=? WHERE journey_id=? AND deleted_at IS NULL AND status IN ('pending','accepted')"+(authorId?' AND (created_by=? OR target_customer_id=?)':''),at,journeyId,...(authorId?[authorId,authorId]:[]));
 c.add("UPDATE journey_invitations SET status='revoked',revoked_at=?,updated_at=?,version=version+1 WHERE journey_id=? AND status='pending'"+(authorId?' AND (inviter_id=? OR target_customer_id=?)':''),at,at,journeyId,...(authorId?[authorId,authorId]:[]));
 c.add("UPDATE journey_share_grants SET status='revoked',revoked_at=?,updated_at=?,version=version+1 WHERE journey_id=? AND status='active'"+(authorId?' AND (author_id=? OR publisher_id=?)':''),at,at,journeyId,...(authorId?[authorId,authorId]:[]));
 c.add("UPDATE journey_shares SET status='revoked',revoked_at=?,updated_at=?,version=version+1 WHERE journey_id=? AND status IN ('draft','published','removed') AND (source_mode='journey' OR scope='members')"+(authorId?' AND customer_id=?':''),at,at,journeyId,...(authorId?[authorId]:[]));
 c.audit('journey.sharing_withdrawn','journey',journeyId,null,authorId||'all');
}
export async function deactivateJourneyCollaboration(c){
 const rows=await c.all("SELECT DISTINCT j.id,j.customer_id FROM journeys j LEFT JOIN journey_members m ON m.journey_id=j.id WHERE j.customer_id=? OR m.customer_id=? OR EXISTS(SELECT 1 FROM moments x WHERE x.journey_id=j.id AND x.author_id=?)",c.user.id,c.user.id,c.user.id);
 for(const row of rows)withdrawJourneyAuthor(c,row.id,row.customer_id===c.user.id?null:c.user.id);
 c.add("UPDATE journey_members SET status='left',version=version+1,updated_at=? WHERE customer_id=? AND role<>'owner' AND status='active'",now(),c.user.id);
 c.add("UPDATE journey_invitations SET status='revoked',revoked_at=?,updated_at=?,version=version+1 WHERE status='pending' AND (inviter_id=? OR target_customer_id=?)",now(),now(),c.user.id,c.user.id);
 c.add("UPDATE journey_shares SET status='revoked',revoked_at=?,updated_at=?,version=version+1 WHERE customer_id=? AND status IN ('draft','published','removed')",now(),now(),c.user.id);
}
async function target(c,id,journeyId,{participant=false}={}){
 id=str(id,'目标账号编号',100);if(id===c.user.id)fail(422,'COLLAB_SELF','不能向自己发送邀请或关联请求');
 const user=await c.one("SELECT id FROM customers WHERE id=? AND status='active'",id);if(!user)missing();
 if(participant&&!await c.one(`SELECT id FROM customers WHERE id=? AND ${activeParticipantSql('?','customers.id')}`,id,journeyId))missing();
 c.guard("SELECT status='active' FROM customers WHERE id=?",id);
 if(participant)c.guard(`SELECT ${activeParticipantSql('?','customers.id')} FROM customers WHERE id=?`,journeyId,id);
 return id;
}
async function invitation(c,id){
 const row=await c.one('SELECT * FROM journey_invitations WHERE id=?',id);if(!row||![row.inviter_id,row.target_customer_id].includes(c.user.id))missing();
 const j=await c.one("SELECT j.*,o.name AS inviter_name FROM journeys j JOIN customers o ON o.id=j.customer_id AND o.status='active' WHERE j.id=? AND j.deleted_at IS NULL",row.journey_id);if(!j)missing();
 if(row.status==='accepted'&&!await c.one(`SELECT id FROM customers WHERE id=? AND ${activeParticipantSql('?','customers.id')}`,row.target_customer_id,row.journey_id))missing();
 return {row,j};
}
function invitationView(row,j){const status=effective(row),preview=['pending','accepted'].includes(status);return {...row,status,journey_title:preview?j.title:null,inviter_name:preview?j.inviter_name:null,invite_url:'/#journey-invite/'+row.id};}
function sameReceipt(row,response){if(!response.item||row.version!==response.item.version||effective(row)!==response.item.status)changed();}
const invitationReplay=async(c,b,p,response)=>{const {row}=await invitation(c,response.item?.id||p.id);sameReceipt(row,response);if(response.member){const current=await c.one("SELECT * FROM journey_members WHERE id=? AND status='active' AND deleted_at IS NULL",response.member.id);if(!current)missing();if(current.version!==response.member.version)changed();}};
async function member(c,journeyId,id){const row=await c.one("SELECT * FROM journey_members WHERE id=? AND journey_id=? AND status='active' AND deleted_at IS NULL",id,journeyId);if(!row)missing();return row;}
async function memberView(c,row){return {...row,display_name:(await c.one("SELECT name FROM customers WHERE id=? AND status='active'",row.customer_id))?.name||''};}
async function companion(c,id){const row=await c.one('SELECT * FROM journey_companions WHERE id=? AND deleted_at IS NULL',id);if(!row||![row.created_by,row.target_customer_id].includes(c.user.id))missing();const access=await journeyAccess(c,row.journey_id);return {row,access};}
function companionView(row,user){const status=effective(row),isCreator=row.created_by===user;return {...row,status,customer_id:status==='accepted'?row.customer_id:null,name:isCreator||['pending','accepted'].includes(status)?row.name:null};}
const companionReplay=async(c,b,p,response)=>{const {row}=await companion(c,response.item?.id||p.id);sameReceipt(row,response);};

export function installJourneyCollaborationRoutes(add){
 add('POST','/journeys/:id/invitations','target_customer_id!:string role!:string expires_in_hours:integer','仅创建者向明确的已知账号发送同行邀请；链接不是访问凭证。',async(c,b,p)=>{
  fields(b,'target_customer_id role expires_in_hours');const access=await journeyAccess(c,p.id,{owner:true});guardJourneyAccess(c,access);const targetId=await target(c,b.target_customer_id,p.id),nextRole=role(b.role),expiry=expires(b);
  if(await c.one("SELECT id FROM journey_members WHERE journey_id=? AND customer_id=? AND status='active' AND deleted_at IS NULL",p.id,targetId))fail(409,'ALREADY_MEMBER','该账号已经是同行成员');
  c.guard("SELECT NOT EXISTS(SELECT 1 FROM journey_members WHERE journey_id=? AND customer_id=? AND status='active' AND deleted_at IS NULL)",p.id,targetId);
  const pending=await c.one("SELECT * FROM journey_invitations WHERE journey_id=? AND target_customer_id=? AND status='pending'",p.id,targetId);if(pending){if(effective(pending)==='pending')fail(409,'INVITATION_PENDING','已有待处理的定向邀请');c.update('journey_invitations',pending,{status:'expired'});}
  const row=c.insert('journey_invitations',{journey_id:p.id,inviter_id:c.user.id,target_customer_id:targetId,role:nextRole,status:'pending',expires_at:expiry});c.audit('journey.invited','journey_invitation',row.id);return {item:invitationView(row,{...access.row,inviter_name:c.user.name})};
 },{reauthorizeReplay:invitationReplay});
 add('GET','/journey-invitations','','本人收到或发出的定向邀请。',async c=>{
  const {q,limit,cursor}=pageParams(c),direction=q.get('direction')||'received';if(!['received','sent'].includes(direction))fail(422,'DIRECTION','邀请方向无效');const next=cursorWhere(cursor),rows=await c.all(`SELECT * FROM journey_invitations WHERE ${direction==='received'?'target_customer_id':'inviter_id'}=?${next.sql} ORDER BY created_at DESC,id DESC LIMIT ?`,c.user.id,...next.args,limit+1),visible=[];
  for(const row of rows){try{const a=await invitation(c,row.id);visible.push(invitationView(row,a.j));}catch(error){if(error.status!==404)throw error;}}
  return {...paged(rows,limit),items:visible.filter(x=>rows.slice(0,limit).some(r=>r.id===x.id))};
 });
 add('GET','/journey-invitations/:id','','仅邀请双方可查看有效容器的最小邀请详情。',async(c,b,p)=>{const a=await invitation(c,p.id);return {item:invitationView(a.row,a.j)};});
 for(const action of ['accept','decline','revoke'])add('POST','/journey-invitations/:id/'+action,'version!:integer','按当前版本处理本人定向邀请。',async(c,b,p)=>{
  fields(b,'version');const {row,j}=await invitation(c,p.id);if(action==='revoke'?row.inviter_id!==c.user.id:row.target_customer_id!==c.user.id)missing();version(row,b);if(effective(row)!=='pending'&&!(action==='revoke'&&effective(row)==='expired'))changed();
  c.guard("SELECT deleted_at IS NULL FROM journeys WHERE id=?",row.journey_id);c.guard("SELECT status='active' FROM customers WHERE id=?",row.inviter_id);c.guard("SELECT status='active' FROM customers WHERE id=?",row.target_customer_id);
  if(action!=='revoke')c.guard('SELECT expires_at>? FROM journey_invitations WHERE id=?',now(),row.id);
  const updated=c.update('journey_invitations',row,{status:{accept:'accepted',decline:'declined',revoke:'revoked'}[action],...(action==='accept'?{accepted_at:now()}:action==='revoke'?{revoked_at:now()}:{})});let acceptedMember;
  if(action==='accept'){const prior=await c.one('SELECT * FROM journey_members WHERE journey_id=? AND customer_id=?',row.journey_id,c.user.id);if(prior?.status==='active'&&!prior.deleted_at)fail(409,'ALREADY_MEMBER','已经是同行成员');acceptedMember=prior?c.update('journey_members',prior,{role:row.role,status:'active',deleted_at:null}):c.insert('journey_members',{journey_id:row.journey_id,customer_id:c.user.id,role:row.role,status:'active'});}
  c.audit('journey.invitation_'+action,'journey_invitation',row.id);return {item:invitationView(updated,j),...(acceptedMember?{member:await memberView(c,acceptedMember)}:{})};
 },{reauthorizeReplay:invitationReplay});
 add('GET','/journeys/:id/members','','有效同行成员；self_member 独立于分页用于本人退出版本。',async(c,b,p)=>{
  const access=await journeyAccess(c,p.id),{limit,cursor}=pageParams(c),next=cursorWhere(cursor),rows=await c.all(`SELECT * FROM journey_members WHERE journey_id=? AND status='active' AND deleted_at IS NULL AND EXISTS(SELECT 1 FROM customers WHERE id=journey_members.customer_id AND status='active')${next.sql} ORDER BY created_at DESC,id DESC LIMIT ?`,p.id,...next.args,limit+1),self=await c.one("SELECT * FROM journey_members WHERE journey_id=? AND customer_id=? AND status='active' AND deleted_at IS NULL",p.id,c.user.id);return {...paged(rows,limit),items:await Promise.all(rows.slice(0,limit).map(r=>memberView(c,r))),self_role:access.role,owner_id:access.row.customer_id,self_member:self?await memberView(c,self):null};
 });
 add('PATCH','/journeys/:id/members/:member','version!:integer role!:string','仅创建者修改非创建者成员角色。',async(c,b,p)=>{
  fields(b,'version role');const access=await journeyAccess(c,p.id,{owner:true});guardJourneyAccess(c,access);const row=await member(c,p.id,p.member);if(row.customer_id===access.row.customer_id)fail(409,'OWNER_ROLE','创建者身份不能在此修改');version(row,b);const updated=c.update('journey_members',row,{role:role(b.role)});c.audit('journey.member_role','journey_member',row.id);return {item:await memberView(c,updated)};
 },{reauthorizeReplay:async(c,b,p,response)=>{await journeyAccess(c,p.id,{owner:true});sameReceipt(await member(c,p.id,p.member),response);}});
 const leave=async(c,b,p,self)=>{fields(b,'version');const access=await journeyAccess(c,p.id,{owner:!self});guardJourneyAccess(c,access);const row=self?await c.one("SELECT * FROM journey_members WHERE journey_id=? AND customer_id=? AND status='active' AND deleted_at IS NULL",p.id,c.user.id):await member(c,p.id,p.member);if(!row)missing();if(row.customer_id===access.row.customer_id)fail(409,'OWNER_LEAVE','创建者不能退出自己的容器，可删除容器并保留个人记录');version(row,b);c.update('journey_members',row,{status:self?'left':'removed'});withdrawJourneyAuthor(c,p.id,row.customer_id);c.audit(self?'journey.left':'journey.member_removed','journey_member',row.id);return {removed:true,id:row.id,journey_id:p.id,personal_moments_preserved:true};};
 add('DELETE','/journeys/:id/members/:member','version!:integer','创建者移除成员并撤回该作者旧分享，个人原文保留。',(c,b,p)=>leave(c,b,p,false),{reauthorizeReplay:async(c,b,p)=>{await journeyAccess(c,p.id,{owner:true});const row=await c.one('SELECT * FROM journey_members WHERE id=? AND journey_id=?',p.member,p.id);if(!row||row.status!=='removed'||row.version!==b.version+1)changed();}});
 add('POST','/journeys/:id/leave','version!:integer','本人退出，旧分享转回私密；重新加入也不会自动恢复分享。',(c,b,p)=>leave(c,b,p,true),{reauthorizeReplay:async(c,b,p,response)=>{const row=await c.one('SELECT * FROM journey_members WHERE id=? AND customer_id=?',response.id,c.user.id);if(!row||row.status!=='left'||row.version!==b.version+1)changed();}});

 add('POST','/journeys/:id/companions','name!:string target_customer_id:string expires_in_hours:integer','私人同行注记；账号关联必须由已接受同行邀请的目标另行同意。',async(c,b,p)=>{
  fields(b,'name target_customer_id expires_in_hours');const access=await journeyAccess(c,p.id);guardJourneyAccess(c,access);const targetId=b.target_customer_id?await target(c,b.target_customer_id,p.id,{participant:true}):null;const row=c.insert('journey_companions',{journey_id:p.id,created_by:c.user.id,name:str(b.name,'同行注记',100),customer_id:null,target_customer_id:targetId,status:targetId?'pending':'unlinked',expires_at:targetId?expires(b):null,accepted_at:null,deleted_at:null});c.audit('journey.companion_created','journey_companion',row.id);return {item:companionView(row,c.user.id)};
 },{reauthorizeReplay:companionReplay});
 const companionList=async(c,p={})=>{if(p.id)await journeyAccess(c,p.id);const {q,limit,cursor}=pageParams(c),next=cursorWhere(cursor),direction=q.get('direction')||'received';if(!p.id&&!['received','created'].includes(direction))fail(422,'DIRECTION','关联方向无效');const rows=await c.all(`SELECT * FROM journey_companions WHERE deleted_at IS NULL AND ${p.id?'journey_id=? AND (created_by=? OR target_customer_id=?)':(direction==='created'?'created_by=?':'target_customer_id=?')}${next.sql} ORDER BY created_at DESC,id DESC LIMIT ?`,...(p.id?[p.id,c.user.id,c.user.id]:[c.user.id]),...next.args,limit+1),items=[];for(const row of rows.slice(0,limit)){try{await companion(c,row.id);items.push(companionView(row,c.user.id));}catch(error){if(error.status!==404)throw error;}}return {...paged(rows,limit),items};};
 add('GET','/journeys/:id/companions','','本人创建或受邀关联的私人同行注记。',(c,b,p)=>companionList(c,p));
 add('GET','/journey-companions','','本人收到或创建的同行账号关联请求。',c=>companionList(c));
 add('GET','/journey-companions/:id','','仅关联双方及有效同行关系可读。',async(c,b,p)=>({item:companionView((await companion(c,p.id)).row,c.user.id)}));
 for(const action of ['request','accept','decline','revoke'])add('POST','/journey-companions/:id/'+action,'version!:integer target_customer_id:string expires_in_hours:integer','处理私人同行账号关联，关联不会改变记录可见范围。',async(c,b,p)=>{
  fields(b,action==='request'?'version target_customer_id expires_in_hours':'version');const {row,access}=await companion(c,p.id);guardJourneyAccess(c,access);version(row,b);let data;
  if(action==='request'){if(row.created_by!==c.user.id)missing();if(['pending','accepted'].includes(effective(row)))changed();const targetId=await target(c,b.target_customer_id,row.journey_id,{participant:true});data={target_customer_id:targetId,customer_id:null,status:'pending',expires_at:expires(b),accepted_at:null};}
  else if(action==='accept'||action==='decline'){if(row.target_customer_id!==c.user.id)missing();if(effective(row)!=='pending')changed();c.guard(`SELECT ${activeParticipantSql('?','customers.id')} FROM customers WHERE id=?`,row.journey_id,row.created_by);c.guard('SELECT expires_at>? FROM journey_companions WHERE id=?',now(),row.id);data={status:action==='accept'?'accepted':'declined',customer_id:action==='accept'?c.user.id:null,accepted_at:action==='accept'?now():null};}
  else{if(!['pending','accepted'].includes(effective(row)))changed();data={status:'revoked',customer_id:null};}
  const updated=c.update('journey_companions',row,data);c.audit('journey.companion_'+action,'journey_companion',row.id);return {item:companionView(updated,c.user.id)};
 },{reauthorizeReplay:companionReplay});
 add('DELETE','/journey-companions/:id','version!:integer','本人删除私人同行注记并撤回账号关联。',async(c,b,p)=>{fields(b,'version');const {row,access}=await companion(c,p.id);if(row.created_by!==c.user.id)missing();guardJourneyAccess(c,access);version(row,b);c.update('journey_companions',row,{deleted_at:now(),status:'revoked',customer_id:null});c.audit('journey.companion_deleted','journey_companion',row.id);return {deleted:true,id:row.id};},{reauthorizeReplay:async(c,b,p)=>{const row=await c.one('SELECT * FROM journey_companions WHERE id=? AND created_by=?',p.id,c.user.id);if(!row)missing();await journeyAccess(c,row.journey_id);}});
}
