/* Runs before the app, its data stores and its external stylesheet. */
window.RoamindStartup=(()=>{
 const root=document.documentElement,started=performance.now();
 let task=null,finished=false,failed=false,disposed=false,alarm=0,exitTimer=0,remaining=12000,armedAt=0,errorDialogs=null;
 const reduced=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches===true;
 const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
 function message(){
  unblockRetry();
  const screen=document.getElementById('roamindLaunch');if(!screen)return;
  screen.setAttribute('aria-busy','false');
  const status=screen.querySelector('[data-launch-status]');if(status)status.textContent='这一页暂时没打开。重新打开后，已有记录仍会保留。';
  const retry=screen.querySelector('[data-launch-retry]');if(retry)retry.hidden=false;
 }
 function unblockRetry(){
  if(!failed||disposed)return;
  // A hidden modal in the top layer would otherwise make the retry cover inert.
  for(const dialog of document.querySelectorAll('dialog[open]'))try{dialog.close()}catch{}
 }
 function fail(){
  if(finished||disposed||failed)return;failed=true;cleanup();root.dataset.roamindBoot='error';
  errorDialogs=new MutationObserver(unblockRetry);errorDialogs.observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:['open']});
  message();if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',message,{once:true});
  try{window.AndroidClient?.startupFailed?.()}catch{}
 }
 function onError(event){
  const node=event.target;
  const essential=node?.tagName==='SCRIPT'&&/\/(?:client|visitor-context)\.js(?:[?#]|$)/.test(node.src||'')||node?.tagName==='LINK'&&/\/client\.css(?:[?#]|$)/.test(node.href||'');
  if(essential||event instanceof ErrorEvent&&/\/client\.js(?:[?#]|$)/.test(event.filename||''))fail();
 }
 function pauseAlarm(){if(!alarm)return;clearTimeout(alarm);alarm=0;remaining=Math.max(0,remaining-(performance.now()-armedAt))}
 function visibility(){pauseAlarm();if(document.hidden||failed||finished||disposed)return;armedAt=performance.now();alarm=setTimeout(fail,remaining)}
 function cleanup(){pauseAlarm();errorDialogs?.disconnect();window.removeEventListener('error',onError,true);document.removeEventListener('DOMContentLoaded',message);document.removeEventListener('visibilitychange',visibility);}
 window.addEventListener('error',onError,true);
 document.addEventListener('visibilitychange',visibility);visibility();
 window.addEventListener('pagehide',event=>{if(event.persisted)return;disposed=true;cleanup();clearTimeout(exitTimer);},{once:true});
 function ready(notify){
  if(task)return task;
  task=(async()=>{
   // Hidden content participates in layout, so fonts and the first photograph can settle.
   if(document.fonts?.ready)await document.fonts.ready;
   const images=[...document.querySelectorAll('[data-launch-image],#ltBrand')].slice(0,3);
   await Promise.all(images.map(img=>typeof img.decode==='function'?img.decode().catch(()=>{}):Promise.resolve()));
   await frame();await frame();
   if(failed||disposed)return false;
   const native=typeof window.AndroidClient?.ready==='function';
   if(!native&&!reduced())await new Promise(resolve=>setTimeout(resolve,Math.max(0,640-(performance.now()-started))));
   if(failed||disposed)return false;
   cleanup();root.dataset.roamindBoot='revealing';
   const screen=document.getElementById('roamindLaunch');
   if(native||reduced())screen?.remove();else if(screen)screen.dataset.leaving='true';
   // The native host additionally waits for WebView.postVisualStateCallback.
   await frame();await frame();
   if(disposed)return false;
   finished=true;
   if(native||reduced())root.removeAttribute('data-roamind-boot');
   else exitTimer=setTimeout(()=>{screen?.remove();root.removeAttribute('data-roamind-boot')},220);
   if(typeof notify==='function')notify();
   dispatchEvent(new CustomEvent('roamind:ready'));
   return true;
  })().catch(()=>{fail();return false});
  return task;
 }
 return {ready,fail,get state(){return finished?'ready':failed?'error':'loading'}};
})();
