import {fail,now,parse,str} from './core.js';
import {fields,version,journeyAccess,guardJourneyAccess,momentAccess,pageParams,cursorWhere,paged} from './journey-core.js';
import {verifiedServiceSku,SERVICE_TYPES,chinaDay} from './services-core.js';
import {readVerifiedTour} from './tours.js';
import {serviceMetrics} from './journey-service-metrics.js';

const kinds=['sku','tour_product','booking','order_item','order','service_booking','tour_booking','tour_order'];
const catalogKinds=['sku','tour_product'];
const tables={booking:'bookings',order_item:'order_items',order:'orders',service_booking:'service_bookings',tour_booking:'tour_bookings',tour_order:'tour_orders'};
const missing=()=>fail(404,'NOT_FOUND','服务引用不存在或当前不可用');
function kindOf(value,allowed=kinds){if(typeof value!=='string'||!allowed.includes(value))fail(422,'SERVICE_REFERENCE','服务引用类型无效');return value;}
function action(type,target,id,label,extra={}){return {type,target,id,enabled:true,label,reason:null,...extra};}
function stateOf(status,line='diy'){if(status==='completed')return 'fulfilled';return (line==='tour'?['confirmed','travelling']:['confirmed','fulfilling','preparing','in_progress']).includes(status)?'booked':'planned';}
function safeSnapshot(item){return {title:item.title,line:item.line,destination:item.destination,service_type:item.service_type};}
function unavailable(snapshot={},line='diy'){return {title:snapshot.title||'历史服务',line:snapshot.line||line,destination:snapshot.destination||null,service_type:snapshot.service_type||null};}
export function guardJourneyServiceResource(c,r){
 if(!r.available)return;
 const at=now();
 if(r.sourceKind==='sku')c.guard("SELECT s.version=? AND s.status IN ('bookable','consultation') AND s.verified_at IS NOT NULL AND s.verification_expires_at>? AND p.status='active' AND p.verification_expires_at>? AND EXISTS(SELECT 1 FROM supplier_qualifications q WHERE q.supplier_id=p.id AND q.status='verified' AND q.expires_at>?) FROM service_skus s JOIN suppliers p ON p.id=s.supplier_id WHERE s.id=?",r.row.version,at,at,at,r.sourceId);
 else{
  c.guard("SELECT p.version=? AND p.status='published' AND a.status='verified' AND a.verified_until>? AND s.status='active' AND s.verification_expires_at>? AND EXISTS(SELECT 1 FROM supplier_qualifications q WHERE q.supplier_id=s.id AND q.status='verified' AND q.expires_at>?) AND g.agency_id=a.id AND g.status='active' AND g.valid_from<=? AND g.valid_until>? AND EXISTS(SELECT 1 FROM json_each(g.channels) WHERE value='web') AND m.status='verified' AND m.kind='image' AND m.valid_until>? FROM tour_products p JOIN travel_agencies a ON a.id=p.agency_id JOIN suppliers s ON s.id=a.supplier_id JOIN distribution_agreements g ON g.id=p.agreement_id JOIN media_assets m ON m.id=p.cover_asset_id WHERE p.id=?",r.row.version,at,at,at,at,at,at,r.sourceId);
  for(const d of r.row.departures)c.guard("SELECT d.version=? AND d.status='open' AND d.price_valid_until>? AND d.start_date>=? AND d.end_date||'T15:59:59.999Z'<=a.verified_until AND d.end_date||'T15:59:59.999Z'<=g.valid_until FROM tour_departures d JOIN tour_products p ON p.id=d.product_id JOIN travel_agencies a ON a.id=p.agency_id JOIN distribution_agreements g ON g.id=p.agreement_id WHERE d.id=?",d.version,at,chinaDay(),d.id);
 }
}
async function ownBusiness(c,kind,id){
 const table=tables[kind];let row;
 if(kind==='order_item')row=await c.one('SELECT i.* FROM order_items i JOIN orders o ON o.id=i.order_id WHERE i.id=? AND o.customer_id=?',id,c.user.id);
 else row=await c.one(`SELECT * FROM ${table} WHERE id=? AND customer_id=?`,id,c.user.id);
 if(!row)missing();return row;
}
async function resource(c,kind,id,snapshot={},historical=false){
 let row=null,supplierId=null,price=null,base=unavailable(snapshot,kind==='tour_product'?'tour':'diy'),available=false,status='unavailable';
 if(kind==='sku'){
  row=await verifiedServiceSku(c,id);
  if(row){const details=parse(row.details),profile=await c.one('SELECT id FROM supplier_service_profiles WHERE supplier_id=?',row.supplier_id);const type=typeof details.service_type==='string'&&Object.hasOwn(SERVICE_TYPES,details.service_type)?details.service_type:null;base={title:row.title,line:profile&&type?'service':'diy',destination:row.destination,service_type:type};supplierId=row.supplier_id;price=row.min_price_cents;available=true;status=row.status;}
 }else{
  try{row=await readVerifiedTour(c,id);if(row.departures.length){const agency=await c.one('SELECT supplier_id FROM travel_agencies WHERE id=?',row.agency_id);supplierId=agency?.supplier_id||null;price=Math.min(...row.departures.map(d=>d.price_cents));available=true;status='published';base={title:row.title,line:'tour',destination:row.destination,service_type:null};}}catch(error){if(![404,409,422].includes(error.status))throw error;}
 }
 if(!available&&!historical)missing();
 return {...base,supplierId,row,available,status,price,sourceKind:kind,sourceId:id};
}

