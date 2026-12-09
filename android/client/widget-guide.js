/* Explicit, two-step launcher setup. This module never requests a pin from a
   creation event, a timer, a resume event, or a status/count response. */
(function(root){
 'use strict';
 const client=()=>typeof Client==='undefined'?null:Client;
 const books=()=>root.JourneyBooks;
 const owner=()=>{try{return root.YouyouDrafts?.currentOwner?.()||'';}catch{return '';}};
 const usable=book=>!!book&&!book.fieldSample&&(book.kind==='plan'||!!book.itinerary);
 const offerable=book=>usable(book)&&book.kind==='plan'&&!/^(?:shared|import|ai-demo):/.test(book.sourcePlan||'');
 const get=id=>{try{return books()?.get?.(id)||null;}catch{return null;}};
 const list=()=>{try{return books()?.list?.().filter(usable)||[];}catch{return [];}};
 const count=value=>Number.isSafeInteger(value)&&value>=0?value:0;
 const requestId=value=>typeof value==='string'&&value.length>0&&value.length<=200?value:'';
 const names={board:'今日游心看板',quick:'游游片刻快记'};
 const instructions='<ol><li>回到手机桌面，长按空白处。</li><li>选择“小组件”或“桌面插件”，找到“游心”。</li><li>把“今日游心看板”和“游游片刻快记”分别拖到桌面。</li></ol>';
 let started=false,active=null;
 const seen=new Set(),offers=new Set();
 function element(tag,className,text){const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;}
 function topDialog(){
  const focused=document.activeElement?.closest?.('dialog[open]');
  if(focused&&!focused.classList.contains('wg-dialog'))return focused;
  return [...document.querySelectorAll('dialog[open]')].filter(d=>!d.classList.contains('wg-dialog')).at(-1)||null;
 }
 function remember(current,id){
  const token=current+'\n'+id;if(seen.has(token))return false;
  const key='roamind.widgets.offered.v1.'+encodeURIComponent(current);
  try{const saved=JSON.parse(sessionStorage.getItem(key)||'[]');if(Array.isArray(saved)&&saved.includes(id)){seen.add(token);return false;}sessionStorage.setItem(key,JSON.stringify([...(Array.isArray(saved)?saved.filter(x=>typeof x==='string'):[]),id].slice(-100)));}catch{}
  seen.add(token);return true;
 }
 function removeOffer(view){view.node.remove();offers.delete(view);}
 function offer(bookId){
  const current=owner(),book=get(bookId);if(!current||!offerable(book)||!remember(current,book.id))return false;
  let attempts=0;
  const place=()=>{
   if(owner()!==current||!offerable(get(book.id)))return;
   if(active?.bookId===book.id)return;
   const dialog=topDialog();if(dialog?.dataset.closing&&attempts++<8){setTimeout(place,40);return;}
   const host=dialog?(dialog.querySelector('[data-widget-guide-host]:not(form)')||dialog.querySelector('.yx-scroll')||dialog.querySelector('#ltSheetBody')||dialog.querySelector('.js-body')||dialog):(document.querySelector('#ltMain [data-widget-guide-host]')||document.querySelector('#ltMain .it-content')||document.getElementById('ltMain'));
   if(!host?.isConnected||host.closest('form,[inert]'))return;
   for(const view of [...offers])if(!view.node.isConnected||view.owner!==current)removeOffer(view);
   const node=element('aside','wg-offer');node.dataset.widgetOffer=book.id;node.setAttribute('aria-label','把这趟行程放到桌面');
   const title=element('strong','',book.title),copy=element('p','','要把这趟行程贴到手机桌面，不用开 App 也能打钩记片刻吗？');
   const actions=element('div','wg-offer-actions'),yes=element('button','wg-button','看看怎么放'),no=element('button','wg-button wg-quiet','暂时不用');
   yes.type=no.type='button';yes.dataset.widgetOfferOpen='';no.dataset.widgetOfferDismiss='';actions.append(yes,no);node.append(title,copy,actions);
   const view={node,owner:current};offers.add(view);
   no.onclick=()=>removeOffer(view);
   yes.onclick=()=>{if(owner()!==current||!offerable(get(book.id))){removeOffer(view);return;}open({bookId:book.id});removeOffer(view);};
   const nearEnd=host.scrollHeight-host.clientHeight-host.scrollTop<100;
   host.append(node);
   if(nearEnd&&!/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName||''))node.scrollIntoView({block:'nearest'});
  };
  setTimeout(place,0);return true;
 }
 function initialBook(id){
  if(id)return usable(get(id))?id:'';
  const current=root.widgetBridge?.status?.().lastSnapshot?.trip_id||document.querySelector('[data-itinerary-view]')?.dataset.itineraryView;
  return usable(get(current))?current:list()[0]?.id||'';
 }
 function open({bookId}={}){
  const current=owner();if(!current)return null;
  active?.dispose();
  const parent=topDialog(),previous=document.activeElement,dialog=element('dialog','wg-dialog');
  dialog.dataset.widgetGuide='';dialog.setAttribute('aria-labelledby','wgGuideTitle');
  dialog.innerHTML='<header class="wg-header"><strong id="wgGuideTitle" class="wg-heading" role="heading" aria-level="2">把旅途放到桌面</strong><button type="button" class="wg-close" data-widget-guide-close aria-label="关闭桌面控件引导">×</button></header><div class="wg-body"><p class="wg-intro">分别点击下面的按钮，在系统窗口中确认添加。</p><label class="wg-trip">桌面显示的行程<select data-widget-guide-trip></select></label><p class="wg-notice" data-widget-guide-status role="status" aria-live="polite">正在检查桌面支持…</p><div class="wg-steps"></div><details class="wg-manual" data-widget-guide-manual><summary>长按桌面，手动添加</summary>'+instructions+'</details><button type="button" class="wg-button wg-quiet" data-widget-guide-refresh>重新检查桌面支持</button></div>';
  const select=dialog.querySelector('[data-widget-guide-trip]'),status=dialog.querySelector('[data-widget-guide-status]'),manual=dialog.querySelector('[data-widget-guide-manual]'),refresh=dialog.querySelector('[data-widget-guide-refresh]');
  const rows=list();for(const book of rows){const option=element('option','',book.title);option.value=book.id;select.append(option);}
  const selected=initialBook(bookId);if(!selected){const option=element('option','','先创建一趟行程');option.value='';select.prepend(option);}select.value=selected;
  let disposed=false,busy=false,checking=false,supported=null,epoch=0;
  const steps={};
  for(const [index,kind] of ['board','quick'].entries()){
   const node=element('section','wg-step');node.dataset.widgetStep=kind;
   node.innerHTML='<div class="wg-step-top"><span class="wg-number" aria-hidden="true">'+(index+1)+'</span><div><h3>'+names[kind]+'</h3><p>'+(kind==='board'?'看当天安排，直接打钩或跳过。':'随手写、语音记、拍一张、问路卡。')+'</p></div></div><p class="wg-step-status" data-widget-step-status role="status" aria-live="polite"></p><div class="wg-step-actions"><button type="button" class="wg-button" data-widget-pin="'+kind+'"></button><button type="button" class="wg-button wg-quiet" data-widget-check="'+kind+'" hidden>检查添加结果</button></div>';
   const step={kind,node,state:'idle',count:0,id:'',revision:0,timer:null,deadline:null,message:'',button:node.querySelector('[data-widget-pin]'),check:node.querySelector('[data-widget-check]'),status:node.querySelector('[data-widget-step-status]')};steps[kind]=step;
   dialog.querySelector('.wg-steps').append(node);step.button.onclick=()=>pin(step);step.check.onclick=()=>checkResult(step,true);
  }
  function stop(step){clearTimeout(step.timer);clearTimeout(step.deadline);step.timer=step.deadline=null;}
  function dispose(){
   if(disposed)return;disposed=true;epoch++;for(const step of Object.values(steps))stop(step);
   observer.disconnect();parent?.removeEventListener('close',parentClosed);root.removeEventListener('roamind:native-resume',resume);document.removeEventListener('visibilitychange',visible);
   if(dialog.open)dialog.close();dialog.remove();if(active===controller)active=null;
   if(!parent||parent.open){const focus=previous?.isConnected?previous:parent?.querySelector('button:not(.wg-close)');focus?.focus({preventScroll:true});}
  }
  function alive(){if(disposed)return false;if(owner()!==current||!dialog.isConnected||!dialog.open||parent&&!parent.open){dispose();return false;}return true;}
  const controller={owner:current,get bookId(){return select.value;},dispose,verify:alive};
  function paint(){
   if(!alive())return;
   const valid=usable(get(select.value)),boardReady=['existing','pinned','unconfirmed','failed'].includes(steps.board.state);
   dialog.querySelector('.wg-intro').textContent=supported===false?'按下面的手动步骤，把游心控件放到桌面。':'分别点击下面的按钮，在系统窗口中确认添加。';
   select.disabled=busy||checking;
   refresh.disabled=busy||checking;
   for(const step of Object.values(steps)){
    const locked=step.kind==='quick'&&!boardReady,waiting=step.state==='requested';
    step.node.dataset.state=step.state;
    step.button.hidden=locked||supported===false;
    step.button.disabled=busy||checking||supported!==true||!valid||waiting;
    step.button.textContent=waiting?'等待桌面确认…':step.state==='pinned'||step.state==='existing'?'再添加一个'+(step.kind==='board'?'看板':'快记条'):step.state==='failed'||step.state==='unconfirmed'?'重新添加'+(step.kind==='board'?'看板':'快记条'):'添加'+names[step.kind];
    step.check.hidden=!step.id||!['unconfirmed','failed'].includes(step.state);step.check.disabled=busy||checking;
    step.status.textContent=supported===false?'可按下方步骤，长按桌面手动添加。':locked?'完成上一步或等待确认后，可继续添加快记条。':step.message||({idle:'点击后由手机桌面确认。',existing:'桌面已有 '+step.count+' 个，可按需再添加。',requested:'已发起添加请求，请在系统窗口中确认。',pinned:'已确认添加。',unconfirmed:'尚未收到桌面确认。请先查看桌面，也可以手动添加。',failed:'这次还没有添加，可以重试或手动添加。'}[step.state]);
   }
   if(!busy&&!checking&&supported===true&&Object.values(steps).every(step=>['existing','pinned'].includes(step.state)))status.textContent='这两种控件已经在桌面上，可以随时关闭引导。';
   if(!valid)status.textContent=bookId?'这趟行程已不在本机，请选择其他行程。':'先创建一趟行程，再来添加桌面控件。';
  }
  function finish(step,state,message=''){
   stop(step);step.state=state;step.message=message;if(state==='failed'||state==='unconfirmed')manual.open=true;paint();
  }
  function applyStatus(step,result){
   if(requestId(result?.request_id)!==step.id||!step.id)return false;
   if(result.state==='pinned'){finish(step,'pinned');return true;}
   if(result.state==='failed'){finish(step,'failed',String(result.message||'这次还没有添加，可以重试或手动添加。').slice(0,250));return true;}
   if(result.state==='unconfirmed'){finish(step,'unconfirmed');return true;}
   return false;
  }
  async function checkResult(step,explicit=false){
   if(!alive()||!step.id)return;
   const version=step.revision,id=step.id;
   if(explicit){if(busy||checking)return;checking=true;paint();}
   try{
    const result=await client().widgets('pin-status',{request_id:id});
    if(!alive()||step.revision!==version||step.id!==id)return;
    const terminal=applyStatus(step,result);
    if(!terminal&&explicit){finish(step,'unconfirmed');}
   }catch{if(alive()&&step.revision===version&&explicit)finish(step,'unconfirmed');}
   finally{
    if(explicit){checking=false;paint();}
    if(alive()&&step.revision===version&&step.state==='requested')step.timer=setTimeout(()=>checkResult(step),850);
   }
  }
  async function inspect(){
   if(!alive()||busy||checking)return;checking=true;const version=++epoch;status.textContent='正在检查桌面支持…';paint();
   try{
    const result=await client()?.widgets('pin-status',{});if(!alive()||version!==epoch)return;
    if(typeof result?.supported!=='boolean')throw Error('暂时没能检查桌面支持，请稍后重试。');
    supported=result.supported;
    for(const step of Object.values(steps)){step.count=count(result[step.kind+'_count']);if(step.state==='idle'&&step.count>0)step.state='existing';}
    status.textContent=supported?'每个控件分别添加，你可以随时关闭引导。':'当前桌面不支持直接添加，可按下面的步骤手动放置。';
    if(!supported)manual.open=true;
   }catch(error){if(alive()&&version===epoch){supported=null;status.textContent=error.message||'暂时没能检查桌面支持，请稍后重试。';manual.open=true;}}
   finally{checking=false;paint();}
  }
  async function pin(step){
   if(!alive()||busy||checking||supported!==true||step.state==='requested'||step.kind==='quick'&&!['existing','pinned','unconfirmed','failed'].includes(steps.board.state))return;
   const id=select.value;if(!usable(get(id))){paint();return;}
   busy=true;const version=++step.revision;stop(step);step.id='';step.message='';status.textContent='正在准备这趟行程的桌面安排…';paint();
   try{
    if(!root.widgetBridge||await root.widgetBridge.selectTrip(id)!==true)throw Error('未能选中这趟行程，请重新打开后重试。');
    if(!alive()||step.revision!==version)return;
    const snapshot=await root.widgetBridge.syncTodaySnapshot();
    if(!alive()||step.revision!==version)return;
    if(!usable(get(id))||snapshot?.trip_id!==id||snapshot.owner!==current)throw Error('行程还没有准备好，请稍后重试。');
    const result=await client().widgets('pin',{kind:step.kind});
    if(!alive()||step.revision!==version)return;
    if(result?.supported===false){supported=false;finish(step,'failed','当前桌面不支持直接添加，请按下面的步骤手动添加。');status.textContent='可以长按手机桌面，找到游心控件。';return;}
    if(result?.requested!==true||result.state==='failed')throw Error(String(result?.message||'这次还没有添加，可以重试或手动添加。').slice(0,250));
    step.id=requestId(result.request_id);step.state='requested';status.textContent='已向桌面发起请求；下一步仍需你点击。';
    if(step.id&&applyStatus(step,result))return;
    step.deadline=setTimeout(()=>{if(alive()&&step.revision===version&&step.state==='requested')finish(step,'unconfirmed');},8000);
    if(step.id)step.timer=setTimeout(()=>checkResult(step),650);
   }catch(error){if(alive()&&step.revision===version){finish(step,'failed',error.message||'这次还没有添加，请重试。');status.textContent='还可以重试，或长按桌面手动添加。';}}
   finally{busy=false;paint();}
  }
  function resume(){if(!alive())return;for(const step of Object.values(steps))if(step.id&&step.state!=='pinned')checkResult(step);}
  function visible(){if(document.visibilityState==='visible')resume();}
  function parentClosed(event){if(event.target===parent)dispose();}
  const observer=new MutationObserver(()=>{if(!dialog.isConnected||parent&&!parent.open)dispose();});
  select.onchange=()=>{if(!alive())return;status.textContent='点击添加时，会先更新这趟行程的桌面安排。';paint();};
  refresh.onclick=inspect;dialog.querySelector('[data-widget-guide-close]').onclick=dispose;
  dialog.addEventListener('cancel',event=>{event.preventDefault();dispose();});dialog.addEventListener('close',dispose);
  parent?.addEventListener('close',parentClosed);root.addEventListener('roamind:native-resume',resume);document.addEventListener('visibilitychange',visible);
  (parent||document.body).append(dialog);dialog.showModal();active=controller;
  observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open']});
  dialog.querySelector('[data-widget-guide-close]').focus({preventScroll:true});paint();inspect();return controller;
 }
 function settings(host){
  if(!host)return;
  const existing=host.querySelector('[data-widget-guide-settings]');if(existing){existing.widgetGuideRefresh?.();return existing;}
  const section=element('section','wg-settings');section.dataset.widgetGuideSettings='';
  section.innerHTML='<h3>桌面控件</h3><p>把当天安排和片刻快记放在手机桌面。</p><button type="button" class="wg-button" data-widget-guide-settings-open>重新添加桌面控件</button><p data-widget-sync-error role="status" aria-live="polite" hidden></p><button type="button" class="wg-button wg-quiet" data-widget-sync-retry hidden>重试收件并更新桌面</button><details class="wg-manual"><summary>长按桌面，手动添加</summary>'+instructions+'</details>';
  const body=host.querySelector('.js-body')||host;body.insertBefore(section,body.querySelector(':scope > footer'));
  section.querySelector('[data-widget-guide-settings-open]').onclick=()=>open();
  const status=section.querySelector('[data-widget-sync-error]'),retry=section.querySelector('[data-widget-sync-retry]');let working=false;
  const issue=()=>[...new Set([root.widgetInbox?.status?.().lastError,root.widgetBridge?.status?.().lastError].filter(Boolean))].join(' ');
  const paint=()=>{if(working)return;const message=issue();status.textContent=message;status.hidden=!message;retry.hidden=!message;retry.disabled=!owner();};
  section.widgetGuideRefresh=paint;
  retry.onclick=async()=>{
   const current=owner();if(working||!current)return;working=true;retry.disabled=true;status.hidden=false;status.textContent='正在收好桌面记录并更新安排…';
   try{const result=await root.widgetBridge?.syncTodaySnapshot();if(!section.isConnected||owner()!==current)return;if(!result)throw Error('桌面暂未更新，请重新打开后重试。');const message=issue();if(message)throw Error(message);status.textContent='本机记录已收好，桌面安排已更新。';retry.hidden=true;}
   catch(error){if(section.isConnected&&owner()===current){status.textContent=error.message||'暂未完成收件，原件仍在本机，请重试。';retry.hidden=false;}}
   finally{working=false;retry.disabled=!owner();}
  };
  paint();return section;
 }
 function start(){
  if(started)return;started=true;
  root.addEventListener('roamind:journey-created',event=>{const id=event.detail?.bookId;if(typeof id==='string')offer(id);});
  const checkOwner=()=>{for(const view of [...offers])if(view.owner!==owner()||!view.node.isConnected)removeOffer(view);if(active&&owner()!==active.owner)active.verify?.();};
  // Each open panel rechecks owner at every async boundary and explicit action.
  root.addEventListener('roamind:signed-in',()=>{for(const view of [...offers])removeOffer(view);active?.dispose();});
  root.addEventListener('pagehide',()=>{for(const view of [...offers])removeOffer(view);active?.dispose();});
  root.addEventListener('roamind:widget-open-trip',()=>active?.dispose());
  root.addEventListener('roamind:native-resume',checkOwner);
 }
 function back(){if(!active)return false;active.dispose();return true;}
 root.WidgetGuide={start,offer,open,settings,back};
})(typeof window!=='undefined'?window:globalThis);
