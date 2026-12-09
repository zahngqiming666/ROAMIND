/* JS-only, immutable itinerary transitions. Persistence, account authority and
   AI confirmation stay at the JourneyBooks/YouyouDrafts boundaries.
   day_index is 1-based; 0 means not assigned to a day. */
(function(root,factory){
 'use strict';
 const api=factory(typeof module==='object'&&module.exports?require('./itinerary-model.js'):root.ItineraryModel);
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.ItineraryState=api;
})(typeof globalThis==='object'?globalThis:this,function(Model){
 'use strict';
 // Native caps the wrapped snapshot at 307200 UTF-16 units. Keep 4096 units
 // for version, owner (including JSON escapes) and generation metadata.
 const LIMITS=Object.freeze({days:3660,items:512,jsonLength:303104,title:160,location:160,address:240});
 const states=new Set(['pending','done','skipped']),timePattern=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
 const fail=(code,message)=>{throw Object.assign(new Error(message),{code})};
 const copy=value=>JSON.parse(JSON.stringify(value));
 const validId=value=>typeof value==='string'&&/^[\w-]{1,160}$/.test(value)&&!['__proto__','prototype','constructor','deleted'].includes(value);
 const entryKeys=['id','dayId','kind','refId','title','time','place','note','leg','node_type','exact_time','fuzzy_slot','status','postponed_from_day','updated_at','location_name','address'];
 const fingerprint=entry=>JSON.stringify(entryKeys.map(key=>entry[key]));
 function bookId(book){if(!book||!validId(book.id))fail('INVALID_BOOK','请先选择有效的本机行程。');return book.id;}
 function instant(now=Date.now()){
  if(!Number.isSafeInteger(now)||now<0||!Number.isFinite(+new Date(now)))fail('INVALID_TIME','操作时间无效，请重试。');return now;
 }
 function changedAt(now,previous){const value=Math.max(instant(now),previous+1);if(!Number.isSafeInteger(value))fail('INVALID_TIME','安排更新时间超出范围。');return value;}
 function read(book){
  const trip_id=bookId(book);if(!Model?.read||!Model?.validate)fail('NOT_READY','行程模型尚未准备好。');
  const schedule=Model.validate(Model.read(book),book),dayIndex=new Map(schedule.days.map((day,i)=>[day.id,i+1]));
  const entries=schedule.entries.map(entry=>{
   const node_type=entry.node_type||(timePattern.test(entry.time)?'hard_anchor':'flex_pool');
   const exact_time=node_type==='hard_anchor'?(entry.exact_time||entry.time):null;
   if(node_type==='hard_anchor'&&!timePattern.test(exact_time||''))fail('INVALID_ANCHOR','硬锚点缺少有效的固定时间。');
   if(node_type==='flex_pool'&&entry.exact_time!=null)fail('INVALID_FLEX','弹性池不能包含固定时间。');
   return {...entry,trip_id,day_index:dayIndex.get(entry.dayId)||0,node_type,exact_time,time:exact_time||'',fuzzy_slot:entry.fuzzy_slot||'anytime',status:entry.status||'pending',postponed_from_day:entry.postponed_from_day??null,updated_at:entry.updated_at??0,location_name:entry.location_name??entry.place,address:entry.address||''};
  });
  return {days:schedule.days.map(day=>({...day})),entries};
 }
 function rank(entry){return entry.status==='skipped'?2:entry.node_type==='hard_anchor'||!entry.node_type&&timePattern.test(entry.time||'')?0:1;}
 function sortEntries(entries){
  if(!Array.isArray(entries))fail('INVALID_ENTRIES','安排列表不完整。');
  return entries.map((entry,index)=>({entry,index})).sort((a,b)=>rank(a.entry)-rank(b.entry)||a.index-b.index).map(value=>value.entry);
 }
 function uniqueDay(days){
  const taken=new Set(days.map(day=>day.id)),base=Model.newId();
  for(let i=0;i<=LIMITS.days;i++){const key=i?base.slice(0,150)+'-'+i:base;if(validId(key)&&!taken.has(key))return {id:key,title:''};}
  fail('DAY_ID_UNAVAILABLE','未能生成次日编号，请重试。');
 }
 function change(book,itemId,action,{now=Date.now()}={}){
  if(!states.has(action)&&action!=='postpone')fail('INVALID_ACTION','请选择去了、随缘跳过、恢复或挪到明天。');
  const itinerary=read(book),at=itinerary.entries.findIndex(entry=>entry.id===itemId);
  if(at<0)fail('MISSING_ITEM','这项安排已不存在，请重新打开行程。');
  const before=copy(itinerary.entries[at]);
  if(states.has(action)&&before.status===action)return {itinerary,changed:false};
  const next={...before,updated_at:changedAt(now,before.updated_at)};let addedDay=null,undo;
  if(action==='postpone'){
   if(!before.dayId||!before.day_index)fail('UNASSIGNED_ITEM','请先给这项安排选择行程日，再挪到明天。');
   let day=itinerary.days[before.day_index];
   if(!day){if(itinerary.days.length>=LIMITS.days)fail('DAY_LIMIT','行程天数已达上限，暂不能再加一天。');day=uniqueDay(itinerary.days);addedDay={...day};itinerary.days.push(day);}
   const siblings=itinerary.entries.filter(entry=>entry.dayId===before.dayId),position=siblings.findIndex(entry=>entry.id===itemId);
   Object.assign(next,{dayId:day.id,day_index:before.day_index+1,node_type:'flex_pool',exact_time:null,time:'',fuzzy_slot:'anytime',status:'pending',postponed_from_day:before.day_index});
   itinerary.entries.splice(at,1);let insert=itinerary.entries.length;
   for(let i=itinerary.entries.length-1;i>=0;i--)if(itinerary.entries[i].dayId===day.id){insert=i+1;break;}
   itinerary.entries.splice(insert,0,next);
   undo={version:1,trip_id:book.id,item_id:itemId,before,after:copy(next),before_index:at,before_prev:siblings[position-1]?.id||null,before_next:siblings[position+1]?.id||null,added_day:addedDay};
  }else{next.status=action;itinerary.entries[at]=next;}
  return {itinerary,changed:true,...(undo?{undo}:{})};
 }
 function undo(book,token,{now=Date.now()}={}){
  const itinerary=read(book),allowed=['version','trip_id','item_id','before','after','before_index','before_prev','before_next','added_day'];
  if(!token||typeof token!=='object'||Array.isArray(token)||Object.keys(token).some(key=>!allowed.includes(key))||allowed.some(key=>!Object.hasOwn(token,key))||token.version!==1||token.trip_id!==book.id||!validId(token.item_id)||token.before?.id!==token.item_id||token.after?.id!==token.item_id||!Number.isSafeInteger(token.before_index)||token.before_index<0||[token.before_prev,token.before_next].some(value=>value!==null&&!validId(value)))fail('INVALID_UNDO','这次撤销不属于当前行程，或记录不完整。');
  const at=itinerary.entries.findIndex(entry=>entry.id===token.item_id),current=itinerary.entries[at];
  if(!current)fail('MISSING_ITEM','这项安排已被移除，不能撤销旧操作。');
  if(fingerprint(current)!==fingerprint(token.after))fail('UNDO_CONFLICT','这项安排已有新的修改，旧的挪动不能再撤销。');
  if(token.before.dayId&&!itinerary.days.some(day=>day.id===token.before.dayId))fail('UNDO_SOURCE_MISSING','原行程日已被移除，无法撤销这次挪动。');
  const restored={...copy(token.before),updated_at:changedAt(now,current.updated_at),trip_id:book.id};
  // Revalidate the original node against current days and current source refs.
  Model.validate({days:itinerary.days,entries:[restored]},book);
  itinerary.entries.splice(at,1);
  const next=itinerary.entries.findIndex(entry=>entry.id===token.before_next&&entry.dayId===restored.dayId),previous=itinerary.entries.findIndex(entry=>entry.id===token.before_prev&&entry.dayId===restored.dayId);
  const insert=next>=0?next:previous>=0?previous+1:Math.min(token.before_index,itinerary.entries.length);itinerary.entries.splice(insert,0,restored);
  const added=token.added_day,last=itinerary.days.at(-1);
  if(added&&validId(added.id)&&typeof added.title==='string'&&last?.id===added.id&&last.title===added.title&&!itinerary.entries.some(entry=>entry.dayId===added.id))itinerary.days.pop();
  return read({...book,itinerary});
 }
 function clip(value,max,diagnostic){
  const raw=typeof value==='string'?value:'',part=raw.slice(0,max),result=/[\uD800-\uDBFF]$/.test(part)?part.slice(0,-1):part;
  if(result!==raw)diagnostic.truncated=true;return result;
 }
 function lean(entry,diagnostic){
  return {id:entry.id,trip_id:entry.trip_id,day_index:entry.day_index,title:clip(entry.title,LIMITS.title,diagnostic),location_name:clip(entry.location_name,LIMITS.location,diagnostic),address:clip(entry.address,LIMITS.address,diagnostic),node_type:entry.node_type,exact_time:entry.exact_time,fuzzy_slot:entry.fuzzy_slot,status:entry.status,postponed_from_day:entry.postponed_from_day,updated_at:entry.updated_at};
 }
 function localDay(date){return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');}
 function snapshot(book,{now=Date.now(),today}={}){
  const schedule=read(book),dateTime=new Date(instant(now)),date=today??localDay(dateTime);
  if(typeof date!=='string'||!Model.dateFor(date,0))fail('INVALID_TODAY','今日日期无效，请重新打开行程。');
  const start=Model.dateFor(book.startDate,0),ordinal=start?Math.round((Date.parse(date+'T12:00:00Z')-Date.parse(start+'T12:00:00Z'))/86400000)+1:0;
  const day_index=ordinal>=1&&ordinal<=schedule.days.length?ordinal:0,rows=day_index?sortEntries(schedule.entries.filter(entry=>entry.day_index===day_index)):[],diagnostic={truncated:false};
  const clock=String(dateTime.getHours()).padStart(2,'0')+':'+String(dateTime.getMinutes()).padStart(2,'0');
  // A past, done or skipped appointment is never presented as the next stop.
  const hard=rows.filter(entry=>entry.status==='pending'&&entry.node_type==='hard_anchor'&&entry.exact_time>=clock).sort((a,b)=>a.exact_time.localeCompare(b.exact_time))[0]||null;
  const next=hard||rows.find(entry=>entry.status==='pending'&&entry.node_type==='flex_pool')||null;
  const city=typeof book.city==='string'?book.city:Array.isArray(book.destinations)?book.destinations.filter(value=>typeof value==='string').join(' · '):typeof book.place==='string'?book.place:'';
  const result={trip_id:book.id,trip_title:clip(book.title,LIMITS.title,diagnostic),day_index,city:clip(city,LIMITS.location,diagnostic),date,items:[],next_hard_anchor:hard?lean(hard,diagnostic):null,wayfinder_next:next?lean(next,diagnostic):null,total_items:rows.length,truncated:false};
  // This is a UTF-16 JSON length budget, shared with native String.length().
  let used=JSON.stringify(result).length;
  for(const row of rows){
   if(result.items.length>=LIMITS.items){diagnostic.truncated=true;break;}
   const item=lean(row,diagnostic),length=JSON.stringify(item).length+(result.items.length?1:0);
   if(used+length>LIMITS.jsonLength){diagnostic.truncated=true;break;}
   result.items.push(item);used+=length;
  }
  result.truncated=diagnostic.truncated;return result;
 }
 return Object.freeze({LIMITS,read,sortEntries,change,undo,snapshot});
});
