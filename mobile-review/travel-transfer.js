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
 const api={encode,decode,plan,snapshot,readSnapshot,dueAt,reminder,taskText,taskBatchText,calendar};root.TravelTransfer=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(globalThis);
