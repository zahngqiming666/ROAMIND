/* Local itinerary workspace. Source references stay attached when an entry is rescheduled. */
window.ItineraryView=(()=>{
 const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
 const kinds={route:'精选路线',service:'在地服务',activity:'自定安排'};
 const shapes={
  back:'<path d="m14 5-7 7 7 7"/>',share:'<path d="M12 14V3m-4 4 4-4 4 4M6 11v8a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-8"/>',
  calendar:'<rect x="3.5" y="5.5" width="17" height="15" rx="3"/><path d="M8 3v5m8-5v5M4 11h16"/>',
  pen:'<path d="m14.5 5.5 4 4M4 20l4.2-1 11-11a2.8 2.8 0 0 0-4-4l-11 11z"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',pin:'<path d="M19 9c0 5-7 11.5-7 11.5S5 14 5 9a7 7 0 1 1 14 0Z"/><circle cx="12" cy="9" r="2.2"/>',
  next:'<path d="m9 6 6 6-6 6"/>',bell:'<path d="M5 17h14l-2-3V9a5 5 0 0 0-10 0v5l-2 3ZM10 20h4"/>'
 };
 const icon=name=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+shapes[name]+'</svg>';
 const byDay=(plan,id)=>plan.entries.filter(entry=>entry.dayId===id);
 const fuzzySlots={morning:'上午',afternoon:'下午',evening:'晚上',anytime:'随时'};
 const dayNumber=n=>'第 '+(n+1)+' 天';
 const option=(value,label)=>'<option value="'+escape(value)+'">'+escape(label)+'</option>';
 const feedback='<p class="it-form-status" role="status" data-tone="neutral" aria-live="polite"></p>';
 const tell=(element,message,tone='error')=>{if(element){element.textContent=message;element.dataset.tone=tone;element.dataset.error=String(tone==='error')}};
 function currentOwner(){
  try{
   if(window.RoamindAccount&&!RoamindAccount.authenticated)return '';
   if(window.YouyouDrafts?.currentOwner)return YouyouDrafts.currentOwner();
   if(typeof Client!=='undefined'){const p=Client.profile();return JSON.stringify([Client.origin||p.base||'',p.owner||'local-demo',!!p.signed,!!p.demo,!!p.demoSigned]);}
   return window.RoamindAccount?.authenticated?'browser-demo:'+location.origin:'';
  }catch{return '';}
 }
 let active=null;
 function mount(holder,id,actions={}){
  const mountedOwner=currentOwner();
  const getBook=()=>JourneyBooks.get(id);
  if(!getBook()){holder.textContent='当前设备找不到这趟行程。';return}
  try{Promise.resolve(window.widgetBridge?.selectTrip(id)).catch(()=>{});}catch{}
  const root=document.createElement('section');root.className='it-plan';root.dataset.itineraryView=id;root.setAttribute('aria-label','我的行程安排');holder.replaceChildren(root);
  const original=ItineraryState.read(getBook());
  let selected=original.days[0]?.id||'',pending=original.entries.length>0&&original.entries.every(e=>!e.dayId);
  let railPos=0,panePos=0,activeForm=null,renderedIndex=0,changing=false;
  const getPlan=()=>ItineraryState.read(getBook());
  const heroImage=window.PlanIndex?.cover(getBook())||mediaArt['trip-map']||'/art/trip-map.webp';
  function sourceFor(book,entry){return (entry.kind==='route'?book.routes:entry.kind==='service'?book.services:[])?.find(r=>r.id===entry.refId)}
  function card(book,e){
   const source=sourceFor(book,e),detail=e.place&&e.place!==e.title?e.place:'';
   const role=e.kind==='service'?'service':window.TravelTransfer?.legRole(e)||(e.leg==='departure'||e.leg==='return'?e.leg:'plan');
   const sourceLabel=source?.provider&&source.provider!==e.title?source.provider:'';
   const secondary=detail||e.note||(role==='departure'?'出发':role==='return'?'返程':role==='service'?sourceLabel:'');
   const fixed=e.node_type==='hard_anchor',state=e.status,clock=fixed?'<time>'+escape(e.exact_time)+'</time>':'<span class="it-no-time">'+escape(fuzzySlots[e.fuzzy_slot]||fuzzySlots.anytime)+'</span>';
   const control=(action,label,description,extra='')=>'<button type="button" data-it-set-state="'+action+'" data-it-state-entry="'+escape(e.id)+'" aria-label="'+escape(description+'：'+e.title)+'"'+extra+'>'+label+'</button>';
   const done=state==='done',skipped=state==='skipped';
   const controls=skipped?control('pending','恢复安排','恢复安排'):control(done?'pending':'done',done?'✓ 去了':'去了',done?'恢复为待去':'标记去了',' aria-pressed="'+done+'"')+control('skipped','随缘跳过','随缘跳过');
   return '<li class="it-stop" data-it-kind="'+escape(e.kind)+'" data-it-leg="'+escape(role)+'" data-it-state="'+escape(state)+'" data-it-node-type="'+escape(e.node_type)+'"><button type="button" class="it-item" data-it-entry="'+escape(e.id)+'" aria-label="编辑安排：'+escape(e.title)+'">'+
    '<span class="it-clock">'+clock+'</span><span class="it-track" aria-hidden="true"></span><span class="it-item-body"><strong>'+escape(e.title)+'</strong>'+
    '<small class="it-node-label">'+(skipped?'随缘跳过':fixed?'固定时间':'随缘安排')+'</small>'+
    (secondary?'<span class="'+(detail?'it-item-place':'it-excerpt')+'">'+(detail?icon('pin'):'')+escape(secondary)+'</span>':'')+'</span>'+icon('next')+'</button><div class="it-state-actions" role="group" aria-label="'+escape(e.title+'的状态')+'">'+controls+control('postpone','挪到明天','挪到明天',e.dayId?'':' disabled title="先为这项安排选择日期"')+'</div></li>';
  }
  function render(restore=false){
   if(!holder.contains(root))return;
   const book=getBook(),plan=getPlan();
   if(!plan.days.some(d=>d.id===selected))selected=plan.days[0]?.id||'';
   const index=plan.days.findIndex(d=>d.id===selected),day=plan.days[index],list=ItineraryState.sortEntries(byDay(plan,pending?'':selected));
   renderedIndex=index;
   const unscheduled=byDay(plan,'').length;
   const rail=plan.days.map((d,i)=>{const exact=ItineraryModel.dateFor(book.startDate,i);
    return '<button type="button" data-it-day="'+escape(d.id)+'" aria-current="'+(selected===d.id)+'" aria-label="'+escape(dayNumber(i)+(d.title?' '+d.title:'')+(exact?' '+exact:''))+'"><b>'+dayNumber(i)+'</b>'+(exact?'<small>'+escape(exact.slice(5).replace('-','.'))+'</small>':'')+'</button>';
   }).join('');
   const label=pending?'待安排行程':day?.title||dayNumber(Math.max(0,index));
   const firstDate=ItineraryModel.dateFor(book.startDate,0),endDate=ItineraryModel.dateFor(book.startDate,plan.days.length-1);
   const monthDay=value=>Number(value.slice(5,7))+'月'+Number(value.slice(8,10))+'日';
   const dateRange=firstDate?firstDate.slice(0,4)+'年'+monthDay(firstDate)+(endDate&&endDate!==firstDate?' – '+(endDate.slice(0,4)!==firstDate.slice(0,4)?endDate.slice(0,4)+'年':'')+monthDay(endDate):''):'设置出发日';
   const placeText=(book.destinations||[]).filter(Boolean).join(' · ');
   root.innerHTML='<header class="it-nav"><button type="button" data-it-back aria-label="返回">'+icon('back')+'</button><strong>行程安排</strong><span class="it-nav-end">'+
    (actions.share?'<button type="button" data-it-share aria-label="分享行程">'+icon('share')+'</button>':'')+'</span></header>'+
    '<div class="it-layout'+(pending?' it-pending':'')+'"><section class="it-pane" tabindex="-1"><div class="it-content"><section class="it-hero"><img class="it-landscape" alt="" decoding="async"><div class="it-hero-type">'+
    '<button type="button" data-it-meta aria-label="编辑行程名称和出发日期">'+icon('calendar')+'<span>'+escape(dateRange)+'</span></button>'+
    '<h1><button type="button" class="it-title-open" data-it-title aria-label="查看和编辑行程：'+escape(book.title)+'"><span>'+escape(book.title)+'</span>'+icon('pen')+'</button></h1>'+
    (placeText?'<p class="it-destinations">'+escape(placeText)+'</p>':'')+'</div></section>'+
    '<button type="button" class="it-reminder-link" data-it-reminders>'+icon('bell')+'<span>同步关键提醒到办了么</span>'+icon('next')+'</button>'+
    '<nav class="it-tabs" aria-label="安排行程"><button type="button" data-it-tab="days" aria-pressed="'+(!pending)+'">每日安排</button><button type="button" data-it-tab="pending" aria-pressed="'+pending+'">待安排'+(unscheduled?'<span>'+unscheduled+'</span>':'')+'</button></nav>'+
    (!pending?'<nav class="it-days" aria-label="按天选择">'+rail+'<button type="button" data-it-add-day aria-label="添加一天">'+icon('plus')+'<small>添加一天</small></button></nav>':'')+
    '<section class="it-agenda"><header class="it-section-head"><div><h2>'+escape(label)+'</h2>'+
    ((!pending&&day)?'<button type="button" class="it-day-edit" data-it-edit-day aria-label="编辑当天">'+icon('pen')+'</button>':'')+'</div>'+
    '<button type="button" class="it-add" data-it-add>'+icon('plus')+'添加安排</button></header>'+
    (list.length?'<ol class="it-timeline">'+list.map(e=>card(book,e)).join('')+'</ol>':'<div class="it-empty"><p>'+escape(pending?'没有待安排的项目':'当天暂无安排')+'</p>'+(!pending&&unscheduled?'<button type="button" data-it-empty-action>从待安排中选择'+icon('next')+'</button>':'')+'</div>')+'</section>'+
    (actions.journal?'<div class="it-footer-actions"><button type="button" class="it-journal it-journal--secondary" data-it-design>编辑手账排版</button><button class="it-journal it-journal--primary" type="button" data-it-journal>'+(actions.makeJournal?'整理成手账':'查看手账')+icon('next')+'</button></div>':'')+'</div></section></div>';
   root.querySelector('.it-landscape').src=heroImage;
   const pane=root.querySelector('.it-pane'),strip=root.querySelector('.it-days');
   if(restore)pane.scrollTop=panePos;else panePos=0;
   if(strip){strip.scrollLeft=railPos;strip.onscroll=()=>{railPos=strip.scrollLeft}}
   pane.onscroll=()=>{panePos=pane.scrollTop};
   // A horizontal swipe changes day. Vertical scrolling stays native, including
   // when the gesture starts on the card that opens the entry editor.
   if(!pending && plan.days.length>1){
    let start=null;
    pane.addEventListener('touchstart',event=>{
     const touch=event.touches[0];
     start=event.touches.length===1&&!event.target.closest('.it-days,.it-tabs,.it-hero')?{x:touch.clientX,y:touch.clientY}:null;
    },{passive:true});
    pane.addEventListener('touchcancel',()=>{start=null});
    pane.addEventListener('touchend',event=>{
     const origin=start,touch=event.changedTouches[0];start=null;
     if(!origin||!touch)return;
     const dx=touch.clientX-origin.x,dy=touch.clientY-origin.y;
     if(Math.abs(dx)<48||Math.abs(dx)<1.6*Math.abs(dy))return;
     const adjacent=plan.days[index+(dx<0?1:-1)];
     if(!adjacent)return;
     if(event.cancelable)event.preventDefault();
     selected=adjacent.id;render(true);
     showSelectedDay();
    },{passive:false});
   }
  }
  function showSelectedDay(focus=false){
   const strip=root.querySelector('.it-days'),button=strip?.querySelector('[aria-current=true]');
   if(!button)return;
   const row=strip.getBoundingClientRect(),choice=button.getBoundingClientRect();
   if(choice.left<row.left)strip.scrollLeft+=choice.left-row.left;
   else if(choice.right>row.right)strip.scrollLeft+=choice.right-row.right;
   if(focus)button.focus({preventScroll:true});
  }
  function modal(title,markup,ready,key){
   let guard=null,refreshPending=false;
   const flush=()=>{if(refreshPending){refreshPending=false;render(true);showSelectedDay()}};
   openSheet(title,markup,host=>{
    const f=host.querySelector('form'),hooks=ready(host),status=f.querySelector('[role=status]');
    const fields=()=>[...f.elements].filter(el=>el.name),read=()=>Object.fromEntries(fields().filter(el=>!el.disabled).map(el=>[el.name,el.type==='checkbox'?el.checked:el.value]));
    const write=value=>{
     for(const el of fields()){if(Object.hasOwn(value,el.name)){if(el.type==='checkbox')el.checked=value[el.name]===true;else{if(el.tagName==='SELECT'&&value[el.name]&&![...el.options].some(option=>option.value===String(value[el.name])))el.add(new Option('原选择已不可用',String(value[el.name])));el.value=String(value[el.name]??'');}}}
     if(f.elements.fixed&&!Object.hasOwn(value,'fixed')&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value.time||''))f.elements.fixed.checked=true;
     f.elements.dayId?.dispatchEvent(new Event('change'));if(f.elements.position&&Object.hasOwn(value,'position'))f.elements.position.value=String(value.position);f.elements.fixed?.dispatchEvent(new Event('change'));
     if(f.elements.note?.value)f.elements.note.closest('details').open=true;
    };
    guard=JournalEditor.protectForm(f,{key:'roamind.itinerary-edit.v1.'+id+'/'+key,read,write,status,title:title+'还没保存',message:'离开前可保存安排或保留草稿。',save:()=>{
     if(!f.reportValidity())return '请填写必填项。';
     return hooks.save();
    }});
    activeForm={guard,markChanged:()=>{refreshPending=true}};
    let submitting=false;const submit=f.querySelector('[type=submit]');
    f.onsubmit=async event=>{event.preventDefault();if(submitting)return;submitting=true;submit.disabled=true;try{if(await guard.save()){finish(hooks.message);return}}finally{if(!refreshPending){submitting=false;submit.disabled=false}}};
    f.addEventListener('input',()=>tell(status,'','neutral'));
    for(const [selector,go] of hooks.navigate||[]){const button=f.querySelector(selector);if(button)button.onclick=()=>guard.run(async()=>{await closeSheet('navigate');go(id)},'choose-source')}
   },{kind:'itinerary-edit',beforeClose:reason=>guard?.requestLeave(reason),onClose:()=>{guard?.dispose();if(activeForm?.guard===guard)activeForm=null;flush()}});markScreen('I02',title,'panel');
  }
  function save(form,plan,date,title){
   const status=form.querySelector('.it-form-status');
   try{if(JourneyBooks.saveItinerary(id,plan,date,title)){activeForm?.markChanged();return true}}catch(err){tell(status,err.message);return false}
   tell(status,'保存失败，请检查输入和本机剩余空间后重试。');return false;
  }
  function finish(message){activeForm?.guard.saved();closeSheet('saved');toast(message,undefined,'success')}
  function meta(){
   const book=getBook();
   modal('编辑行程','<form class="it-form" data-it-meta-form><label>行程名称<textarea name="title" required maxlength="60" rows="'+Math.max(1,Math.ceil(book.title.length/16))+'">'+escape(book.title)+'</textarea></label>'+
    '<label>出发日期<input type="date" name="startDate" value="'+escape(book.startDate||'')+'"></label><p class="it-hint">修改出发日期会同步调整每日日期。</p>'+feedback+'<button class="it-submit" type="submit">保存行程</button><button class="it-remove" type="button" data-it-delete-trip>删除行程</button>'+removeBox+'</form>',host=>{
    const f=host.querySelector('form');
    const del=f.querySelector('[data-it-delete-trip]');
    if(del)del.onclick=()=>confirmRemoval(f,'删除行程「'+book.title+'」？行程及关联手账将被删除，原始片刻会保留。',()=>{
     if(JourneyBooks.remove(id)){activeForm?.guard.saved();closeSheet('saved');toast('已删除行程「'+book.title+'」',undefined,'neutral');actions.back?.();}
    });
    return {message:'行程已更新',save:()=>{const title=f.elements.title.value.trim();if(!title){tell(f.querySelector('[role=status]'),'请填写行程名称。','warning');return false}
     return save(f,getPlan(),f.elements.startDate.value,title);
    }};
   },'meta');
  }
  function confirmRemoval(form,message,remove){
   const box=form.querySelector('.it-remove-box');box.hidden=false;
   box.querySelector('p').textContent=message;box.querySelector('[data-it-remove-no]').onclick=()=>{box.hidden=true};
   box.querySelector('[data-it-remove-yes]').onclick=remove;box.querySelector('[data-it-remove-no]').focus({preventScroll:true});box.scrollIntoView({block:'nearest'});
  }
  const removeBox='<div class="it-remove-box" hidden role="group" aria-label="确认移除"><p></p><button type="button" data-it-remove-no>取消</button><button type="button" data-it-remove-yes>确认移除</button></div>';
  function editDay(dayId){
   const initial=getPlan(),num=initial.days.findIndex(d=>d.id===dayId),day=initial.days[num];
   if(dayId&&!day)return;
   modal(day?'编辑当天':'添加一天','<form class="it-form" data-it-day-form><label>当天主题<input name="title" maxlength="80" value="'+escape(day?.title||'')+'" placeholder="'+escape(dayNumber(day?num:initial.days.length))+'"></label>'+
    (day&&initial.days.length>1?'<label>日程顺序<select name="position">'+initial.days.map((d,i)=>option(i,dayNumber(i))).join('')+'</select></label>':'')+
    feedback+'<button class="it-submit" type="submit">'+(day?'保存当天安排':'添加一天')+'</button>'+(day&&initial.days.length>1?'<button class="it-remove" type="button" data-it-delete>移除当天</button>'+removeBox:'')+'</form>',host=>{
    const f=host.querySelector('form'),position=f.elements.position;if(position)position.value=String(num);
    const commit=()=>{const plan=getPlan(),dId=dayId||ItineraryModel.newId(),title=f.elements.title.value.trim();
     if(dayId&&!plan.days.some(d=>d.id===dId)){tell(f.querySelector('[role=status]'),'当天已移除，请重新打开行程。','warning');return false}
     plan.days=plan.days.filter(d=>d.id!==dId);plan.days.splice(position?Number(position.value):day?Math.min(num,plan.days.length):plan.days.length,0,{id:dId,title});
     if(!save(f,plan))return false;selected=dId;pending=false;panePos=0;return true;
    };
    const del=f.querySelector('[data-it-delete]');if(del)del.onclick=()=>confirmRemoval(f,'移除当天？其中的项目将移到「待安排」。',()=>{
     const plan=getPlan();if(plan.days.length<=1)return;plan.days=plan.days.filter(d=>d.id!==dayId);for(const e of plan.entries)if(e.dayId===dayId)e.dayId='';
     if(save(f,plan)){pending=true;finish('已移除当天')}
    });
    return {save:commit,message:day?'已更新当天安排':'已添加一天'};
   },'day/'+(dayId||'new'));
  }
  function editEntry(entryId,fromDay,presetLeg){
   const plan=getPlan(),book=getBook(),existing=plan.entries.find(e=>e.id===entryId);
   if(entryId&&!existing)return;
   const preset=presetLeg==='departure'||presetLeg==='return'?presetLeg:'';
   const e=existing||{title:preset==='departure'?'出发':preset==='return'?'返程':'',dayId:fromDay||'',time:'',place:'',address:'',note:'',kind:'activity',refId:'',leg:preset,node_type:'flex_pool',status:'pending',exact_time:null,fuzzy_slot:'anytime',updated_at:0};
   const source=sourceFor(book,e),dayOptions=plan.days.map((d,i)=>option(d.id,dayNumber(i)+(d.title?' · '+d.title:''))).join('');
   const facts=source?[source.title!==e.title?source.title:'',source.provider,source.duration,source.includes,source.priceHint].filter(Boolean):[];
   const legValue=e.kind==='service'?'':(e.leg==='departure'||e.leg==='return'||e.leg==='plan'?e.leg:(window.TravelTransfer?.legRole(e)==='departure'?'departure':window.TravelTransfer?.legRole(e)==='return'?'return':'plan'));
   const legField=e.kind==='service'?'<p class="it-hint">付费服务单独预约，不计入行程提醒。</p>':'<label>在行程中的位置<select name="leg">'+option('plan','行程进行中')+option('departure','出发，早于行程时间')+option('return','返程，晚于行程时间')+'</select></label><p class="it-hint">付费服务需单独预约，不计入行程提醒。</p>';
   modal(existing?'编辑安排':'添加安排','<form class="it-form" data-it-entry-form><label>安排名称<input name="title" required maxlength="1000" value="'+escape(e.title)+'" placeholder="例如：在古镇吃午饭"></label>'+
    '<label class="it-fixed"><input type="checkbox" name="fixed"'+(e.node_type==='hard_anchor'?' checked':'')+'><span>有预约/赶车等固定时间</span></label>'+
    '<div class="it-field-pair"><label>安排在哪天<select name="dayId">'+option('','待安排')+dayOptions+'</select></label><div class="it-time-choice"><label data-it-time-field>固定时间<input type="time" name="time" value="'+escape(e.exact_time||'')+'"></label><label data-it-fuzzy-field>大概时段<select name="fuzzySlot">'+Object.entries(fuzzySlots).map(([value,label])=>option(value,label)).join('')+'</select></label></div></div>'+
    legField+
    '<label>地点<input name="place" maxlength="500" value="'+escape(e.place)+'" placeholder="可选"></label>'+
    '<details class="it-extra"><summary>地址、备注与顺序</summary><label>详细地址<input name="address" maxlength="1000" value="'+escape(e.address||'')+'" placeholder="可选，例如集合入口或门牌号"></label><label>备注<textarea name="note" rows="3" maxlength="2000">'+escape(e.note)+'</textarea></label><label>当天顺序<select name="position"></select></label></details>'+
    (facts.length?'<details class="it-extra"><summary>原'+escape(kinds[e.kind])+'资料</summary><div class="it-facts">'+facts.map(t=>'<p>'+escape(t)+'</p>').join('')+'</div></details>':'')+
    feedback+'<button type="submit" class="it-submit">保存安排</button>'+
    (existing?'<button type="button" class="it-remove" data-it-delete>移除这项安排</button>'+removeBox:'')+
    (!existing&&(actions.browseRoutes||actions.browseServices)?'<div class="it-browse">'+(actions.browseRoutes?'<button type="button" data-it-browse-route>选择精选路线</button>':'')+(actions.browseServices?'<button type="button" data-it-browse-service>选择在地服务</button>':'')+'</div>':'')+'</form>',host=>{
    const f=host.querySelector('form'),fields=f.elements;
    fields.dayId.value=e.dayId;if(fields.leg)fields.leg.value=legValue==='service'?'plan':legValue||'plan';
    fields.fuzzySlot.value=Object.hasOwn(fuzzySlots,e.fuzzy_slot)?e.fuzzy_slot:'anytime';
    const timing=()=>{const fixed=fields.fixed.checked;f.querySelector('[data-it-time-field]').hidden=!fixed;f.querySelector('[data-it-fuzzy-field]').hidden=fixed;fields.time.disabled=!fixed;fields.time.required=fixed;fields.fuzzySlot.disabled=fixed;};
    fields.fixed.onchange=timing;timing();
    function positions(original=false){
     const siblings=byDay(getPlan(),fields.dayId.value),options=siblings.filter(x=>x.id!==entryId);
     fields.position.innerHTML=option('auto','按时间安排')+option('first','排在最前')+options.map(s=>option(s.id,'在「'+s.title+'」之后')).join('');
     if(original&&existing){const pos=siblings.findIndex(x=>x.id===entryId);fields.position.value=pos>0?siblings[pos-1].id:'first'}
    }
    positions(true);fields.dayId.onchange=()=>positions();fields.time.onchange=()=>{fields.position.value='auto'};
    const commit=()=>{
     const latest=getPlan(),target=fields.dayId.value,title=fields.title.value.trim(),status=f.querySelector('[role=status]');
     if(!title){tell(status,'请填写安排名称。','warning');return false}
     if(target&&!latest.days.some(d=>d.id===target)){tell(status,'所选日期已被移除，请重新打开编辑。','warning');return false}
     if(entryId&&!latest.entries.some(item=>item.id===entryId)){tell(status,'这项安排已被移除。','warning');return false}
     const current=latest.entries.find(item=>item.id===entryId)||e,fixed=fields.fixed.checked;
     const leg=current.kind==='service'?'':(fields.leg?.value||'plan'),place=fields.place.value.trim();
     const value={...current,id:entryId||ItineraryModel.newId(),kind:current.kind,refId:current.refId,dayId:target,title,time:fixed?fields.time.value:'',place,location_name:place,address:fields.address.value.trim(),note:fields.note.value.trim(),leg,node_type:fixed?'hard_anchor':'flex_pool',exact_time:fixed?fields.time.value:null,fuzzy_slot:fixed?'anytime':fields.fuzzySlot.value,status:current.status||'pending',updated_at:Math.max(Date.now(),(current.updated_at||0)+1)};
     latest.entries=latest.entries.filter(item=>item.id!==value.id);const siblings=byDay(latest,target),pos=fields.position.value;
     const after=siblings.find(item=>item.id===pos);
     const before=pos==='first'?siblings[0]:pos==='auto'&&value.time?siblings.find(item=>!item.time||item.time>value.time):null;
     let at=latest.entries.length;
     if(before)at=latest.entries.indexOf(before);else if(after)at=latest.entries.indexOf(after)+1;else if(siblings.length)at=latest.entries.indexOf(siblings.at(-1))+1;
     latest.entries.splice(at,0,value);if(!save(f,latest))return false;
     selected=target||selected;pending=!target;panePos=0;return true;
    };
    const del=f.querySelector('[data-it-delete]');if(del)del.onclick=()=>confirmRemoval(f,'从这趟行程中移除「'+e.title+'」？',()=>{
     const latest=getPlan();latest.entries=latest.entries.filter(item=>item.id!==entryId);if(save(f,latest))finish('已移除安排');
    });
    return {save:commit,message:'已保存安排',navigate:[['[data-it-browse-route]',actions.browseRoutes],['[data-it-browse-service]',actions.browseServices]].filter(([,go])=>go)};
   },'entry/'+(entryId||'new'));
  }
  function beginEdit(control,itemId,leg){
   if(window.RoamindAccount&&!RoamindAccount.authenticated)return requireSignedIn(()=>beginEdit(control,itemId,leg),{v:1,action:'edit-journey',id,control,...(itemId?{itemId}:{}),...(leg==='departure'||leg==='return'?{leg}:{})});
   const plan=getPlan();
   if(control==='edit-day'&&!plan.days.some(day=>day.id===itemId)||control==='edit-entry'&&!plan.entries.some(entry=>entry.id===itemId)){toast('找不到这项安排，请重新选择。',undefined,'warning');return false;}
   if(control==='meta')meta();
   else if(control==='add-day')editDay();
   else if(control==='edit-day')editDay(itemId);
   else if(control==='edit-entry')editEntry(itemId,undefined,leg);
   else if(control==='add-entry')editEntry(null,plan.days.some(day=>day.id===itemId)?itemId:'',leg);
   return true;
  }
  function openMomentPrompt(owner){
   if(!owner||currentOwner()!==owner){toast('账号已变化，请重新打开行程。',undefined,'warning');return;}
   const book=getBook();if(!book){toast('这趟行程已不在本机，请重新选择。',undefined,'warning');return;}
   const context=typeof captureContext==='function'?captureContext():null;if(!context)return;
   PhoneCapture.open({...context,bookId:book.id,trip:book.trip||book.id},'new');
  }
  function changeEntry(entryId,action,focus=false){
   if(changing)return;
   if(window.RoamindAccount&&!RoamindAccount.authenticated){requireSignedIn(()=>changeEntry(entryId,action,focus),{v:1,action:'edit-journey',id,control:'edit-entry',itemId:entryId});return;}
   const owner=currentOwner();if(!owner||owner!==mountedOwner){toast('账号已变化，请重新打开行程。',undefined,'warning');return;}
   const book=getBook();if(!book){toast('这趟行程已不在本机。',undefined,'warning');return;}
   changing=true;
   try{
    const result=ItineraryState.change(book,entryId,action,{now:Date.now()});
    if(!JourneyBooks.saveItinerary(id,result.itinerary))throw Error('本机未能保存这次变更，请检查剩余空间后重试。');
    render(true);
    if(focus)root.querySelector('[data-it-state-entry="'+CSS.escape(entryId)+'"]')?.focus({preventScroll:true});
    if(action==='done')toast('顺手记个片刻？',{label:'记一下',run:()=>openMomentPrompt(owner)},'success');
    else if(action==='postpone')toast('已放到明天，随缘再去',{label:'撤销',run:()=>{
     try{if(currentOwner()!==owner)throw Error('账号已变化，请重新打开行程。');const latest=getBook();if(!latest)throw Error('这趟行程已不在本机。');const schedule=ItineraryState.undo(latest,result.undo,{now:Date.now()});if(!JourneyBooks.saveItinerary(id,schedule))throw Error('撤销未能保存，请检查本机空间。');render(true);toast('已放回原来的安排',undefined,'neutral');}
     catch(error){toast(error.message||'安排已经变化，请重新查看。',undefined,'warning');}
    }},'neutral');
    else toast(action==='skipped'?'随缘跳过，想去时再恢复':'已恢复为待去',undefined,'neutral');
   }catch(error){toast(error.message||'这次变更未能保存，请重试。',undefined,'warning');}
   finally{changing=false;}
  }
  active={id,root,beginEdit,refresh:()=>{const latest=getPlan();if(!latest.days.some(d=>d.id===selected))selected=latest.days[renderedIndex]?.id||latest.days[0]?.id||'';render(true);}};
  root.onclick=ev=>{
   const b=ev.target.closest('button');if(!b||!root.contains(b))return;
   if(b.hasAttribute('data-it-set-state')){if(!b.disabled)changeEntry(b.dataset.itStateEntry,b.dataset.itSetState,ev.detail===0);return;}
   if(b.hasAttribute('data-it-back')){actions.back?.();return}
   if(b.hasAttribute('data-it-reminders')){requireSignedIn(()=>RoamindReminders.open({journeyId:id}),{v:1,action:'reminders',id});return}
   if(b.hasAttribute('data-it-share')){if(window.RoamindShare)RoamindShare.open({kind:'journey',id,back:()=>closeSheet()});else actions.share?.(id);return}
   if(b.hasAttribute('data-it-design')){JourneyBooks.designJournal(id,()=>actions.journal(id));return}
   if(b.hasAttribute('data-it-journal')){if(window.RoamindAccount&&!RoamindAccount.authenticated&&actions.makeJournal)requireSignedIn(()=>actions.journal?.(id),{v:1,action:'design-book',id});else actions.journal?.(id);return}
   if(b.hasAttribute('data-it-meta')||b.hasAttribute('data-it-title')){beginEdit('meta');return}
   if(b.hasAttribute('data-it-add-day')){beginEdit('add-day');return}
   if(b.hasAttribute('data-it-edit-day')){beginEdit('edit-day',selected);return}
   if(b.hasAttribute('data-it-entry')){beginEdit('edit-entry',b.dataset.itEntry);return}
   if(b.hasAttribute('data-it-add')){beginEdit('add-entry',pending?'':selected);return}
   if(b.hasAttribute('data-it-empty-action')){if(!pending&&byDay(getPlan(),'').length){pending=true;render()}else beginEdit('add-entry',pending?'':selected);return}
   if(b.hasAttribute('data-it-tab')){
    pending=b.dataset.itTab==='pending';render(true);
    if(ev.detail===0)root.querySelector('[data-it-tab][aria-pressed=true]')?.focus({preventScroll:true});
    return;
   }
   if(b.hasAttribute('data-it-day')){selected=b.dataset.itDay;pending=false;render(true);showSelectedDay(ev.detail===0)}
  };
  render();
 }
 return {mount,refresh:id=>{if(!active?.root.isConnected||active.id!==id)return false;active.refresh();return true;},resumeIntent:value=>active?.root.isConnected&&active.id===value.id?active.beginEdit(value.control||'meta',value.itemId,value.leg):false};
})();
