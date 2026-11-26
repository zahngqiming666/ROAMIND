import {fail,instant,now,num,parse,str} from '../server/core.js';
import {registerContracts} from '../server/contracts.js';

const allowed=new Map([['text','m.text'],['emotion','m.emotion'],['local_date','m.local_date'],['place_name',"json_extract(m.place,'$.name')"]]);
const unavailable=()=>fail(404,'SUPPORT_UNAVAILABLE','授权不存在或已失效');
const accountLive=alias=>`NOT EXISTS(SELECT 1 FROM account_deletions d WHERE d.customer_id=${alias}.id AND d.status IN ('pending','processing') AND d.delete_after<=strftime('%Y-%m-%dT%H:%M:%fZ','now'))`;
const liveStaff=`s.active=1 AND (s.expires_at IS NULL OR s.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now'))
 AND EXISTS(SELECT 1 FROM json_each(s.roles) WHERE value IN ('admin','reception','onsite'))
 AND a.status='active' AND ${accountLive('a')}`;
const liveTicket="t.status NOT IN ('resolved','closed') AND t.owner_id=s.id";
const signedScope=` FROM support_access_grants g JOIN moments m ON m.id=g.moment_id
 JOIN customers u ON u.id=g.customer_id JOIN service_tickets t ON t.id=g.ticket_id
 JOIN staff s ON s.id=g.staff_id JOIN customers a ON a.id=s.customer_id
 WHERE g.revoked_at IS NULL AND g.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')
 AND g.moment_version=m.version AND m.deleted_at IS NULL AND m.author_id=g.customer_id
 AND t.customer_id=g.customer_id AND u.status='active' AND ${accountLive('u')} AND ${liveTicket} AND ${liveStaff}`;
const ticketScope=`FROM service_tickets t JOIN staff s ON s.id=t.owner_id JOIN customers a ON a.id=s.customer_id
 WHERE t.customer_id=? AND ${liveTicket} AND ${liveStaff}`;
function selected(fields){
 if(!Array.isArray(fields)||!fields.length||fields.length>allowed.size||fields.some(k=>!allowed.has(k))||new Set(fields).size!==fields.length)
  fail(422,'SUPPORT_FIELDS','请明确选择允许查看的字段');
 return fields;
}
function prepareBody(b) {
 const names=selected(b.fields);
 if(b.confirm!==true)fail(422,'SUPPORT_CONSENT','请核对内容、工作人员与授权期限');
 const expires=instant(b.expires_at,'授权有效期');
 if(expires<=now())fail(422,'SUPPORT_EXPIRY','授权期限已过');
 return {fields:JSON.stringify(names),expires_at:expires,moment_id:str(b.moment_id,'片刻编号',120),moment_version:num(b.moment_version,'片刻版本',1),staff_id:str(b.staff_id,'工作人员编号',120),ticket_id:str(b.ticket_id,'工单编号',120)};
}