// Resolve ownership before reading private business facts. No Context.scope or
// isAdmin exception is used, and only the explicit safe projection leaves here.
export async function resolveJourneyService(c,kind,id,{snapshot={},historical=false,planned=false}={}){
 kindOf(kind);id=str(id,'服务编号',100);let business=null,parent=null,item=null,sourceKind=kind,sourceId=id,supplierId=null,existing=null,eligible=false,reviewAction=null;
 if(!catalogKinds.includes(kind)){
  business=await ownBusiness(c,kind,id);
  if(kind==='order_item'){item=business;parent=await ownBusiness(c,'order',item.order_id);sourceKind='sku';sourceId=item.sku_id;supplierId=item.supplier_id;snapshot={...snapshot,title:snapshot.title||item.title};}
  if(kind==='booking'){
   item=await c.one('SELECT i.* FROM order_items i JOIN orders o ON o.id=i.order_id WHERE i.booking_id=? AND o.customer_id=?',id,c.user.id);if(item)parent=await ownBusiness(c,'order',item.order_id);sourceKind='sku';sourceId=business.sku_id;supplierId=item?.supplier_id||null;
  }
  if(kind==='order'){parent=business;const items=await c.all('SELECT * FROM order_items WHERE order_id=? ORDER BY created_at,id',id);item=items.length===1?items[0]:null;sourceKind='sku';sourceId=item?.sku_id||null;supplierId=item?.supplier_id||null;snapshot={...snapshot,title:snapshot.title||'我的 DIY 订单'};}
  if(kind==='service_booking'){sourceKind='sku';sourceId=business.sku_id;supplierId=business.supplier_id;}
  if(kind==='tour_booking'||kind==='tour_order'){
   const departure=await c.one('SELECT * FROM tour_departures WHERE id=?',business.departure_id);if(!departure)missing();sourceKind='tour_product';sourceId=departure.product_id;
   if(kind==='tour_booking')parent=await c.one('SELECT * FROM tour_orders WHERE booking_id=? AND customer_id=?',id,c.user.id);else parent=business;
   if(parent){const stored=parse(parent.snapshot);snapshot={...snapshot,title:snapshot.title||stored.product?.title,destination:snapshot.destination||stored.product?.destination,line:'tour'};existing=await c.one('SELECT id FROM tour_reviews WHERE order_id=? AND customer_id=?',parent.id,c.user.id);eligible=parent.status==='completed'&&departure.end_date<chinaDay()&&!existing;reviewAction=action('review','tour_order',parent.id,'评价已完成的跟团服务',{order_id:parent.id});}
   const agency=await c.one('SELECT a.supplier_id FROM tour_products p JOIN travel_agencies a ON a.id=p.agency_id WHERE p.id=?',sourceId);supplierId=agency?.supplier_id||null;
  }
 }
 const r=sourceId?await resource(c,sourceKind,sourceId,snapshot,historical||!!business):{...unavailable(snapshot),available:false,status:'unavailable',price:null,supplierId:null};supplierId||=r.supplierId;
 const result={reference:{kind,id},...safeSnapshot(r),badge:{verified:r.available,label:r.available?'游心服务':null,basis:r.available?(sourceKind==='sku'?'当前资源核验、供应商及有效资质':'当前线路、旅行社资质、授权、素材与有效班期'):'当前核验不可用，不沿用历史徽标',checked_at:now()},availability:{available:r.available,status:r.status,reason:r.available?null:'供给已下架、核验过期或当前不可预约；已有业务请在原详情核对',reference_price_cents:r.available?r.price:null,price_notice:'仅为当前资源参考价；实际日期、容量、费用与承接须原流程确认'},state:planned?'planned':'recommended',business_status:business?.status||null,review:null,actions:[]};
 if(catalogKinds.includes(kind)){
  if(r.available){result.actions.push(action('view',kind,id,'查看真实服务'));if(kind==='sku'){result.actions.push(action('inquiry','service_request',id,'询价',{sku_id:id,service_type:r.service_type,destination:r.destination,enabled:!!r.service_type,reason:r.service_type?null:'服务类型尚未明确，请通过原详情核对后再提交需求'}));if(r.status==='bookable')result.actions.push(action('purchase','sku',id,'进入原预约申请',{sku_id:id}));}else result.actions.push(action('purchase','tour_product',id,'查看班期并报名'));}
 }else if(kind==='service_booking'){
  result.state=stateOf(business.status);existing=await c.one('SELECT id FROM service_booking_reviews WHERE booking_id=? AND customer_id=?',id,c.user.id);eligible=business.status==='completed'&&!existing;reviewAction=action('review','service_booking',id,'评价已完成的服务');result.actions.push(action('view','service_booking',id,'查看原预约'));
 }else if(kind==='tour_booking'||kind==='tour_order'){
  result.state=parent?stateOf(parent.status,'tour'):'planned';result.business_status=parent?.status||business.status;result.actions.push(action('view',kind,id,kind==='tour_order'?'查看原跟团订单':'查看原报名'));if(parent&&kind==='tour_booking')result.actions.push(action('view','tour_order',parent.id,'查看正式订单',{order_id:parent.id}));
 }else{
  if(parent){const status=kind==='order'?parent.status:item?.status||parent.status;result.state=stateOf(status);if(['awaiting_payment','cancelled','cancelling','after_sales'].includes(parent.status))result.state='planned';result.business_status=kind==='order'||['awaiting_payment','cancelled','cancelling','after_sales'].includes(parent.status)?parent.status:item?.status||parent.status;const reviewItem=kind==='order'?null:item;existing=await c.one('SELECT id FROM service_reviews WHERE review_key=?',`${parent.id}:${reviewItem?.id||'overall'}:${c.user.id}`);eligible=parent.status==='completed'&&(!reviewItem||reviewItem.status==='completed')&&!existing;reviewAction=action('review','order',parent.id,'评价已完成的服务',{order_id:parent.id,...(reviewItem?{item_id:reviewItem.id}:{})});result.actions.push(action('view','order',parent.id,'查看原订单',{order_id:parent.id,...(item?{item_id:item.id}:{})}));}
  else{result.state=business.status==='confirmed'&&business.expires_at>now()?'booked':'planned';if(business.status==='confirmed'&&business.expires_at<=now()){result.business_status='expired';result.availability.reason='原预约保留期已过，不代表当前有效预订；请从原流程重新核实';}if(r.available)result.actions.push(action('view','sku',sourceId,'查看预约资源',{sku_id:sourceId}));}
 }
 result.review={eligible,existing_id:existing?.id||null,reason:eligible?null:existing?'已提交真实消费评价':'仅实际完成且符合原订单规则的本人业务可评价',action:eligible?reviewAction:null};if(eligible)result.actions.push(reviewAction);
 return {item:result,supplierId,business,resource:r};
}

