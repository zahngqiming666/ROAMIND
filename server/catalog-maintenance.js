import {AppError,fail,now,str,num,arr,parse,sha} from './core.js';
import {publicationCheck} from './tours.js';
import {catalogMiniProgramUrl} from './catalog-links.js';

const kinds=new Set(['services','tours']);
const states=new Set(['incomplete','ready','published','disabled']);
const metadataPrefix='catalog-maintenance:';
const itemTypes={services:'sku',tours:'tour_product'};
const tables={services:'service_skus',tours:'tour_products'};
const detailFields={image_url:1000,image_source:2000,cancellation_policy:2000,safety_notes:2000,audience:2000,booking_requirements:2000};
const alive=(value,at=now())=>typeof value==='string'&&value>at;
const present=value=>typeof value==='string'&&Boolean(value.trim());
const validImage=value=>typeof value==='string'&&(/^\/images\/[a-z0-9_./-]+\.(?:png|jpe?g|webp|avif)$/i.test(value)&&!value.includes('..')||(()=>{try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password}catch{return false}})());
function admin(c,write=false){
 c.permission('*');
 if(write)c.guard("SELECT active=1 AND (expires_at IS NULL OR expires_at>?) AND EXISTS(SELECT 1 FROM json_each(roles) WHERE value='admin') FROM staff WHERE id=?",now(),c.staff.id);
}
function kindOf(value){if(!kinds.has(value))fail(422,'CATALOG_KIND','请选择在地行家或精选路线');return value}
function version(row,value){if(num(value,'记录版本',0)!==(row?.version||0))fail(409,'CATALOG_STALE','资料已经更新，请刷新并核对后再保存')}
function identifier(value){const id=str(value,'记录编号',100);if(!/^[a-zA-Z0-9_-]+$/.test(id))fail(422,'CATALOG_ID','记录编号无效');return id}
const metadataKey=(kind,id)=>metadataPrefix+kind+':'+identifier(id);
const reason=b=>str(b.reason,'维护依据',2000);
const check=(id,label,ok,message)=>({id,label,ok:Boolean(ok),message:ok?'已具备':message});
function metadataView(row){return {version:row?.version||0,updated_at:row?.updated_at||null,...parse(row?.value)}}
async function readMetadata(c,kind,id){return c.one('SELECT * FROM content_config WHERE key=?',metadataKey(kind,id))}
async function staffDirectory(c){return c.all("SELECT s.id,c.name,s.active,s.expires_at FROM staff s JOIN customers c ON c.id=s.customer_id ORDER BY c.name,s.id")}
async function checkOwner(c,value){
 if(value===null||value==='')return null;
 const row=await c.get('staff',identifier(value));
 if(!row.active||row.expires_at&&row.expires_at<=now())fail(422,'CATALOG_OWNER','请选择仍有权限的负责人');
 c.guard('SELECT active=1 AND (expires_at IS NULL OR expires_at>?) FROM staff WHERE id=?',now(),row.id);
 return row.id;
}
async function writeMetadata(c,kind,id,existing,expected,patch){
 version(existing,expected);
 const value={...parse(existing?.value),...patch};
 const data={value:JSON.stringify(value)};
 return existing?c.update('content_config',existing,data):c.insert('content_config',{key:metadataKey(kind,id),...data});
}
function serviceChecks(row){
 const d=parse(row.details),at=now();
 return [
  check('title','服务名称',present(row.title),'补充服务名称'),
  check('destination','服务区域',present(row.destination),'补充覆盖区域'),
  check('category','服务类型',present(row.category),'补充服务类别'),
  check('description','服务内容',present(row.description),'补充具体内容'),
  check('capacity','接待时长与容量',row.duration_minutes>0&&row.capacity>0,'填写有效时长与容量'),
  check('image','展示图片',validImage(d.image_url),'提供站内图片或有效 HTTPS 图片'),
  ...Object.entries({image_source:'图片来源',cancellation_policy:'取消规则',safety_notes:'安全说明',audience:'适用人群',booking_requirements:'预约要求'}).map(([key,label])=>check(key,label,present(d[key]),'补充'+label)),
  check('supplier','经营主体核验',row.supplier_status==='active'&&alive(row.supplier_expires_at,at),'经营主体需完成有效核验'),
  check('qualification','有效资质',row.qualification_count>0,'补充仍在有效期内的资质凭证'),
 ];
}
function tourChecks(row,days,assets){
 const at=now(),asset=assets.get(row.cover_asset_id),channels=parse(row.agreement_channels,[]);
 const daysComplete=days.length===row.days&&days.every((d,i)=>d.day_number===i+1&&present(d.source)&&parse(d.stops,[]).length>0);
 const imageIds=days.flatMap(d=>parse(d.stops,[]).map(s=>s.media_asset_id).filter(Boolean));
 return [
  ...Object.entries({title:'线路名称',destination:'目的地',description:'线路介绍',includes:'费用包含',excludes:'费用不含',cancellation_policy:'退改规则',contract_template:'合同模板'}).map(([key,label])=>check(key,label,present(row[key]),'补充'+label)),
  check('duration','天数与晚数',row.days>=1&&row.days<=60&&row.nights>=0&&row.nights<=row.days,'核对天数与晚数'),
  check('agency','旅行社及经营主体',row.agency_status==='verified'&&alive(row.agency_expires_at,at)&&row.supplier_status==='active'&&alive(row.supplier_expires_at,at)&&row.qualification_count>0,'旅行社、经营主体和资质须在有效期内'),
  check('agreement','分销与展示授权',row.agreement_agency_id===row.agency_id&&row.agreement_status==='active'&&row.agreement_starts_at<=at&&alive(row.agreement_expires_at,at)&&channels.includes('web'),'补充当前有效且覆盖 Web 展示的授权'),
  check('cover','封面授权',asset?.kind==='image'&&asset.status==='verified'&&alive(asset.valid_until,at),'封面须为有效授权图片'),
  check('itinerary','每日安排与来源',daysComplete,'每天应有连续日序、停靠点和真实来源'),
  check('day_images','每日配图授权',imageIds.every(id=>{const a=assets.get(id);return a?.kind==='image'&&a.status==='verified'&&alive(a.valid_until,at)}),'更换或重新核验过期的每日配图'),
  check('departures','可用班期与价格',row.valid_departures>0,'至少维护一个已核验、未过期的未来班期'),
 ];
}
function summarize(kind,row,checks,meta,staff,days=[]){
 const published=kind==='services'?['bookable','consultation'].includes(row.status):row.status==='published';
 const complete=checks.every(x=>x.ok),disabled=kind==='tours'?row.status==='offline':meta.disabled===true&&row.status==='hidden';
 const ownerId=Object.hasOwn(meta,'owner_id')?meta.owner_id:row.supplier_owner_id;
 const owner=staff.find(x=>x.id===ownerId),source=meta.source||(kind==='services'?parse(row.details).image_source:days.find(d=>present(d.source))?.source)||'';
 return {kind,id:row.id,title:row.title,destination:row.destination,status:row.status,version:row.version,
  state:disabled?'disabled':published?'published':complete?'ready':'incomplete',checks,complete,attention_required:published&&!complete,
  issue_count:checks.filter(x=>!x.ok).length,source,owner_id:ownerId||null,owner_name:owner?.name||'未分配',
  owner_active:Boolean(owner?.active&&(!owner.expires_at||owner.expires_at>now())),supplier_name:row.supplier_name,
  updated_at:[row.updated_at,meta.updated_at].filter(Boolean).sort().at(-1),metadata_version:meta.version,
  source_version:row.revision||null,expires_at:kind==='services'?row.verification_expires_at:row.agreement_expires_at};
}
async function catalog(c,kind,{id='',q=''}={}){
 const at=now(),today=new Date(Date.now()+28800000).toISOString().slice(0,10),args=[],where=[];
 const alias=kind==='services'?'s':'p';
 if(id){where.push(alias+'.id=?');args.push(identifier(id))}
 if(q){where.push('(instr('+alias+'.title,?)>0 OR instr('+alias+'.destination,?)>0 OR '+alias+'.id=?)');args.push(q,q,q)}
 const condition=where.length?' WHERE '+where.join(' AND '):'';
 let rows;
 if(kind==='services')rows=await c.all(`SELECT s.*,p.name supplier_name,p.status supplier_status,p.verification_expires_at supplier_expires_at,p.owner_id supplier_owner_id,
  (SELECT count(*) FROM supplier_qualifications q WHERE q.supplier_id=p.id AND q.status='verified' AND q.expires_at>?) qualification_count
  FROM service_skus s JOIN suppliers p ON p.id=s.supplier_id${condition} ORDER BY s.updated_at DESC,s.id LIMIT 301`,at,...args);
 else rows=await c.all(`SELECT p.*,s.name supplier_name,s.status supplier_status,s.owner_id supplier_owner_id,s.verification_expires_at supplier_expires_at,
  a.status agency_status,a.verified_until agency_expires_at,g.agency_id agreement_agency_id,g.status agreement_status,g.valid_from agreement_starts_at,g.valid_until agreement_expires_at,g.channels agreement_channels,
  (SELECT count(*) FROM supplier_qualifications q WHERE q.supplier_id=s.id AND q.status='verified' AND q.expires_at>?) qualification_count,
  (SELECT count(*) FROM tour_departures d WHERE d.product_id=p.id AND d.status='open' AND d.verified_at IS NOT NULL AND d.price_cents IS NOT NULL AND d.price_valid_until>? AND d.start_date>=?) valid_departures
  FROM tour_products p JOIN travel_agencies a ON a.id=p.agency_id JOIN suppliers s ON s.id=a.supplier_id JOIN distribution_agreements g ON g.id=p.agreement_id${condition} ORDER BY p.updated_at DESC,p.id LIMIT 301`,at,at,today,...args);
 const truncated=rows.length>300;rows=rows.slice(0,300);
 if(id&&!rows.length)fail(404,'NOT_FOUND','记录不存在');
 const [metadata,staff]=await Promise.all([c.all('SELECT * FROM content_config WHERE key LIKE ?',metadataPrefix+kind+':%'),staffDirectory(c)]);
 const byKey=new Map(metadata.map(x=>[x.key,metadataView(x)]));let allDays=[],assets=new Map();
 if(kind==='tours'&&rows.length){
  allDays=await c.all('SELECT * FROM tour_itinerary_days WHERE product_id IN ('+rows.map(()=>'?').join(',')+') ORDER BY product_id,day_number',...rows.map(x=>x.id));
  const ids=[...new Set([...rows.map(x=>x.cover_asset_id),...allDays.flatMap(d=>parse(d.stops,[]).map(s=>s.media_asset_id).filter(Boolean))])];
  for(let offset=0;offset<ids.length;offset+=300){const chunk=ids.slice(offset,offset+300);for(const row of await c.all('SELECT id,kind,status,valid_until FROM media_assets WHERE id IN ('+chunk.map(()=>'?').join(',')+')',...chunk))assets.set(row.id,row)}
 }
 const items=rows.map(row=>{
  const days=allDays.filter(x=>x.product_id===row.id),meta=byKey.get(metadataKey(kind,row.id))||{version:0};
  const checks=kind==='services'?serviceChecks(row):tourChecks(row,days,assets);
  return {summary:summarize(kind,row,checks,meta,staff,days),row,metadata:meta,days};
 });
 return {items,staff,truncated};
}
const normalized=value=>String(value||'').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu,'');
export function duplicateTourGroups(records){
 const groups=new Map();
 for(const record of records){const row=record.row||record,days=record.days||[];
  const title=normalized(row.title),destination=normalized(row.destination);
  if(!title||!destination)continue;
  const signatures=[['same_title',[destination,row.days,row.nights,title].join('|')]];
  const stops=days.flatMap(d=>parse(d.stops,[]).map(s=>normalized(s.name))).filter(Boolean);
  if(stops.length>=2)signatures.push(['same_itinerary',[destination,row.days,row.nights,stops.join('>')].join('|')]);
  for(const [type,key] of signatures){const full=type+':'+key;if(!groups.has(full))groups.set(full,{type,items:[]});groups.get(full).items.push(record.summary||{id:row.id,title:row.title,destination:row.destination,status:row.status})}
 }
 const seen=new Set();return [...groups.values()].filter(g=>{if(g.items.length<2)return false;const key=g.items.map(x=>x.id).sort().join('|');if(seen.has(key))return false;seen.add(key);return true}).map(g=>({...g,reason:g.type==='same_title'?'名称、目的地、天数与晚数相同':'目的地、天数与每日停靠顺序相同',suggestion:'核对供应方、授权和有效班期后人工决定保留、合并资料或下架；系统不会移动订单或删除原记录'}));
}
async function auditRows(c,type,id){return c.all('SELECT a.id,a.action,a.before_state,a.after_state,a.reason,a.created_at,c.name actor_name FROM audit_log a LEFT JOIN customers c ON c.id=a.actor_id WHERE a.entity_type=? AND a.entity_id=? ORDER BY a.created_at DESC,a.id DESC LIMIT 80',type,id)}
async function customerDetail(c,id){
 const row=await c.get('customers',identifier(id)),prefs=parse(row.preferences);
 const [contact,audit,staff,deletion]=await Promise.all([
  c.one("SELECT contact_phone,updated_at FROM service_demands WHERE customer_id=? AND contact_consent=1 AND contact_phone IS NOT NULL AND contact_phone<>'' ORDER BY updated_at DESC LIMIT 1",row.id),
  auditRows(c,'customer',row.id),c.one('SELECT id,active FROM staff WHERE customer_id=?',row.id),
  c.one("SELECT status,delete_after FROM account_deletions WHERE customer_id=? AND status IN ('pending','processing','completed')",row.id),
 ]);
 const phone=contact?.contact_phone?.replace(/\s/g,'')||'';
 return {item:{id:row.id,name:row.name,status:row.status,version:row.version,created_at:row.created_at,updated_at:row.updated_at,
  account_type:row.external_id.startsWith('account:')?'独立账号':row.external_id.startsWith('wechat:')?'微信账号':row.external_id.startsWith('local:')?'本地演示身份':'平台身份',
  preferences:{destination:typeof prefs.destination==='string'?prefs.destination:'',interests:Array.isArray(prefs.interests)?prefs.interests.filter(x=>typeof x==='string'):[]},
  phone:{binding_status:'unbound',contact_status:phone?'unverified':'none',masked_contact:phone?phone.length>=7?phone.slice(0,3)+'****'+phone.slice(-4):'已留存（未核验）':'',notice:'尚无手机号绑定核验；业务联系方式不能作为已验证身份'},
  consent:{location:Boolean(row.location_consent),history:prefs.history_enabled===true,notifications:{wechat:prefs.notification_consent?.wechat===true,sms:prefs.notification_consent?.sms===true}},
  staff_account:Boolean(staff),deletion:deletion?{status:deletion.status,delete_after:deletion.delete_after}:null,
  editable:['active','suspended'].includes(row.status)&&!deletion},audit};
}

