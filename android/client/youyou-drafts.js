/* Confirmed local actions only. The model supplies content, never authority,
   storage keys, page geometry or a commit command. All dependencies are read
   lazily because this module is staged before the app's book components. */
(function(root){
 'use strict';
 const forbidden=new Set(['__proto__','constructor','prototype']),types=new Set(['itinerary_patch','journal_entry','pre_trip_summary','post_trip_summary']);
 const pending=new Map(),declined=new Set();let context=null;
 const fail=(code,message)=>{throw Object.assign(new Error(message),{code})};
 const clone=value=>JSON.parse(JSON.stringify(value));
 function freeze(value){if(value&&typeof value==='object'){for(const item of Object.values(value))freeze(item);Object.freeze(value)}return value}
 function canonical(value){if(value===null||typeof value!=='object')return JSON.stringify(value);if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}'}
 async function hash(value){const bytes=new TextEncoder().encode(canonical(value)),digest=await crypto.subtle.digest('SHA-256',bytes);return [...new Uint8Array(digest)].map(n=>n.toString(16).padStart(2,'0')).join('')}
 function json(value,{limit=65536}={}){
  let nodes=0;
  function visit(v,depth){
   if(++nodes>10000||depth>20)fail('INVALID_DATA','草稿结构过大，请分段整理。');
   if(v===null||typeof v==='string'||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v))return v;
   if(typeof v!=='object')fail('INVALID_DATA','草稿必须是完整的 JSON 数据。');
   const proto=Object.getPrototypeOf(v);if(!Array.isArray(v)&&proto!==null&&Object.getPrototypeOf(proto)!==null)fail('INVALID_DATA','草稿包含不支持的对象。');
   if(Array.isArray(v)&&v.length>128||Reflect.ownKeys(v).some(key=>typeof key!=='string'))fail('INVALID_DATA','草稿列表过长或含有非 JSON 字段。');
   const descriptors=Object.getOwnPropertyDescriptors(v),out=Array.isArray(v)?[]:{};
   for(const [key,desc] of Object.entries(descriptors)){
    if(Array.isArray(v)&&key==='length')continue;
    if(forbidden.has(key)||!('value' in desc)||Array.isArray(v)&&(!/^(?:0|[1-9]\d*)$/.test(key)||Number(key)>=v.length))fail('INVALID_DATA','草稿包含不允许的字段。');
    out[key]=visit(desc.value,depth+1);
   }
   if(Array.isArray(v)&&out.length!==v.length||Array.isArray(v)&&Array.from({length:v.length},(_,i)=>i).some(i=>!Object.hasOwn(v,i)))fail('INVALID_DATA','草稿列表不完整。');
   return out;
  }
  const out=visit(value,0);if(JSON.stringify(out).length>limit)fail('INVALID_DATA','草稿过长，请分段生成。');return out;
 }
 function shape(value,allowed,required=allowed){
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!allowed.includes(k))||required.some(k=>!Object.hasOwn(value,k)))fail('INVALID_PAYLOAD','草稿字段不完整或包含未支持的内容。');
  return value;
 }
 function text(value,max,{empty=false}={}){if(typeof value!=='string'||value.length>max||!empty&&!value.trim()||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value))fail('INVALID_PAYLOAD','草稿文字为空、过长或格式有误。');return value.trim()}
 function id(value,max=160){if(typeof value!=='string'||value.length>max||!/^[-\w]+$/.test(value)||forbidden.has(value)||value==='deleted')fail('INVALID_ID','草稿中的编号无效。');return value}
 function array(value,min,max){if(!Array.isArray(value)||value.length<min||value.length>max)fail('INVALID_PAYLOAD','草稿条目数量不合适，请分段整理。');return value}
 function unique(values,label){if(new Set(values).size!==values.length)fail('DUPLICATE_ID',label+'有重复编号。');return values}
 function date(value){const out=text(value,10,{empty:true});if(out&&!itinerary().dateFor(out,0))fail('INVALID_PAYLOAD','日期无效，请使用 YYYY-MM-DD。');return out}
 const itinerary=()=>{if(typeof ItineraryModel==='undefined')fail('NOT_READY','行程工具还未准备好。');return ItineraryModel};
 const books=()=>{if(!root.JourneyBooks?.actionSnapshot||!root.JourneyBooks?.commitAction)fail('NOT_READY','本机手账还未准备好。');return root.JourneyBooks};
 function currentOwner(){
  if(root.RoamindAccount&&root.RoamindAccount.authenticated!==true)return '';
  if(typeof Client!=='undefined'){
   const p=Client.profile();if(p.preview||!p.signed&&!(p.demo&&p.demoSigned)||p.signed&&!p.owner)return '';
   return canonical([Client.origin||p.base||'',p.signed?p.owner:'local-demo',!!p.signed,!!p.demo,!!p.demoSigned]);
  }
  return root.RoamindAccount?.authenticated?canonical(['browser-demo',root.location?.origin||'local']):'';
 }
 function setContext(value={}){
  if(!value.session){context=null;return null}
  const owner=value.owner??currentOwner();if(!owner||owner!==currentOwner())fail('OWNER_CHANGED','当前账号已变化，请重新打开对话。');
  context={owner,session:id(value.session)};return freeze(clone(context));
 }
 function guard(scope){
  if(!scope?.owner||scope.owner!==currentOwner())fail('OWNER_CHANGED','账号已变化，这份草稿不会写入当前账号。');
  if(!context||context.owner!==scope.owner||context.session!==scope.session)fail('SESSION_CHANGED','已离开这段对话，请重新打开原对话后确认。');
 }
 function moments(){
  if(typeof store==='undefined'||!Array.isArray(store.moments))fail('NOT_READY','本机片刻还未准备好。');
  if(typeof localKey!=='undefined'){
   const raw=localStorage.getItem(localKey);
   if(raw!==null){let value;try{value=JSON.parse(raw)}catch{fail('STORAGE_INVALID','片刻资料尚未恢复。')}if(!Array.isArray(value?.moments))fail('STORAGE_INVALID','片刻资料尚未恢复。');return value.moments;}
  }
  return store.moments;
 }
 function selectedMoments(ids){const rows=moments(),out=[];for(const key of ids){const matches=rows.filter(m=>m?.id===key&&!m.deleted_at&&!m._local_deleted);if(matches.length!==1)fail('MISSING_MOMENT','授权的片刻已不存在或编号重复，请重新选择。');out.push(clone(matches[0]))}return out}
 function planValue(book){return {title:book.title,startDate:book.startDate||'',destinations:book.destinations||[],routes:book.routes||[],services:book.services||[],itinerary:itinerary().read(book)}}
 async function capture({owner=currentOwner(),session,bookId='',momentIds=[],turnId=crypto.randomUUID()}={}){
  setContext({owner,session});if(!context)fail('SESSION_CHANGED','请先打开一段对话。');
  const ids=unique(array(momentIds,0,128).map(value=>id(value)),'授权片刻'),target=bookId?books().actionSnapshot(id(bookId)):null;
  if(bookId&&!target)fail('MISSING_TARGET','所选行程或手账已不存在。');
  const rows=selectedMoments(ids),scope={version:1,id:crypto.randomUUID(),owner,session:id(session),turnId:id(turnId),createdAt:Date.now(),bookId:bookId||'',book:null,moments:[]};
  if(target){const book=target.book;scope.book={id:book.id,title:String(book.title).slice(0,80),fieldSample:book.fieldSample===true,hash:await hash(book),planHash:await hash(planValue(book)),preHash:await hash(book.aiSummaries?.pre??null),postHash:await hash(book.aiSummaries?.post??null)}}
  scope.moments=await Promise.all(rows.map(async row=>({id:row.id,hash:await hash(row)})));guard(scope);
  if(target&&books().actionSnapshot(bookId)?.version!==target.version||canonical(selectedMoments(ids))!==canonical(rows))fail('STALE_CAPTURE','资料在读取时发生了变化，请重新生成草稿。');
  return freeze(scope);
 }
 function scopeValue(value){
  const s=json(value,{limit:50000});shape(s,['version','id','owner','session','turnId','createdAt','bookId','book','moments']);
  if(s.version!==1||!Number.isSafeInteger(s.createdAt)||s.createdAt<0)fail('INVALID_SCOPE','草稿的本地来源不完整。');
  id(s.id);id(s.session);id(s.turnId);text(s.owner,1024);if(typeof s.bookId!=='string')fail('INVALID_SCOPE','草稿目标编号无效。');if(s.bookId)id(s.bookId);
  if(s.book){shape(s.book,['id','title','fieldSample','hash','planHash','preHash','postHash']);if(s.book.id!==s.bookId||typeof s.book.fieldSample!=='boolean')fail('INVALID_SCOPE','草稿目标与本地来源不一致。');text(s.book.title,80);for(const k of ['hash','planHash','preHash','postHash'])if(!/^[a-f0-9]{64}$/.test(s.book[k]))fail('INVALID_SCOPE','草稿缺少源资料指纹。')}
  else if(s.bookId)fail('INVALID_SCOPE','草稿缺少目标资料。');
  unique(array(s.moments,0,128).map(m=>{shape(m,['id','hash']);if(!/^[a-f0-9]{64}$/.test(m.hash))fail('INVALID_SCOPE','片刻指纹无效。');return id(m.id)}),'授权片刻');return s;
 }
 function boundTarget(value,scope){const target=id(value);if(!scope.bookId||target!==scope.bookId)fail('UNAUTHORIZED_TARGET','草稿只能操作本次明确选择的行程或手账。');if(scope.book?.fieldSample)fail('SAMPLE_TARGET','排版样书不能作为 AI 修改或删除的目标。');return target}
 function planPayload(value,live){
  shape(value,['title','startDate','destinations','itinerary']);const destinations=unique(array(value.destinations,0,32).map(v=>text(v,120)),'目的地');
  shape(value.itinerary,['days','entries']);const days=array(value.itinerary.days,1,128).map(d=>{shape(d,['id','title'],['id']);return {id:id(d.id),title:text(d.title??'',200,{empty:true})}});
  const previous=new Map((live?itinerary().read(live).entries:[]).map(e=>[e.id,e]));
  const entries=array(value.itinerary.entries,0,128).map(e=>{
   shape(e,['id','dayId','kind','refId','title','time','place','note','leg','node_type','exact_time','fuzzy_slot','status','postponed_from_day','updated_at','trip_id','day_index','location_name','address'],['id','dayId','kind','title']);
   if(e.kind==='service'&&e.leg!==undefined&&e.leg!=='')fail('INVALID_PAYLOAD','服务安排不能冒充出发或返程路线。');
   const key=id(e.id),old=previous.get(key),dayId=e.dayId===''?'':id(e.dayId);
   const nodeType=e.node_type??old?.node_type??(old?.time?'hard_anchor':'flex_pool');
   if(!['hard_anchor','flex_pool'].includes(nodeType))fail('INVALID_PAYLOAD','请选择固定预约或随缘安排。');
   const proposedTime=text(e.time??'',5,{empty:true});
   const exact=nodeType==='hard_anchor'?(e.exact_time??(proposedTime||old?.exact_time||old?.time||'')):null;
   if(nodeType==='flex_pool'&&e.exact_time!=null&&e.exact_time!=='')fail('INVALID_PAYLOAD','随缘安排不应设置固定预约时间。');
   if(nodeType==='hard_anchor'&&proposedTime&&e.exact_time&&proposedTime!==e.exact_time)fail('INVALID_PAYLOAD','固定预约的两个时间不一致，请重新核对。');
   if(nodeType==='hard_anchor'&&(typeof exact!=='string'||! /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(exact)))fail('INVALID_PAYLOAD','固定预约需要有效时间，请先核对。');
   const status=e.status??old?.status??'pending',fuzzy=e.fuzzy_slot??old?.fuzzy_slot??'anytime',postponed=e.postponed_from_day??old?.postponed_from_day??null;
   if(!old&&status!=='pending')fail('INVALID_PAYLOAD','新安排应先保留为待出发，不能推测已经完成。');
   if(!['pending','done','skipped'].includes(status)||!['morning','afternoon','evening','anytime'].includes(fuzzy)||postponed!==null&&(!Number.isSafeInteger(postponed)||postponed<1||postponed>3660))fail('INVALID_PAYLOAD','行程状态或时段不完整，请重新核对。');
   if(e.updated_at!==undefined&&(!Number.isSafeInteger(e.updated_at)||e.updated_at<0)||e.day_index!==undefined&&(!Number.isSafeInteger(e.day_index)||e.day_index<0||e.day_index>3660)||e.trip_id!==undefined&&typeof e.trip_id!=='string')fail('INVALID_PAYLOAD','行程节点资料格式有误。');
   if(e.trip_id&&(!live||e.trip_id!==live.id))fail('INVALID_PAYLOAD','节点不能指向另一趟行程。');
   const place=text(e.place??e.location_name??'',1000,{empty:true});
   return {id:key,dayId,kind:e.kind,refId:e.refId===undefined||e.refId===''?'':id(e.refId),title:text(e.title,1000),time:nodeType==='hard_anchor'?exact:'',place,note:text(e.note??'',2000,{empty:true}),leg:e.leg??'',node_type:nodeType,exact_time:exact,fuzzy_slot:nodeType==='hard_anchor'?'anytime':fuzzy,status,postponed_from_day:postponed,updated_at:old?.updated_at||0,day_index:dayId?days.findIndex(d=>d.id===dayId)+1:0,location_name:place,address:text(e.address??old?.address??'',1000,{empty:true})};
  });
  unique(days.map(d=>d.id),'行程日');unique(entries.map(e=>e.id),'行程项目');
  const title=text(value.title,60),startDate=date(value.startDate),schedule=itinerary().validate({days,entries},{routes:live?.routes||[],services:live?.services||[]});
  return {title,startDate,destinations,itinerary:schedule};
 }
 function entryPayload(value,scope){
  shape(value,['title','text','place','date','moment_ids']);const ids=unique(array(value.moment_ids,0,32).map(v=>id(v)),'手账片刻'),allowed=new Set(scope.moments.map(m=>m.id));
  if(ids.some(key=>!allowed.has(key)))fail('UNAUTHORIZED_MOMENT','手账引用了本次没有明确授权的片刻。');
  return {title:text(value.title,80),text:text(value.text,8192,{empty:true}),place:text(value.place,1000,{empty:true}),date:date(value.date),moment_ids:ids};
 }
 function normalize(action,scope,live){
  const a=json(action);shape(a,['draft_id','draft_type','summary_title','diff_preview','payload'],['draft_id','draft_type','payload']);id(a.draft_id,80);if(!types.has(a.draft_type))fail('INVALID_TYPE','这类草稿暂不支持写入。');
  if(a.summary_title!==undefined)text(a.summary_title,80);if(a.diff_preview!==undefined)array(a.diff_preview,0,8).forEach(v=>text(v,200));
  const p=a.payload;let payload;
  if(a.draft_type==='itinerary_patch'){
   shape(p,['operation','target_id','plan'],['operation']);if(!['create','update','delete'].includes(p.operation))fail('INVALID_OPERATION','行程操作不受支持。');
   if(p.operation==='create'){if(Object.hasOwn(p,'target_id'))fail('INVALID_PAYLOAD','新建行程不能带有覆盖目标。');payload={operation:p.operation,plan:planPayload(p.plan,null)}}
   else{const target_id=boundTarget(p.target_id,scope);if(p.operation==='delete'){if(Object.hasOwn(p,'plan'))fail('INVALID_PAYLOAD','删除草稿不能夹带替换内容。');payload={operation:p.operation,target_id}}else payload={operation:p.operation,target_id,plan:planPayload(p.plan,live)}}
  }else if(a.draft_type==='journal_entry'){
   shape(p,['operation','journal_id','page_id','entry','entries'],['operation']);if(!['create','append','replace_page'].includes(p.operation)||Object.hasOwn(p,'entry')===Object.hasOwn(p,'entries'))fail('INVALID_PAYLOAD','手账操作或内容列表不完整。');
   const entries=(Object.hasOwn(p,'entry')?[p.entry]:array(p.entries,1,4)).map(v=>entryPayload(v,scope));payload={operation:p.operation,entries};
   if(p.operation==='create'){if(Object.hasOwn(p,'journal_id')||Object.hasOwn(p,'page_id'))fail('INVALID_PAYLOAD','新建手账不能带有覆盖目标。')}
   else{payload.journal_id=boundTarget(p.journal_id,scope);if(p.operation==='append'){if(Object.hasOwn(p,'page_id'))fail('INVALID_PAYLOAD','追加书页不能指定覆盖页。')}else{if(entries.length!==1)fail('INVALID_PAYLOAD','每次只能确认替换一张书页。');payload.page_id=id(p.page_id);if(live?.pages?.filter(page=>page.id===payload.page_id).length!==1)fail('MISSING_PAGE','要替换的书页已不存在或编号重复。')}}
  }else{
   shape(p,['target_id','summary']);const target_id=boundTarget(p.target_id,scope),pre=a.draft_type==='pre_trip_summary';shape(p.summary,['title','items',pre?'tips':'quote']);
   const summary={title:text(p.summary.title,80),items:array(p.summary.items,1,128).map(v=>text(v,1000))};
   if(pre)summary.tips=array(p.summary.tips,1,3).map(v=>text(v,1000));else summary.quote=text(p.summary.quote,200);payload={target_id,summary};
  }
  return {draft_id:a.draft_id,draft_type:a.draft_type,payload};
 }
 async function liveSources(scope,kind,payload){
  guard(scope);const target=scope.bookId?books().actionSnapshot(scope.bookId):null;
  if(scope.bookId&&!target)fail('MISSING_TARGET','所选行程或手账已不存在，请重新选择。');
  if(target){
   const planOnly=kind==='itinerary_patch'&&payload?.operation==='update'||kind==='pre_trip_summary';
   if(await hash(planOnly?planValue(target.book):target.book)!==(planOnly?scope.book.planHash:scope.book.hash))fail('STALE_TARGET','源行程或手账已更新，请重新生成后核对。');
   if(kind==='pre_trip_summary'||kind==='post_trip_summary'){const side=kind==='pre_trip_summary'?'pre':'post';if(await hash(target.book.aiSummaries?.[side]??null)!==scope.book[side+'Hash'])fail('STALE_TARGET','这份摘要刚有修改，请重新核对。')}
  }
  const rows=selectedMoments(scope.moments.map(m=>m.id));for(let i=0;i<rows.length;i++)if(await hash(rows[i])!==scope.moments[i].hash)fail('STALE_MOMENT','授权片刻已变化，请重新生成草稿。');guard(scope);return {target,rows};
 }
 const short=value=>String(value||'').replace(/\s+/g,' ').slice(0,100);
 function planDiff(before,after){
  const changes=(oldRows,newRows)=>{const old=new Map(oldRows.map(v=>[v.id,v])),next=new Map(newRows.map(v=>[v.id,v]));return {added:newRows.filter(v=>!old.has(v.id)),removed:oldRows.filter(v=>!next.has(v.id)),modified:newRows.filter(v=>old.has(v.id)&&canonical(old.get(v.id))!==canonical(v)),old}};
  const days=changes(before.days,after.days),entries=changes(before.entries,after.entries),brief=value=>short(value).slice(0,42),details=[];
  // Deletions lead: a benign model label must never conceal removed content.
  for(const day of days.removed)details.push('删除行程日「'+brief(day.title||day.id)+'」');
  for(const entry of entries.removed)details.push('删除安排「'+brief(entry.title)+'」');
  for(const entry of entries.modified){const old=entries.old.get(entry.id),fields=[];if(old.dayId!==entry.dayId)fields.push('所属行程日');if(old.time!==entry.time)fields.push('时间 '+(old.time||'未定')+'→'+(entry.time||'未定'));if(old.title!==entry.title)fields.push('标题→'+brief(entry.title));if(old.place!==entry.place)fields.push('地点');if(old.note!==entry.note)fields.push('备注');if(old.kind!==entry.kind||old.refId!==entry.refId||old.leg!==entry.leg)fields.push('关联或类型');details.push('修改「'+brief(old.title)+'」：'+fields.join('、'))}
  for(const day of days.modified)details.push('修改行程日「'+brief(days.old.get(day.id).title||day.id)+'」→「'+brief(day.title||day.id)+'」');
  for(const entry of entries.added)details.push('新增安排「'+brief(entry.title)+'」');
  for(const day of days.added)details.push('新增行程日「'+brief(day.title||day.id)+'」');
  return ['行程日：新增 '+days.added.length+'、修改 '+days.modified.length+'、删除 '+days.removed.length+'；安排：新增 '+entries.added.length+'、修改 '+entries.modified.length+'、删除 '+entries.removed.length+'。',...details.slice(0,4)];
 }
 function preview(action,book){
  const p=action.payload,type=action.draft_type;let title,lines=[];
  if(type==='itinerary_patch'){
   if(p.operation==='delete'){title='删除整本行程 · '+book.title;lines=['将删除整本《'+short(book.title)+'》。','同时移除 '+itinerary().read(book).days.length+' 天行程安排和 '+book.pages.length+' 页关联手账。','原始照片、视频、录音和文字片刻保留；已有服务订单不会被取消。']}
   else{title=(p.operation==='create'?'创建行程 · ':'修改行程 · ')+p.plan.title;lines=[(p.operation==='create'?'新建':'更新')+'《'+short(p.plan.title)+'》，共 '+p.plan.itinerary.days.length+' 天、'+p.plan.itinerary.entries.length+' 项安排。','日期：'+(p.plan.startDate||'待定')+'；目的地：'+(p.plan.destinations.join('、')||'待定')];if(p.operation==='update')lines.push(...planDiff(itinerary().read(book),p.plan.itinerary),'保留原有 '+book.pages.length+' 页手账、'+(book.routes||[]).length+' 条路线和 '+(book.services||[]).length+' 项真实关联服务。')}
  }else if(type==='journal_entry'){
   title=(p.operation==='create'?'新建 '+p.entries.length+' 页手账':p.operation==='append'?'追加 '+p.entries.length+' 页手账':'替换一张书页');
   lines.push(p.operation==='create'?'新建《'+short(p.entries[0].title)+'》。':p.operation==='append'?'向《'+short(book.title)+'》追加书页，已有 '+book.pages.length+' 页保留。':'替换《'+short(book.title)+'》的第 '+(book.pages.findIndex(v=>v.id===p.page_id)+1)+' 页，包括此页原排版、文字、贴纸和批注；其他页保留。');
   p.entries.forEach((e,i)=>lines.push('第 '+(i+1)+' 页：'+short(e.title)+(e.text?' · '+short(e.text):'')));
   lines.push('引用 '+new Set(p.entries.flatMap(e=>e.moment_ids)).size+' 条明确授权片刻，原片刻全文与文件保持不变。');
  }else{const side=type==='pre_trip_summary'?'行前':'行后';title='保存'+side+'摘要 · '+p.summary.title;lines=['为《'+short(book.title)+'》保存独立'+side+'摘要，共 '+p.summary.items.length+' 项。','现有行程、手账正文与另一类摘要保持不变。',...(p.summary.tips?['准备提示：'+p.summary.tips.map(short).join('；')]:['回忆短句：'+p.summary.quote])]}
  return {summary_title:title.slice(0,80),diff_preview:lines.map(line=>line.slice(0,200))};
 }
 async function prepare(action,captured){
  const scope=scopeValue(captured);guard(scope);const target=scope.bookId?books().actionSnapshot(scope.bookId):null;
  const normalized=normalize(action,scope,target?.book),live=await liveSources(scope,normalized.draft_type,normalized.payload),payloadHash=await hash({type:normalized.draft_type,payload:normalized.payload});
  const receiptId=await hash([scope.owner,scope.session,scope.turnId,normalized.draft_id]),core={version:1,id:receiptId,...normalized,...preview(normalized,live.target?.book),payloadHash,scope};
  guard(scope);return freeze({...core,integrity:await hash(core)});
 }
 async function recordValue(input){
  const r=json(input,{limit:120000});shape(r,['version','id','draft_id','draft_type','payload','summary_title','diff_preview','payloadHash','scope','integrity','declined'],['version','id','draft_id','draft_type','payload','summary_title','diff_preview','payloadHash','scope','integrity']);
  const {integrity,declined:wasDeclined,...core}=r;if(wasDeclined!==undefined&&typeof wasDeclined!=='boolean'||r.version!==1||!/^[a-f0-9]{64}$/.test(r.id||'')||integrity!==await hash(core))fail('TAMPERED_RECORD','草稿内容或来源已变化，请重新生成。');
  r.scope=scopeValue(r.scope);guard(r.scope);
  if(r.id!==await hash([r.scope.owner,r.scope.session,r.scope.turnId,r.draft_id])||r.payloadHash!==await hash({type:r.draft_type,payload:r.payload}))fail('TAMPERED_RECORD','草稿绑定不完整，未写入。');
  guard(r.scope);return {...r,declined:wasDeclined===true};
 }
 function receiptMatches(receipt,r){const target=r.payload.operation==='create'?'local-youyou-'+r.id.slice(0,48):r.scope.bookId;if(receipt&&(receipt.payloadHash!==r.payloadHash||receipt.owner!==r.scope.owner||receipt.session!==r.scope.session||receipt.draftId!==r.draft_id||receipt.turnId!==r.scope.turnId||receipt.targetId!==target||receipt.type!==r.draft_type||receipt.operation!==(r.payload.operation||'save')))fail('RECEIPT_CONFLICT','这个草稿编号已用于不同内容，请重新生成。');return receipt}
 function pageFor(entry,rows,index,receiptId){
  const selected=entry.moment_ids.map(key=>rows.find(row=>row.id===key));
  const visual=m=>(m.attachments||[]).find(a=>['photo','image','video','live'].includes(a.kind))||(['photo','image','video','live'].includes(m.type)?{kind:m.type,file:m.file}:null),sound=m=>m.type==='audio'||m.soundClip||(m.attachments||[]).some(a=>a.kind==='audio');
  const source=selected.find(m=>visual(m))||selected[0],audio=selected.find(sound),media=source&&visual(source),time=source&&root.MomentJournal?.timestamp?.(source);
  return {id:'youyou-'+receiptId.slice(0,40)+'-'+index,title:entry.title,text:entry.text,place:entry.place,date:entry.date,createdAt:time??Date.now(),authorName:[...new Set(selected.map(m=>m.authorName||m.author_name||'').filter(Boolean))].join('、'),sourceIds:entry.moment_ids.slice(),momentId:source?.id||'',sourceMoment:source?clone(source):null,audioMomentId:audio?.id||null,audioSource:audio?clone(audio):null,visualFile:media?.file||'',layout:media?(index%2?'scene':'magazine'):'verse',compilationLayout:{version:1,audio:!!audio},stickers:[],strokes:[],notes:[],materials:[],tape:'kraft'};
 }
 function mutation(r,live){
  const p=r.payload,original=live.target?.book,create=p.operation==='create',targetId=create?'local-youyou-'+r.id.slice(0,48):r.scope.bookId;
  let book;
  if(r.draft_type==='itinerary_patch'){book=p.operation==='delete'?null:create?{id:targetId,trip:targetId,kind:'plan',...clone(p.plan),template:'lake',routes:[],services:[],summary:'',pages:[],visibility:'private'}:{...clone(original),...clone(p.plan)};
  if(book){
   const before=new Map((original?itinerary().read(original).entries:[]).map(e=>[e.id,e]));
   book.itinerary.entries=book.itinerary.entries.map(e=>{const old=before.get(e.id),next={...e,trip_id:targetId};const comparable=x=>{const out={...x};delete out.updated_at;delete out.trip_id;return canonical(out)};next.updated_at=old&&comparable(old)===comparable(e)?old.updated_at||0:Math.max(Date.now(),(old?.updated_at||0)+1);return next});
  }}
  else if(r.draft_type==='journal_entry'){
   const pages=p.entries.map((e,i)=>pageFor(e,live.rows,i,r.id));
   if(create)book={id:targetId,trip:targetId,kind:'journal',title:p.entries[0].title,startDate:p.entries.find(e=>e.date)?.date||'',destinations:[...new Set(p.entries.map(e=>e.place).filter(Boolean))],template:'lake',routes:[],services:[],summary:'',folioReady:true,pages,visibility:'private'};
   else if(p.operation==='append')book={...clone(original),folioReady:true,pages:[...clone(original.pages),...pages]};
   else book={...clone(original),folioReady:true,pages:original.pages.map(page=>page.id===p.page_id?{...pages[0],id:page.id}:clone(page))};
  }else{const side=r.draft_type==='pre_trip_summary'?'pre':'post';book={...clone(original),aiSummaries:{...clone(original.aiSummaries||{}),[side]:clone(p.summary)}}}
  return {targetId,expectedVersion:create?null:live.target.version,book};
 }
 async function accept(input){
  const r=await recordValue(input),old=receiptMatches(books().actionReceipt(r.id),r);if(old)return freeze({status:'applied',alreadyApplied:true,receipt:old});
  if(r.declined||declined.has(r.id))fail('DECLINED','这份草稿已暂不采纳，没有写入。');
  if(pending.has(r.id)){const running=pending.get(r.id);if(running.payloadHash!==r.payloadHash)fail('RECEIPT_CONFLICT','这个草稿编号正用于不同内容，请重新生成。');return running.work}
  const work=(async()=>{
   const initial=await liveSources(r.scope,r.draft_type,r.payload),checked=normalize({draft_id:r.draft_id,draft_type:r.draft_type,payload:r.payload},r.scope,initial.target?.book);
   if(canonical(checked.payload)!==canonical(r.payload))fail('TAMPERED_RECORD','草稿内容已变化，请重新生成。');
   guard(r.scope);if(r.declined||declined.has(r.id))fail('DECLINED','这份草稿已取消，没有写入。');
   if(canonical(selectedMoments(r.scope.moments.map(m=>m.id)))!==canonical(initial.rows))fail('STALE_MOMENT','片刻刚有修改，请重新核对。');
   const change=mutation(r,initial),receipt={version:1,id:r.id,status:'applied',owner:r.scope.owner,session:r.scope.session,turnId:r.scope.turnId,draftId:r.draft_id,payloadHash:r.payloadHash,type:r.draft_type,operation:r.payload.operation||'save',targetId:change.targetId,appliedAt:Date.now()};
   const result=books().commitAction({...change,receipt});return freeze({status:'applied',alreadyApplied:result.alreadyApplied,receipt:result.receipt});
  })();pending.set(r.id,{payloadHash:r.payloadHash,work});try{return await work}finally{if(pending.get(r.id)?.work===work)pending.delete(r.id)}
 }
 async function decline(input){const r=await recordValue(input),old=receiptMatches(books().actionReceipt(r.id),r);if(old)return freeze({status:'applied',receipt:old});declined.add(r.id);return freeze({...clone(input),declined:true})}
 async function status(input){
  try{const r=await recordValue(input),receipt=receiptMatches(books().actionReceipt(r.id),r);if(receipt)return freeze({status:'applied',receipt});if(r.declined||declined.has(r.id))return {status:'declined'};await liveSources(r.scope,r.draft_type,r.payload);return {status:pending.has(r.id)?'applying':'pending'}}
  catch(error){return {status:'unavailable',code:error.code||'INVALID_DATA',message:error.message}}
 }
 root.YouyouDrafts={currentOwner,setContext,capture,prepare,accept,decline,status};
})(typeof window==='undefined'?globalThis:window);