async function anchor(c,type,id,write=false){
 if(type==='journey'){const a=await journeyAccess(c,id,{write});if(write)guardJourneyAccess(c,a);return {journey_id:id,moment_id:null,anchor_key:'journey'};}
 const m=await momentAccess(c,id,{write:true});if(!m.journey_id)fail(422,'SERVICE_ANCHOR','这条个人记录没有可关联的旅程容器');if(write)c.guard('SELECT deleted_at IS NULL AND author_id=? FROM moments WHERE id=?',c.user.id,id);return {journey_id:m.journey_id,moment_id:id,anchor_key:'moment:'+id};
}
async function ownRow(c,table,id,deleted=false){const row=await c.one(`SELECT * FROM ${table} WHERE id=? AND customer_id=?${deleted?'':' AND deleted_at IS NULL'}`,id,c.user.id);if(!row||!kinds.includes(row.kind))missing();return row;}
async function rowView(c,row,favorite=false){const {item:service}=await resolveJourneyService(c,row.kind,row.business_id,{snapshot:parse(row.resource_snapshot),historical:true,planned:!favorite});return favorite?{id:row.id,version:row.version,kind:row.kind,business_id:row.business_id,service}:{id:row.id,version:row.version,journey_id:row.journey_id,moment_id:row.moment_id,kind:row.kind,business_id:row.business_id,visibility:'private',state:service.state,service};}
async function listRows(c,table,where='',args=[],favorite=false){const {limit,cursor}=pageParams(c),at=cursorWhere(cursor),rows=await c.all(`SELECT * FROM ${table} WHERE customer_id=? AND deleted_at IS NULL AND kind IN (${kinds.map(()=>'?').join(',')}) ${where}${at.sql} ORDER BY created_at DESC,id DESC LIMIT ?`,c.user.id,...kinds,...args,...at.args,limit+1),page=paged(rows,limit);page.items=await Promise.all(page.items.map(row=>rowView(c,row,favorite)));return page;}
async function addRelation(c,b,a=null){
 fields(b,'kind business_id');const favorite=!a,kind=kindOf(b.kind,favorite?catalogKinds:kinds),id=str(b.business_id,'服务编号',100),{item,business,resource:resolved}=await resolveJourneyService(c,kind,id,{planned:!favorite});
 guardJourneyServiceResource(c,resolved);
 if(business){const table=tables[kind];if(kind==='order_item')c.guard('SELECT i.version=? AND o.customer_id=? FROM order_items i JOIN orders o ON o.id=i.order_id WHERE i.id=?',business.version,c.user.id,business.id);else c.guard(`SELECT version=? AND customer_id=? FROM ${table} WHERE id=?`,business.version,c.user.id,business.id);}
 const table=favorite?'journey_service_favorites':'journey_links',where=favorite?'':' AND journey_id=? AND anchor_key=?',args=favorite?[]:[a.journey_id,a.anchor_key];const old=await c.one(`SELECT * FROM ${table} WHERE customer_id=? AND kind=? AND business_id=?${where}`,c.user.id,kind,id,...args);let row=old;
 if(!old)row=c.insert(table,{customer_id:c.user.id,kind,business_id:id,resource_snapshot:JSON.stringify(safeSnapshot(item)),...(a||{}),...(!favorite?{state:'planned'}:{})});else if(old.deleted_at)row=c.update(table,old,{deleted_at:null,resource_snapshot:JSON.stringify(safeSnapshot(item))});
 if(!old||old.deleted_at)c.audit(favorite?'journey.service_favorited':'journey.service_linked',favorite?'journey_service_favorite':'journey_link',row.id);
 return {item:favorite?{id:row.id,version:row.version,kind,business_id:id,service:item}:{id:row.id,version:row.version,journey_id:a.journey_id,moment_id:a.moment_id,kind,business_id:id,visibility:'private',state:item.state,service:item}};
}
async function replay(c,table,response,favorite=false){const row=await ownRow(c,table,response.item.id);if(row.version!==response.item.version)fail(409,'VERSION_CONFLICT','关联已改变，请重新读取');response.item=await rowView(c,row,favorite);}
async function deleteRelation(c,b,id,table){fields(b,'version');const row=await ownRow(c,table,id);version(row,b);c.update(table,row,{deleted_at:now()});c.audit('journey.service_unlinked',table,row.id);return {deleted:true,id};}
async function deletedReplay(c,b,p,table){const row=await ownRow(c,table,p.id,true);if(!row.deleted_at||row.version!==b.version+1)fail(409,'VERSION_CONFLICT','关联已改变，请重新读取');}