export function installSupport(route){
 function add(method,path,fields,description,action,options={}){
  registerContracts({[method+' '+path]:[fields,description]});route(method,path,action,options);
 }
 add('GET','/support/options','','本人进行中的工单与该工单唯一当前有效的受理人。',async c=>({
  items:await c.all('SELECT t.id AS ticket_id,t.category,t.status,t.created_at,s.id AS staff_id,a.name AS staff_name '+ticketScope+' ORDER BY t.created_at DESC',c.user.id)
 }));
 add('POST','/support/grants','moment_id!:string moment_version!:integer staff_id!:string ticket_id!:string fields!:array expires_at!:date-time confirm!:boolean','给本人单条片刻的当前版本指定字段、指定工单受理人和有效期。',async(c,b)=>{
  const data=prepareBody(b);
  const condition=`SELECT ?>strftime('%Y-%m-%dT%H:%M:%fZ','now') AND EXISTS(SELECT 1 ${ticketScope} AND t.id=? AND s.id=?)
   AND EXISTS(SELECT 1 FROM moments WHERE id=? AND author_id=? AND version=? AND deleted_at IS NULL)`;
  const args=[data.expires_at,c.user.id,data.ticket_id,data.staff_id,data.moment_id,c.user.id,data.moment_version];
  if(!await c.one('SELECT 1 ok WHERE ('+condition+')',...args))unavailable();
  c.guard(condition,...args);
  const grant=c.insert('support_access_grants',{...data,customer_id:c.user.id});
  c.audit('support.granted','support_access',grant.id);
  return {id:grant.id,expires_at:grant.expires_at};
 },{reauthorizeReplay:async(c,b,p,r)=>{if(!await c.one('SELECT g.id'+signedScope+' AND g.customer_id=? AND g.id=?',c.user.id,r.id))unavailable()}});
 add('GET','/support/grants','','本人历史授权及逐条入口，只返回授权元数据。',async c=>({
  items:(await c.all(`SELECT o.id,o.moment_id,o.ticket_id,o.staff_id,o.fields,o.expires_at,o.created_at,o.revoked_at,a.name AS staff_name,
   EXISTS(SELECT 1 ${signedScope} AND g.id=o.id) AS active
   FROM support_access_grants o JOIN staff s ON s.id=o.staff_id JOIN customers a ON a.id=s.customer_id WHERE o.customer_id=? ORDER BY o.created_at DESC`,c.user.id)).map(g=>({...g,fields:parse(g.fields,[])}))
 }));
 add('POST','/support/grants/:id/revoke','','主人随时撤销支持授权。',async(c,b,p)=>{
  const g=await c.one('SELECT * FROM support_access_grants WHERE id=? AND customer_id=?',p.id,c.user.id);if(!g)unavailable();
  if(!g.revoked_at){c.update('support_access_grants',g,{revoked_at:now()});c.audit('support.revoked','support_access',g.id)}
  return {revoked:true};
 },{reauthorizeReplay:async(c,b,p)=>{if(!await c.one('SELECT id FROM support_access_grants WHERE customer_id=? AND id=?',c.user.id,p.id))unavailable()}});
 add('GET','/support/grants/:id/history','','主人查看谁在何时通过该授权读取了数据。仅记录事件与字段，不保留原文。',async(c,b,p)=>{
  const g=await c.one('SELECT id FROM support_access_grants WHERE id=? AND customer_id=?',p.id,c.user.id);if(!g)unavailable();
  return {items:await c.all(`SELECT l.created_at,l.action,l.reason AS fields,a.name AS actor FROM audit_log l
   LEFT JOIN customers a ON a.id=l.actor_id WHERE l.entity_type='support_access' AND l.entity_id=? ORDER BY l.created_at DESC,l.id DESC`,g.id)};
 });
 add('GET','/support/inbox','','只列分配给自己的有效逐条授权，无权查看私人档案列表。',async c=>{
  c.permission('tickets');
  return {items:(await c.all('SELECT g.id,g.fields,g.expires_at,g.ticket_id,t.category'+signedScope+' AND s.customer_id=? ORDER BY g.expires_at',c.user.id)).map(g=>({...g,fields:parse(g.fields,[])}))};
 });
 add('GET','/support/inbox/:id','','仅被授权且当前负责工单的工作人员可查看选定字段；每次读取提交审计后再响应。',async(c,b,p)=>{
  c.permission('tickets');
  const predicate=signedScope+' AND s.customer_id=? AND g.id=?';
  const g=await c.one('SELECT g.id,g.fields'+predicate,c.user.id,p.id);if(!g)unavailable();
  const keys=selected(parse(g.fields,[])),columns=keys.map(k=>allowed.get(k)+' AS '+k);
  const data=await c.one('SELECT '+columns.join(',')+predicate,c.user.id,p.id);if(!data)unavailable();
  c.guard('SELECT EXISTS(SELECT 1'+predicate+')',c.user.id,p.id);
  c.audit('support.read','support_access',g.id,null,null,JSON.stringify(keys));
  return {fields:data};
 });
}

