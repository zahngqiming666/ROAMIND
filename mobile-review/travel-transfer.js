/* Small, bounded, versioned payloads; only an explicit allowlist crosses app boundaries. */
(function(root){
 'use strict';
 const txt=(v,n)=>typeof v==='string'?v.slice(0,n).trim():'';
 const fail=m=>{throw Error(m)};
 function encode(value){const bytes=new TextEncoder().encode(JSON.stringify(value));if(bytes.length>44000)fail('内容较多，请使用手账文件或日历文件分享。');let raw='';for(const n of bytes)raw+=String.fromCharCode(n);return btoa(raw).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')}
 function decode(value){if(typeof value!=='string'||value.length>59000||!/^[A-Za-z0-9_-]+$/.test(value))fail('分享内容无效或过大。');let raw;try{raw=atob(value.replaceAll('-','+').replaceAll('_','/'));return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(raw,c=>c.charCodeAt(0))))}catch{fail('分享内容损坏，请重新分享。')}}
 function safeRef(r,kind){if(!r||!/^\w[\w-]{0,119}$/.test(r.id||''))fail('分享的项目编号无效。');const v={id:r.id,title:txt(r.title,300),provider:txt(r.provider,200),place:txt(r.place,300)};if(!v.title)fail('项目缺少标题。');if(kind==='route'){v.stops=(Array.isArray(r.stops)?r.stops:[]).slice(0,500).map(x=>txt(x,300));v.segments=(Array.isArray(r.segments)?r.segments:[]).slice(0,500).map(x=>({when:txt(x?.when,100),where:txt(x?.where,300),note:txt(x?.note,1000)}))}else{v.duration=txt(r.duration,100);v.includes=txt(r.includes,1000);v.priceHint=txt(r.priceHint,100)}return v;}
 function plan(value){
  if(!value||!Array.isArray(value.destinations)||value.destinations.length>50||!Array.isArray(value.routes)||value.routes.length>100||!Array.isArray(value.services)||value.services.length>100)fail('行程分享格式无效。');
  const startDate=txt(value.startDate,10);if(startDate&&!root.ItineraryModel.dateFor(startDate,0))fail('出发日期无效。');
  const p={title:txt(value.title,60),startDate,destinations:value.destinations.map(v=>txt(v,100)).filter(Boolean),template:'lake',routes:value.routes.map(r=>safeRef(r,'route')),services:value.services.map(r=>safeRef(r,'service'))};
  if(!p.title)fail('行程缺少标题。');p.itinerary=root.ItineraryModel.validate(value.itinerary,p);if(p.itinerary.days.length>60||p.itinerary.entries.length>500)fail('行程较长，请使用文件分享。');return p;
 }
 function snapshot(kind,value){if(!['journey','tour','service'].includes(kind))fail('暂不支持此分享类型。');if(kind==='journey')return {v:1,kind,plan:plan(value)};const ref=safeRef(value,kind==='tour'?'route':'service');return {v:1,kind,item:{...ref,summary:txt(value.summary,1000),demo:value.published!==true}};}
 function readSnapshot(token){const v=decode(token);if(v?.v!==1)fail('请更新游心后打开这份分享。');const result=snapshot(v.kind,v.kind==='journey'?v.plan:v.item);if(result.item)result.item.demo=v.item.demo===true;return result;}
 function dueAt(date,time){if(!root.ItineraryModel.dateFor(date,0)||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time))fail('请先填写有效日期和时间。');const due=Date.parse(date+'T'+time+':00+08:00');if(due<1||due>4102444800000)fail('办了么支持的提醒日期范围为 1970 至 2099 年。');return due;}
 function reminder({entry,date,time,journeyTitle,lead=30,duration=60}){const title=typeof entry?.title==='string'?entry.title.trim():'';if(!title)fail('提醒缺少标题。');if(title.length>120)fail('办了么的提醒标题最多 120 字，请先缩短安排名称。');if(!Number.isInteger(lead)||lead<0||lead>43200||!Number.isInteger(duration)||duration<1||duration>10080)fail('提醒时间设置无效。');return {v:1,title,due:dueAt(date,time),durationMinutes:duration,notes:txt([journeyTitle,entry?.note].filter(Boolean).join('\n'),3000),location:txt(entry?.place,200),lead,priority:1,tripKind:'OUT_OF_TOWN',tripDay:date};}
 function portableTask(task){
  if(!task||task.v!==1||typeof task.title!=='string'||!task.title.trim()||task.title.length>120||!Number.isSafeInteger(task.due)||task.due<1||task.due>4102444800000)fail('提醒需要有效的标题和时间。');
  if(!Number.isInteger(task.durationMinutes)||task.durationMinutes<1||task.durationMinutes>10080||!Number.isInteger(task.lead)||task.lead<0||task.lead>43200)fail('提醒时间设置无效。');
  if(typeof task.notes!=='string'||task.notes.length>3000||typeof task.location!=='string'||task.location.length>200||task.tripKind!=='OUT_OF_TOWN'||!root.ItineraryModel.dateFor(task.tripDay,0))fail('提醒内容或行程日期无效。');
  return {v:1,title:task.title.trim(),due:task.due,durationMinutes:task.durationMinutes,notes:task.notes,location:task.location,lead:task.lead,priority:1,tripKind:'OUT_OF_TOWN',tripDay:task.tripDay};
 }
 const taskText=task=>'bangtask:v1:'+encode(portableTask(task));
 function legRole(entry){
  if(!entry||entry.kind==='service')return 'service';
  if(entry.leg==='departure'||entry.leg==='return'||entry.leg==='plan')return entry.leg;
  const title=typeof entry.title==='string'?entry.title.trim():'';
  if(/^(?:出发|启程|动身|去程)(?!地)/.test(title))return 'departure';
  if(/^(?:返程|返回|回程)/.test(title))return 'return';
  return 'plan';
 }
 function gapMessage(missing){
  const departure=missing.includes('departure'),back=missing.includes('return');
  const what=departure&&back?'出发和返程':departure?'出发':'返程';
  const when=departure&&back?'出发要早于行程时间，返程要晚于行程时间。':departure?'出发要写在行程时间之前。':'返程要写在行程时间之后。';
  return '这趟异地行程还没有'+what+'。'+when+'行程安排免费，不会和包车、旅拍等服务记在一起。';
 }
 class ItineraryGap extends Error{
  constructor(missing,pages,message){super(message||gapMessage(missing));this.name='ItineraryGap';this.missing=missing.slice();this.pages=pages||{};}
 }
 function isRemoteTrip(spec){
  const destinations=(Array.isArray(spec?.destinations)?spec.destinations:[]).map(value=>typeof value==='string'?value.trim():'').filter(Boolean);
  if(destinations.length>=2)return true;
  const free=(Array.isArray(spec?.entries)?spec.entries:[]).filter(entry=>entry?.kind!=='service');
  if(free.some(entry=>legRole(entry)==='departure'||legRole(entry)==='return'))return true;
  return /高铁|动车|火车|航班|飞机|机票|跨城/.test([spec?.title,...destinations,...free.flatMap(entry=>[entry?.title,entry?.note])].filter(value=>typeof value==='string').join('\n'));
 }
 function legPageIntent(journeyId,leg,entryId){
  if(leg!=='departure'&&leg!=='return')fail('请选择出发或返程。');
  if(typeof journeyId!=='string'||!/^[a-zA-Z0-9._:-]{1,120}$/.test(journeyId))fail('行程编号无效。');
  const intent={v:1,action:'edit-journey',id:journeyId,control:entryId?'edit-entry':'add-entry',leg};
  if(entryId){if(typeof entryId!=='string'||!/^[a-zA-Z0-9._:-]{1,120}$/.test(entryId))fail('安排编号无效。');intent.itemId=entryId;}
  return intent;
 }
 function scheduleOf(spec,entry){
  const index=(Array.isArray(spec?.days)?spec.days:[]).findIndex(day=>day?.id===entry?.dayId);
  if(index<0)return null;
  const date=root.ItineraryModel.dateFor(spec.startDate,index),time=typeof entry.time==='string'?entry.time:'';
  return date&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)?{date,time}:null;
 }
 function itineraryTask({entry,date,time,journeyTitle,lead=30,duration=60,leg}){
  if(entry?.kind==='service'||entry?.charge==='PAID'||leg==='service')fail('包车、旅拍等付费服务与免费行程安排分开，不会写入办了么行程提醒。');
  const role=leg==='departure'||leg==='return'||leg==='plan'?leg:legRole(entry);
  if(role!=='departure'&&role!=='return'&&role!=='plan')fail('包车、旅拍等付费服务与免费行程安排分开，不会写入办了么行程提醒。');
  return {...reminder({entry,date,time,journeyTitle,lead,duration}),leg:role==='departure'?'DEPARTURE':role==='return'?'RETURN':'PLAN',charge:'FREE'};
 }
 function portableItineraryItem(task){
  if(task?.charge!=='FREE'||!['DEPARTURE','PLAN','RETURN'].includes(task?.leg))fail('行程安排免费，不能和付费服务写在一起。');
  return {...portableTask(task),leg:task.leg,charge:'FREE'};
 }
 function orderedItems(items){
  const rank={DEPARTURE:0,PLAN:1,RETURN:2};
  return items.map((item,index)=>({item,index})).sort((a,b)=>rank[a.item.leg]-rank[b.item.leg]||a.item.due-b.item.due||a.index-b.index).map(row=>row.item);
 }
 function missingLegs(items){
  const plans=items.filter(item=>item.leg==='PLAN'),departures=items.filter(item=>item.leg==='DEPARTURE'),returns=items.filter(item=>item.leg==='RETURN'),missing=[];
  if(!plans.length)return ['departure','return'];
  const start=Math.min(...plans.map(item=>item.due)),end=Math.max(...plans.map(item=>item.due));
  if(!departures.some(item=>item.due<start)||departures.some(item=>!(item.due<start)))missing.push('departure');
  if(!returns.some(item=>item.due>end)||returns.some(item=>!(item.due>end)))missing.push('return');
  return missing;
 }
 function itineraryGuidance(spec,selectedIds){
  const entries=Array.isArray(spec?.entries)?spec.entries:[],remote=isRemoteTrip(spec),selected=Array.isArray(selectedIds)?new Set(selectedIds):null;
  const services=entries.filter(entry=>entry?.kind==='service').map(entry=>({id:entry.id,title:typeof entry.title==='string'?entry.title.trim():''}));
  const free=entries.filter(entry=>entry?.kind!=='service');
  if(selected)for(const id of selected){const entry=free.find(item=>item.id===id);if(!entry||legRole(entry)!=='plan')continue;const index=(Array.isArray(spec.days)?spec.days:[]).findIndex(day=>day?.id===entry.dayId);if(index<0)fail('请先给这项安排选择行程日。');if(!scheduleOf(spec,entry))fail('请先填写有效日期和时间。');}
  const chosen=entry=>!selected||selected.has(entry.id);
  const plans=free.filter(entry=>legRole(entry)==='plan'&&(selected?chosen(entry):scheduleOf(spec,entry)));
  const departures=free.filter(entry=>legRole(entry)==='departure');
  const returns=free.filter(entry=>legRole(entry)==='return');
  const build=(entry,leg)=>{const slot=scheduleOf(spec,entry);if(!slot)return null;const task=itineraryTask({entry,date:slot.date,time:slot.time,journeyTitle:spec.title,lead:spec.lead??30,duration:spec.duration??60,leg});task.uid=(spec.id||'trip')+'-'+entry.id;return {id:entry.id,task};};
  const planTasks=plans.map(entry=>build(entry,'plan')).filter(Boolean);
  const start=planTasks.length?Math.min(...planTasks.map(row=>row.task.due)):null,end=planTasks.length?Math.max(...planTasks.map(row=>row.task.due)):null;
  const departureTasks=departures.map(entry=>build(entry,'departure')).filter(row=>row&&(start==null||row.task.due<start));
  const returnTasks=returns.map(entry=>build(entry,'return')).filter(row=>row&&(end==null||row.task.due>end));
  const missing=remote?missingLegs([...departureTasks.map(row=>row.task),...planTasks.map(row=>row.task),...returnTasks.map(row=>row.task)]):[];
  const anchor=role=>{const matches=free.filter(entry=>legRole(entry)===role),valid=new Set((role==='departure'?departureTasks:returnTasks).map(row=>row.id)),invalid=matches.filter(entry=>!valid.has(entry.id));return (invalid.find(entry=>!scheduleOf(spec,entry))||invalid[0])?.id||null;};
  const pages={};if(remote&&spec?.id)for(const leg of missing)pages[leg]=legPageIntent(spec.id,leg,anchor(leg));
  return {remote,services,missing,message:missing.length?gapMessage(missing):'',pages,planTasks:planTasks.map(row=>row.task),departureTasks:departureTasks.map(row=>row.task),returnTasks:returnTasks.map(row=>row.task)};
 }
 function handshakeJump(text,title,version){
  const extras={'android.intent.extra.TEXT':text};
  if(version===3){extras['android.intent.extra.SUBJECT']=title;extras['com.banleme.TASK_SHARE_PROTOCOL']='roamind.itinerary-reminders';extras['com.banleme.TASK_SHARE_KIND']='ITINERARY';extras['com.banleme.TASK_SHARE_CHARGE']='FREE';extras['com.banleme.TASK_SHARE_VERSION']=3;}
  return {action:'android.intent.action.SEND',type:'text/plain',extras};
 }
 function prepareItineraryHandoff(spec,selectedIds){
  const guide=itineraryGuidance(spec,selectedIds??null);
  if(!guide.planTasks.length){const selected=new Set(selectedIds||[]);if((spec.entries||[]).some(entry=>entry?.kind==='service'&&selected.has(entry.id)))fail('包车、旅拍等付费服务与免费行程安排分开，不会写入办了么行程提醒。');fail('请先选择要发送的免费行程安排。');}
  if(guide.remote&&guide.missing.length)throw new ItineraryGap(guide.missing,guide.pages);
  const items=orderedItems([...guide.departureTasks,...guide.planTasks,...guide.returnTasks].map(portableItineraryItem));
  if(!guide.remote&&items.length===1){const text=taskText(items[0]);return {version:1,text,payload:decode(text.slice(12)),jump:handshakeJump(text,'',1),services:guide.services};}
  const title=typeof spec?.title==='string'?spec.title.trim():'';
  if(!title||title.length>60)fail('行程缺少标题。');
  if(!guide.remote&&items.some(item=>item.leg!=='PLAN'))fail('同城行程不把出发或返程写进行程提醒。');
  if(guide.remote){const missing=missingLegs(items);if(missing.length)throw new ItineraryGap(missing,guide.pages);}
  const payload={v:3,protocol:'roamind.itinerary-reminders',kind:'ITINERARY',charge:'FREE',tripKind:guide.remote?'OUT_OF_TOWN':'LOCAL',title,items};
  if(new TextEncoder().encode(JSON.stringify(payload)).length>36000)fail('这些安排的说明较长，请减少本次选择，或导出日历保留全部内容。');
  return {version:3,text:'bangtask:v3:'+encode(payload),payload,jump:handshakeJump('bangtask:v3:'+encode(payload),title,3),services:guide.services};
 }
 function taskBatchText(tasks){
  if(!Array.isArray(tasks)||!tasks.length||tasks.length>50)fail('每次可发送 1 至 50 项，请按天选择后发送。');
  const payload={v:2,items:tasks.map(portableTask)};
  if(new TextEncoder().encode(JSON.stringify(payload)).length>36000)fail('这些安排的说明较长，请减少本次选择，或导出日历保留全部内容。');
  return 'bangtask:v2:'+encode(payload);
 }
 const icsEscape=s=>String(s??'').replaceAll('\\','\\\\').replaceAll('\r','').replaceAll('\n','\\n').replaceAll(';','\\;').replaceAll(',','\\,');
 const utc=stamp=>new Date(stamp).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
 function fold(line){const out=[];let part='',len=0;for(const c of line){const n=new TextEncoder().encode(c).length;if(len+n>73){out.push(part);part=' ';len=1}part+=c;len+=n}out.push(part);return out.join('\r\n');}
 function calendar(tasks,title,stamp=Date.now()){
  if(!Array.isArray(tasks)||!tasks.length||tasks.length>500)fail('请选择 1 至 500 项有明确日期的安排。');
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//ROAMIND//Travel DIY//ZH-CN','CALSCALE:GREGORIAN','METHOD:PUBLISH','X-WR-CALNAME:'+icsEscape(txt(title,120))];
  tasks.forEach((t,i)=>{if(!t.title||!Number.isFinite(t.due))fail('日历项目需要标题与时间。');lines.push('BEGIN:VEVENT','UID:'+String(t.uid||('roamind-'+stamp+'-'+i)).replace(/[^\w@.-]/g,'')+'@roamind.local','DTSTAMP:'+utc(stamp),'DTSTART:'+utc(t.due),'DTEND:'+utc(t.due+t.durationMinutes*60000),'SUMMARY:'+icsEscape(t.title),'DESCRIPTION:'+icsEscape(t.notes),'LOCATION:'+icsEscape(t.location),'BEGIN:VALARM','TRIGGER:-PT'+t.lead+'M','ACTION:DISPLAY','DESCRIPTION:'+icsEscape(t.title),'END:VALARM','END:VEVENT')});lines.push('END:VCALENDAR');return lines.map(fold).join('\r\n')+'\r\n';
 }
 const api={encode,decode,plan,snapshot,readSnapshot,dueAt,reminder,taskText,taskBatchText,calendar,legRole,itineraryGuidance,prepareItineraryHandoff,legPageIntent,ItineraryGap};root.TravelTransfer=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(globalThis);