export function installJourneyServiceRoutes(add){
 add('GET','/journey-services/catalog','','当前核验有效的真实多产品线服务。',async c=>{
  const {q,limit,cursor}=pageParams(c,50,20),line=q.get('line')||'all';if(!['all','diy','service','tour'].includes(line))fail(422,'SERVICE_LINE','产品线无效');const search=str(q.get('q')||'','搜索',100,false),destination=str(q.get('destination')||'','目的地',200,false),items=[];let scan=cursor,last=null;
  while(items.length<=limit){const at=cursorWhere(scan),rows=await c.all(`SELECT * FROM (SELECT id,'sku' kind,created_at,title,destination FROM service_skus WHERE status IN ('bookable','consultation') UNION ALL SELECT id,'tour_product' kind,created_at,title,destination FROM tour_products WHERE status='published') WHERE 1=1${at.sql} ORDER BY created_at DESC,id DESC LIMIT 100`,...at.args);if(!rows.length)break;for(const row of rows){scan=row.created_at+'|'+row.id;if(search&&!(row.title+row.destination).includes(search)||destination&&!row.destination.includes(destination))continue;try{const {item}=await resolveJourneyService(c,row.kind,row.id);if(line!=='all'&&item.line!==line)continue;items.push(item);if(items.length<=limit)last=scan;if(items.length>limit)break;}catch(error){if(error.status!==404)throw error;}}if(rows.length<100||items.length>limit)break;}
  return {items:items.slice(0,limit),next_cursor:items.length>limit?last:null};
 });
 add('GET','/journey-services/mine','','仅本人原有预约及订单，不创建购买事实。',async c=>{
  const {q,limit,cursor}=pageParams(c),kind=q.get('kind')||'all';if(kind!=='all')kindOf(kind,Object.keys(tables));const selected=kind==='all'?Object.keys(tables):[kind],args=[],parts=selected.map(k=>{args.push(c.user.id);return k==='order_item'?"SELECT i.id,i.created_at,'order_item' kind FROM order_items i JOIN orders o ON o.id=i.order_id WHERE o.customer_id=?":`SELECT id,created_at,'${k}' kind FROM ${tables[k]} WHERE customer_id=?`;});const at=cursorWhere(cursor),rows=await c.all(`SELECT * FROM (${parts.join(' UNION ALL ')}) WHERE 1=1${at.sql} ORDER BY created_at DESC,id DESC LIMIT ?`,...args,...at.args,limit+1),page=paged(rows,limit);page.items=await Promise.all(page.items.map(async r=>(await resolveJourneyService(c,r.kind,r.id)).item));return page;
 });
 add('GET','/journey-services/references/:kind/:id','','权限与核验后只返回安全服务投影。',async(c,b,p)=>({item:(await resolveJourneyService(c,p.kind,p.id)).item}));
 add('GET','/journey-services/references/:kind/:id/metrics','','原业务事实聚合及明确样本口径。',async(c,b,p)=>{const r=await resolveJourneyService(c,p.kind,p.id);return serviceMetrics(c,r.supplierId,new URL(c.request.url).searchParams.get('days')||90);});
 for(const [type,prefix] of [['journey','journeys'],['moment','moments']]){
  add('GET',`/${prefix}/:id/services`,'','只有本人能读取自己的服务节点。',async(c,b,p)=>{const a=await anchor(c,type,p.id);return listRows(c,'journey_links',' AND journey_id=? AND anchor_key=?',[a.journey_id,a.anchor_key]);});
  add('POST',`/${prefix}/:id/services`,'kind!:string business_id!:string','仅关联真实服务，不发起交易或外传私人记录。',async(c,b,p)=>addRelation(c,b,await anchor(c,type,p.id,true)),{reauthorizeReplay:async(c,b,p,r)=>{await anchor(c,type,p.id,true);await replay(c,'journey_links',r);}});
 }
 add('GET','/journey-service-links','','本人的私密服务关联档案。',c=>listRows(c,'journey_links'));
 add('GET','/journey-service-links/:id','','读取本人关联。',async(c,b,p)=>({item:await rowView(c,await ownRow(c,'journey_links',p.id))}));
 add('DELETE','/journey-service-links/:id','version!:integer','仅删除私人关联，不取消真实预约订单。',(c,b,p)=>deleteRelation(c,b,p.id,'journey_links'),{reauthorizeReplay:(c,b,p)=>deletedReplay(c,b,p,'journey_links')});
 add('GET','/journey-service-favorites','','持久化的本人服务收藏。',c=>listRows(c,'journey_service_favorites','',[],true));
 add('POST','/journey-service-favorites','kind!:string business_id!:string','收藏当前真实可用服务。',(c,b)=>addRelation(c,b),{reauthorizeReplay:(c,b,p,r)=>replay(c,'journey_service_favorites',r,true)});
 add('DELETE','/journey-service-favorites/:id','version!:integer','本人取消收藏。',(c,b,p)=>deleteRelation(c,b,p.id,'journey_service_favorites'),{reauthorizeReplay:(c,b,p)=>deletedReplay(c,b,p,'journey_service_favorites')});
}
