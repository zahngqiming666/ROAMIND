window.RoamindReminders=(()=>{
 const icon=name=>window.RoamindUI?.icon(name)||'';
 const feedback=(el,text,tone='info')=>{el.textContent=text;el.dataset.tone=tone;};
 function open({journeyId,back}={}){
  if(!window.RoamindAccount?.authenticated)return requireSignedIn(()=>open({journeyId,back}),{v:1,action:'reminders',id:journeyId});
  const book=JourneyBooks.get(journeyId);if(!book)return toast('这趟行程已不在本机。',undefined,'warning');
  const plan=ItineraryModel.read(book);let live=true,packages=[],detecting=true;
  const groups=plan.days.map((day,index)=>({id:day.id,index,title:'第 '+(index+1)+' 天',items:plan.entries.map((entry,i)=>({entry,i})).filter(x=>x.entry.dayId===day.id)}));
  const pending=plan.entries.map((entry,i)=>({entry,i})).filter(x=>!plan.days.some(day=>day.id===x.entry.dayId));
  if(pending.length)groups.push({id:'',index:-1,title:'尚未安排日期',items:pending});
  const rows=group=>group.items.map(({entry:e,i})=>'<article data-reminder-entry="'+i+'"><label class="rt-select"><input type="checkbox" '+(group.index>=0?'checked':'disabled')+'><span><b>'+clean(e.title)+'</b>'+(e.place?'<span>'+clean(e.place)+'</span>':'')+'</span></label><div class="rt-time-actions"><input type="time" value="'+clean(e.time||'09:00')+'" aria-label="'+clean(e.title)+'的提醒时间" '+(group.index<0?'disabled':'')+'><button type="button" data-send disabled>'+icon('bell')+'<span>正在检查…</span></button></div><small class="rt-send-status" role="status" data-tone="info"></small></article>').join('');
  openSheet('行程提醒 · 办了么','<section class="rt-reminders"><div class="rt-scroll"><h3 class="rt-journey-name">'+clean(book.title)+'</h3><div class="rt-reminder-settings"><label class="rt-field">出发日<input type="date" data-reminder-start value="'+clean(book.startDate||'')+'"></label><label>提前提醒<select data-lead><option value="0">准时</option><option value="10">提前 10 分钟</option><option value="30" selected>提前 30 分钟</option><option value="60">提前 1 小时</option></select></label></div><div class="rt-target" aria-busy="true"><p class="ui-status ui-busy" data-target-status role="status" data-tone="progress">正在检查可用的提醒应用…</p><label class="rt-field" data-package-field hidden>发送到<select data-package></select></label></div><details class="rt-help"><summary>'+icon('settings')+'提醒选项与使用说明</summary><label class="rt-field">默认时长<select data-duration><option value="30">30 分钟</option><option value="60" selected>1 小时</option><option value="120">2 小时</option></select></label><p class="rt-note">日期和时间按北京时间（UTC+8）生成。每次向办了么添加一项，请在接收页面核对并保存。也可以将选中的安排导出成日历文件。</p></details><div class="rt-selection-tools"><span data-selection-count></span><button type="button" data-select-all>全选</button><button type="button" data-select-none>取消全选</button></div><div class="rt-reminder-list">'+groups.map((g,index)=>'<details class="rt-day-group" data-day-index="'+g.index+'" '+(index===0?'open':'')+'><summary><span><b>'+clean(g.title)+'</b><small data-day-date>'+clean(g.index<0?'请先在行程中安排日期':ItineraryModel.dateFor(book.startDate,g.index)||'出发日待定')+'</small></span><small data-day-count></small></summary>'+(g.index>=0&&g.items.length?'<div class="rt-day-tools"><button type="button" data-select-day>选中这天</button><button type="button" data-clear-day>取消这天</button></div>':'')+rows(g)+(g.items.length?'':'<p class="rt-note">这一天还没有安排。</p>')+'</details>').join('')+'</div>'+(!plan.entries.length?'<p class="rt-note">行程还没有安排，添加后就能设置提醒。</p>':'')+'</div><footer class="rt-export"><button type="button" class="ra-primary" data-export-calendar disabled>'+icon('calendar')+'<span>导出日历 · 已选 0 项</span></button><p class="rt-status" role="status" data-tone="info">在上方按天选择安排</p></footer></section>',h=>{
   const section=h.querySelector('.rt-reminders'),start=section.querySelector('[data-reminder-start]'),status=section.querySelector('.rt-status'),exporter=section.querySelector('[data-export-calendar]'),targetStatus=section.querySelector('[data-target-status]');let working=false;
   const alive=()=>live&&section.isConnected&&section.closest('dialog')?.open&&!section.closest('dialog').dataset.closing&&RoamindAccount.authenticated;
   const available=()=>[...section.querySelectorAll('[data-reminder-entry] input[type=checkbox]:not(:disabled)')];
   function sync(){
    const boxes=available(),count=boxes.filter(x=>x.checked).length;
    section.querySelector('[data-selection-count]').textContent='已选 '+count+' 项';exporter.querySelector('span').textContent='导出日历 · 已选 '+count+' 项';exporter.disabled=working||!count;
    section.querySelector('[data-select-all]').disabled=working||!boxes.length||count===boxes.length;section.querySelector('[data-select-none]').disabled=working||!count;
    for(const group of section.querySelectorAll('.rt-day-group')){const entries=[...group.querySelectorAll('input[type=checkbox]:not(:disabled)')],selected=entries.filter(x=>x.checked).length;group.querySelector('[data-day-count]').textContent=selected+' / '+entries.length+' 项';const index=Number(group.dataset.dayIndex);if(index>=0)group.querySelector('[data-day-date]').textContent=ItineraryModel.dateFor(start.value,index)||'出发日待定';
     group.querySelector('[data-select-day]')?.toggleAttribute('disabled',working||selected===entries.length);group.querySelector('[data-clear-day]')?.toggleAttribute('disabled',working||!selected);
    }
    for(const row of section.querySelectorAll('[data-reminder-entry]')){const assigned=!row.querySelector('[type=checkbox]').disabled,b=row.querySelector('[data-send]');b.disabled=working||detecting||!assigned;b.querySelector('span').textContent=assigned?(detecting?'正在检查…':packages.length?'添加到办了么':'复制提醒'):'先安排日期';}
   }
   function task(row){const entry=plan.entries[Number(row.dataset.reminderEntry)],day=plan.days.findIndex(d=>d.id===entry.dayId);if(day<0)throw Error('请先给这项安排选择行程日。');return {...TravelTransfer.reminder({entry,date:ItineraryModel.dateFor(start.value,day),time:row.querySelector('[type=time]').value,journeyTitle:book.title,lead:Number(section.querySelector('[data-lead]').value),duration:Number(section.querySelector('[data-duration]').value)}),uid:journeyId+'-'+entry.id};}
   function select(group,checked){for(const input of group.querySelectorAll('[type=checkbox]:not(:disabled)'))input.checked=checked;sync();}
   section.querySelector('[data-select-all]').onclick=()=>select(section,true);section.querySelector('[data-select-none]').onclick=()=>select(section,false);
   for(const group of section.querySelectorAll('.rt-day-group')){group.querySelector('[data-select-day]')?.addEventListener('click',()=>select(group,true));group.querySelector('[data-clear-day]')?.addEventListener('click',()=>select(group,false));}
   section.addEventListener('change',sync);
   for(const row of section.querySelectorAll('[data-reminder-entry]'))row.querySelector('[data-send]').onclick=async e=>{
    const b=e.currentTarget,out=row.querySelector('[role=status]');if(b.disabled||working||!alive())return;working=true;b.classList.add('ui-busy');feedback(out,'正在准备提醒…','progress');sync();
    try{const payload=task(row);if(payload.due<Date.now())throw Error('这个提醒时间已经过去，请修改出发日或时间。');const text=TravelTransfer.taskText(payload);if(packages.length){await Client.sendReminder(text,section.querySelector('[data-package]').value);if(alive())feedback(out,'已打开办了么，请在那里核对并确认。','pending');}else{if(window.AndroidClient)await Client.copyText(text);else await navigator.clipboard.writeText(text);if(alive())feedback(out,'已复制，在办了么中粘贴并确认。','success');}}
    catch(err){if(alive())feedback(out,err.message,err.name==='AbortError'?'neutral':'error');}finally{working=false;b.classList.remove('ui-busy');if(alive())sync();}
   };
   exporter.onclick=async()=>{if(working||exporter.disabled||!alive())return;working=true;exporter.classList.add('ui-busy');feedback(status,'正在整理日历…','progress');sync();
    try{const selected=[...section.querySelectorAll('[data-reminder-entry]')].filter(r=>r.querySelector('[type=checkbox]').checked),tasks=selected.map(task),blob=new Blob([TravelTransfer.calendar(tasks,book.title)],{type:'text/calendar'});await RoamindShare.exportFiles([{blob,filename:RoamindShare.filename(book.title)+'.ics'}],{mode:'save',title:book.title});if(alive())feedback(status,'已交给系统保存，请在日历中核对提醒。','pending');}
    catch(err){if(alive())feedback(status,err.message,err.name==='AbortError'?'neutral':'error');}finally{working=false;exporter.classList.remove('ui-busy');if(alive())sync();}
   };
   sync();
   (async()=>{let failed=false;try{packages=window.AndroidClient?await Client.reminderApps():[];}catch{failed=true;packages=[];}if(!alive())return;packages=Array.isArray(packages)?packages:[];detecting=false;section.querySelector('.rt-target').setAttribute('aria-busy','false');targetStatus.classList.remove('ui-busy');
    feedback(targetStatus,packages.length?'可逐项添加到办了么，也可导出日历。':failed?'暂时无法检查应用。仍可复制提醒或导出日历。':'未检测到办了么，可复制提醒或导出日历。',packages.length?'info':failed?'error':'warning');
    const field=section.querySelector('[data-package-field]'),select=field.querySelector('select');select.innerHTML=packages.map(p=>'<option value="'+clean(p.package)+'">'+clean(p.name)+'</option>').join('');field.hidden=packages.length<2;sync();
   })();
  },{kind:'reminders',beforeClose:()=>{live=false;},onClose:()=>{live=false;},...(back?{back:()=>{live=false;back();}}:{})});
 }
 return {open};
})();
