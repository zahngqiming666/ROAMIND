import {fail,parse,str} from './core.js';
import {fields,pageParams} from './journey-core.js';
const customerView=row=>({...row,preferences:parse(row.preferences)});
// All four sources are owned records. Formal tour orders replace their booking
// application; service_bookings and custom orders are separate business lines.
const orderProjection=`
 SELECT o.id,'services' kind,'orders' source,COALESCE(NULLIF(r.destination,''),'游心')||' · 服务订单' title,o.status,o.created_at,o.total_cents price_cents
 FROM orders o JOIN trip_requests r ON r.id=o.request_id WHERE o.customer_id=?
 UNION ALL
 SELECT b.id,'services','service_bookings',s.title,b.status,b.created_at,b.total_cents
 FROM service_bookings b JOIN service_skus s ON s.id=b.sku_id WHERE b.customer_id=?
 UNION ALL
 SELECT o.id,'tours','tour_orders',COALESCE(NULLIF(json_extract(o.snapshot,'$.product.title'),''),p.title),o.status,o.created_at,o.total_cents
 FROM tour_orders o JOIN tour_departures d ON d.id=o.departure_id JOIN tour_products p ON p.id=d.product_id WHERE o.customer_id=?
 UNION ALL
 SELECT b.id,'tours','tour_bookings',p.title,b.status,b.created_at,b.confirmed_total_cents
 FROM tour_bookings b JOIN tour_departures d ON d.id=b.departure_id JOIN tour_products p ON p.id=d.product_id
 WHERE b.customer_id=? AND NOT EXISTS(SELECT 1 FROM tour_orders o WHERE o.booking_id=b.id AND o.customer_id=b.customer_id)
`;
function orderView(row){
 const id=encodeURIComponent(row.id),targets={
  orders:['#travel-records','/pages/detail/detail?kind=order&id='+id],
  service_bookings:['#service-order/'+id,'/pages/services/services?mode=booking&id='+id],
  tour_orders:['#tour-order/'+id,'/pages/tours/tours?mode=order&id='+id],
  tour_bookings:['#tour-records','/pages/tours/tours?mode=records&id='+id],
 };
 const [web_route,native_route]=targets[row.source];
 return {...row,price_cents:Number.isSafeInteger(row.price_cents)&&row.price_cents>=0?row.price_cents:null,web_route,native_route};
}
export function installJourneyOrderRoutes(add){
 add('PATCH','/me/profile','name?:string,avatar_file_id?:string|null','仅修改本人昵称或头像；头像限本人已上传且仍可读取的1MB内JPEG、PNG、WebP，不覆盖其他偏好。',async(c,b)=>{
  fields(b,'name avatar_file_id');if(!Object.hasOwn(b,'name')&&!Object.hasOwn(b,'avatar_file_id'))fail(422,'PROFILE_EMPTY','请选择要更新的资料');
  const changes={};if(Object.hasOwn(b,'name'))changes.name=str(b.name,'昵称',80);
  if(Object.hasOwn(b,'avatar_file_id')){
   const preferences=parse(c.user.preferences),id=b.avatar_file_id===null?null:str(b.avatar_file_id,'头像文件',100);
   if(id){const file=await c.one('SELECT * FROM files WHERE id=? AND customer_id=?',id,c.user.id);if(!file)fail(404,'AVATAR_NOT_FOUND','请先上传自己的头像');if(!['image/jpeg','image/png','image/webp'].includes(file.mime)||file.size<1||file.size>1024*1024)fail(422,'AVATAR_TYPE','头像须为1MB以内的JPEG、PNG或WebP图片');if(!await c.env.BUCKET?.get(file.storage_key))fail(404,'AVATAR_NOT_FOUND','头像文件已不可用，请重新上传');c.guard('SELECT customer_id=? FROM files WHERE id=?',c.user.id,id);preferences.avatar_file_id=id;}else delete preferences.avatar_file_id;
   changes.preferences=JSON.stringify(preferences);
  }
  c.guard("SELECT status='active' FROM customers WHERE id=?",c.user.id);
  const row=c.update('customers',c.user,changes);c.audit('profile.updated','customer',c.user.id);return {customer:customerView(row)};
 },{reauthorizeReplay:async(c,b,p,response)=>{response.customer=customerView(c.user);}});
 add('GET','/me/avatar','','仅本人当前头像；使用当前绑定文件、鉴权和禁止缓存，不提供公开链接。',async c=>{
  const id=parse(c.user.preferences).avatar_file_id,requested=new URL(c.request.url).searchParams.get('file_id');
  if(!id||requested&&requested!==id)fail(404,'AVATAR_NOT_FOUND','当前头像不可用');
  const file=await c.one('SELECT * FROM files WHERE id=? AND customer_id=?',id,c.user.id);if(!file||!['image/jpeg','image/png','image/webp'].includes(file.mime))fail(404,'AVATAR_NOT_FOUND','当前头像不可用');
  const object=await c.env.BUCKET?.get(file.storage_key);if(!object)fail(404,'AVATAR_NOT_FOUND','当前头像不可用');
  return new Response(object.body,{headers:{'Content-Type':file.mime,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Disposition':'inline'}});
 });
 add('GET','/journey-orders','','本人真实服务与跟团业务记录，kind=all/services/tours，默认24条；正式跟团订单替代对应报名，未知价格为null。',async c=>{
  const {q,limit,cursor}=pageParams(c,100,24),kind=q.get('kind')||'all';if(!['all','services','tours'].includes(kind))fail(422,'ORDER_KIND','请选择全部、游心服务或跟团旅行');
  let position=null;if(cursor){position=parse(cursor,null);if(!Array.isArray(position)||position.length!==4||position.some(x=>typeof x!=='string'||!x)||position[3]!==kind||!['orders','service_bookings','tour_orders','tour_bookings'].includes(position[2]))fail(422,'ORDER_CURSOR','分页位置无效，请从第一页重新加载');}
  const list=await c.all(`SELECT * FROM (${orderProjection}) WHERE 1=1${kind==='all'?'':' AND kind=?'}${position?' AND (created_at,id,source)<(?,?,?)':''} ORDER BY created_at DESC,id DESC,source DESC LIMIT ?`,c.user.id,c.user.id,c.user.id,c.user.id,...(kind==='all'?[]:[kind]),...(position?position.slice(0,3):[]),limit+1);
  const items=list.slice(0,limit),last=items.at(-1);return {items:items.map(orderView),next_cursor:list.length>limit?JSON.stringify([last.created_at,last.id,last.source,kind]):null};
 });
}
