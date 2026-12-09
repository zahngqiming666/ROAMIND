/* Pure reminder projection. Only an explicit UI action may copy, open an Intent,
   or export a calendar; this module never reads storage or changes a book. */
(function(root,factory){
 'use strict';
 const api=factory(typeof module==='object'&&module.exports?require('./itinerary-state.js'):root.ItineraryState);
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.banlemeSyncService=api;
})(typeof globalThis==='object'?globalThis:this,function(State){
 'use strict';
 const LIMITS=Object.freeze({tasks:512,jsonBytes:128*1024,title:200,notes:2000,id:400,tripId:160,leadMinutes:1440});
 const DEFAULTS=Object.freeze({wakeTime:'08:30',leadMinutes:45,preparationText:'通用清单（请按需修改）：\n□ 证件、手机和充电用品\n□ 常用药及个人必需品\n□ 出发前查看当地天气\n□ 如有已预订的交通、住宿或活动，自行核对时间、地址与凭证'});
 const TASK_KEYS=['external_id','tier','title','notes','trigger_time_iso','remind_before_minutes'];
 const TIERS=new Set(['preflight','morning_brief','hard_anchor']),TIME=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
 const fail=(code,message)=>{throw Object.assign(new Error(message),{code})};
 const own=(value,key)=>Object.prototype.hasOwnProperty.call(value,key);
 const pad=value=>String(value).padStart(2,'0');
 function shape(value,keys){
  if(!value||typeof value!=='object'||Array.isArray(value)||![Object.prototype,null].includes(Object.getPrototypeOf(value))||Object.keys(value).length!==keys.length||keys.some(key=>!own(value,key)))fail('INVALID_PAYLOAD','提醒内容结构不完整，请重新生成预览。');
 }
 function text(value,max,label,{empty=false,line=false}={}){
  if(typeof value!=='string'||value.length>max||!empty&&!value.trim())fail('FIELD_LIMIT',label+'为空或超过 '+max+' 字，请调整后重试。');
  for(let i=0;i<value.length;i++){const c=value.charCodeAt(i);if(c<32&&!(c===9||c===10||c===13)||c===127||line&&(c===10||c===13))fail('INVALID_TEXT',label+'含有无法使用的控制字符。');if(c>=0xd800&&c<=0xdbff){const next=value.charCodeAt(++i);if(!(next>=0xdc00&&next<=0xdfff))fail('INVALID_TEXT',label+'含有不完整的表情字符。');}else if(c>=0xdc00&&c<=0xdfff)fail('INVALID_TEXT',label+'含有不完整的表情字符。');}
  return value;
 }
 function integer(value,min,max,label){if(!Number.isSafeInteger(value)||value<min||value>max)fail('INVALID_NUMBER',label+'超出有效范围。');return value;}
 function identifier(value,max,label){text(value,max,label);if(!/^[A-Za-z0-9_-]+$/.test(value)||['__proto__','constructor','prototype','deleted'].includes(value.toLowerCase()))fail('INVALID_ID',label+'无效。');return value;}
 function clock(value,label){if(typeof value!=='string'||!TIME.test(value))fail('INVALID_TIME',label+'应为有效的 HH:mm 时间。');return value;}
 function nowValue(value){integer(value,0,8640000000000000,'当前时间');if(!Number.isFinite(+new Date(value)))fail('INVALID_TIME','当前时间无效。');return value;}
 function calendarDate(value){
  if(typeof value!=='string'||!/^\d{4}-\d\d-\d\d$/.test(value))fail('INVALID_DATE','请填写真实的出发日期。');
  const [year,month,day]=value.split('-').map(Number),date=new Date(0);date.setUTCFullYear(year,month-1,day);date.setUTCHours(12,0,0,0);
  if(year<1||date.getUTCFullYear()!==year||date.getUTCMonth()!==month-1||date.getUTCDate()!==day)fail('INVALID_DATE','请填写真实的出发日期。');return value;
 }
 function addDays(date,amount){const day=new Date(calendarDate(date)+'T12:00:00Z');day.setUTCDate(day.getUTCDate()+amount);const result=day.toISOString().slice(0,10);return calendarDate(result);}
 function localDate(date){return String(date.getFullYear()).padStart(4,'0')+'-'+pad(date.getMonth()+1)+'-'+pad(date.getDate());}
 function sameWall(date,day,time){return localDate(date)===day&&pad(date.getHours())+':'+pad(date.getMinutes())===time;}
 function localInstant(day,time){
  calendarDate(day);clock(time,'提醒时间');const [year,month,date]=day.split('-').map(Number),[hour,minute]=time.split(':').map(Number);
  const value=new Date(0);value.setFullYear(year,month-1,date);value.setHours(hour,minute,0,0);
  if(!sameWall(value,day,time))return {missing:true};
  const offset=value.getTimezoneOffset();let ambiguous=false;
  // Inspect actual offsets around the target date, including non-hour DST shifts.
  for(const delta of [-3,-1,1,3]){const other=new Date(+value+delta*86400000).getTimezoneOffset();if(other!==offset&&sameWall(new Date(+value+(other-offset)*60000),day,time))ambiguous=true;}
  const signed=-offset,zone=(signed<0?'-':'+')+pad(Math.floor(Math.abs(signed)/60))+':'+pad(Math.abs(signed)%60);
  return {milliseconds:+value,iso:day+'T'+time+':00'+zone,ambiguous};
 }
 function isoInstant(value){
  text(value,40,'提醒日期');const match=value.match(/^(\d{4}-\d\d-\d\d)T((?:[01]\d|2[0-3]):[0-5]\d)(?::([0-5]\d)(?:\.(\d{1,3}))?)?(Z|[+-]\d\d:\d\d)$/);
  if(!match)fail('INVALID_ISO','提醒日期必须包含明确的时区偏移。');calendarDate(match[1]);
  if(match[5]!=='Z'){const [hour,minute]=match[5].slice(1).split(':').map(Number);if(hour>14||minute>59||hour===14&&minute!==0)fail('INVALID_ISO','提醒时区偏移无效。');}
  const instant=Date.parse(value);if(!Number.isFinite(instant))fail('INVALID_ISO','提醒日期无效。');return instant;
 }
 function utf8(value){
  if(typeof TextEncoder==='function')return new TextEncoder().encode(value);
  const bytes=[];for(const char of value){const c=char.codePointAt(0);if(c<128)bytes.push(c);else if(c<2048)bytes.push(192|c>>6,128|c&63);else if(c<65536)bytes.push(224|c>>12,128|c>>6&63,128|c&63);else bytes.push(240|c>>18,128|c>>12&63,128|c>>6&63,128|c&63);}return new Uint8Array(bytes);
 }
 function taskValue(value){
  shape(value,TASK_KEYS);const external_id=identifier(value.external_id,LIMITS.id,'提醒编号');if(!external_id.startsWith('roamind_')||!TIERS.has(value.tier))fail('INVALID_TASK','提醒来源或层级无效。');
  const lead=integer(value.remind_before_minutes,0,LIMITS.leadMinutes,'提前分钟数');if(value.tier!=='hard_anchor'&&lead!==0)fail('INVALID_TASK','行前准备和晨间简报应在设置时刻提醒。');isoInstant(value.trigger_time_iso);
  return {external_id,tier:value.tier,title:text(value.title,LIMITS.title,'提醒标题',{line:true}),notes:text(value.notes,LIMITS.notes,'提醒备注',{empty:true}),trigger_time_iso:value.trigger_time_iso,remind_before_minutes:lead};
 }
 function wire(value,{now=Date.now(),allowPast=false,checkBudget=true}={}){
  shape(value,['source','trip_id','tasks']);if(value.source!=='roamind')fail('INVALID_SOURCE','提醒来源无效。');const trip_id=identifier(value.trip_id,LIMITS.tripId,'行程编号');
  if(!Array.isArray(value.tasks)||!value.tasks.length||value.tasks.length>LIMITS.tasks)fail('TASK_LIMIT','请选中 1–512 项提醒。');nowValue(now);
  const ids=new Set(),briefs=new Set();let preflight=false;
  const tasks=value.tasks.map(raw=>{const task=taskValue(raw);if(ids.has(task.external_id))fail('DUPLICATE_ID','提醒编号重复，请重新生成预览。');ids.add(task.external_id);
   if(task.tier==='preflight'){if(preflight)fail('DUPLICATE_PREFLIGHT','一趟行程只能有一条行前准备提醒。');preflight=true;}
   if(task.tier==='morning_brief'){const day=task.trigger_time_iso.slice(0,10);if(briefs.has(day))fail('DUPLICATE_BRIEF','每天最多保留一条晨间简报。');briefs.add(day);}
   if(!allowPast&&isoInstant(task.trigger_time_iso)-task.remind_before_minutes*60000<=now)fail('PAST_DUE','所选提醒时刻已到或已过，请调整日期、提前量，或取消选择。');return task;
  });
  const result={source:'roamind',trip_id,tasks};if(checkBudget&&utf8(JSON.stringify(result)).length>LIMITS.jsonBytes)fail('PAYLOAD_TOO_LARGE','所选提醒超过 128 KiB，请减少勾选项或缩短备注后重试。');return result;
 }
 function preparationText(book){
  const tips=book?.aiSummaries?.pre?.tips;if(tips===undefined||Array.isArray(tips)&&tips.length===0)return DEFAULTS.preparationText;
  if(!Array.isArray(tips)||tips.length>3)fail('INVALID_PREPARATION','已保存的行前提示不完整，请手动填写核对清单。');
  return '已保存的行前提示：\n'+tips.map(value=>'□ '+text(value,1000,'行前提示')).join('\n');
 }
 function build(book,options={}){
  if(!State?.read)fail('NOT_READY','行程状态尚未准备好。');const schedule=State.read(book),trip_id=identifier(book.id,LIMITS.tripId,'行程编号');
  const now=nowValue(options.now??Date.now()),wake=clock(options.wakeTime??DEFAULTS.wakeTime,'晨间简报时间'),lead=integer(options.leadMinutes??DEFAULTS.leadMinutes,0,LIMITS.leadMinutes,'提前分钟数');
  const tasks=[],notices=[],disabled=[],base='roamind_'+trip_id.length+'_'+trip_id;
  const note=(code,message,external_id)=>notices.push({code,message,...(external_id?{external_id}:{})});
  const disable=(task,code,reason)=>{const prior=disabled.find(row=>row.external_id===task.external_id);if(prior)prior.reason+=' '+reason;else disabled.push({external_id:task.external_id,code,reason});note(code,reason,task.external_id);};
  function add(task,day,time){
   if(tasks.length>=LIMITS.tasks)fail('TASK_LIMIT','这趟行程会生成超过 512 项提醒，请先缩小需要同步的行程范围。');
   const instant=localInstant(day,time);if(instant.missing){note('NONEXISTENT_LOCAL_TIME',task.title+'：'+day+' '+time+' 在当前时区不存在，请调整这项时间后重试。',task.external_id);return;}
   const value=taskValue({...task,trigger_time_iso:instant.iso});tasks.push(value);
   if(instant.ambiguous)disable(value,'AMBIGUOUS_LOCAL_TIME',value.title+'：'+day+' '+time+' 在时区切换中出现两次，暂不能勾选，请调整时间以明确提醒时刻。');
   if(instant.milliseconds-value.remind_before_minutes*60000<=now)disable(value,'PAST_DUE',value.title+'：实际提醒时刻已到或已过，请调整日期或提前量。');
  }
  const start=own(options,'startDate')?options.startDate:book.startDate||'';
  if(start===''){note('MISSING_DATE','请先选择这次提醒使用的出发日期；不会替你修改行程日期。');return {source:'roamind',trip_id,tasks,notices,disabled};}
  calendarDate(start);const today=calendarDate(localDate(new Date(now))),pending=schedule.entries.filter(entry=>entry.status==='pending'),byDay=new Map(schedule.days.map(day=>[day.id,[]]));
  for(const entry of pending)if(byDay.has(entry.dayId))byDay.get(entry.dayId).push(entry);
  const unassigned=pending.filter(entry=>entry.day_index===0);if(unassigned.length)note('UNASSIGNED_ITEMS',unassigned.length+' 项待安排日期的节点尚未生成提醒。');
  if(start>today){
   const preparation=own(options,'preparationText')?options.preparationText:preparationText(book);text(preparation,LIMITS.notes,'行前清单',{empty:true});
   if(preparation.trim()){
    let day=addDays(start,-2),candidate=localInstant(day,'20:00');if(candidate.missing||candidate.milliseconds<=now)day=addDays(start,-1);
    add({external_id:base+'_preflight',tier:'preflight',title:'行前准备 · '+text(book.title||'这趟行程',LIMITS.title,'行程名称',{line:true}),notes:preparation.trim(),remind_before_minutes:0},day,'20:00');
   }else note('EMPTY_PREPARATION','行前清单为空，未生成行前准备提醒。');
  }
  schedule.days.forEach((day,index)=>{
   const date=addDays(start,index),rows=byDay.get(day.id),hard=rows.filter(entry=>entry.node_type==='hard_anchor'),flex=rows.filter(entry=>entry.node_type==='flex_pool');
   const details=rows.length?[]:['今日无硬安排，随缘慢逛。'];if(hard.length)details.push('硬预约：'+hard.map(entry=>entry.exact_time+' '+entry.title).join('；'));if(flex.length)details.push('随缘点：'+flex.map(entry=>entry.title).join('；'));if(rows.length&&day.title)details.unshift('当天主题：'+day.title);
   add({external_id:base+'_day_'+day.id.length+'_'+day.id+'_brief',tier:'morning_brief',title:'游心 Day'+(index+1)+' 简报：'+hard.length+'个硬预约 + '+flex.length+'个随缘点',notes:details.join('\n'),remind_before_minutes:0},date,wake);
   for(const entry of hard){
    const detail=[];if(entry.location_name)detail.push('地点：'+entry.location_name);if(entry.address)detail.push('地址：'+entry.address);if(entry.note)detail.push(entry.note);
    add({external_id:base+'_item_'+entry.id.length+'_'+entry.id,tier:'hard_anchor',title:'【硬预约】'+entry.title,notes:detail.join('\n'),remind_before_minutes:lead},date,entry.exact_time);
   }
  });
  if(!tasks.length&&!notices.length)note('NO_PENDING_ITEMS','当前没有待进行且已分配日期的安排。');
  return {source:'roamind',trip_id,tasks,notices,disabled};
 }
 function payload(preview,selectedIds,{now=Date.now()}={}){
  if(!preview||!Array.isArray(preview.tasks))fail('INVALID_PREVIEW','请先生成提醒预览。');
  // The full preview may exceed the transport byte budget; a smaller selection can fit.
  const all=wire({source:preview.source,trip_id:preview.trip_id,tasks:preview.tasks},{now,allowPast:true,checkBudget:false}),blocked=new Set((preview.disabled||[]).map(row=>row.external_id));
  const selected=selectedIds===undefined?all.tasks.filter(task=>!blocked.has(task.external_id)).map(task=>task.external_id):selectedIds;
  if(!Array.isArray(selected)||!selected.length||selected.length>LIMITS.tasks||selected.some(id=>typeof id!=='string')||new Set(selected).size!==selected.length)fail('INVALID_SELECTION','请选中不重复的有效提醒。');
  const known=new Set(all.tasks.map(task=>task.external_id));for(const id of selected){if(!known.has(id))fail('STALE_SELECTION','所选提醒已变化，请重新确认预览。');if(blocked.has(id))fail('DISABLED_TASK','所选提醒暂不能使用，请查看提示并调整。');}
  const wanted=new Set(selected);return wire({source:all.source,trip_id:all.trip_id,tasks:all.tasks.filter(task=>wanted.has(task.external_id))},{now});
 }
 function validate(value,options){return wire(value,options);}
 function serialize(value,options){return JSON.stringify(validate(value,options));}
 function uri(value,options){
  const bytes=utf8(serialize(value,options)),alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';let encoded='';
  for(let i=0;i<bytes.length;i+=3){const a=bytes[i],b=bytes[i+1],c=bytes[i+2];encoded+=alphabet[a>>2]+alphabet[(a&3)<<4|(b===undefined?0:b>>4)];if(b!==undefined)encoded+=alphabet[(b&15)<<2|(c===undefined?0:c>>6)];if(c!==undefined)encoded+=alphabet[c&63];}
  return 'banleme://import_tasks?source=roamind&version=1&payload='+encoded;
 }
 function plainText(value,options){
  const result=validate(value,options),labels={preflight:'行前准备',morning_brief:'晨间简报',hard_anchor:'硬预约'};
  return '游心旅行提醒\n共 '+result.tasks.length+' 项，请在接收应用核对并保存。\n\n'+result.tasks.map((task,index)=>{
   const zone=task.trigger_time_iso.endsWith('Z')?'UTC':'UTC'+task.trigger_time_iso.slice(-6);
   return (index+1)+'. ['+labels[task.tier]+'] '+task.title+'\n时间：'+task.trigger_time_iso.slice(0,16).replace('T',' ')+'（'+zone+'）\n提醒：'+(task.remind_before_minutes?'提前 '+task.remind_before_minutes+' 分钟':'准时')+(task.notes?'\n'+task.notes:'');
  }).join('\n\n');
 }
 function escapeIcs(value){return value.replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,');}
 function foldIcs(value){let line='',size=0,result='';for(const char of value){const bytes=utf8(char).length;if(size+bytes>75){result+=line+'\r\n';line=' ';size=1;}line+=char;size+=bytes;}return result+line;}
 function calendar(value,{now=Date.now()}={}){
  const result=validate(value,{now}),stamp=new Date(now).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//ROAMIND//Travel Reminders//ZH','CALSCALE:GREGORIAN','METHOD:PUBLISH'];
  for(const task of result.tasks){const start=new Date(isoInstant(task.trigger_time_iso)).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
   lines.push('BEGIN:VEVENT','UID:'+task.external_id+'@roamind.local','DTSTAMP:'+stamp,'DTSTART:'+start,'SUMMARY:'+escapeIcs(task.title),'DESCRIPTION:'+escapeIcs(task.notes),'BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:-PT'+task.remind_before_minutes+'M','DESCRIPTION:'+escapeIcs(task.title),'END:VALARM','END:VEVENT');
  }
  lines.push('END:VCALENDAR');return lines.map(foldIcs).join('\r\n')+'\r\n';
 }
 return Object.freeze({LIMITS,DEFAULTS,preparationText,build,payload,validate,serialize,uri,plainText,calendar});
});
