const main=lt('ltMain'),panel=lt('ltDialog'),review=lt('rvDialog');
const sheetHistory=[];
let paper=lt('ltSheetBody');
const routes={memory:['回忆'],service:['在地行家'],tour:['精选路线']};
const chosenTabs={memory:'latest',tour:'browse',service:'browse'};
let readingLocation=false;
const sectionAtLocation=()=>location.hash.slice(1).split('?')[0];
const planAtLocation=()=>new URLSearchParams(location.hash.split('?')[1]).get('plan')||new URLSearchParams(location.search).get('plan');
function setPageAddress(url,replace=false){
 if(location.protocol==='file:'){
  const plan=url.searchParams.get('plan');url.search=location.search;
  if(plan&&url.hash==='#itinerary')url.hash+='?plan='+encodeURIComponent(plan);
 }
 history[replace?'replaceState':'pushState'](null,'',url.href);
}
const sectionTrail=[],sectionPages=new Map();
const reduced=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let baseScreen={id:'M01',name:'最近片刻'},panelScreen=null,reviewing=null,options={},closing=null,sheetGeneration=0,closeGuard=null;
let bookControl=null,lastArea='',lastGesture=null,reversing=false,moving=null;
const surfaceMotions=new WeakMap();
const keyFor=()=>[area,tab,trip].join('/');
const clock=()=>performance.now();
if(window.visualViewport){
 const view=window.visualViewport,style=document.documentElement.style;
 function fitVisibleScreen(){
  // Zooming is intentional. Keyboard and browser overlays only affect the usable viewport at 1x.
  const unzoomed=Math.abs(view.scale-1)<.02;
  const top=unzoomed?Math.max(0,view.offsetTop):0;
  const bottom=unzoomed?Math.max(0,innerHeight-view.height-view.offsetTop):0;
  style.setProperty('--visual-top',top+'px');style.setProperty('--visual-bottom',bottom+'px');
 }
 view.addEventListener('resize',fitVisibleScreen,{passive:true});view.addEventListener('scroll',fitVisibleScreen,{passive:true});fitVisibleScreen();
}
function animate(el,frames,ms){
 surfaceMotions.get(el)?.cancel();surfaceMotions.delete(el);
 if(reduced()||!el.animate)return null;
 const motion=el.animate(frames,{duration:ms,easing:'cubic-bezier(.22,.72,.22,1)'});
 surfaceMotions.set(el,motion);
 if(motion.finished)motion.finished.then(()=>{if(surfaceMotions.get(el)===motion)surfaceMotions.delete(el)},()=>{});
 return motion;
}
function markScreen(id,name,layer=panel.open?'panel':'base'){
 const which={id,name};
 if(layer==='base')baseScreen=which;else panelScreen=which;
 const active=panel.open&&panelScreen?panelScreen:baseScreen;
 document.body.dataset.screen=active.id;
}
function bars(){
 lt('homePlace').hidden=area==='memory'?tab!=='latest':tab!=='browse';paintHomePlace();
 if(!lt('liteDock').children.length){
  const dockShapes={
   memory:'<i class="dk-pages"></i><i class="dk-cover"></i><i class="dk-ribbon"></i>',
   service:'<i class="dk-ground"></i><i class="dk-pin"></i><i class="dk-inset"></i>',
   tour:'<i class="dk-handle"></i><i class="dk-case"></i><i class="dk-tag"></i>'
  };
  lt('liteDock').innerHTML='<div class="lt-tray">'+Object.entries(routes).map(([key,[label]])=>'<button type="button" data-area="'+key+'"><i class="dk-object dk-'+key+'" aria-hidden="true">'+dockShapes[key]+'</i><span>'+label+'</span></button>').join('')+'</div><button type="button" id="liteAdd" aria-label="记录片刻" title="记录片刻"><span aria-hidden="true"></span></button>';
  PhoneCapture.bindQuickCapture(lt('liteAdd'),{context:()=>captureContext(true),openComposer:record});
 }
 const tray=lt('liteDock').querySelector('.lt-tray');
 tray.style.setProperty('--dock-x',Object.keys(routes).indexOf(area)*100+'%');
 tray.querySelectorAll('[data-area]').forEach(b=>b.setAttribute('aria-current',String(b.dataset.area===area)));
 const searchTitle='搜索'+routes[area][0];
 lt('scopeSearch').setAttribute('aria-label',searchTitle);lt('scopeSearch').title=searchTitle;
 if(area==='memory'&&tab==='latest')return;
 lt('ltTabs').className='xy-tabs';lt('ltRail').className='xy-rail';
 if(area==='memory'){
  lt('ltTabs').setAttribute('aria-label','回忆导航');
  lt('ltTabs').innerHTML=RoamindUI.memoryTabs(tab);
  if(tab==='itinerary'||tab==='vault'){lt('ltRail').replaceChildren();return}
  const samples={dianxi:'sunset',snow:'snowpeak',shaxi:'shaxi'};
  lt('ltRail').setAttribute('aria-label','按行程选择手账');
  lt('ltRail').innerHTML='<small class="lt-rail-caption">行程</small>'+Object.entries(tripNames).map(([id,name])=>'<button data-trip-key="'+id+'" aria-current="'+(trip===id)+'" aria-label="'+name+'行程">'+(id==='all'?'<i class="xy-rail-line"></i>':pic(samples[id],'','lt-stamp'))+'<span>'+name+'</span></button>').join('');
  return;
 }
 const axes=XYMarket.axes(area,tab),scope=lt('ltTabs');
 const oldX=Object.fromEntries(Array.from(scope.querySelectorAll('[data-band]'),b=>[b.dataset.band,b.scrollLeft]));
 const axisButton=(level,item,selected)=>{
  const svcSymbol=area==='service'&&level==='primary'?(RoamindUI.serviceTabSymbol?.(item.id)||''):'';
  return '<button type="button" data-axis="'+level+'" data-key="'+clean(item.id)+'" aria-current="'+(item.id===selected)+'"'+(item.dropdown?' data-dropdown="true" aria-haspopup="dialog"':'')+'>'+svcSymbol+'<span>'+clean(item.label)+'</span>'+(item.dropdown?'<svg class="xy-chevron" aria-hidden="true" viewBox="0 0 16 16"><path d="m4 6 4 4 4-4"/></svg>':'')+'</button>';
 };
 const band=(level,items,selected,label)=>'<div data-band="'+level+'" class="'+(level==='primary'?(area==='service'?'xy-band rm-band rm-sections svc-sections':'xy-band'):'xy-subband')+'" role="group" aria-label="'+clean(label)+'">'+items.map(item=>axisButton(level,item,selected)).join('')+'</div>';
 scope.setAttribute('aria-label',routes[area][0]+'的范围与筛选');
 const orders=area==='tour'&&axes.primary.find(item=>item.id==='mine');
 let primary;
 if(orders){
  const destinations=axes.primary.filter(item=>item!==orders);
  primary='<div class="xy-tour-top">'+band('primary',destinations,axes.primaryId,'目的地')+axisButton('primary',orders,axes.primaryId)+'</div>';
 }else{
  primary=band('primary',axes.primary,axes.primaryId,'服务目录和我的服务');
 }
 const inlineTourRail=['service','tour'].includes(area)&&axes.rail.length>0;
 const tourThemes=inlineTourRail?'<div data-band="rail" class="xy-tour-themes xy-market-categories" role="group" aria-label="'+clean(axes.railLabel)+'">'+axes.rail.map(x=>'<button type="button" data-axis="rail" data-key="'+clean(x.id)+'" aria-current="'+(x.id===axes.railId)+'">'+clean(x.label)+'</button>').join('')+'</div>':'';
 scope.innerHTML=primary+(axes.secondary.length?band('secondary',axes.secondary,axes.secondaryId,axes.secondaryLabel):'')+tourThemes;
 window.TravelCart?.mountEntry(scope,area);
 for(const b of scope.querySelectorAll('[data-band]')){
  b.style.touchAction=b.scrollWidth<=b.clientWidth+2?'pan-y':'pan-x';
  b.scrollLeft=lastArea===area?oldX[b.dataset.band]||0:0;
  const active=b.querySelector('[aria-current=true]');if(!active)continue;
  const row=b.getBoundingClientRect(),r=active.getBoundingClientRect();
  if(r.left<row.left||r.right>row.right)b.scrollLeft+=r.left-row.left-(row.width-r.width)/2;
 }
 lastArea=area;
 if(inlineTourRail){
  lt('ltRail').replaceChildren();
  lt('ltRail').removeAttribute('aria-label');
  return;
 }
 lt('ltRail').setAttribute('aria-label',axes.railLabel);
 const serviceIcons={all:'grid',stay:'bed',transport:'route',photo:'image',experience:'leaf',guide:'compass',custom:'book',project:'home'};
 lt('ltRail').innerHTML='<small class="lt-rail-caption">'+clean(axes.railLabel)+'</small>'+axes.rail.map(x=>{
  const symbol=area==='service'&&Object.hasOwn(serviceIcons,x.id)?RoamindUI.icon(serviceIcons[x.id],16):'';
  return '<button type="button" data-axis="rail" data-key="'+clean(x.id)+'" aria-current="'+(x.id===axes.railId)+'">'+symbol+'<span>'+clean(x.label)+'</span></button>';
 }).join('');
}
function displayHeading(label){
 const heading=lt('book-heading');if(heading)heading.textContent=label||'我的手账';
}
function content(){
 window.RoamindVault?.unmount();
 RefMemory.leave?.();
 lt('liteApp').dataset.view=area+'-'+tab;lt('liteApp').dataset.material='forest';lt('ltBrand').src=mediaArt.brand;bars();main.classList.remove('rm-paper-atlas');main.replaceChildren();bookControl=null;
 if(area==='memory'&&tab==='latest'){
  RefMemory.feed(main,{moments:store.moments,trip:'all',art:mediaArt,record,openPlans:enterPlan,openLibrary:()=>switchTo('memory','books','all'),openVault:()=>switchTo('memory','vault','all'),openBook:id=>enterBook(id),createBook:()=>{const dest=RefMemory.scopeTrip();switchTo('memory','books',dest||'all');bookControl?.show('create',dest==='all'?'dianxi':dest)}});
  markScreen('M01','最近片刻','base');
 }else if(area==='memory'&&tab==='vault'){
  window.RoamindVault?.mount(main,{openMoment,openBook:enterBook,openFeed:()=>switchTo('memory','latest','all')});
  markScreen('V01','珍藏','base');
 }else if(area==='memory'&&tab==='itinerary'){
  const selected=trip==='all'?null:JourneyBooks.get(trip);
  if(selected){
   const browse=section=>{switchTo(section,'browse','all');window.planCatalogTarget=selected.id};
   ItineraryView.mount(main,selected.id,{back:()=>enterPlan(),share:()=>window.RoamindShare?RoamindShare.open({kind:'journey',id:selected.id}):JourneyShare.show(selected.id),
    makeJournal:JourneyBooks.isPlanOnly(selected),journal:()=>{if(JourneyBooks.makeJournal(selected.id))enterBook(selected.id)},browseRoutes:()=>browse('tour'),browseServices:()=>browse('service')});
   markScreen('I02','每日行程安排','base');
  }else{
   PlanIndex.mount(main,{enter:enterPlan,back:()=>switchTo('memory','latest','all'),missing:trip!=='all'});
   markScreen('I01','我的行程','base');
  }
 }else if(area==='memory'){
  const holder=document.createElement('section');main.append(holder);
  function bookMark(view){const versions={shelf:['B01','手账书架'],detail:['B02','手账内页'],create:['B03','新建手账'],edit:['B04','编辑手账']};markScreen(...(versions[view]||versions.shelf),'base')}
  function enhanceBook(){
   lt('liteApp').dataset.material='forest';lt('ltBrand').src=mediaArt.brand;
   RefMemory.decorateBook(holder,{view:bookView,id:openBook||'dianxi',moments:store.moments,art:mediaArt,onRoute:open=>{
    lt('liteApp').dataset.material=open?'map':'forest';lt('ltBrand').src=mediaArt[open?'brand-map':'brand'];displayHeading(RoamindBooks.get(openBook||'dianxi')?.title);markScreen(open?'B05':'B02',open?'路线手记':'手账内页','base');
    XYBook.decorate(holder,{view:bookView,id:openBook||'dianxi',art:mediaArt,moments:store.moments,route:open});
   }});
   XYBook.decorate(holder,{view:bookView,id:openBook||'dianxi',art:mediaArt,moments:store.moments,route:false});
   displayHeading(bookView==='detail'?RoamindBooks.get(openBook||'dianxi')?.title:bookView==='edit'?'编辑手账':bookView==='create'?'新建手账':undefined);
  }
  bookControl=RoamindBooks.mount(holder,{view:bookView,id:openBook||'dianxi',assets:mediaArt,trip,moments:store.moments,onMoment:openMoment,onChange:({view,id,update=false})=>{bookView=view;openBook=id;bookMark(view);if(!update){main.scrollTop=0;enhanceBook();if(view!=='detail')moving=animate(main,[{opacity:.94,transform:'translateY(6px)'},{opacity:1,transform:'none'}],180)}},onExit:()=>switchTo('memory','latest')});bookMark(bookView);enhanceBook();
 }else{
  XYMarket.render(taskOptions(main));
  window.RefFlows?.decorate?.(main);
 }
}
function enterPlan(id){switchTo('memory','itinerary',id||'all')}
function enterBook(id){
 if(JourneyBooks.isPlanOnly(JourneyBooks.get(id))){enterPlan(id);return}
 switchTo('memory','books','all');bookControl?.show('detail',id);
}
window.returnToPlanIfChoosing=id=>{
 if(!id||window.planCatalogTarget!==id)return false;
 window.planCatalogTarget=null;closeSheet();enterPlan(id);return true;
};
function taskOptions(host){
 return {host,area,tab,trip,art:mediaArt,openSheet,closeSheet,refresh:content,store,save,toast,
  openMoment:id=>openMoment(id,panel.open&&panelScreen?.id==='A01'?ask:null),setTab:t=>switchTo(area,t),
  markScreen:(id,name)=>markScreen(id,name,/^[TS]0[15]$/.test(id)?'base':undefined)};
}
function switchTo(a,t,g=a===area?trip:'all'){
 if(guardEditor(()=>switchTo(a,t,g),'navigate'))return;
 const old=keyFor();if(old===[a,t,g].join('/'))return;
 window.PlacePicker?.close();
 if(!readingLocation){
  const url=new URL(location.href);
  for(const key of ['plan','openBook','item','chooseCover'])url.searchParams.delete(key);
  url.hash=t==='itinerary'?'itinerary':a==='memory'&&t==='books'?'shelf':a==='memory'?'memory':a;
  if(t==='itinerary'&&g!=='all')url.searchParams.set('plan',g);
  setPageAddress(url,!(tab==='itinerary'||t==='itinerary'));
 }
 if(a!==area)window.planCatalogTarget=null;
 XYSearch.forgetBook();
 positions.set(old,main.scrollTop);
 const across=area!==a,scopeChange=g!==trip;
 const oldIndex=across?Object.keys(routes).indexOf(area):tabs[area].findIndex(v=>v[0]===tab);
 const newIndex=across?Object.keys(routes).indexOf(a):tabs[a].findIndex(v=>v[0]===t);
 const focused=document.activeElement;
 const focusSection=!across&&focused?.closest('#ltTabs .rm-sections');
 const focusTrip=!across&&focused?.matches('#ltRail [data-trip-key]');
 area=a;tab=t;trip=g;chosenTabs[a]=t;openBook=null;bookView='shelf';
 content();main.scrollTop=positions.get(keyFor())||0;
 if(focusSection)lt('ltTabs').querySelector('.rm-sections :is([aria-current=true],[aria-pressed=true])')?.focus({preventScroll:true});
 if(focusTrip)lt('ltRail').querySelector('[data-trip-key][aria-current=true]')?.focus({preventScroll:true});
 moving?.cancel();
 const dest=main.firstElementChild;
 if(!dest)return;
 const distance=(newIndex>=oldIndex?1:-1)*(across?10:7);
 // Animate the body as a single layer; the rail, the top tabs and the dock remain anchored.
 moving=animate(main,scopeChange?[{opacity:.96},{opacity:1}]:[{opacity:.94,transform:'translateX('+distance+'px)'},{opacity:1,transform:'none'}],scopeChange?140:190);
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button,[role=button]');if(!b)return;
 const image=b.querySelector('img'),r=(image||b).getBoundingClientRect();
 lastGesture={t:clock(),rect:r,src:image?.currentSrc,element:b};
},true);
function selectMarket(b){
 if(!b||b.getAttribute('aria-current')==='true'&&!(area==='tour'&&tab!=='mine'&&b.dataset.axis!=='rail'))return;
 const level=b.dataset.axis,id=b.dataset.key,keepFocus=b===document.activeElement;
 const t=XYMarket.select(area,level,id);
 if(t!==tab)switchTo(area,t);
 else{content();main.scrollTop=0;moving=animate(main,[{opacity:.94},{opacity:1}],160)}
 if(keepFocus)document.querySelector('[data-axis="'+level+'"][data-key="'+CSS.escape(id)+'"]')?.focus({preventScroll:true});
}
function bindHorizontalBands(){
 const bar=lt('ltTabs');
 let down=null,swallowedUntil=0;
 bar.addEventListener('pointerdown',e=>{
  const row=e.target.closest('[data-band]');
  down=row&&row.scrollWidth<=row.clientWidth+2?{x:e.clientX,y:e.clientY,row,id:e.pointerId}:null;
 },{passive:true});
 bar.addEventListener('pointercancel',()=>{down=null});
 bar.addEventListener('pointerup',e=>{
  const start=down;down=null;if(!start||start.id!==e.pointerId)return;
  const dx=e.clientX-start.x,dy=e.clientY-start.y;
  if(Math.abs(dx)<32||Math.abs(dx)<1.6*Math.abs(dy))return;
  const buttons=Array.from(start.row.querySelectorAll('button')),current=buttons.findIndex(b=>b.getAttribute('aria-current')==='true');
  swallowedUntil=clock()+180;
  selectMarket(buttons[current+(dx<0?1:-1)]);
 });
 bar.addEventListener('click',e=>{if(clock()<swallowedUntil){e.preventDefault();e.stopImmediatePropagation()}},true);
}
bindHorizontalBands();
function bindGlobalSwipe(){
 let start=null,swallowClickUntil=0;
 const activeIds=new Set();
 const blockedSel='.rr-room,.hv-stage,[data-hv-card],.jr-studio-stage,.jr-coverform,.it-plan,.cine-track,input,textarea,select,[contenteditable],[role=slider],audio,video,[data-no-global-swipe]';
 main.style.touchAction='pan-y';
 function hasHorizontalScroller(el){
  for(let cur=el;cur&&cur!==main&&cur!==document.body;cur=cur.parentElement){
   if(cur.scrollWidth>cur.clientWidth+6){
    const ox=getComputedStyle(cur).overflowX;
    if(ox==='auto'||ox==='scroll')return true;
   }
  }
  return false;
 }
 function swipeStep(dir){
  if(area==='memory'){
   if(tab==='itinerary'&&trip!=='all')return false;
   if(tab==='books'&&bookView!=='shelf')return false;
   const order=['itinerary','books','vault','latest'];
   const idx=order.indexOf(tab);
   if(idx>=0&&idx+dir>=0&&idx+dir<order.length){switchTo('memory',order[idx+dir],'all');return true}
   if(dir>0&&idx===order.length-1){selectSection('service');return true}
   return false;
  }
  if(area==='service'||area==='tour'){
   const primaries=[...lt('ltTabs').querySelectorAll('button[data-axis="primary"]')];
   const idx=primaries.findIndex(b=>b.getAttribute('aria-current')==='true');
   if(idx>=0&&idx+dir>=0&&idx+dir<primaries.length){selectMarket(primaries[idx+dir]);return true}
   if(area==='service'){
    if(dir<0&&idx<=0){selectSection('memory');return true}
    if(dir>0&&idx===primaries.length-1){selectSection('tour');return true}
   }else if(area==='tour'){
    if(dir<0&&idx<=0){selectSection('service');return true}
   }
   return false;
  }
  return false;
 }
 main.addEventListener('pointerdown',e=>{
  activeIds.add(e.pointerId);
  if(activeIds.size>1||!e.isPrimary||(e.pointerType==='mouse'&&e.button!==0)){start=null;return}
  if(panel?.open||document.querySelector('dialog[open]')){start=null;return}
  if(e.clientX<20||e.clientX>window.innerWidth-20){start=null;return}
  if(e.target.closest(blockedSel)||hasHorizontalScroller(e.target)){start=null;return}
  start={id:e.pointerId,x:e.clientX,y:e.clientY,t:clock()};
 },{passive:true});
 main.addEventListener('pointercancel',e=>{activeIds.delete(e.pointerId);start=null},{passive:true});
 window.addEventListener('blur',()=>{activeIds.clear();start=null},{passive:true});
 main.addEventListener('pointerup',e=>{
  activeIds.delete(e.pointerId);
  const s=start;start=null;
  if(!s||s.id!==e.pointerId)return;
  const dx=e.clientX-s.x,dy=e.clientY-s.y,dt=clock()-s.t;
  if(dt>680||Math.abs(dx)<56||Math.abs(dx)<Math.abs(dy)*1.55)return;
  const dir=dx<0?1:-1;
  if(swipeStep(dir)){
   swallowClickUntil=clock()+220;
   window.RoamindTactile?.dialTick?.();
  }else{
   window.RoamindTactile?.edgeBump?.();
  }
 },{passive:true});
 main.addEventListener('click',e=>{if(clock()<swallowClickUntil){e.preventDefault();e.stopImmediatePropagation()}},true);
}
bindGlobalSwipe();
lt('ltTabs').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.view)switchTo(area,b.dataset.view,'all');else if(b.dataset.axis)selectMarket(b)};
function selectSection(destination,remember=true){
 if(guardEditor(()=>selectSection(destination,remember),'section'))return;
 if(!Object.hasOwn(routes,destination))return;
 window.PlacePicker?.close();
 if(destination===area){
  const firstTab=area==='memory'?'latest':'browse';
  ({memory:RefMemory,service:CommerceService,tour:CommerceTours})[area].resetBrowse();
  sectionPages.delete(area);
  window.planCatalogTarget=null;
  if(tab===firstTab&&trip==='all')content();
  else switchTo(area,firstTab,'all');
  main.scrollTop=0;
  return;
 }
 const form=main.querySelector('.jr-coverform'),coverDraft=form?XYBook.coverDraft():null,reader=main.querySelector('.rr-viewport');
 const reel=main.querySelector('.cine-nav output');
 sectionPages.set(area,{trip,tab,bookView,openBook:openBook||lt('ltRail').querySelector('[data-jr-book][aria-current=true]')?.dataset.jrBook,map:baseScreen.id==='B05',offset:main.scrollTop,
  reading:reader?{offset:reader.scrollTop,width:reader.clientWidth,mode:reader.closest('.rr-room').dataset.mode}:null,
  slide:reel?Number.parseInt(reel.textContent,10)-1:0,
  draft:coverDraft?{book:coverDraft,pending:form.elements.destinations.value}:null});
 if(remember){
  const old=sectionTrail.indexOf(destination);
  if(old>=0)sectionTrail.splice(old);else sectionTrail.push(area);
 }
 const state=sectionPages.get(destination);
 switchTo(destination,state?.tab||chosenTabs[destination],state?.trip||'all');
 if(!state)return;
 if(bookControl&&(state.openBook||state.bookView!=='shelf')){
  bookControl.show(state.bookView,state.openBook);
  if(state.map)main.querySelector('[data-ref-route]')?.click();
  if(state.draft){
   XYBook.restoreCoverDraft(state.draft.book);
   const input=main.querySelector('.jr-coverform [name=destinations]');
   if(input)input.value=state.draft.pending||'';
  }
 }
 main.scrollTop=state.offset;
 const restored=main.querySelector('.rr-viewport'),track=main.querySelector('.cine-track');
 if(restored&&state.reading)requestAnimationFrame(()=>{
  if(restored.isConnected&&restored.clientWidth===state.reading.width&&restored.closest('.rr-room').dataset.mode===state.reading.mode)restored.scrollTop=state.reading.offset;
 });
 if(track&&state.slide>0&&track.children[state.slide])track.scrollLeft=track.children[state.slide].offsetLeft-track.children[0].offsetLeft;
}
lt('liteDock').onclick=e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.id==='liteAdd'){record();return}
 if(b.dataset.area)selectSection(b.dataset.area);
};
const rail=lt('ltRail'),railToggle=lt('railToggle');
const railPreference='roamind.ui.railHidden';
function syncRailControl(){
 const available=rail.childElementCount>0&&!main.querySelector('.rr-room,.it-plan,.pi-index');
 const visible=lt('liteApp').dataset.railHidden!=='true';
 railToggle.disabled=false;
 railToggle.title=window.RoamindAccount&&!RoamindAccount.authenticated?'登录与设置':'账号与设置';
 railToggle.setAttribute('aria-label',railToggle.title);
 if(window.RoamindAccount){
  railToggle.setAttribute('aria-haspopup','dialog');
  railToggle.removeAttribute('aria-controls');railToggle.removeAttribute('aria-expanded');
 }else if(available)railToggle.setAttribute('aria-expanded',String(visible));else railToggle.removeAttribute('aria-expanded');
 const scope=lt('ltTabs'),restore=scope.querySelector('[data-restore-rail]');
 if(visible||!available){restore?.remove()}
 else if(!restore){
  const host=scope.querySelector('.xy-subband')||scope;
  const button=document.createElement('button');
  button.type='button';button.dataset.restoreRail='';button.setAttribute('aria-controls','ltRail');
  button.setAttribute('aria-expanded','false');
  button.textContent=area==='memory'?(tab==='latest'?'展开时间栏':'展开书架'):'展开'+(area==='service'?'分类':'筛选');
  button.onclick=()=>{showRail(true);rail.querySelector('button[aria-current=true],button')?.focus({preventScroll:true})};
  if(host===scope)host.append(button);else host.prepend(button);
 }
}
function showRail(visible,remember=true){
 const app=lt('liteApp');
 app.dataset.railHidden=String(!visible);
 syncRailControl();
 if(remember)try{localStorage.setItem(railPreference,visible?'0':'1')}catch{}
}
let railVisible=true;
try{railVisible=localStorage.getItem(railPreference)!=='1'}catch{}
showRail(railVisible,false);
railToggle.onclick=()=>window.RoamindAccount?RoamindAccount.open():showRail(railToggle.getAttribute('aria-expanded')!=='true');
const railObserver=new MutationObserver(syncRailControl);
railObserver.observe(rail,{childList:true});railObserver.observe(main,{childList:true});
let railStart=null,ignoreRailClick=0;
rail.addEventListener('pointerdown',e=>{
 if(e.isPrimary&&e.button===0)railStart={x:e.clientX,y:e.clientY,id:e.pointerId};
},true);
window.addEventListener('pointermove',e=>{
 const s=railStart;if(!s||e.pointerId!==s.id)return;
 const dx=s.x-e.clientX,dy=Math.abs(s.y-e.clientY);
 if(dy>12&&dy>Math.abs(dx)){railStart=null;return}
 if(dx<23||dx<1.6*dy)return;
 railStart=null;ignoreRailClick=performance.now()+350;showRail(false);
 e.stopPropagation();railToggle.focus({preventScroll:true});
},true);
window.addEventListener('pointerup',()=>{railStart=null},true);
window.addEventListener('pointercancel',()=>{railStart=null},true);
rail.addEventListener('click',e=>{if(performance.now()<ignoreRailClick){e.preventDefault();e.stopImmediatePropagation()}},true);
let scrub=null;
function railPick(b){if(b?.dataset.tripKey&&b.dataset.tripKey!==trip)switchTo(area,tab,b.dataset.tripKey);else if(b?.dataset.axis)selectMarket(b)}
rail.addEventListener('click',e=>railPick(e.target.closest('[data-trip-key],[data-axis]')));
rail.addEventListener('pointerdown',e=>{const b=e.target.closest('[data-trip-key],[data-axis]');if(!b||e.button!==0||e.pointerType==='touch')return;scrub=e.pointerId;rail.setPointerCapture(e.pointerId);b.focus({preventScroll:true})});
function underFinger(e){return document.elementFromPoint(e.clientX,e.clientY)?.closest('#ltRail button')}
rail.addEventListener('pointermove',e=>{if(scrub===e.pointerId)railPick(underFinger(e))});
rail.addEventListener('pointerup',e=>{if(scrub===e.pointerId){railPick(underFinger(e));scrub=null}});
rail.addEventListener('pointercancel',()=>scrub=null);rail.ondragstart=e=>e.preventDefault();
function returnFocus(target){if(target?.isConnected)target.focus({preventScroll:true});else main.focus({preventScroll:true})}
function enterSurface(kind,backward,first,previous){
 if(!first){
  const next=panel.getBoundingClientRect();
  if(previous&&(Math.abs(previous.height-next.height)>1||Math.abs(previous.width-next.width)>1||Math.abs(previous.bottom-next.bottom)>1)){
   const limit=Math.max(previous.height,next.height)+'px';
   animate(panel,[{height:previous.height+'px',width:previous.width+'px',maxHeight:limit,transform:'translateY('+(previous.bottom-next.bottom)+'px)'},{height:next.height+'px',width:next.width+'px',maxHeight:limit,transform:'none'}],190);
  }
  animate(paper,[{opacity:.94,transform:'translateX('+(backward?-7:7)+'px)'},{opacity:1,transform:'none'}],180);
  return;
 }
 panel.style.transformOrigin='50% 100%';
 animate(panel,[{transform:'translateY(16px)'},{transform:'none'}],200);
}
function cancelClose(){if(closing){closing.cancel();closing=null}delete panel.dataset.closing}
function sheetPosition(){
 const active=document.activeElement,controls=Array.from(paper.querySelectorAll('input,textarea,select,button,[contenteditable=true]'));
 const focused=paper.contains(active)?{id:active.id,name:active.getAttribute('name'),tag:active.tagName,type:active.type,index:controls.indexOf(active),start:active.selectionStart,end:active.selectionEnd,direction:active.selectionDirection}:null;
 return {scroll:paper.scrollTop,focused};
}
function restoreSheetPosition(state){
 const old=state.focused;
 if(old){
  const controls=Array.from(paper.querySelectorAll('input,textarea,select,button,[contenteditable=true]'));
  const target=old.id?paper.querySelector('#'+CSS.escape(old.id)):old.name?controls.find(n=>n.tagName===old.tag&&n.getAttribute('name')===old.name&&n.type===old.type):controls[old.index];
  if(target?.tagName===old.tag){target.focus({preventScroll:true});if(typeof old.start==='number'&&target.setSelectionRange)try{target.setSelectionRange(old.start,old.end,old.direction)}catch{}}
 }
 paper.scrollTop=state.scroll;
}
function resetSheetBody(){
 paper.querySelectorAll('audio,video').forEach(media=>media.pause());
 options?.onDispose?.();
 paper.replaceChildren();
 const fresh=document.createElement('div');fresh.id=paper.id;fresh.className=paper.className;
 paper.replaceWith(fresh);paper=fresh;
}
function openSheet(title,html,ready,opts={}){
 window.ReadingRoom?.exitSpread();
 window.PlacePicker?.close();
 sheetGeneration++;closeGuard=null;
 const first=!panel.open,update=!first&&opts?.update===true,position=first?null:sheetPosition(),previous=first?null:panel.getBoundingClientRect();cancelClose();
 surfaceMotions.get(panel)?.cancel();surfaceMotions.get(paper)?.cancel();
 panel.style.minHeight=update?'min('+previous.height+'px,var(--usable-height,100dvh))':'';
 if(first){previousFocus=lastGesture?.element?.isConnected&&clock()-lastGesture.t<500?lastGesture.element:document.activeElement;panel.showModal()}
 const heading=lt('ltSheetTitle'),backward=reversing;reversing=false;
 let returning=null;
 if(first)sheetHistory.length=0;
 else if(backward){
  const at=sheetHistory.map(entry=>entry.title).lastIndexOf(title);
  if(at>=0)returning=sheetHistory.splice(at)[0].position;
 }else if(!update&&opts.back&&heading.textContent!==title){
  sheetHistory.push({title:heading.textContent,position});
 }
 resetSheetBody();options=opts||{};panelScreen=null;panel.dataset.kind=options.kind||'detail';
 lt('sheetBack').hidden=typeof options.back!=='function';heading.textContent=title;paper.innerHTML=html;paper.scrollTop=0;
 heading.tabIndex=-1;
 if(!update)heading.focus({preventScroll:true});
 ready?.(paper);window.RefFlows?.decorate?.(paper);if(window.AndroidClient&&typeof Client!=='undefined')Client.prepareForms?.(paper);
 if(update)restoreSheetPosition(position);
 else{if(returning)restoreSheetPosition(returning);enterSurface(panel.dataset.kind,backward,first,previous)}
 if(!panel.contains(document.activeElement))heading.focus({preventScroll:true});
}
function closeSheet(reason='close'){
 if(closeGuard)return closeGuard;
 if(!panel.open)return Promise.resolve(false);
 const generation=sheetGeneration,current=options;
 const finish=()=>{closing=null;if(!panel.open||generation!==sheetGeneration)return;panel.close();delete panel.dataset.closing;panel.style.minHeight='';const reset=current.onClose;resetSheetBody();options={};panelScreen=null;markScreen(baseScreen.id,baseScreen.name,'base');reset?.();returnFocus(previousFocus)};
 const perform=allowed=>{
  if(allowed===false||generation!==sheetGeneration||!panel.open)return false;
  panel.dataset.closing='true';
  const a=animate(panel,[{opacity:1,transform:'none'},{opacity:0,transform:'translateY(18px)'}],140);
  if(!a){finish();return true}closing=a;return new Promise(resolve=>{a.onfinish=()=>{finish();resolve(true)};a.oncancel=()=>resolve(false)});
 };
 try{
  const permitted=current.beforeClose?.(reason);
  if(generation!==sheetGeneration)return Promise.resolve(false);
  const pending=Promise.resolve(permitted).then(perform).catch(e=>{toast(e.message||'请先处理未保存的修改');return false}).finally(()=>{if(closeGuard===pending)closeGuard=null});
  closeGuard=pending;return pending;
 }catch(e){toast(e.message||'请先处理未保存的修改');return Promise.resolve(false)}
}
let leavingEditor=false;
function guardEditor(action,reason){
 if(leavingEditor)return true;
 const guard=[window.RoamindEditorGuard,window.MomentActions?.editGuard,window.RoamindFormGuard,window.PhoneCapture?.leaveGuard,!(reason==='back'&&panel.open)&&window.XYBook?.coverGuard].find(candidate=>candidate?.active);
 if(!guard){
  if(!closeGuard)return false;
  if(reason==='back')return true;
  const pending=closeGuard,generation=sheetGeneration;leavingEditor=true;
  Promise.resolve(pending).then(closed=>{if(closed&&generation===sheetGeneration){leavingEditor=false;action()}}).finally(()=>{leavingEditor=false});return true;
 }
 const editingPanel=panel.open&&guard!==window.XYBook?.coverGuard,generation=sheetGeneration;
 leavingEditor=true;Promise.resolve(guard.requestLeave(reason)).then(async ok=>{
  if(!ok||editingPanel&&generation!==sheetGeneration)return;
  if(reason!=='back'&&editingPanel&&panel.open){if(!await closeSheet(reason)||generation!==sheetGeneration)return}
  leavingEditor=false;action();
 }).catch(e=>toast(e.message)).finally(()=>{leavingEditor=false});return true;
}
function stepBack(){
 if(window.RoamindDateTimePicker?.back())return true;
 if(window.RoamindAccount?.back())return true;
 if(window.JournalEditor?.handleLeaveBack())return true;
 if(lt('sourceDialog').open){lt('sourceDialog').close();return true}
 if(review.open){review.close();return true}
 if(window.JournalStorage?.isOpen()){JournalStorage.close();return true}
 if(window.PlacePicker?.isOpen()){PlacePicker.close();return true}
 if(lt('deckDialog').open){lt('deckDialog').close();return true}
 if(guardEditor(stepBack,'back'))return true;
 if(panel.open){if(typeof options.back==='function'){reversing=true;options.back();reversing=false}else closeSheet();return true}
 if(window.ReadingRoom?.exitSpread())return true;
 if(bookControl&&(XYBook.back?.()||RefMemory.back(main.querySelector('.bk-host'))))return true;
 if(XYSearch.returnFromBook())return true;
 if(area==='memory'&&tab==='itinerary'){if(trip==='all')switchTo('memory','latest','all');else enterPlan();return true}
 if(bookControl&&bookView!=='shelf'){bookControl.show(bookView==='edit'?'detail':'shelf',openBook);return true}
 if(area==='memory'&&tab==='books'){switchTo('memory','latest','all');return true}
 if(sectionTrail.length){selectSection(sectionTrail.pop(),false);return true}
 if(area!=='memory'){switchTo('memory','latest','all');return true}return false;
}
window.phoneReviewBack=stepBack;lt('sheetBack').onclick=stepBack;lt('ltClose').onclick=closeSheet;
panel.addEventListener('cancel',e=>{e.preventDefault();stepBack()});
panel.addEventListener('click',e=>{if(e.target!==panel)return;const r=panel.getBoundingClientRect();if(e.clientY<r.top||e.clientX<r.left||e.clientX>r.right)closeSheet()});
function ask(){
 openSheet('问游心','<div id="ltAsk"></div>',h=>LiteTasks.render({...taskOptions(h.firstChild),area:'ai'}));markScreen('A01','问游心','panel');
}
lt('ask').onclick=ask;
lt('scopeSearch').onclick=()=>XYSearch.open(area);
function openMoment(id,back){
 const m=store.moments.find(x=>x.id===id);if(!m)return;
 let notesGuard=null;
 const src=m.poster||mediaArt[m.cover]||'',playable=['audio','video','live'].includes(m.type);
 const facts='<div class="original-facts">'+clean([tripNames[m.trip],m.place,m.date,m.authorName].filter(Boolean).join(' · '))+'</div>';
 const detail=m.type==='text'?'<article class="rm-entry rm-paper-detail" data-review-subject="'+clean(m.title)+'">'+facts+MemoryStock.slip(m,true,true)+'</article>':
  '<article>'+(!playable&&src?'<img class="original-photo" src="'+clean(src)+'" alt="">':'')+(playable?(m.type==='audio'?'<audio controls aria-label="播放原录音"></audio>':'<video controls playsinline class="lt-original" poster="'+clean(src)+'"></video>'):'')+facts+'<p>'+clean(m.body||m.title)+'</p></article>';
 openSheet(m.type==='text'?'手写片刻':m.title,detail,host=>{
  const el=host.querySelector('audio,video');
  if(el){if(m.file)fileURL(m.file).then(url=>{if(el.isConnected)el.src=url}).catch(()=>toast('找不到本机媒体文件'));else el.src=mediaArt[m.clip]}
  PhoneCapture.mountExtras?.(host,m,{fileURL});
  window.ClientMomentSync?.attach(host,m.id);
  const notes=document.createElement('section');notes.className='moment-notes';
  if(window.RoamindAccount&&!RoamindAccount.authenticated){
   notes.innerHTML='<p class="ra-example-note">登录后可编辑或批注这条示例片刻。</p><button type="button" class="ma-detail-manage">管理片刻</button>';
   notes.querySelector('button').onclick=()=>MomentActions.open(id,{back:()=>openMoment(id,back)});host.querySelector('article').append(notes);return;
  }
  notes.innerHTML='<details><summary>批注与备注</summary><form class="moment-notes-form"><div data-notes></div><label>我的备注<input maxlength="300" name="remark"></label><label>追加批注<textarea maxlength="1500" name="annotation" rows="2"></textarea></label><p class="ui-status" role="status" data-tone="neutral" aria-live="polite"></p><button type="submit" class="ui-action">保存批注与备注</button></form></details>';
  const form=notes.querySelector('form'),list=notes.querySelector('[data-notes]'),remark=notes.querySelector('[name=remark]'),annotation=notes.querySelector('textarea'),status=form.querySelector('[role=status]'),submit=form.querySelector('[type=submit]');remark.value=m.remark||'';
  function renderNotes(){list.replaceChildren();for(const note of m.annotations||[]){const node=document.createElement('p');node.textContent=note.text;list.append(node)}}
  host.querySelector('article').append(notes);
  function commitNotes(){
   if(store.moments.find(x=>x.id===id)!==m)return '这条片刻刚有新修改，请存草稿后重新打开。';
   const previous=m.annotations,old=m.remark,text=annotation.value.trim();m.remark=remark.value.trim();m.annotations=text?[...(previous||[]),{text,at:Date.now()}]:previous||[];
   try{if(save()===false)throw Error('本机未能保存，请检查可用空间。')}catch(error){m.annotations=previous;m.remark=old;return error.message||'未能保存，输入仍保留。'}
   annotation.value='';remark.value=m.remark;renderNotes();status.textContent='批注与备注已保存。';status.dataset.tone='success';status.dataset.error='false';return true;
  }
  notesGuard=JournalEditor.protectForm(form,{key:'roamind.moment-notes.v1.'+id,read:()=>({remark:remark.value,annotation:annotation.value}),write:value=>{remark.value=String(value.remark||'');annotation.value=String(value.annotation||'')},save:commitNotes,status,title:'批注与备注还没保存',message:'备注仅自己可见。离开前可保存修改或保留草稿。'});
  let noteSaving=false;const syncNotes=()=>{submit.disabled=noteSaving||!notesGuard.active;submit.textContent=notesGuard.active?'保存批注与备注':'已保存'};
  form.addEventListener('input',()=>{status.textContent='';status.dataset.tone='neutral';status.dataset.error='false';syncNotes()});
  form.onsubmit=async event=>{event.preventDefault();if(noteSaving)return;noteSaving=true;syncNotes();try{await notesGuard.save()}finally{noteSaving=false;syncNotes()}};
  renderNotes();syncNotes();if(notesGuard.active)notes.querySelector('details').open=true;
  const add=document.createElement('button');add.className='cine-insert';add.textContent='添加到手账';
  add.onclick=()=>notesGuard.run(()=>XYBook.addMoment(m),'add-to-book');host.querySelector('article').append(add);
  const manage=document.createElement('button');manage.type='button';manage.className='ma-detail-manage';manage.textContent='管理片刻';
  manage.onclick=()=>notesGuard.run(()=>MomentActions.open(id,{back:()=>openMoment(id,back)}),'manage-moment');host.querySelector('article').append(manage);
  },{beforeClose:reason=>notesGuard?.requestLeave(reason),onClose:()=>notesGuard?.dispose(),back:back?()=>notesGuard?notesGuard.run(back,'back'):back():undefined});if(m.credit){const credit=document.createElement('small');credit.className='rm-photo-credit';credit.textContent=m.credit;paper.querySelector('article')?.append(credit)}markScreen('M02','片刻详情','panel');
}
function captureContext(quick=false){
 if(window.RoamindAccount&&!RoamindAccount.authenticated){requireSignedIn(record,{v:1,action:'record'});return null}
 async function deleteFile(key){const conn=await db();await new Promise((ok,fail)=>{const tx=conn.transaction('clips','readwrite');tx.objectStore('clips').delete(key);tx.oncomplete=ok;tx.onabort=()=>fail(tx.error);tx.onerror=()=>fail(tx.error)});const url=mediaCache.get(key);if(url)URL.revokeObjectURL(url);mediaCache.delete(key)}
 const activeTrip=area==='memory'?(tab==='latest'?RefMemory.scopeTrip():bookView==='detail'?RoamindBooks.get(openBook)?.trip:trip):catalogTrip();
 const scoped={trip:activeTrip};if(area==='memory'&&tab==='latest')RefMemory.assignBook?.(scoped);
 let bookId=area==='memory'&&tab==='itinerary'&&trip!=='all'?trip:area==='memory'&&tab!=='latest'&&bookView==='detail'?openBook:scoped.bookId;
 if(quick){
  const now=new Date(),today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
  const current=JourneyBooks.list().filter(book=>{const first=ItineraryModel.dateFor(book.startDate,0),last=ItineraryModel.dateFor(first,Math.max(0,ItineraryModel.read(book).days.length-1));return first&&first<=today&&last>=today});
  const selected=current.find(book=>book.id===bookId)||(current.length===1?current[0]:null);
  if(selected)bookId=selected.id;
 }
 return {store,save,art:mediaArt,trip:activeTrip||'all',bookId,journeys:window.JourneyBooks,openSheet,closeSheet,toast,fileURL,writeFile,deleteFile,mediaPoster,openMoment,markScreen,
  onSaved:moment=>{RefMemory.noteSaved?.(moment);if(area==='memory'){content();main.scrollTop=0}}};
}
function record(){const context=captureContext();if(context)PhoneCapture.open(context)}
function catalogTrip(){
 const axes=XYMarket.axes(area,tab),value=area==='tour'&&tab!=='mine'?axes.primaryId:axes.secondaryId;
 return Object.hasOwn(tripNames,value)?value:'all';
}
const reviewKey='roamind.phone.screen-review.travelplayer.20261204';
let notes={};try{notes=JSON.parse(localStorage.getItem(reviewKey)||'{}')||{}}catch{}
function stash(){
 if(!reviewing)return true;
 const status=lt('rvForm').elements.decision.value,note=lt('rvText').value,k=reviewing.key;
 if(!note.trim()&&status==='待确认')delete notes[k];else notes[k]={...reviewing,status,note};
 try{localStorage.setItem(reviewKey,JSON.stringify(notes));return true}catch{lt('rvMessage').textContent='浏览器未保存，请先导出意见。';return false}
}
function inspectScreen(){
 if(review.open)return;
 const which=panel.open&&panelScreen?panelScreen:baseScreen;
 const meta=panel.open?paper.querySelector('[data-review-subject]'):null;
 const subject=panel.open?(meta?.dataset.reviewSubject||paper.querySelector('.mk-summary b,.mk-receipt h3,.pc-saved-title')?.textContent||lt('ltSheetTitle').textContent):(bookView==='detail'&&tab==='books'?main.querySelector('.bk-folio-head h2')?.textContent:which.name);
 const belonging=meta?.dataset.reviewTrip||trip;
 const selected=Array.from(lt('ltTabs').querySelectorAll('[aria-current=true],[aria-pressed=true]'),node=>node.textContent.trim());
 const selection=selected.concat(lt('ltRail').querySelector('[aria-current=true]')?.getAttribute('aria-label')||lt('ltRail').querySelector('[aria-current=true]')?.textContent.trim()||[]).join(' · ')||tripNames[trip];
 const searchTerm=paper.querySelector('#xy-query')?.value.trim();
 const target=searchTerm||subject;
 showOpinion({key:JSON.stringify([which.id,selection,area,target]),screen:which.id,title:which.name,area:routes[area][0],trip:tripNames[belonging]||tripNames[trip],filter:selection,subject:target});
}
function showOpinion(ref){
 reviewing=ref;
 const entry=notes[reviewing.key];
 lt('rvCode').textContent=ref.screen+'　/　'+ref.area+'　/　'+ref.trip;lt('rvTitle').textContent=ref.title;lt('rvText').value=entry?.note||'';
 lt('rvForm').elements.decision.value=entry?.status||'待确认';lt('rvMessage').textContent='';review.showModal();
 animate(review,[{opacity:.5,transform:'translateY(22px)'},{opacity:1,transform:'none'}],180);
}
document.querySelectorAll('.rv-open').forEach(b=>b.onclick=inspectScreen);lt('rvClose').onclick=()=>review.close();
lt('rvForm').oninput=stash;lt('rvForm').onsubmit=e=>{e.preventDefault();if(stash())review.close()};
lt('rvExport').onclick=()=>{
 stash();const json=JSON.stringify({版次:'游心 · 动态旅行手账审稿',意见:Object.values(notes)},null,2);
 if(typeof window.roamindReviewExport==='function'){if(!window.roamindReviewExport(json))lt('rvMessage').textContent='系统保存窗口未能打开，意见仍在本机。';return}
 const blob=new Blob([json],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='游心-旅行手账审稿意见.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
};
function paintHomePlace(){
 const commercial=['service','tour'].includes(area),scope=commercial?'service':'memory',label=commercial?'全部目的地':'片刻位置';
 const chosen=window.PlacePicker?.current(scope)?.name;
 const btn=lt('homePlace');btn.querySelector('span').textContent=chosen||label;btn.dataset.placeScope=area;
 btn.setAttribute('aria-controls','placePicker');
 btn.setAttribute('aria-label','筛选'+label+(chosen?'，当前'+chosen:'，当前全部'));btn.title='筛选'+label+(chosen?' · '+chosen:'');
}
lt('homePlace').onclick=()=>{
 if(area==='tour')return CommerceTours.openPlaceFilter();
 if(area==='service')return CommerceService.openPlaceFilter();
 PlacePicker.open({scope:'memory',mode:'home',available:[...new Set(store.moments.map(m=>typeof m.place==='object'?m.place?.name:m.place).filter(Boolean))]});
};
window.PlacePicker?.subscribe('memory',()=>{paintHomePlace();if(area==='memory'&&tab==='latest')content()});
window.PlacePicker?.subscribe('service',paintHomePlace);paintHomePlace();
lt('ltBrand').src=mediaArt.brand;
lt('ltAIIcon').src=mediaArt.ai;
for(const [v,key] of Object.entries({ltgrain:'grain',ltforest:'bg','xy-book-stock':'book-stock','ref-bg':'bg','ref-grain':'grain','ref-paper':'paper','ref-key':'brass-key','ref-rim':'film-edge','ref-tray':'dock-body','ref-ai':'ai'}))
 document.documentElement.style.setProperty('--'+v,'url("'+mediaArt[key]+'")');
const firstSection=sectionAtLocation();
const marketReviewEntry=firstSection==='market-review'||(!firstSection&&document.documentElement.hasAttribute('data-market-review'));
area=Object.hasOwn(routes,firstSection)?firstSection:marketReviewEntry?'service':'memory';
tab=['journal','shelf'].includes(firstSection)?'books':firstSection==='itinerary'?'itinerary':chosenTabs[area];
if(tab==='itinerary')trip=planAtLocation()||'all';
function restoreJournal(){
 const id=new URLSearchParams(location.search).get('openBook')||'dianxi',book=JourneyBooks.get(id);
 if(!book){toast('这本手账暂未保存在当前设备。');return}
 if(JourneyBooks.isPlanOnly(book)){
  const url=new URL(location.href);url.searchParams.delete('openBook');url.searchParams.set('plan',id);url.hash='itinerary';
  setPageAddress(url,true);readingLocation=true;try{enterPlan(id)}finally{readingLocation=false}
 }else enterBook(id);
}
content();
if(firstSection==='journal')restoreJournal();
if(firstSection==='shelf'){
 const id=new URLSearchParams(location.search).get('chooseCover');
 if(id&&JourneyBooks.get(id)){bookControl?.show('edit',id);main.querySelector('[data-cover-picker]')?.click()}
}
if(firstSection==='record')record();
const requestedItem=new URLSearchParams(location.search).get('item');
if(requestedItem&&area==='tour')window.TourCatalog.refresh().then(()=>CommerceTours.openItem(requestedItem));
if(requestedItem&&area==='service'&&CommerceService.openItem(requestedItem)){
 if(new URLSearchParams(location.search).get('intent')==='inquire')paper.querySelector('[data-svc-action=inquire]')?.click();
}
function restoreLocation(){
 if(document.querySelector('dialog[open]'))return;
 const section=sectionAtLocation();
 readingLocation=true;
 try{
 if(section==='record')record();
 else if(section==='itinerary')enterPlan(planAtLocation());
 else if(section==='journal')restoreJournal();
 else if(section==='shelf')switchTo('memory','books','all');
 else if(Object.hasOwn(routes,section))switchTo(section,section==='memory'?'latest':chosenTabs[section],'all');
 else if(!section)switchTo('memory','latest','all');
 }finally{readingLocation=false}
}
window.addEventListener('hashchange',restoreLocation);
window.addEventListener('popstate',restoreLocation);

if(window.RoamindAccount){
 const register=(name,handler)=>RoamindAccount.registerIntent(name,handler);
 register('record',record);
 register('create-journey',()=>{enterPlan();main.querySelector('[data-pi-create]')?.click()});
 for(const action of ['create-book','edit-book','edit-page','add-book-page','design-book','book-summary','book-recorder'])register(action,value=>{
  if(value.id&&!JourneyBooks.get(value.id)){switchTo('memory','books','all');toast('找不到这本示例手账，请重新选择。',undefined,'warning');return}
  switchTo('memory','books','all');XYBook.resumeIntent?.(value);
 });
 register('edit-journey',value=>{if(!value.id||!JourneyBooks.get(value.id)){enterPlan();toast('找不到这趟行程，请重新选择。',undefined,'warning');return}if(value.control==='cover'){enterPlan();const button=Array.from(main.querySelectorAll('[data-pi-cover]')).find(b=>b.dataset.piCover===value.id);if(button)button.click();else toast('当前行程没有可用的封面。',undefined,'info')}else{enterPlan(value.id);ItineraryView.resumeIntent(value)}});
 register('manage-moment',value=>MomentActions.open(value.id));
 register('reminders',value=>RoamindReminders.open({journeyId:value.id}));
 for(const kind of ['book','journey','moment','service','tour'])register('share-'+kind,value=>RoamindShare.open({kind,id:value.id}));
 register('copy-shared-plan',value=>window.AndroidClient?Client.resumePublic(value.id):RoamindShare.restoreIncoming?.(value.id));
 const serviceAction=(id,action)=>{if(CommerceService.openItem(id))paper.querySelector('[data-svc-action="'+action+'"]')?.click();else toast('这项服务暂不在当前目录中。',undefined,'warning')};
 register('service-inquire',value=>serviceAction(value.id,'inquire'));register('service-plan',value=>serviceAction(value.id,'plan'));register('service-favorite',value=>serviceAction(value.id,'fav'));
 const tourAction=(id,action)=>{CommerceTours.openItem(id);paper.querySelector('.ct-route-page[data-ct-current] [data-route-action="'+action+'"]')?.click()};
 register('tour-book',value=>tourAction(value.id,'book'));register('tour-plan',value=>tourAction(value.id,'keep'));
 document.addEventListener('click',event=>{
  if(RoamindAccount.authenticated)return;
  const button=event.target.closest('button');if(!button)return;let intent;
  if(button.matches('[data-pi-create]'))intent={v:1,action:'create-journey'};
  else if(button.matches('[data-pi-empty],[data-pi-ai]'))intent={v:1,action:'ai-diy'};
  else if(button.matches('[data-pi-cover]'))intent={v:1,action:'edit-journey',id:button.dataset.piCover,control:'cover'};
  else if(button.matches('[data-pi-remind]'))intent={v:1,action:'reminders',id:button.dataset.piRemind};
  else if(button.matches('[data-svc-action]')){const action={inquire:'service-inquire',plan:'service-plan',fav:'service-favorite'}[button.dataset.svcAction],id=button.closest('[data-svc-id]')?.dataset.svcId;if(action&&id)intent={v:1,action,id};}
  else if(button.matches('[data-route-action]')){const action={book:'tour-book',keep:'tour-plan'}[button.dataset.routeAction],id=button.closest('[data-ct-product]')?.dataset.ctProduct;if(action&&id)intent={v:1,action,id};}
  if(!intent)return;event.preventDefault();event.stopImmediatePropagation();requireSignedIn(null,intent);
 },true);
 RoamindAccount.ready();
}
