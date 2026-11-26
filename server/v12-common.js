import {fail,str,num,parse,now} from './core.js';
export const jsonColumns=new Set(['details','highlights','free_time_windows','channels','stops','snapshot','policy_snapshot','rule','before_data','after_data','metrics']);
export const view=r=>r&&Object.fromEntries(Object.entries(r).map(([k,v])=>[k,jsonColumns.has(k)?parse(v):v]));
export const rows=list=>list.map(view);
export const reason=b=>str(b.reason||b.note,'操作说明',2000);
export const future=v=>{const s=str(v,'有效期限',40);if(!Number.isFinite(Date.parse(s))||Date.parse(s)<=Date.now())fail(422,'VALIDATION','有效期限必须在未来');return new Date(s).toISOString()};
export const url=v=>{const s=str(v,'来源或链接',2000);let u;try{u=new URL(s)}catch{fail(422,'URL_INVALID','请填写有效的 HTTPS 来源链接')}if(u.protocol!=='https:'||u.username||u.password)fail(422,'URL_INVALID','来源必须使用 HTTPS');return s};
export const checkVersion=(r,b)=>{if(b.version!==undefined&&num(b.version,'版本',1)!==r.version)fail(409,'VERSION_CONFLICT','记录已更新，请刷新后重试')};
export async function operator(c,row,permission='supplier_tasks'){c.permission(permission);if(!c.isAdmin()&&row.owner_id!==c.staff.id)fail(403,'SCOPE_DENIED','不在你的业务范围内')}
export async function supplierMember(c,supplierId){const member=await c.one('SELECT * FROM supplier_members WHERE supplier_id=? AND customer_id=? AND active=1 AND expires_at>?',supplierId,c.user.id,now());if(!member)fail(403,'SUPPLIER_SCOPE','无此供应商任务访问权限');return member}
export function change(c,type,row,data,note){const updated=c.update(type,row,data);c.audit(type+'.changed',type,row.id,row.status,data.status||row.status,note);return updated}
