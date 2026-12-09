/* Reviewed reminder preview. The pure service owns all three-tier filtering;
   this UI never writes an itinerary or opens another app without a button. */
window.RoamindReminders=(()=>{
 const drafts=new Map(),tiers={preflight:'行前准备',morning_brief:'每天一条简报',hard_anchor:'固定预约提醒'};
 const currentOwner=()=>{try{if(!window.RoamindAccount?.authenticated)return '';if(window.YouyouDrafts?.currentOwner)return YouyouDrafts.currentOwner();if(window.YouyouContext?.currentOwner)return YouyouContext.currentOwner();const p=client()?.profile?.();if(p){if(p.preview||!p.signed&&!(p.demo&&p.demoSigned)||p.signed&&!p.owner)return '';return JSON.stringify([client().origin||p.base||'',p.signed?p.owner:'local-demo',!!p.signed,!!p.demo,!!p.demoSigned]);}return !window.AndroidClient?'browser-demo:'+location.origin:'';}catch{return '';}};
 const service=()=>window.banlemeSyncService;
 const client=()=>typeof Client==='undefined'?null:Client;
 const element=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;};
 const feedback=(node,text,tone='info')=>{node.textContent=text;node.dataset.tone=tone;};
 const fingerprint=id=>JSON.stringify([JourneyBooks.planVersion(id),JourneyBooks.get(id)?.aiSummaries?.pre??null]);
 function ownBook(book,owner){
  if(!book||book.fieldSample||!owner)return false;
  const profile=client()?.profile?.()||{},ids=[book.owner,book.owner_id,book.author_id,book.customer_id,book.author?.id].filter(v=>v!==undefined&&v!==null&&v!=='');
  if(ids.some(id=>id!==owner&&id!==profile.owner))return false;
  if(!ids.length&&(book.shared===true||book.journey_id))return false;
  return true;
 }
 function open({journeyId,back}={}){
  if(!window.RoamindAccount?.authenticated)return requireSignedIn(()=>open({journeyId,back}),{v:1,action:'reminders',id:journeyId});
  if(typeof guardEditor==='function'&&guardEditor(()=>open({journeyId,back}),'navigate'))return;
  const owner=currentOwner(),book=JourneyBooks.get(journeyId);
  if(!ownBook(book,owner))return toast(book?.fieldSample?'请先把样例复制为自己的行程，再选择提醒。':'这趟行程已不可用，请打开自己的行程后重试。',undefined,'warning');
  if(!service())return toast('提醒工具还未准备好，请重新打开。',undefined,'warning');
  let initialPreparation='';try{initialPreparation=service().preparationText?.(book)||service().DEFAULTS?.preparationText||'';}catch(error){return toast(error.message||'已保存的行前提示暂时无法读取，请先核对内容。',undefined,'warning');}
  const key=owner+'\n'+journeyId;let sourceVersion=fingerprint(journeyId),live=true,guard=null;
  const dispose=()=>{live=false;guard?.dispose();};
  openSheet('同步关键提醒到办了么','<section class="rt-reminders bl-reminders"><div class="rt-scroll bl-scroll"><h3 class="rt-journey-name"></h3><p class="bl-intro">一份行前准备、每天一条简报，再加固定预约。随缘地点留在简报里。</p><form class="bl-options"><details class="rt-settings" '+(book.startDate?'':'open')+'><summary>调整日期与提醒<span data-settings-summary></span></summary><div class="bl-option-grid"><label>出发日<input name="startDate" data-reminder-start type="date" required></label><label>晨间简报<input name="wakeTime" data-bl-wake type="time" required></label><label>预约提前量（分钟）<input name="leadMinutes" data-bl-lead type="number" min="0" max="1440" step="1" required inputmode="numeric"></label></div><p class="bl-hint">日期仅用于本次预览，不会改动行程。时间按手机当前时区生成。</p><label class="bl-preparation">行前准备清单<textarea name="preparationText" data-bl-preparation rows="3" maxlength="2000" placeholder="每行写一项要带或要核对的事情"></textarea></label><button class="bl-button bl-secondary" type="button" data-bl-save-preview>保留本次调整</button></details></form><div class="rt-target" aria-busy="true"><p data-target-status role="status" data-tone="progress">正在检查办了么联动…</p><button type="button" class="bl-button bl-secondary" data-bl-detect hidden>重新检查</button></div><div class="bl-selection-tools"><span data-selection-count></span><button type="button" class="bl-button bl-secondary" data-select-all>全选</button><button type="button" class="bl-button bl-secondary" data-select-none>全不选</button></div><div class="bl-notices" data-bl-notices></div><button type="button" class="bl-button bl-secondary" data-bl-rebuild hidden>重新生成预览</button><div class="bl-task-list" data-bl-tasks></div><p class="bl-calendar-help" data-bl-calendar-help hidden>逐条点击“编辑日历提醒”。每次打开一条日历编辑页面，请核对提醒时间后保存。</p></div><footer class="bl-footer"><button type="button" class="bl-button bl-primary" data-send-batch disabled>同步关键提醒到办了么</button><div class="bl-fallback"><button type="button" class="bl-button bl-secondary" data-bl-copy>复制纯文本日程</button><button type="button" class="bl-button bl-secondary" data-bl-calendar-toggle>写入系统日历</button></div><p class="bl-status" role="status" aria-live="polite">先核对并勾选需要的提醒。</p></footer></section>',host=>{
   const section=host.querySelector('.bl-reminders'),form=section.querySelector('form'),fields=form.elements,status=section.querySelector('.bl-status'),target=section.querySelector('[data-target-status]'),tasksHost=section.querySelector('[data-bl-tasks]'),rebuildButton=section.querySelector('[data-bl-rebuild]');
   section.querySelector('.rt-journey-name').textContent=book.title;
   const choices=new Map(),rowStatuses=new Map();let preview=null,working=false,detecting=false,supported=null,calendarAvailable=true,calendarMode=false,stale=false,buildError='',detectEpoch=0,automaticPreparation=initialPreparation;
   const alive=()=>live&&section.isConnected&&section.closest('dialog')?.open&&!section.closest('dialog').dataset.closing&&currentOwner()===owner;
   const nowBook=()=>{const value=JourneyBooks.get(journeyId);if(!ownBook(value,owner))throw Error('行程或账号已变化，请重新打开自己的行程。');return value;};
   const readOptions=()=>({startDate:fields.startDate.value,wakeTime:fields.wakeTime.value,leadMinutes:Number(fields.leadMinutes.value),preparationText:fields.preparationText.value});
   const selectedIds=()=>preview?.tasks.filter(task=>choices.get(task.external_id)===true&&!disabled().has(task.external_id)).map(task=>task.external_id)||[];
   const disabled=()=>new Map((preview?.disabled||[]).map(item=>[item.external_id,item.reason]));
   const read=()=>({options:readOptions(),selected:[...choices.entries()]});
   function write(value){
    const options=value?.options||{};for(const name of ['startDate','wakeTime','leadMinutes','preparationText'])if(Object.hasOwn(options,name))fields[name].value=String(options[name]??'');
    choices.clear();if(Array.isArray(value?.selected))for(const pair of value.selected)if(Array.isArray(pair)&&typeof pair[0]==='string'&&typeof pair[1]==='boolean')choices.set(pair[0],pair[1]);build();
   }
   function remember(){if(!alive())return false;drafts.set(key,{sourceVersion,value:read()});if(drafts.size>20)drafts.delete(drafts.keys().next().value);feedback(status,'本次调整已保留在当前会话，尚未发送。','neutral');return true;}
   function invalidate(message){stale=true;rebuildButton.hidden=false;feedback(status,message||'行程已变化，请重新生成并核对预览。','warning');paint();}
   function taskTime(task){const iso=task.trigger_time_iso||'',clock=iso.slice(0,16).replace('T',' '),zone=iso.match(/(?:Z|[+-]\d\d:\d\d)$/)?.[0]||'';return clock+(zone?' · UTC'+(zone==='Z'?'+00:00':zone):'')+(task.tier==='hard_anchor'?' · '+(task.remind_before_minutes?'提前 '+task.remind_before_minutes+' 分钟':'准时提醒'):'');}
   function render(){
    tasksHost.replaceChildren();const unavailable=disabled(),groups=new Map();
    for(const task of preview?.tasks||[]){if(!groups.has(task.tier))groups.set(task.tier,[]);groups.get(task.tier).push(task);}
    for(const [tier,tasks] of groups){
     const group=element('section','bl-tier');group.dataset.blTier=tier;group.append(element('h4','',(tiers[tier]||'行前准备')+' · '+tasks.length+' 条'));
     for(const task of tasks){
      const row=element('article','bl-task');row.dataset.blTask=task.external_id;row.dataset.tier=tier;
      const label=element('label','bl-task-select'),check=element('input');check.type='checkbox';check.value=task.external_id;check.dataset.blSelect='';check.checked=choices.get(task.external_id)===true&&!unavailable.has(task.external_id);check.disabled=unavailable.has(task.external_id);check.setAttribute('aria-label','选择提醒：'+task.title);
      const copy=element('span','bl-task-copy');copy.append(element('strong','',task.title),element('small','',taskTime(task)));label.append(check,copy);row.append(label);
      if(task.notes)row.append(element('p','bl-task-notes',task.notes));
      if(unavailable.has(task.external_id))row.append(element('p','bl-task-disabled',unavailable.get(task.external_id)));
      const calendar=element('button','bl-button bl-secondary','编辑日历提醒');calendar.type='button';calendar.dataset.blCalendar=task.external_id;calendar.onclick=()=>deliver('calendar',task.external_id);row.append(calendar);
      const rowStatus=element('p','bl-row-status',rowStatuses.get(task.external_id)||'');rowStatus.dataset.blRowStatus='';rowStatus.setAttribute('role','status');row.append(rowStatus);group.append(row);
     }
     tasksHost.append(group);
    }
    if(!groups.size)tasksHost.append(element('p','bl-empty',buildError||'当前还没有可提醒的安排，请先核对出发日。'));
    const notices=section.querySelector('[data-bl-notices]');notices.replaceChildren();for(const notice of preview?.notices||[]){const text=typeof notice==='string'?notice:notice.message;if(text)notices.append(element('p','',text));}
    paint();
   }
   function paint(){
    if(!alive())return;const selected=selectedIds(),can=!!selected.length&&!stale&&!buildError;
    section.querySelector('[data-selection-count]').textContent='已选 '+selected.length+' 条提醒';
    section.querySelector('[data-send-batch]').disabled=working||detecting||supported!==true||!can;
    section.querySelector('[data-bl-copy]').disabled=working||!can;
    section.querySelector('[data-bl-calendar-toggle]').disabled=working||!can||!calendarAvailable;
    section.querySelector('[data-bl-calendar-toggle]').textContent=calendarMode?'收起日历入口':'写入系统日历';
    section.querySelector('[data-bl-calendar-help]').hidden=!calendarMode;
    for(const input of form.querySelectorAll('input,textarea,button'))input.disabled=working;
    for(const node of section.querySelectorAll('[data-bl-select]'))node.disabled=working||stale||disabled().has(node.value);
    for(const node of section.querySelectorAll('[data-bl-calendar]')){node.hidden=!calendarMode||!selected.includes(node.dataset.blCalendar);node.disabled=working||!can||!calendarAvailable;}
    section.querySelector('[data-select-all]').disabled=working||stale||!preview?.tasks.length;section.querySelector('[data-select-none]').disabled=working||!selected.length;
    rebuildButton.disabled=working;section.querySelector('[data-bl-detect]').disabled=working||detecting;
    section.querySelector('[data-settings-summary]').textContent=(fields.startDate.value||'出发日待定')+' · 简报 '+fields.wakeTime.value+' · 预约提前 '+fields.leadMinutes.value+' 分钟';
   }
   function build({renew=false}={}){
    if(!alive())return;
    try{
     const latest=nowBook(),version=fingerprint(journeyId);if(!renew&&version!==sourceVersion){invalidate();return;}
     if(renew){sourceVersion=version;stale=false;rebuildButton.hidden=true;section.querySelector('.rt-journey-name').textContent=latest.title;const next=service().preparationText?.(latest)||service().DEFAULTS?.preparationText||'';if(fields.preparationText.value===automaticPreparation)fields.preparationText.value=next;automaticPreparation=next;}
     if(!fields.startDate.value||!fields.wakeTime.value||fields.leadMinutes.value===''||!fields.leadMinutes.validity.valid)throw Error('请填写有效的出发日、晨间简报时间和提前分钟数。');
     preview=service().build(latest,{...readOptions(),now:Date.now()});buildError='';
     for(const task of preview.tasks||[])if(!choices.has(task.external_id))choices.set(task.external_id,!disabled().has(task.external_id));
     render();if(renew)feedback(status,'预览已更新，请再次核对所选提醒。','neutral');
    }catch(error){preview=null;buildError=error.message||'暂时无法生成提醒预览。';feedback(status,buildError,'warning');render();}
   }
   function verifiedPayload(ids){
    if(!alive())throw Error('页面或账号已变化，请重新打开。');const latest=nowBook();
    if(stale||fingerprint(journeyId)!==sourceVersion){invalidate();throw Error('行程已变化，请重新生成并核对预览。');}
    if(!preview||buildError)throw Error(buildError||'请先生成提醒预览。');
    let checked;try{const fresh=service().build(latest,{...readOptions(),now:Date.now()});checked=service().payload(fresh,ids||selectedIds(),{now:Date.now()});}catch(error){invalidate((error.message||'提醒时间已变化。')+' 请重新生成并核对预览。');throw error;}
    const shown=service().payload(preview,ids||selectedIds());if(JSON.stringify(checked)!==JSON.stringify(shown)){invalidate('提醒内容已变化，请重新生成并核对预览。');throw Error('提醒内容已变化，请重新生成并核对预览。');}
    if(!checked.tasks.length)throw Error('请至少选择一条提醒。');return checked;
   }
   async function detect(){
    if(!alive()||detecting)return;detecting=true;const epoch=++detectEpoch;section.querySelector('.rt-target').setAttribute('aria-busy','true');feedback(target,'正在检查办了么联动…','progress');paint();
    try{
     const result=await client()?.banleme('status',{});if(!alive()||epoch!==detectEpoch)return;
     if(typeof result?.supported!=='boolean')throw Error('暂时无法检查应用，仍可使用文本或日历入口。');
     supported=result.supported;calendarAvailable=result.calendar_available!==false;feedback(target,supported?'可以打开办了么接收所选提醒，请在接收端核对并保存。':'未检测到支持联动的办了么 App',supported?'info':'warning');section.querySelector('[data-bl-detect]').hidden=supported;
    }catch(error){if(alive()&&epoch===detectEpoch){supported=null;feedback(target,error.message||'暂时无法检查应用，仍可复制纯文本日程。','warning');section.querySelector('[data-bl-detect]').hidden=false;}}
    finally{detecting=false;if(alive()){section.querySelector('.rt-target').setAttribute('aria-busy','false');paint();}}
   }
   async function deliver(kind,id){
    if(working||!alive())return;if(kind==='send'&&supported!==true)return;
    let payload;try{payload=verifiedPayload(id?[id]:undefined);}catch(error){feedback(status,error.message,'warning');return;}
    working=true;feedback(status,kind==='copy'?'正在复制所选日程…':kind==='calendar'?'正在打开这一条日历编辑…':'正在打开办了么…','progress');paint();
    try{
     if(kind==='copy'){const text=service().plainText(payload);if(client())await client().copyText(text);else await navigator.clipboard.writeText(text);if(!alive())return;feedback(status,'已复制所选纯文本日程，可粘贴后核对。','success');}
     else{
      const result=await client()?.banleme(kind==='send'?'send':'calendar',kind==='calendar'?payload.tasks[0]:payload);if(!alive())return;
      if(result?.opened!==true){if(kind==='send'&&result?.supported===false){supported=false;feedback(target,'未检测到支持联动的办了么 App','warning');section.querySelector('[data-bl-detect]').hidden=false;}throw Error(result?.message||(kind==='calendar'?'未找到可用的日历编辑器，可先复制纯文本日程。':'暂时未能打开办了么，可使用下方的文本或日历入口。'));}
      const message=kind==='calendar'?'已打开日历编辑，请核对提醒时间并保存。':'已打开办了么，请核对所选提醒并保存。';feedback(status,message,'pending');if(id){rowStatuses.set(id,message);const row=[...tasksHost.querySelectorAll('[data-bl-task]')].find(row=>row.dataset.blTask===id);if(row)row.querySelector('[data-bl-row-status]').textContent=message;}
     }
     guard?.saved();
    }catch(error){if(alive())feedback(status,error.message||'这次没有打开，请重试。','warning');}
    finally{working=false;paint();}
   }
   fields.startDate.value=book.startDate||'';fields.wakeTime.value='08:30';fields.leadMinutes.value='45';fields.preparationText.value=automaticPreparation;
   form.onsubmit=event=>event.preventDefault();
   section.querySelector('[data-send-batch]').onclick=()=>deliver('send');section.querySelector('[data-bl-copy]').onclick=()=>deliver('copy');
   section.querySelector('[data-bl-calendar-toggle]').onclick=()=>{if(working||!alive())return;try{verifiedPayload();}catch(error){feedback(status,error.message,'warning');return;}calendarMode=!calendarMode;paint();if(calendarMode){feedback(status,'逐条点击日历入口，每次只打开一条编辑页面。','neutral');tasksHost.querySelector('[data-bl-calendar]:not([hidden])')?.scrollIntoView({block:'nearest'});}};
   section.querySelector('[data-select-all]').onclick=()=>{for(const task of preview?.tasks||[])choices.set(task.external_id,!disabled().has(task.external_id));render();};
   section.querySelector('[data-select-none]').onclick=()=>{for(const task of preview?.tasks||[])choices.set(task.external_id,false);render();};
   section.addEventListener('change',event=>{if(event.target.matches('[data-bl-select]')){choices.set(event.target.value,event.target.checked);paint();}else if(form.contains(event.target))build();});
   fields.preparationText.addEventListener('input',()=>build());
   section.querySelector('[data-bl-detect]').onclick=detect;rebuildButton.onclick=()=>build({renew:true});
   section.querySelector('[data-bl-save-preview]').onclick=()=>{if(remember())guard?.saved();};
   build();const saved=drafts.get(key);if(saved?.sourceVersion===sourceVersion)write(saved.value);else drafts.delete(key);
   guard=JournalEditor.protectForm(form,{draft:false,read,write,status,title:'这份提醒预览还在调整',message:'保留本次调整后再离开。此操作不会发送提醒，也不会改动行程。',save:remember});
   detect();
  },{kind:'reminders',beforeClose:reason=>currentOwner()===owner?guard?.requestLeave(reason):true,onClose:dispose,onDispose:dispose,...(back?{back:()=>guard?guard.run(back,'back'):back()}:{})});
 }
 return {open};
})();
