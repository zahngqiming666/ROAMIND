import {fail,str,parse,now,ROLES} from './core.js';
const KINDS=new Set(['tour_ticket','discovery','service_case','diy_ticket']);
const metadata=m=>({id:m.id,name:m.name,mime:m.mime,size:m.size,status:m.status,created_at:m.created_at,expires_at:m.expires_at});
const pointer=b=>({id:b.id,media_id:b.media_id,kind:b.kind,business_id:b.business_id,status:b.status,created_at:b.created_at,updated_at:b.updated_at});
async function business(c,kind,id){
 if(!KINDS.has(kind))fail(422,'MEDIA_BINDING_KIND','不支持的媒体业务类型');str(id,'业务编号',100);
 if(kind==='discovery'){const row=await c.get('discovery_submissions',id);return {customer_id:row.customer_id,owner_id:row.owner_id,permission:'discoveries',guards:[['SELECT version=? FROM discovery_submissions WHERE id=?',row.version,row.id]]}}
 if(kind==='diy_ticket'){const row=await c.get('service_tickets',id);return {customer_id:row.customer_id,owner_id:row.owner_id,permission:'tickets',guards:[['SELECT version=? FROM service_tickets WHERE id=?',row.version,row.id]]}}
 if(kind==='tour_ticket'){const ticket=await c.get('tour_aftercare_tickets',id),order=await c.get('tour_orders',ticket.order_id);return {customer_id:order.customer_id,owner_id:order.owner_id,permission:'tours',guards:[['SELECT version=? FROM tour_aftercare_tickets WHERE id=?',ticket.version,ticket.id],['SELECT version=? FROM tour_orders WHERE id=?',order.version,order.id]]}}
 const ticket=await c.get('service_cases',id),booking=await c.get('service_bookings',ticket.booking_id);return {customer_id:booking.customer_id,owner_id:booking.owner_id,permission:'orders',guards:[['SELECT version=? FROM service_cases WHERE id=?',ticket.version,ticket.id],['SELECT version=? FROM service_bookings WHERE id=?',booking.version,booking.id]]};
}
async function staffAccess(c,scope){
 if(!c.staff||!c.user||scope.owner_id!==c.staff.id)return false;
 const current=await c.one('SELECT * FROM staff WHERE id=? AND customer_id=? AND active=1 AND (expires_at IS NULL OR expires_at>?)',c.staff.id,c.user.id,now());if(!current)return false;
 return parse(current.roles,[]).some(role=>ROLES[role]?.includes('*')||ROLES[role]?.includes(scope.permission));
}
async function canRead(c,scope){return scope.customer_id===c.user.id||c.isAdmin()||await staffAccess(c,scope)}
async function bindingScope(c,binding,media){
 if(binding.status!=='active')return false;let scope;try{scope=await business(c,binding.kind,binding.business_id)}catch(error){if(error.status===404)return false;throw error}
 return scope.customer_id===media.customer_id&&await staffAccess(c,scope);
}
export async function authorizedMedia(c,m){
 if(!c.user||!c.staff||c.isAdmin()||m.status!=='ready')return false;
 for(const binding of await c.all("SELECT * FROM media_bindings WHERE media_id=? AND status='active'",m.id))if(await bindingScope(c,binding,m))return true;
 return false;
}
async function uploader(c,id){const m=await c.get('private_media',id);if(m.customer_id!==c.user.id&&!c.isAdmin())fail(404,'NOT_FOUND','文件不存在');return m}
export function installMediaBindingRoutes(add){
 add('POST','/media/:id/bind','kind!:string business_id!:string','上传者或管理员将完成的视频显式关联本人业务，支持证据授权。',async(c,b,p)=>{
  const m=await uploader(c,p.id);if(m.status!=='ready')fail(409,'MEDIA_NOT_READY','完成视频上传后才能关联证据');
  const scope=await business(c,b.kind,b.business_id);if(scope.customer_id!==m.customer_id)fail(403,'MEDIA_BUSINESS_OWNER','视频上传客户与业务客户不一致');for(const [sql,...args] of scope.guards)c.guard(sql,...args);
  c.guard("SELECT version=? AND status='ready' AND customer_id=? FROM private_media WHERE id=?",m.version,scope.customer_id,m.id);
  let binding=await c.one('SELECT * FROM media_bindings WHERE media_id=? AND kind=? AND business_id=?',m.id,b.kind,b.business_id);
  if(binding?.status==='active')return {item:pointer(binding),already_bound:true};
  if(binding)binding=c.update('media_bindings',binding,{status:'active',bound_by:c.user.id,revoked_by:null});else binding=c.insert('media_bindings',{media_id:m.id,kind:b.kind,business_id:b.business_id,status:'active',bound_by:c.user.id});
  c.audit('media.bound','private_media',m.id,null,b.kind,b.business_id);return {item:pointer(binding)};
 });
 add('DELETE','/media/:id/bind','kind!:string business_id!:string','上传者或管理员撤回显式业务授权，保留历史关联审计。',async(c,b,p)=>{
  const m=await uploader(c,p.id),scope=await business(c,b.kind,b.business_id);if(scope.customer_id!==m.customer_id)fail(403,'MEDIA_BUSINESS_OWNER','视频与业务客户不一致');const binding=await c.one('SELECT * FROM media_bindings WHERE media_id=? AND kind=? AND business_id=?',m.id,b.kind,b.business_id);if(!binding)fail(404,'NOT_FOUND','关联不存在');if(binding.status==='revoked')return {revoked:true};c.update('media_bindings',binding,{status:'revoked',revoked_by:c.user.id});c.audit('media.unbound','private_media',m.id,b.kind,'revoked',b.business_id);return {revoked:true};
 });
 add('GET','/media/:id/bindings','','上传者/管理员查看全部显式关联，工作人员仅查看自身负责且有权限的关联。',async(c,b,p)=>{
  const m=await c.get('private_media',p.id),list=await c.all('SELECT * FROM media_bindings WHERE media_id=? ORDER BY created_at',m.id);if(m.customer_id===c.user.id||c.isAdmin())return {items:list.map(pointer)};
  const allowed=[];for(const row of list)if(await bindingScope(c,row,m))allowed.push(pointer(row));if(!allowed.length)fail(404,'NOT_FOUND','文件不存在');return {items:allowed};
 });
 add('GET','/business-media','','本人/管理员/实际负责人读取显式绑定且完成的视频元数据，无存储地址。',async c=>{
  const query=new URL(c.request.url).searchParams,kind=query.get('kind'),id=query.get('business_id'),scope=await business(c,kind,id);if(!await canRead(c,scope))fail(404,'NOT_FOUND','业务不存在');
  const list=await c.all("SELECT m.*,b.id AS binding_id FROM media_bindings b JOIN private_media m ON m.id=b.media_id WHERE b.kind=? AND b.business_id=? AND b.status='active' AND m.status='ready' AND m.customer_id=? ORDER BY b.created_at",kind,id,scope.customer_id);
  return {items:list.map(m=>({...metadata(m),binding_id:m.binding_id,kind,business_id:id}))};
 });
}
