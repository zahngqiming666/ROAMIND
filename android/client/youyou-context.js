/* Owner-scoped local memory. Only bounded, explicitly selected projections go
   to the model. Credentials, media bytes and whole source records never enter
   this module's persistent history or request context. */
(function(root){
 'use strict';
 const LIMITS=Object.freeze({tags:128,conversations:20,messages:40,messageText:4000,conversation:184320,storage:786432,record:120000,context:24000,requestMessages:16,requestMessage:1000,requestHistory:6000,moments:8});
 const prefix='roamind.youyou.local.v1.',badKeys=new Set(['__proto__','constructor','prototype']),queues=new Map();
 const ids=/^[A-Za-z0-9_-]{1,160}$/,hashes=/^[a-f0-9]{64}$/;
 const fail=(code,message)=>{throw Object.assign(new Error(message),{code})};
 const own=(value,key)=>Object.prototype.hasOwnProperty.call(value,key);
 const copy=value=>JSON.parse(JSON.stringify(value));
 function read(object,key){if(!object||typeof object!=='object')return undefined;const d=Object.getOwnPropertyDescriptor(object,key);if(!d)return undefined;if(!own(d,'value'))fail('INVALID_DATA','资料含有无法保存的动态字段。');return d.value;}
 function validId(value){return typeof value==='string'&&ids.test(value)&&!badKeys.has(value)&&value!=='deleted';}
 function id(value){if(!validId(value))fail('INVALID_ID','资料编号无效，请重新选择。');return value;}
 function exact(value,allowed,required=allowed){return value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(k=>allowed.includes(k))&&required.every(k=>own(value,k));}
 function clipped(value,limit){let text=typeof value==='string'?value.trim():'';text=text.slice(0,limit);if(/[\uD800-\uDBFF]$/.test(text))text=text.slice(0,-1);return text;}
 function safeText(value,limit){
  const text=typeof value==='string'?value:'';
  return clipped(text.replace(/data:[^\s"'<>]*,[^\s"'<>]+/gi,'[图片或媒体已省略]').replace(/\bsk-[A-Za-z0-9_-]{12,}\b/g,'[密钥已隐藏]').replace(/(?:api[_ -]?key|authorization|access[_ -]?token|refresh[_ -]?token|password)\s*["']?\s*[:=]\s*["']?[^\s"',;}]+/gi,'[敏感配置已隐藏]').replace(/\bBearer\s+[A-Za-z0-9._~+\/-]{8,}/gi,'[凭据已隐藏]').replace(/[A-Za-z0-9+/_-]{256,}={0,2}/g,'[编码内容已省略]').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,''),limit);
 }
 function sensitiveString(value){return typeof value==='string'&&safeText(value,value.length)!==value.trim();}
 function json(value,limit=LIMITS.record){
  let nodes=0;const seen=new Set();
  function visit(v,depth){
   if(++nodes>10000||depth>20)fail('INVALID_DATA','资料结构过大，请分段保存。');
   if(v===null||typeof v==='boolean'||typeof v==='string'||typeof v==='number'&&Number.isFinite(v))return v;
   if(typeof v!=='object'||seen.has(v))fail('INVALID_DATA','资料必须是完整的 JSON。');
   const proto=Object.getPrototypeOf(v);if(!Array.isArray(v)&&proto!==null&&Object.getPrototypeOf(proto)!==null)fail('INVALID_DATA','资料对象格式不受支持。');
   const descriptors=Object.getOwnPropertyDescriptors(v),keys=Reflect.ownKeys(descriptors),array=Array.isArray(v);if(keys.some(k=>typeof k!=='string')||array&&v.length>128)fail('INVALID_DATA','资料列表过大。');
   seen.add(v);const out=array?[]:{};
   for(const key of keys){if(array&&key==='length')continue;const d=descriptors[key];if(badKeys.has(key)||!own(d,'value')||array&&!/^(?:0|[1-9]\d*)$/.test(key))fail('INVALID_DATA','资料包含不允许的字段。');out[key]=visit(d.value,depth+1);}
   seen.delete(v);if(array&&(out.length!==v.length||Array.from({length:v.length},(_,i)=>i).some(i=>!own(v,i))))fail('INVALID_DATA','资料列表不完整。');return out;
  }
  const result=visit(value,0);if(JSON.stringify(result).length>limit)fail('DATA_LIMIT','资料超过本机保存预算。');return result;
 }
 function currentOwner(){
  if(typeof root.YouyouDrafts?.currentOwner==='function')return root.YouyouDrafts.currentOwner();
  if(root.RoamindAccount&&root.RoamindAccount.authenticated!==true)return '';
  if(typeof Client!=='undefined'){const p=Client.profile();if(p.preview||!p.signed&&!(p.demo&&p.demoSigned)||p.signed&&!p.owner)return '';return JSON.stringify([Client.origin||p.base||'',p.signed?p.owner:'local-demo',!!p.signed,!!p.demo,!!p.demoSigned]);}
  return root.RoamindAccount?.authenticated?JSON.stringify(['browser-demo',root.location?.origin||'local']):'';
 }
 function guard(owner=currentOwner()){
  if(typeof owner!=='string'||!owner||owner.length>1024||owner!==currentOwner())fail('OWNER_CHANGED','账号已变化，请回到当前账号后重试。');return owner;
 }
 const storageKey=(owner,kind)=>prefix+kind+'.'+encodeURIComponent(owner);
 function storageRead(owner,kind){guard(owner);try{return localStorage.getItem(storageKey(owner,kind));}catch{fail('STORAGE_READ_FAILED','暂时无法读取本机记录，请稍后重试。');}}
 function storageWrite(owner,kind,value){guard(owner);try{if(value===null)localStorage.removeItem(storageKey(owner,kind));else localStorage.setItem(storageKey(owner,kind),value);}catch{fail('STORAGE_FAILED','本机记录未能保存，原记录保持不变，请稍后重试。');}}
 function changed(owner,kind){root.dispatchEvent?.(new CustomEvent('roamind:youyou-context-changed',{detail:{owner,kind}}));}
 function tag(value){if(typeof value!=='string')fail('INVALID_TAG','推荐分类无效。');const result=value.trim().normalize('NFKC').toLowerCase();if(!result||result.length>32||sensitiveString(result)||/[\u0000-\u001f\u007f]/.test(result))fail('INVALID_TAG','推荐分类为空或过长。');return result;}
 function getTags({owner=currentOwner()}={}){
  const raw=storageRead(owner,'dismissed');if(raw===null)return [];
  try{if(raw.length>10000)throw Error();const data=JSON.parse(raw);if(data?.version!==1||data.owner!==owner||!Array.isArray(data.tags)||data.tags.length>LIMITS.tags)throw Error();const tags=data.tags.map(tag);if(new Set(tags).size!==tags.length)throw Error();return tags;}catch{fail('DISMISSED_INVALID','屏蔽记录格式有误，请在设置中清空后重试。');}
 }
 function dismiss(value,{owner=currentOwner()}={}){const tags=getTags({owner}),next=tag(value);if(tags.includes(next))return tags;if(tags.length>=LIMITS.tags)fail('DISMISSED_LIMIT','屏蔽分类已达到上限，可在设置中清空后重新选择。');tags.push(next);storageWrite(owner,'dismissed',JSON.stringify({version:1,owner,tags}));changed(owner,'dismissed');return tags;}
 function clearDismissed({owner=currentOwner()}={}){storageWrite(owner,'dismissed',null);changed(owner,'dismissed');return [];}
 function filterSlots(slots,{owner=currentOwner(),request_text=''}={}){const tags=getTags({owner});if(typeof root.YouyouProtocol?.filterSlots!=='function')return [];return root.YouyouProtocol.filterSlots(slots,{dismissed_tags:tags,request_text:typeof request_text==='string'?request_text:''});}

 function momentRows(){
  if(typeof localKey!=='undefined'){
   let raw;try{raw=localStorage.getItem(localKey);}catch{fail('SOURCE_READ_FAILED','暂时无法读取已选择的片刻。');}
   if(raw!==null){try{const data=JSON.parse(raw);if(!Array.isArray(data?.moments))throw Error();return data.moments;}catch{fail('SOURCE_INVALID','本机片刻尚未恢复，暂不能用于本次请求。');}}
  }
  if(typeof store==='undefined'||!Array.isArray(store.moments))fail('SOURCE_NOT_READY','本机片刻还未准备好。');return store.moments;
 }
 function localMoment(row){
  if(!row||!validId(row.id)||row.deleted_at||row._local_deleted)return false;
  const profile=typeof Client!=='undefined'?Client.profile():{},authors=[row.author_id,row.owner_id,row.customer_id,row.author?.id].filter(v=>v!==undefined&&v!==null&&v!=='');
  if(authors.some(v=>String(v)!==String(profile.owner||'')))return false;
  if(row.sharedJourneyId||row.shared_journey_id||row.shared===true||row.cached===true||row.source==='shared'||row.origin==='shared')return false;
  if((row.journey_id||row.media_ids)&&!authors.length)return false;
  if(!authors.length&&[row.authorName,row.author_name].some(name=>name&&!['我','本人',profile.name].includes(name)))return false;
  return true;
 }
 function snapshot(bookId){if(!bookId)return null;if(typeof root.JourneyBooks?.actionSnapshot!=='function')fail('SOURCE_NOT_READY','本机行程还未准备好。');const value=root.JourneyBooks.actionSnapshot(id(bookId));if(!value)fail('MISSING_BOOK','所选行程或手账已不存在，请重新选择。');return value.book;}
 function belongs(row,book){return row.bookId===book.id||!row.bookId&&(row.trip===book.id||!!book.trip&&row.trip===book.trip);}
 function permitted(memoryAllowed,explicitSelection){return memoryAllowed===true||explicitSelection===true;}
 function selection({owner=currentOwner(),bookId='',includeMoments=false,memoryAllowed=false,explicitSelection=false}={}){
  guard(owner);if(!bookId||!permitted(memoryAllowed,explicitSelection))return {owner,bookId:'',momentIds:[],includeMoments:false,totalMoments:0,truncated:false};
  const book=snapshot(bookId);let rows=[];
  if(includeMoments===true){rows=momentRows().filter(m=>localMoment(m)&&belongs(m,book));if(new Set(rows.map(m=>m.id)).size!==rows.length)fail('DUPLICATE_MOMENT','片刻编号重复，请先核对本机资料。');rows.sort((a,b)=>(Number(b.capturedAt||b.createdAt)||0)-(Number(a.capturedAt||a.createdAt)||0));}
  const momentIds=rows.slice(0,LIMITS.moments).map(m=>m.id);guard(owner);return {owner,bookId:book.id,momentIds,includeMoments:includeMoments===true,totalMoments:rows.length,truncated:rows.length>momentIds.length};
 }
 function projection(){const state={complete:true};return {state,text(value,max){const next=safeText(value,max);if(typeof value!=='string'||next!==value.trim())state.complete=false;return next;},limit(rows,max){if(!Array.isArray(rows)){state.complete=false;return [];}if(rows.length>max)state.complete=false;return rows.slice(0,max);},missing(){state.complete=false;}};}
 function isoDate(value){if(typeof value!=='string'||!/^\d{4}-\d\d-\d\d$/.test(value))return '';const date=new Date(value+'T12:00:00Z');return Number.isFinite(+date)&&date.toISOString().slice(0,10)===value?value:'';}
 function sourceDate(row,p){
  for(const value of [row.local_date,row.date]){const day=isoDate(value);if(day)return day;}
  for(const value of [row.capturedAt,row.captureStartedAt,row.occurred_at,row.createdAt,row.created_at]){
   if(value===undefined||value===null||value==='')continue;
   const stamp=typeof value==='number'?value:typeof value==='string'&&/^\d{4}-\d\d-\d\dT/.test(value)?Date.parse(value):NaN;
   if(!Number.isFinite(stamp)||!Number.isFinite(+new Date(stamp)))continue;
   try{const options={year:'numeric',month:'2-digit',day:'2-digit'};if(row.timezone)options.timeZone=row.timezone;const parts=new Intl.DateTimeFormat('en',options).formatToParts(new Date(stamp)),day=['year','month','day'].map(key=>parts.find(part=>part.type===key)?.value).join('-');if(isoDate(day))return day;}catch{p.missing();return '';}
  }
  if(row.local_date||row.date)p.missing();return '';
 }
 function planContext(book){
  if(book.kind!=='plan'&&!book.itinerary)return null;
  if(typeof ItineraryModel==='undefined')fail('SOURCE_NOT_READY','行程安排工具还未准备好。');const schedule=typeof root.ItineraryState?.read==='function'?root.ItineraryState.read(book):ItineraryModel.read(book),p=projection();
  const days=p.limit(schedule.days,16).filter(row=>{if(!validId(row.id)){p.missing();return false;}return true;}).map(row=>({id:row.id,title:p.text(row.title??'',80)})),dayIds=new Set(days.map(d=>d.id));
  const entries=p.limit(schedule.entries,32).filter(row=>{if(!validId(row.id)||row.dayId&&!dayIds.has(row.dayId)||row.refId&&!validId(row.refId)){p.missing();return false;}return true;}).map(row=>({id:row.id,dayId:row.dayId||'',kind:row.kind,refId:row.refId||'',title:p.text(row.title,120),time:p.text(row.time||'',5),place:p.text(row.place||'',100),note:p.text(row.note||'',160),leg:row.leg||'',...(row.node_type?{node_type:row.node_type,exact_time:row.exact_time??null,fuzzy_slot:row.fuzzy_slot||'anytime',status:row.status||'pending',updated_at:row.updated_at||0,postponed_from_day:row.postponed_from_day??null,trip_id:book.id,day_index:schedule.days.findIndex(day=>day.id===row.dayId)+1,location_name:p.text(row.location_name||row.place||'',100),address:p.text(row.address||'',240)}:{})}));
  const startDate=isoDate(book.startDate||'');if(book.startDate&&!startDate)p.missing();const result={id:book.id,title:p.text(book.title,60),startDate,destinations:p.limit(book.destinations||[],8).map(v=>p.text(v,64)),day_count:schedule.days.length,entry_count:schedule.entries.length,itinerary:{days,entries},complete:false};
  result.complete=p.state.complete;return result;
 }
 function journalContext(book,authorized){
  if(book.kind!=='journal'&&!book.pages?.length)return null;const p=projection(),all=Array.isArray(book.pages)?book.pages:[];let sources;
  const pages=p.limit(all,8).filter(row=>{
   if(!validId(row?.id)||!localMoment(row)||row.sourceMoment&&!localMoment({...row.sourceMoment,id:row.sourceMoment.id||row.momentId})){p.missing();return false;}
   const references=[...(Array.isArray(row.sourceIds)?row.sourceIds:[]),row.momentId].filter(Boolean);
   if(references.length){sources??=momentRows();for(const key of references){const matches=sources.filter(m=>m?.id===key);if(matches.length>1||matches.length===1&&!localMoment(matches[0])){p.missing();return false;}}}
   return true;
  }).map(row=>{
   const sourceIds=Array.isArray(row.sourceIds)?row.sourceIds:row.momentId?[row.momentId]:[],references=p.limit(sourceIds,8).filter(key=>{if(!validId(key)||!authorized.has(key)){p.missing();return false;}return true;});
   return {id:row.id,title:p.text(row.title||'',80),text:p.text(row.text||'',160),place:p.text(row.place||'',100),date:sourceDate(row,p),moment_ids:[...new Set(references)]};
  });
  const result={id:book.id,title:p.text(book.title,80),page_count:all.length,pages,complete:false};result.complete=p.state.complete;return result;
 }
 function momentContext(row,bookId){const p=projection(),place=typeof row.place==='string'?row.place:row.place?.name||row.location?.name||'';const result={id:row.id,title:p.text(row.title||'',80),text:p.text(row.body??row.text??row.transcript??'',240),place:p.text(place,100),date:sourceDate(row,p),complete:false};if(bookId)result.book_id=bookId;result.complete=p.state.complete;return result;}
 function historyForRequest(messages,memoryAllowed){
  const rows=Array.isArray(messages)?messages:[],accepted=[];let length=0,incomplete=false;
  for(let i=rows.length-1;i>=0;i--){const row=rows[i];if(!row||!['user','assistant'].includes(row.role)||row.demo||row.partial||row.contextual&&!memoryAllowed||row.status&&row.status!=='complete')continue;
   const natural=row.role==='assistant'&&root.YouyouProtocol?root.YouyouProtocol.visible(row.text||''):row.text||'',value=safeText(natural,LIMITS.requestMessage);if(!value)continue;
   if(accepted.length>=LIMITS.requestMessages||length+value.length>LIMITS.requestHistory){incomplete=true;break;}
   if(value!==natural.trim()||row.truncated)incomplete=true;accepted.push({role:row.role,text:value,status:'complete',contextual:row.contextual===true});length+=value.length;
  }
  return {history:accepted.reverse(),incomplete};
 }
 function build({owner=currentOwner(),bookId='',momentIds=[],messages=[],memoryAllowed=false,explicitSelection=false}={}){
  guard(owner);const tags=getTags({owner}),context={version:2,explicit_selection:explicitSelection===true,selected_book_id:'',selected_moment_ids:[],dismissed_tags:tags,authorized_moments:[]},recent=historyForRequest(messages,memoryAllowed===true);
  if(permitted(memoryAllowed,explicitSelection)){
   if(!Array.isArray(momentIds)||momentIds.length>LIMITS.moments||momentIds.some(v=>!validId(v))||new Set(momentIds).size!==momentIds.length)fail('INVALID_SELECTION','本轮授权片刻无效，请重新选择。');
   const book=bookId?snapshot(bookId):null;context.selected_book_id=book?.id||'';context.selected_moment_ids=momentIds.slice();
   if(momentIds.length){const rows=momentRows();for(const key of momentIds){const matches=rows.filter(m=>m?.id===key);if(matches.length!==1||!localMoment(matches[0])||book&&!belongs(matches[0],book))fail('MOMENT_UNAVAILABLE','所选片刻已变化、删除或不属于本次授权，请重新选择。');context.authorized_moments.push(momentContext(matches[0],book?.id||''));}}
   if(book){const plan=planContext(book),journal=journalContext(book,new Set(momentIds));if(plan){context.active_plan=plan;if(!plan.complete)context.active_plan_incomplete=true;}if(journal)context.active_journal=journal;}
   if(context.authorized_moments.some(m=>!m.complete)||context.active_plan&&!context.active_plan.complete||context.active_journal&&!context.active_journal.complete)context.context_incomplete=true;
  }
  if(recent.incomplete)context.context_incomplete=true;
  if(JSON.stringify(context).length>LIMITS.context&&context.active_plan){delete context.active_plan;context.active_plan_incomplete=true;context.context_incomplete=true;}
  if(JSON.stringify(context).length>LIMITS.context&&context.active_journal){delete context.active_journal;context.context_incomplete=true;}
  if(JSON.stringify(context).length>LIMITS.context)fail('CONTEXT_LIMIT','本次资料摘要仍然过长，请减少授权片刻后重试。');
  guard(owner);return {conversation_context:context,history:recent.history};
 }

 function canonical(value){if(value===null||typeof value!=='object')return JSON.stringify(value);if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';}
 async function hash(value){const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical(value)));return [...new Uint8Array(digest)].map(v=>v.toString(16).padStart(2,'0')).join('');}
 function recordSensitive(value){
  if(typeof value==='string')return sensitiveString(value);if(!value||typeof value!=='object')return false;
  return Object.entries(value).some(([key,v])=>/^(?:api[_-]?key|authorization|access[_-]?token|refresh[_-]?token|password|secret|raw|raw_json|base64|images?|image_url|attachments|sourceMoment|audioSource|visualFile|file|media)$/i.test(key)||recordSensitive(v));
 }
 async function verifyRecord(record,owner,session,turnId){
  const r=json(record),keys=['version','id','draft_id','draft_type','payload','summary_title','diff_preview','payloadHash','scope','integrity','declined'];
  if(!exact(r,keys,keys.filter(k=>k!=='declined'))||r.version!==1||!hashes.test(r.id)||!hashes.test(r.payloadHash)||!hashes.test(r.integrity)||!validId(r.draft_id)||r.draft_id.length>80||!['itinerary_patch','journal_entry','pre_trip_summary','post_trip_summary'].includes(r.draft_type)||own(r,'declined')&&typeof r.declined!=='boolean')fail('DRAFT_RECORD_INVALID','草稿记录不完整，未保存为可确认卡片。');
  if(recordSensitive(r))fail('DRAFT_RECORD_SENSITIVE','草稿记录含有敏感配置或媒体数据，未写入对话历史。');
  const s=r.scope;if(!exact(s,['version','id','owner','session','turnId','createdAt','bookId','book','moments'])||s.version!==1||s.owner!==owner||s.session!==session||turnId&&s.turnId!==turnId||!validId(s.id)||!validId(s.session)||!validId(s.turnId)||!Number.isSafeInteger(s.createdAt)||s.createdAt<0||typeof s.bookId!=='string'||s.bookId&&!validId(s.bookId)||!Array.isArray(s.moments)||s.moments.length>128)fail('DRAFT_SCOPE_INVALID','草稿不属于这段对话或当前账号，未保存。');
  if(s.book){if(!exact(s.book,['id','title','fieldSample','hash','planHash','preHash','postHash'])||s.book.id!==s.bookId||typeof s.book.title!=='string'||s.book.title.length>80||typeof s.book.fieldSample!=='boolean'||['hash','planHash','preHash','postHash'].some(k=>!hashes.test(s.book[k])))fail('DRAFT_SCOPE_INVALID','草稿的行程来源不完整。');}else if(s.bookId)fail('DRAFT_SCOPE_INVALID','草稿缺少目标来源。');
  if(s.moments.some(m=>!exact(m,['id','hash'])||!validId(m.id)||!hashes.test(m.hash))||new Set(s.moments.map(m=>m.id)).size!==s.moments.length)fail('DRAFT_SCOPE_INVALID','草稿的片刻来源不完整。');
  const {integrity,declined,...core}=r;
  if(integrity!==await hash(core)||r.payloadHash!==await hash({type:r.draft_type,payload:r.payload})||r.id!==await hash([s.owner,s.session,s.turnId,r.draft_id]))fail('DRAFT_RECORD_TAMPERED','草稿记录已变化，未保存为可确认卡片。');
  guard(owner);return r;
 }
 function messageSnapshot(row){
  const role=read(row,'role');if(!['user','assistant'].includes(role))return null;
  const partial=read(row,'partial')===true,status=read(row,'status'),input=read(row,'text'),natural=role==='assistant'&&root.YouyouProtocol?root.YouyouProtocol.visible(typeof input==='string'?input:'',{partial:partial||status==='streaming'}):input;
  const text=safeText(natural,LIMITS.messageText),out={role,text,status:['complete','partial','error','cancelled','stopped','failed','streaming'].includes(status)?status:partial?'partial':'complete',partial,contextual:read(row,'contextual')===true};
  for(const key of ['id','turnId']){const value=read(row,key);if(value!==undefined){if(!validId(value))fail('INVALID_ID','对话消息编号无效。');out[key]=value;}}
  const protocol=read(row,'protocol');if(protocol==='youyou-v1')out.protocol=protocol;
  if(read(row,'demo')===true)out.demo=true;
  if(read(row,'hadImages')===true)out.hadImages=true;
  const imageCount=read(row,'imageCount');if(Number.isInteger(imageCount)&&imageCount>0&&imageCount<=4)out.imageCount=imageCount;
  const prompt=read(row,'prompt');if(typeof prompt==='string'){out.prompt=safeText(prompt,2000);if(out.prompt!==prompt.trim())out.truncated=true;}
  const error=read(row,'draftError');if(typeof error==='string')out.draftError=safeText(error,240);
  if(text!==(typeof natural==='string'?natural.trim():'')||read(row,'truncated')===true)out.truncated=true;
  const payload=read(row,'payload');if(payload&&root.YouyouProtocol){const compact={intent:read(payload,'intent'),action_draft:null,card_slots:read(payload,'card_slots')},normalized=root.YouyouProtocol.normalize(json(compact,65536));if(!normalized.invalid){out.payload=normalized.payload;out.payload.card_slots=out.payload.card_slots.filter(value=>!recordSensitive(value));}}
  const draft=read(row,'draftRecord');if(draft!==undefined&&draft!==null)out.draftRecord=json(draft);
  return out;
 }
 function conversationSnapshot(input){
  const conversationId=id(read(input,'id')),rows=read(input,'messages');if(!Array.isArray(rows))fail('HISTORY_INVALID','对话消息列表不完整。');
  const bookId=read(input,'bookId')||'';if(bookId)id(bookId);
  const out={id:conversationId,bookId,includeMoments:read(input,'includeMoments')===true,updatedAt:Date.now(),messages:rows.slice(-LIMITS.messages).map(messageSnapshot).filter(Boolean)};
  const title=read(input,'title');out.title=safeText(typeof title==='string'?title:out.messages.find(m=>m.role==='user')?.text||'和游游聊聊',80);
  if(rows.length>out.messages.length||read(input,'truncated')===true)out.truncated=true;return out;
 }
 function historyStore(owner){
  const raw=storageRead(owner,'history');if(raw===null)return {version:1,owner,conversations:[]};
  try{
   if(raw.length>LIMITS.storage)throw Error();const data=JSON.parse(raw);if(!exact(data,['version','owner','conversations'])||data.version!==1||data.owner!==owner||!Array.isArray(data.conversations)||data.conversations.length>LIMITS.conversations||new Set(data.conversations.map(c=>c?.id)).size!==data.conversations.length)throw Error();
   for(const conversation of data.conversations){if(!exact(conversation,['id','bookId','includeMoments','updatedAt','messages','title','truncated'],['id','bookId','includeMoments','updatedAt','messages','title'])||!validId(conversation.id)||!Array.isArray(conversation.messages)||conversation.messages.length>LIMITS.messages)throw Error();
    for(const message of conversation.messages)if(!exact(message,['role','text','status','partial','contextual','id','turnId','prompt','draftError','truncated','payload','draftRecord','protocol','demo','hadImages','imageCount'],['role','text','status','partial','contextual'])||typeof message.text!=='string'||sensitiveString(message.text)||typeof message.prompt==='string'&&sensitiveString(message.prompt)||own(message,'protocol')&&message.protocol!=='youyou-v1'||message.payload&&recordSensitive(message.payload))throw Error();
   }
   return data;
  }catch{fail('HISTORY_INVALID','本机对话记录格式有误，暂未覆盖原记录。');}
 }
 async function validateConversation(input,owner,{stored=false}={}){
  const row=conversationSnapshot(input);
  if(stored){const time=read(input,'updatedAt');if(!Number.isSafeInteger(time)||time<0||!Array.isArray(input.messages)||input.messages.length>LIMITS.messages)fail('HISTORY_INVALID','本机对话记录不完整。');row.updatedAt=time;}
  for(const message of row.messages)if(message.draftRecord){message.draftRecord=await verifyRecord(message.draftRecord,owner,row.id,message.turnId);if(!message.turnId)message.turnId=message.draftRecord.scope.turnId;}
  while(JSON.stringify(row).length>LIMITS.conversation&&row.messages.length>1){row.messages.shift();row.truncated=true;}
  if(JSON.stringify(row).length>LIMITS.conversation)fail('HISTORY_LIMIT','这段对话的完整草稿超过本机保存预算，原记录保持不变。');
  guard(owner);return row;
 }
 function mutation(owner,work){
  if(typeof owner!=='string'||!owner)fail('OWNER_REQUIRED','保存对话前需要确认当前账号。');guard(owner);const previous=queues.get(owner)||Promise.resolve(),task=previous.catch(()=>{}).then(()=>{guard(owner);return work();});queues.set(owner,task);return task.finally(()=>{if(queues.get(owner)===task)queues.delete(owner);});
 }
 async function loadConversations({owner=currentOwner()}={}){
  guard(owner);const data=historyStore(owner),result=[];for(const row of data.conversations)result.push(await validateConversation(row,owner,{stored:true}));guard(owner);return result.sort((a,b)=>b.updatedAt-a.updatedAt);
 }
 function saveConversation(input,{owner}={}){
  const snapshot=conversationSnapshot(input);
  return mutation(owner,async()=>{
   const row=await validateConversation(snapshot,owner),data=historyStore(owner);data.conversations=data.conversations.filter(c=>c.id!==row.id);data.conversations.unshift(row);
   if(data.conversations.length>LIMITS.conversations)data.conversations.length=LIMITS.conversations;
   while(JSON.stringify(data).length>LIMITS.storage&&data.conversations.length>1)data.conversations.pop();
   if(JSON.stringify(data).length>LIMITS.storage)fail('HISTORY_LIMIT','本机对话超过保存预算，原记录保持不变。');
   storageWrite(owner,'history',JSON.stringify(data));changed(owner,'history');return copy(row);
  });
 }
 function deleteConversation(conversationId,{owner}={}){id(conversationId);return mutation(owner,()=>{const data=historyStore(owner);data.conversations=data.conversations.filter(row=>row.id!==conversationId);storageWrite(owner,'history',JSON.stringify(data));changed(owner,'history');return true;});}
 root.YouyouContext={LIMITS,currentOwner,getTags,dismiss,clearDismissed,filterSlots,selection,build,loadConversations,saveConversation,deleteConversation};
})(typeof window==='undefined'?globalThis:window);