export function installCatalogMaintenance(add){
 const replay=async c=>admin(c,true);
 add('GET','/admin/catalog-maintenance','','管理员资源完整性、来源与负责人队列；不自动修改或删除记录。',async c=>{
  admin(c);const params=new URL(c.request.url).searchParams,kind=kindOf(params.get('kind')||'services'),state=params.get('state')||'',q=str(params.get('q')||'','搜索',100,false);
  if(state&&!states.has(state))fail(422,'CATALOG_STATE','维护状态无效');
  const data=await catalog(c,kind,{q}),items=data.items.map(x=>x.summary),counts=Object.fromEntries([...states].map(s=>[s,items.filter(x=>x.state===s).length]));
  return {items:items.filter(x=>!state||x.state===state),counts,staff:data.staff.filter(x=>x.active&&(!x.expires_at||x.expires_at>now())),truncated:data.truncated,scan_limit:300};
 });
 add('GET','/admin/catalog-maintenance/duplicates','','重复名称或相同停靠顺序的线路建议，原记录与订单均不自动合并。',async c=>{
  admin(c);const q=str(new URL(c.request.url).searchParams.get('q')||'','搜索',100,false),data=await catalog(c,'tours',{q});
  const reviews=await c.all("SELECT value,updated_at FROM content_config WHERE key LIKE 'catalog-duplicate-review:%' ORDER BY updated_at DESC LIMIT 100");
  return {groups:duplicateTourGroups(data.items),reviews:reviews.map(x=>({...parse(x.value),updated_at:x.updated_at})),truncated:data.truncated};
 });
 add('POST','/admin/catalog-maintenance/duplicate-reviews','ids!:array decision!:string reason!:string','人工记录保留/合并资料/下架建议；不执行自动删除、订单搬迁或下架。',async(c,b)=>{
  admin(c,true);const ids=[...new Set(arr(b.ids,'待核对线路',20).map(identifier))].sort();if(ids.length<2)fail(422,'DUPLICATE_SELECTION','至少选择两条线路');
  for(const id of ids)await c.get('tour_products',id);
  if(!['keep_separate','recommend_merge','recommend_offline'].includes(b.decision))fail(422,'DUPLICATE_DECISION','请选择核对结论');
  const note=reason(b),key='catalog-duplicate-review:'+await sha(ids.join('|')),old=await c.one('SELECT * FROM content_config WHERE key=?',key);
  const value={ids,decision:b.decision,reason:note,reviewed_by:c.staff.id,reviewed_at:now()};
  if(old)c.update('content_config',old,{value:JSON.stringify(value)});else c.insert('content_config',{key,value:JSON.stringify(value)});
  for(const id of ids)c.audit('catalog.duplicate_review','tour_product',id,null,b.decision,note);
  return {saved:true,item:value,notice:'已记录人工建议；线路、班期和订单保持原状'};
 },{reauthorizeReplay:replay});
 add('GET','/admin/catalog-maintenance/:kind/:id','','查看资源缺项、资料、负责人、来源与维护审计。',async(c,b,p)=>{
  admin(c);const kind=kindOf(p.kind),data=await catalog(c,kind,{id:p.id}),item=data.items[0];
  if(kind==='tours'){try{await publicationCheck(c,item.row)}catch(error){if(!(error instanceof AppError))throw error;if(item.summary.checks.every(x=>x.ok))item.summary.checks.push(check('publication','发布复核',false,error.message));item.summary.complete=false;item.summary.issue_count=item.summary.checks.filter(x=>!x.ok).length;if(item.summary.state==='ready')item.summary.state='incomplete'}}
  return {...item,staff:data.staff.filter(x=>x.active&&(!x.expires_at||x.expires_at>now())),audit:await auditRows(c,itemTypes[kind],p.id)};
 });
 add('PUT','/admin/catalog-maintenance/:kind/:id/metadata','version!:integer metadata_version!:integer owner_id:string source!:string mini_program_url:string reason!:string','保存负责人、来源和已生成的小程序链接；保留产品发布状态与历史业务。',async(c,b,p)=>{
  admin(c,true);const kind=kindOf(p.kind),row=await c.get(tables[kind],identifier(p.id));version(row,b.version);
  const old=await readMetadata(c,kind,p.id),owner=await checkOwner(c,b.owner_id),source=str(b.source||'','来源依据',2000,false);
  c.guard('SELECT version=? FROM '+tables[kind]+' WHERE id=?',row.version,row.id);
  const patch={owner_id:owner,source};
  if(b.mini_program_url!==undefined){const value=str(b.mini_program_url,'该项目已发布的小程序链接',2000,false),link=catalogMiniProgramUrl(value);if(value&&!link)fail(422,'CATALOG_MINI_LINK','请填写已生成的 wxaurl.cn、wxmpurl.cn 或 mp.weixin.qq.com HTTPS 链接，不含账号信息或端口');patch.mini_program_url=link}
  const saved=await writeMetadata(c,kind,p.id,old,b.metadata_version,patch);
  c.audit('catalog.metadata_updated',itemTypes[kind],row.id,null,'updated',reason(b));return {saved:true,metadata:metadataView(saved)};
 },{reauthorizeReplay:replay});
 add('PATCH','/admin/catalog-maintenance/services/:id','version!:integer metadata_version!:integer reason!:string','维护已有服务资料；编辑后回到未发布状态，保留预约与订单。',async(c,b,p)=>{
  admin(c,true);const row=await c.get('service_skus',identifier(p.id));version(row,b.version);const patch={};
  for(const [key,max] of Object.entries({title:150,destination:100,category:50,description:5000}))if(b[key]!==undefined)patch[key]=str(b[key],key,max,false);
  for(const [key,max] of [['duration_minutes',43200],['capacity',1000]])if(b[key]!==undefined)patch[key]=num(b[key],key,1,max);
  if(b.min_price_cents!==undefined)patch.min_price_cents=b.min_price_cents===null?null:num(b.min_price_cents,'参考价格（分）',0,100000000);
  if(b.details!==undefined){if(!b.details||typeof b.details!=='object'||Array.isArray(b.details)||Object.keys(b.details).some(x=>!Object.hasOwn(detailFields,x)))fail(422,'CATALOG_DETAILS','服务详情字段无效');const details={...parse(row.details)};for(const [key,value] of Object.entries(b.details))details[key]=str(value,key,detailFields[key],false);if(details.image_url&&!validImage(details.image_url))fail(422,'CATALOG_IMAGE','请选择站内图片或 HTTPS 图片');patch.details=JSON.stringify(details)}
  if(!Object.keys(patch).length)fail(422,'CATALOG_EMPTY','请修改服务资料');
  const old=await readMetadata(c,'services',row.id);await writeMetadata(c,'services',row.id,old,b.metadata_version,{disabled:false});
  const next=c.update('service_skus',row,{...patch,status:'hidden',verified_at:null,verification_expires_at:null});
  c.audit('catalog.service_updated','sku',row.id,row.status,'hidden',reason(b));return {saved:true,item:{...next,details:parse(next.details)},notice:'资料已保存为待审核；已有预约与订单未改动'};
 },{reauthorizeReplay:replay});
 add('POST','/admin/catalog-maintenance/services/:id/status','version!:integer metadata_version!:integer action!:string status:string expires_at:string reason!:string','完整性校验后发布服务；明确停用不受过期资质阻挡，也不删除数据。',async(c,b,p)=>{
  admin(c,true);const row=await c.get('service_skus',identifier(p.id));version(row,b.version);const old=await readMetadata(c,'services',row.id);let patch;
  if(b.action==='disable')patch={status:'hidden'};
  else if(b.action==='publish'){
   if(!['bookable','consultation'].includes(b.status))fail(422,'CATALOG_PUBLISH_STATE','请选择可预约或可咨询');
   const item=(await catalog(c,'services',{id:row.id})).items[0];const missing=item.summary.checks.filter(x=>!x.ok);if(missing.length)fail(422,'CATALOG_INCOMPLETE',missing.map(x=>x.label).join('、')+'尚未完善');
   const expiry=str(b.expires_at,'核验有效期',40);if(!Number.isFinite(Date.parse(expiry))||new Date(expiry).toISOString()<=now()||new Date(expiry).toISOString()>item.row.supplier_expires_at)fail(422,'CATALOG_EXPIRY','有效期必须晚于当前时间且不超过经营主体核验期限');
   c.guard("SELECT status='active' AND verification_expires_at>=? AND EXISTS(SELECT 1 FROM supplier_qualifications q WHERE q.supplier_id=suppliers.id AND q.status='verified' AND q.expires_at>?) FROM suppliers WHERE id=?",new Date(expiry).toISOString(),now(),row.supplier_id);
   patch={status:b.status,verified_at:now(),verification_expires_at:new Date(expiry).toISOString()};
  }else fail(422,'CATALOG_ACTION','请选择发布或停用');
  await writeMetadata(c,'services',row.id,old,b.metadata_version,{disabled:b.action==='disable'});
  const next=c.update('service_skus',row,patch);c.audit('catalog.service_'+b.action,'sku',row.id,row.status,next.status,reason(b));return {saved:true,status:next.status};
 },{reauthorizeReplay:replay});
 add('GET','/admin/customer-maintenance','','管理员分页查找用户；手机号绑定状态不以业务联系方式冒充。',async c=>{
  admin(c);const params=new URL(c.request.url).searchParams,q=str(params.get('q')||'','用户搜索',100,false),status=str(params.get('status')||'','用户状态',30,false),offset=num(Number(params.get('offset')||0),'分页位置',0,10000000),limit=num(Number(params.get('limit')||30),'每页条数',1,100);
  const where=['1=1'],args=[];if(q){where.push('(instr(name,?)>0 OR id=?)');args.push(q,q)}if(status){where.push('status=?');args.push(status)}
  const clause=' FROM customers WHERE '+where.join(' AND '),total=(await c.one('SELECT count(*) n'+clause,...args)).n;
  const rows=await c.all('SELECT id,name,status,version,created_at,updated_at'+clause+' ORDER BY updated_at DESC,id LIMIT ? OFFSET ?',...args,limit,offset);
  return {items:rows.map(x=>({...x,phone_binding_status:'unbound'})),total,offset,limit};
 });
 add('GET','/admin/customer-maintenance/:id','','查看有限用户资料、只读授权快照与维护审计，不读取聊天、密码或会话令牌。',async(c,b,p)=>{admin(c);return customerDetail(c,p.id)});
 add('PATCH','/admin/customer-maintenance/:id','version!:integer name:string status:string preferences:object reason!:string','维护姓名、启停状态和有限旅行偏好；不代用户授予授权或绑定手机。',async(c,b,p)=>{
  admin(c,true);if(Object.keys(b).some(x=>!['version','name','status','preferences','reason'].includes(x)))fail(422,'CUSTOMER_FIELDS','仅允许维护姓名、状态和旅行偏好');
  const row=await c.get('customers',identifier(p.id));version(row,b.version);
  if(!['active','suspended'].includes(row.status)||await c.one("SELECT id FROM account_deletions WHERE customer_id=? AND status IN ('pending','processing','completed')",row.id))fail(409,'CUSTOMER_LIFECYCLE','该账号处于停用或注销流程，请使用对应账号流程');
  const patch={};if(b.name!==undefined)patch.name=str(b.name,'用户姓名',80);
  if(b.status!==undefined){if(!['active','suspended'].includes(b.status))fail(422,'CUSTOMER_STATUS','只支持启用或暂停');if(b.status!==row.status&&(row.id===c.user.id||await c.one('SELECT id FROM staff WHERE customer_id=?',row.id)))fail(409,'STAFF_ACCOUNT','工作人员账号请到人员权限入口维护');patch.status=b.status}
  if(b.preferences!==undefined){const input=b.preferences;if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(x=>!['destination','interests'].includes(x)))fail(422,'CUSTOMER_CONSENT','授权只能由用户本人改变');const prefs={...parse(row.preferences)};if(input.destination!==undefined)prefs.destination=str(input.destination,'常用目的地',100,false);if(input.interests!==undefined)prefs.interests=[...new Set(arr(input.interests,'旅行兴趣',15).map(x=>str(x,'兴趣',40)))];patch.preferences=JSON.stringify(prefs)}
  if(!Object.keys(patch).length)fail(422,'CUSTOMER_EMPTY','请填写需要维护的资料');
  c.guard("SELECT NOT EXISTS(SELECT 1 FROM account_deletions WHERE customer_id=? AND status IN ('pending','processing','completed'))",row.id);
  const updated=c.update('customers',row,patch);c.audit('admin.customer_profile_updated','customer',row.id,row.status,updated.status,reason(b)+'；修改字段：'+Object.keys(patch).join('、'));
  return {saved:true,version:updated.version,status:updated.status,notice:'用户资料已保存；授权与手机号绑定状态未改变'};
 },{reauthorizeReplay:replay});
}
