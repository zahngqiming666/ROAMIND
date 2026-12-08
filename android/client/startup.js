/* Runs before the app, its data stores and its external stylesheet. */
window.RoamindStartup=(()=>{
 const THEME_KEY='roamind.theme.v1';
 const root=document.documentElement,started=performance.now();
 const nativeScene=typeof window.AndroidClient?.launchScenePainted==='function';
 let sceneTime=null,skipRequested=false;
 const readingTime=()=>reduced()?420:820;
 if(nativeScene)root.dataset.launchScene='pending';
 let task=null,finished=false,failed=false,slow=false,disposed=false,alarm=0,exitTimer=0,remaining=12000,armedAt=0,errorDialogs=null,skipResolve=null,savedHTML='';
 const reduced=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches===true;
 const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));

 function applyTheme(){
  root.dataset.roamindTheme='dark';
  root.dataset.uiTheme='dark';
  try{localStorage.removeItem(THEME_KEY)}catch{}
  const meta=document.querySelector('meta[name="theme-color"]');
  if(meta)meta.setAttribute('content','#10211b');
  return 'dark';
 }
 applyTheme();

 function message(){
  unblockRetry();
  const screen=document.getElementById('roamindLaunch');if(!screen)return;
  screen.setAttribute('aria-busy',String(!failed));
  const status=screen.querySelector('[data-launch-status]');if(status)status.textContent=failed?'打开失败，请重试。':'正在打开，可继续等待。';
  const retry=screen.querySelector('[data-launch-retry]');if(retry)retry.hidden=false;
 }
 function unblockRetry(){
  if(!failed||disposed)return;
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
 function showSlow(){
  alarm=0;if(disposed||finished||failed)return;
  slow=true;message();
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',message,{once:true});
 }
 function visibility(){pauseAlarm();if(document.hidden||failed||slow||finished||disposed)return;armedAt=performance.now();alarm=setTimeout(showSlow,remaining)}
 function cleanup(){pauseAlarm();errorDialogs?.disconnect();window.removeEventListener('error',onError,true);document.removeEventListener('DOMContentLoaded',message);document.removeEventListener('visibilitychange',visibility);}
 window.addEventListener('error',onError,true);
 document.addEventListener('visibilitychange',visibility);visibility();
 window.addEventListener('pagehide',event=>{if(event.persisted)return;disposed=true;cleanup();clearTimeout(exitTimer);},{once:true});

 function bindSkip(screen){
  if(!screen||savedHTML)return;
  savedHTML=screen.outerHTML;
  screen.addEventListener('click',event=>{if(!event.target.closest('[data-launch-retry]')&&performance.now()-(sceneTime??started)>380){skipRequested=true;if(skipResolve){const fn=skipResolve;skipResolve=null;fn()}}});
 }
 function beginScene(){
  if(sceneTime!==null||failed||disposed||finished)return;
  sceneTime=performance.now();delete root.dataset.launchScene;
  if(nativeScene)window.AndroidClient.launchScenePainted();
 }
 document.addEventListener('load',function sceneLoaded(e){
  if(!e.target.matches?.('[data-launch-image]'))return;
  document.removeEventListener('load',sceneLoaded,true);
  bindSkip(document.getElementById('roamindLaunch'));
  e.target.decode().then(frame).then(beginScene).catch(()=>{});
 },true);
 document.addEventListener('DOMContentLoaded',()=>bindSkip(document.getElementById('roamindLaunch')),{once:true});

 function ready(notify){
  if(task)return task;
  task=(async()=>{
   const screen=document.getElementById('roamindLaunch');
   bindSkip(screen);
   if(document.fonts?.load){
    await Promise.race([
     Promise.all([
      document.fonts.load('600 24px "Roamind Launch Serif"','游心').catch(()=>{}),
      document.fonts.load('400 15px "Roamind UI"','回忆手账').catch(()=>{})
     ]),
     new Promise(resolve=>setTimeout(resolve,280))
    ]);
   }
   const images=[...document.querySelectorAll('[data-launch-image],#ltBrand')].slice(0,3);
   await Promise.race([
    Promise.all(images.map(img=>typeof img.decode==='function'?img.decode().catch(()=>{}):Promise.resolve())),
    new Promise(resolve=>setTimeout(resolve,320))
   ]);
   await frame();
   if(failed||disposed)return false;
   beginScene();
   if(typeof notify==='function')notify();
   const minShow=readingTime();
   const wait=skipRequested?0:Math.max(0,minShow-(performance.now()-started));
   if(wait>0){
    await new Promise(resolve=>{
     skipResolve=resolve;
     setTimeout(()=>{skipResolve=null;resolve()},wait);
    });
   }
   if(failed||disposed)return false;
   cleanup();root.dataset.roamindBoot='revealing';
   if(reduced())screen?.remove();else if(screen)screen.dataset.leaving='true';
   await frame();await frame();
   if(disposed)return false;
   finished=true;
   if(reduced())root.removeAttribute('data-roamind-boot');
   else exitTimer=setTimeout(()=>{screen?.remove();root.removeAttribute('data-roamind-boot')},260);
   dispatchEvent(new CustomEvent('roamind:ready'));
   return true;
  })().catch(()=>{fail();return false});
  return task;
 }

 function replay(mode){
  if(mode==='light'||mode==='dark')applyTheme(mode,{persist:true});
  if(!savedHTML||document.getElementById('roamindLaunch'))return;
  const holder=document.createElement('div');holder.innerHTML=savedHTML;
  const el=holder.firstElementChild;if(!el)return;
  el.removeAttribute('data-leaving');el.setAttribute('aria-busy','false');
  document.body.append(el);
  let closed=false;
  const close=()=>{
   if(closed)return;closed=true;
   el.dataset.leaving='true';
   setTimeout(()=>el.remove(),500);
  };
  el.addEventListener('click',close,{once:true});
  setTimeout(close,readingTime());
 }

 return {
  ready,fail,replay,
  getTheme:()=>'dark',
  setTheme:()=>'dark',
  toggleTheme:()=>'dark',
  get state(){return finished?'ready':failed?'error':'loading'}
 };
})();
