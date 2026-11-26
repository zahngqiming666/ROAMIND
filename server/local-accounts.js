import {fail, now, sha, uid, denyInactiveAccount} from './core.js';
const encoder = new TextEncoder();
const hex = bytes => Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2,'0')).join('');
async function derive(password,salt) {
 const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
 return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:encoder.encode(salt),iterations:310000},key,256));
}
async function limit(c,bucket,ceiling){
 const window=Math.floor(Date.now()/60000);
 const hit=await c.stmt('INSERT INTO rate_limits(id,count) VALUES(?,1) ON CONFLICT(id) DO UPDATE SET count=count+1 RETURNING count','auth:'+bucket+':'+window).first();
 if(hit.count>ceiling)fail(429,'AUTH_RATE','尝试次数较多，请稍后重试');
}
async function account(c,b,register) {
 if(c.env.AUTH_MODE!=='standalone'||c.env.LOCAL_ACCOUNT_ENABLED!=='true')fail(503,'LOCAL_ACCOUNT_DISABLED','当前服务未启用独立账号');
 const name=typeof b.username==='string'?b.username.normalize('NFKC').trim():'',login=name.toLowerCase();
 if(!/^[\p{L}\p{N}_.-]{2,48}$/u.test(name)||typeof b.password!=='string'||b.password.length<8||b.password.length>128)fail(422,'ACCOUNT_FORMAT','用户名 2–48 个字符；密码 8–128 个字符');
 await limit(c,register?'register':'login',register?30:120);await limit(c,await sha(login),12);
 const row=await c.one('SELECT * FROM local_accounts WHERE login=?',login);
 let customer;
 if(register){
  if(row)fail(409,'LOGIN_UNAVAILABLE','此账号名称不可用');
  const salt=uid('salt'),verifier=await derive(b.password,salt);
  customer=c.insert('customers',{external_id:'account:'+uid('local'),name,status:'active'});
  c.add('INSERT INTO local_accounts(id,customer_id,login,salt,verifier) VALUES(?,?,?,?,?)',uid('account'),customer.id,login,salt,verifier);
 }else{
  const candidate=await derive(b.password,row?.salt||'unregistered-local-account');
  const expected=row?.verifier||'0'.repeat(64);let difference=0;for(let i=0;i<64;i++)difference|=candidate.charCodeAt(i)^expected.charCodeAt(i);
  if(!row||difference)fail(401,'INVALID_LOGIN','账号或密码不正确');
  customer=await c.get('customers',row.customer_id);
  if(customer.status!=='active')await denyInactiveAccount(c,customer.id);
 }
 c.guard("SELECT status='active' AND NOT EXISTS(SELECT 1 FROM account_deletions WHERE customer_id=? AND status IN ('pending','processing') AND delete_after<=?) FROM customers WHERE id=?",customer.id,now(),customer.id);
 const token=uid('ses')+uid('key');
 c.insert('sessions',{customer_id:customer.id,token_hash:await sha(token),expires_at:new Date(Date.now()+7*86400000).toISOString()});
 return {token,expires_in:604800,customer:{id:customer.id,name:customer.name}};
}
export function installAccounts(add){
 add('POST','/auth/register','username!:string password!:string','独立账号注册', (c,b)=>account(c,b,true),{public:true});
 add('POST','/auth/login','username!:string password!:string','独立账号登录', (c,b)=>account(c,b,false),{public:true});
}

