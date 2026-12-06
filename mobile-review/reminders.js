window.RoamindReminders=(()=>{
 const icon=name=>window.RoamindUI?.icon(name)||'';
 const feedback=(el,text,tone='info')=>{el.textContent=text;el.dataset.tone=tone;};
 function open({journeyId,back}={}){
  if(!window.RoamindAccount?.authenticated)return requireSignedIn(()=>open({journeyId,back}),{v:1,action:'reminders',id:journeyId});
  const book=JourneyBooks.get(journeyId);if(!book)return toast('这趟行程已不在本机。',undefined,'warning');
  const plan=ItineraryModel.read(book);let live=true,packages=[],detecting=true;
  const role=entry=>TravelTransfer.legRole(entry);
  const indexed=plan.entries.map((entry,i)=>({entry,i}));
  const services=indexed.filter(row=>role(row.entry)==='service');
  const legs=indexed.filter(row=>role(row.entry)==='departure'||role(row.entry)==='return');
  const arrangements=indexed.filter(row=>role(row.entry)==='plan');
  const groups=plan.days.map((day,index)=>({id:day.id,index,title:'第 '+(index+1)+' 天',items:arrangements.filter(row=>row.entry.dayId===day.id)}));
  const pending=arrangements.filter(row=>!plan.days.some(day=>day.id===row.entry.dayId));
  if(pending.length)groups.push({id:'',index:-1,title:'尚未安排日期',items:pending});
  const rows=group=>group.items.map(({entry:e,i})=>'<article data-reminder-entry="'+i+'" data-entry-id="'+clean(e.id)+'"><label class="rt-select"><input type="checkbox" '+(group.index>=0?'checked':'disabled')+'><span><b>'+clean(e.title)+'</b><span>行程安排'+(e.place?' · '+clean(e.place):'')+'</span></span></label><div class="rt-time-actions"><input type="time" value="'+clean(e.time||'09:00')+'" aria-label="'+clean(e.title)+'的提醒时间" '+(group.index<0?'disabled':'')+'><button type="button" data-send disabled>'+icon('bell')+'<span>正在检查…</span></button></div><small class="rt-send-status" role="status" data-tone="info"></small></article>').join('');
  const legRows=legs.map(({entry:e,i})=>{const kind=role(e);return '<article data-entry-id="'+clean(e.id)+'" data-leg="'+kind+'"><p class="rt-leg-line"><b>'+(kind==='departure'?'出发':'返程')+'</b><span>'+clean(e.title)+(e.place?' · '+clean(e.place):'')+'</span></p><div class="rt-time-actions"><input type="time" value="'+clean(e.time||'')+'" aria-label="'+clean(e.title)+'的时间"><span class="rt-leg-note">'+(kind==='departure'?'要早于行程时间':'要晚于行程时间')+'</span></div></article>';}).join('');
  const serviceBlock=services.length?'<section class="rt-services" aria-label="付费服务"><h4>付费服务不在这次提醒里</h4><p>包车、旅拍等服务与免费行程安排分开，不随行程发到办了么，也不在这里计费。</p><ul>'+services.map(({entry:e})=>'<li data-service-entry="'+clean(e.id)+'"><b>'+clean(e.title)+'</b>'+(e.place?'<span>'+clean(e.place)+'</span>':'')+'</li>').join('')+'</ul></section>':'';
  openSheet('行程提醒 · 办了么','<section class="rt-reminders"><div class="rt-scroll"><h3 class="rt-journey-name">'+clean(book.title)+'</h3><details class="rt-settings" '+(book.startDate?'':'open')+'><summary>日期与提醒<span data-settings-summary></span></summary><div class="rt-reminder-settings"><label class="rt-field">出发日<input type="date" data-reminder-start value="'+clean(book.startDate||'')+'"></label><label>提前提醒<select data-lead><option value="0">准时</option><option value="10">提前 10 分钟</option><option value="30" selected>提前 30 分钟</option><option value="60">提前 1 小时</option></select></label><label class="rt-field">默认时长<select data-duration><option value="30">30 分钟</option><option value="60" selected>1 小时</option><option value="120">2 小时</option></select></label></div><p class="rt-note">按北京时间（UTC+8）生成。这里只发送免费行程安排；包车、旅拍等服务另计，不会写进同一条提醒。发送后在办了么核对行程，再确认保存。</p></details><div class="rt-target" aria-busy="true"><p class="ui-status ui-busy" data-target-status role="status" data-tone="progress">正在检查可用的提醒应用…</p><label class="rt-field" data-package-field hidden>发送到<select data-package></select></label></div><section class="rt-leg-ask" data-leg-ask hidden><p data-leg-copy></p><div class="rt-leg-actions"><button type="button" data-open-leg="departure">去填写出发</button><button type="button" data-open-leg="return">去填写返程</button></div></section>'+(legRows?'<div class="rt-leg-list" aria-label="出发与返程">'+legRows+'</div>':'')+'<div class="rt-selection-tools"><span data-selection-count></span><button type="button" data-select-all>全选行程</button><button type="button" data-select-none>取消全选</button></div><div class="rt-reminder-list">'+groups.map((g,index)=>'<details class="rt-day-group" data-day-index="'+g.index+'" '+(index===0?'open':'')+'><summary><span><b>'+clean(g.title)+'</b><small data-day-date>'+clean(g.index<0?'请先在行程中安排日期':ItineraryModel.dateFor(book.startDate,g.index)||'出发日待定')+'</small></span><small data-day-count></small></summary>'+(g.index>=0&&g.items.length?'<div class="rt-day-tools"><button type="button" data-select-day>选中这天</button><button type="button" data-clear-day>取消这天</button></div>':'')+rows(g)+(g.items.length?'':'<p class="rt-note">这一天还没有行程安排。</p>')+'</details>').join('')+'</div>'+serviceBlock+(!plan.entries.length?'<p class="rt-note">行程还没有安排。添加免费行程后就能设置提醒；包车、旅拍等服务请到服务页单独预约。</p>':'')+'</div><footer class="rt-export"><button type="button" class="ra-primary" data-send-batch disabled>'+icon('bell')+'<span>发送行程安排 · 已选 0 项</span></button><button type="button" class="rt-calendar-export" data-export-calendar disabled>'+icon('calendar')+'<span>导出日历 · 已选 0 项</span></button><p class="rt-status" role="status" data-tone="info">在上方选择免费行程安排</p></footer></section>',h=>{
   const section=h.querySelector('.rt-reminders'),start=section.querySelector('[data-reminder-start]'),status=section.querySelector('.rt-status'),exporter=section.querySelector('[data-export-calendar]'),targetStatus=section.querySelector('[data-target-status]'),batch=section.querySelector('[data-send-batch]'),ask=section.querySelector('[data-leg-ask]');let working=false;
   const alive=()=>live&&section.isConnected&&section.closest('dialog')?.open&&!section.closest('dialog').dataset.closing&&RoamindAccount.authenticated;
   const available=()=>[...section.querySelectorAll('[data-reminder-entry] input[type=checkbox]:not(:disabled)')];
   const selectedIds=()=>[...section.querySelectorAll('[data-reminder-entry]')].filter(row=>row.querySelector('[type=checkbox]')?.checked).map(row=>plan.entries[Number(row.dataset.reminderEntry)].id);
   function spec(){
    const entries=plan.entries.map(entry=>{const row=section.querySelector('[data-entry-id="'+CSS.escape(entry.id)+'"]'),input=row?.querySelector('[type=time]');return input?{...entry,time:input.value}:entry;});
    return {id:journeyId,title:book.title,destinations:book.destinations||[],startDate:start.value,days:plan.days,entries,lead:Number(section.querySelector('[data-lead]').value),duration:Number(section.querySelector('[data-duration]').value)};
   }
   function guide(){return TravelTransfer.itineraryGuidance(spec(),selectedIds());}
   function paintAsk(missing,message){
    const show=!!missing?.length;ask.hidden=!show;if(!show)return;
    ask.querySelector('[data-leg-copy]').textContent=message;
    for(const leg of ['departure','return'])ask.querySelector('[data-open-leg="'+leg+'"]').hidden=!missing.includes(leg);
   }
   function sync(){
    const boxes=available(),count=boxes.filter(box=>box.checked).length,lead=Number(section.querySelector('[data-lead]').value);
    section.querySelector('[data-settings-summary]').textContent=(start.value?start.value.replaceAll('-','.')+' 起':'请选择出发日')+' · '+(lead?'提前 '+lead+' 分钟':'准时提醒');
    section.querySelector('[data-selection-count]').textContent='已选 '+count+' 项行程';exporter.querySelector('span').textContent='导出日历 · 已选 '+count+' 项';exporter.disabled=working||!count;batch.disabled=working||detecting||!count;batch.querySelector('span').textContent=(packages.length?'发送行程安排到办了么':'复制行程安排')+' · 已选 '+count+' 项';
    section.querySelector('[data-select-all]').disabled=working||!boxes.length||count===boxes.length;section.querySelector('[data-select-none]').disabled=working||!count;
    for(const group of section.querySelectorAll('.rt-day-group')){const entries=[...group.querySelectorAll('input[type=checkbox]:not(:disabled)')],chosen=entries.filter(box=>box.checked).length;group.querySelector('[data-day-count]').textContent=chosen+' / '+entries.length+' 项';const index=Number(group.dataset.dayIndex);if(index>=0)group.querySelector('[data-day-date]').textContent=ItineraryModel.dateFor(start.value,index)||'出发日待定';
     group.querySelector('[data-select-day]')?.toggleAttribute('disabled',working||!entries.length||chosen===entries.length);group.querySelector('[data-clear-day]')?.toggleAttribute('disabled',working||!chosen);
    }
    for(const row of section.querySelectorAll('[data-reminder-entry]')){const assigned=!row.querySelector('[type=checkbox]').disabled,button=row.querySelector('[data-send]');button.disabled=working||detecting||!assigned;button.querySelector('span').textContent=assigned?(detecting?'正在检查…':packages.length?'添加到办了么':'复制行程'):'先安排日期';}
    try{const current=guide();paintAsk(current.missing,current.message);}catch(error){paintAsk([],'');if(alive())feedback(status,error.message,'error');}
   }
   function planTask(row){const entry=plan.entries[Number(row.dataset.reminderEntry)],day=plan.days.findIndex(item=>item.id===entry.dayId);if(day<0)throw Error('请先给这项安排选择行程日。');return {...TravelTransfer.reminder({entry:{...entry,time:row.querySelector('[type=time]').value},date:ItineraryModel.dateFor(start.value,day),time:row.querySelector('[type=time]').value,journeyTitle:book.title,lead:Number(section.querySelector('[data-lead]').value),duration:Number(section.querySelector('[data-duration]').value)}),uid:journeyId+'-'+entry.id};}
   function select(group,checked){for(const input of group.querySelectorAll('[data-reminder-entry] [type=checkbox]:not(:disabled)'))input.checked=checked;sync();}
   async function openLeg(leg){
    const intent=guide().pages[leg];if(!intent||working)return;working=true;
    try{live=false;if(typeof closeSheet==='function')await closeSheet('navigate');if(window.RoamindAccount?.resume)await RoamindAccount.resume(intent);}
    catch(error){live=true;if(alive())feedback(status,error.message,'error');}finally{working=false;}
   }
   section.querySelector('[data-select-all]').onclick=()=>select(section,true);section.querySelector('[data-select-none]').onclick=()=>select(section,false);
   for(const group of section.querySelectorAll('.rt-day-group')){group.querySelector('[data-select-day]')?.addEventListener('click',()=>select(group,true));group.querySelector('[data-clear-day]')?.addEventListener('click',()=>select(group,false));}
   ask.addEventListener('click',event=>{const button=event.target.closest('[data-open-leg]');if(button&&!button.hidden)openLeg(button.dataset.openLeg);});
   section.addEventListener('change',sync);
   for(const row of section.querySelectorAll('[data-reminder-entry]'))row.querySelector('[data-send]').onclick=async event=>{
    const button=event.currentTarget,out=row.querySelector('[role=status]');if(button.disabled||working||!alive())return;working=true;button.classList.add('ui-busy');feedback(out,'正在准备行程提醒…','progress');sync();
    try{const payload=planTask(row);if(payload.due<Date.now())throw Error('这个提醒时间已经过去，请修改出发日或时间。');const text=TravelTransfer.taskText(payload);if(packages.length){await Client.sendReminder(text,section.querySelector('[data-package]').value);if(alive())feedback(out,'已打开办了么，请在那里核对并确认。','pending');}else{if(window.AndroidClient)await Client.copyText(text);else await navigator.clipboard.writeText(text);if(alive())feedback(out,'已复制这项免费行程，在办了么中粘贴并确认。','success');}}
    catch(err){if(alive())feedback(out,err.message,err.name==='AbortError'?'neutral':'error');}finally{working=false;button.classList.remove('ui-busy');if(alive())sync();}
   };
   batch.onclick=async()=>{if(working||batch.disabled||!alive())return;working=true;batch.classList.add('ui-busy');feedback(status,'正在整理免费行程安排…','progress');sync();
    try{const prepared=TravelTransfer.prepareItineraryHandoff(spec(),selectedIds());const times=prepared.version===1?[prepared.payload.due]:[...prepared.payload.items.map(item=>item.due),prepared.payload.departure?.due,prepared.payload.return?.due].filter(Number.isFinite);if(Math.min(...times)<Date.now())throw Error('有已过去的提醒时间，请修改出发日或取消选择这些安排。');
     const target=packages.find(item=>item.package===section.querySelector('[data-package]').value);
     if(target){if(prepared.version>=2&&!(Number(target.batchVersion)>=2))throw Error('这个办了么版本尚未接入批量行程，请更新后再发送。现在仍可用每项旁的按钮逐项添加行程，或导出日历。');const count=prepared.version===1?1:prepared.payload.items.length+(prepared.payload.departure?1:0)+(prepared.payload.return?1:0);await Client.sendReminder(prepared.text,target.package);if(alive())feedback(status,prepared.version===1?'已打开办了么，请在那里核对并确认。':'已一次发送 '+count+' 项免费行程，请在办了么核对后统一保存。服务没有包含在内。','pending');}
     else{if(window.AndroidClient)await Client.copyText(prepared.text);else await navigator.clipboard.writeText(prepared.text);if(alive())feedback(status,'已复制免费行程安排。在支持行程握手的办了么中粘贴后核对。包车、旅拍等服务不在其中。','success');}
    }catch(err){if(err.name==='ItineraryGap'&&alive())paintAsk(err.missing,err.message);if(alive())feedback(status,err.message,err.name==='AbortError'?'neutral':'error');}finally{working=false;batch.classList.remove('ui-busy');if(alive())sync();}
   };
   exporter.onclick=async()=>{if(working||exporter.disabled||!alive())return;working=true;exporter.classList.add('ui-busy');feedback(status,'正在整理日历…','progress');sync();
    try{const current=guide(),tasks=[...current.departureTasks,...current.planTasks,...current.returnTasks];if(!tasks.length)throw Error('请先选择要导出的免费行程安排。');const blob=new Blob([TravelTransfer.calendar(tasks,book.title)],{type:'text/calendar'});await RoamindShare.exportFiles([{blob,filename:RoamindShare.filename(book.title)+'.ics'}],{mode:'save',title:book.title});if(alive())feedback(status,'已交给系统保存免费行程。付费服务没有写入这份日历。','pending');}
    catch(err){if(err.name==='ItineraryGap'&&alive())paintAsk(err.missing,err.message);if(alive())feedback(status,err.message,err.name==='AbortError'?'neutral':'error');}finally{working=false;exporter.classList.remove('ui-busy');if(alive())sync();}
   };
   sync();
   (async()=>{let failed=false;try{packages=window.AndroidClient?await Client.reminderApps():[];}catch{failed=true;packages=[];}if(!alive())return;packages=Array.isArray(packages)?packages:[];detecting=false;section.querySelector('.rt-target').setAttribute('aria-busy','false');targetStatus.classList.remove('ui-busy');
    feedback(targetStatus,packages.length?(packages.some(item=>Number(item.batchVersion)>=2)?'办了么可以接收免费行程安排。包车、旅拍等服务不会一起发送。':'已找到办了么。批量行程需要新版接口；当前可逐项添加免费行程，或导出日历。'):failed?'暂时无法检查应用。仍可复制行程安排或导出日历。':'未检测到办了么，可复制行程安排或导出日历。',packages.length?'info':failed?'error':'warning');
    const field=section.querySelector('[data-package-field]'),picker=field.querySelector('select');picker.innerHTML=packages.map(item=>'<option value="'+clean(item.package)+'">'+clean(item.name)+'</option>').join('');field.hidden=packages.length<2;sync();
   })();
  },{kind:'reminders',beforeClose:()=>{live=false;},onClose:()=>{live=false;},...(back?{back:()=>{live=false;back();}}:{})});
 }
 return {open};
})();
