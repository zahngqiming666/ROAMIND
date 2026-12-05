window.ReadingRoom=(()=>{
 const modes=new Map(),revealJobs=new WeakMap(),opened=new Set();
 let dispose=null,travel=null,forwarding=false;
 function paintedCover(canvas,signal){
  if(!canvas||canvas.dataset.ready==='true'||signal.aborted)return Promise.resolve();
  return new Promise(resolve=>{
   const done=()=>{observer.disconnect();signal.removeEventListener('abort',done);resolve()};
   const observer=new MutationObserver(()=>{if(canvas.dataset.ready==='true'||!canvas.isConnected)done()});
   observer.observe(canvas,{attributes:true,attributeFilter:['data-ready']});signal.addEventListener('abort',done,{once:true});
  });
 }
 function onScreenPage(room){
  if(!room)return null;
  const bounds=room.querySelector('.rr-viewport').getBoundingClientRect();
  const pages=[...room.querySelectorAll('.rr-page')];
  return pages.reduce((best,el)=>{
   const r=el.getBoundingClientRect(),height=Math.max(0,Math.min(r.bottom,bounds.bottom)-Math.max(r.top,bounds.top));
   const area=height*r.width;return area>best.area?{el,area}:best;
  },{el:pages[0],area:0}).el||null;
 }
 function endTravel(state=travel){
  if(!state||state.ended)return;state.ended=true;state.ac.abort();state.transition?.skipTransition?.();
  state.animations.forEach(a=>a.cancel());state.actor?.remove();
  state.arriving?.removeAttribute('data-rr-arriving');
  for(const el of state.named)if(el.style.viewTransitionName==='roamind-folio')el.style.removeProperty('view-transition-name');
  if(travel===state){travel=null;delete document.documentElement.dataset.rrTravel;delete document.documentElement.dataset.rrFallback}
 }
 function nameFace(state,element){
  element.style.viewTransitionName='roamind-folio';state.named.push(element);
 }
 function copyFace(canvas){
  const copy=document.createElement('canvas');copy.width=canvas.width;copy.height=canvas.height;copy.getContext('2d').drawImage(canvas,0,0);return copy;
 }
 async function fallback(state,source,update){
  document.documentElement.dataset.rrFallback=state.back?'back':'open';
  const canvas=source.matches('canvas')?source:source.querySelector('canvas');
  if(!canvas||!canvas.width){await update(false);endTravel(state);return}
  const from=source.getBoundingClientRect(),actor=document.createElement('div');state.actor=actor;
  actor.className='rr-travel-actor';actor.ariaHidden='true';
  Object.assign(actor.style,{left:from.left+'px',top:from.top+'px',width:from.width+'px',height:from.height+'px'});
  const front=copyFace(canvas);actor.append(front);document.body.append(actor);
  const target=await update(false);if(!target||state.ac.signal.aborted){endTravel(state);return}
  const to=target.getBoundingClientRect(),newCanvas=target.matches('canvas')?target:target.querySelector('canvas');
  if(!from.width||!to.width||!newCanvas||matchMedia('(prefers-reduced-motion:reduce)').matches){endTravel(state);return}
  actor.append(copyFace(newCanvas));actor.lastChild.style.opacity=0;
  const timing={duration:state.back?340:460,easing:'cubic-bezier(.26,.64,.27,1)',fill:'both'};
  const destination='translate('+(to.left-from.left)+'px,'+(to.top-from.top)+'px) scale('+(to.width/from.width)+','+(to.height/from.height)+')';
  state.animations.push(actor.animate([{transform:'none'},{transform:destination}],timing));
  state.animations.push(actor.lastChild.animate([{opacity:0},{opacity:0,offset:.26},{opacity:1,offset:.86},{opacity:1}],timing));
  await Promise.allSettled(state.animations.map(a=>a.finished));endTravel(state);
 }
 document.addEventListener('click',event=>{
  if(forwarding)return;
  const open=event.target.closest('.jr-host[data-view=shelf] [data-jr=open]'),back=event.target.closest('.jr-host[data-view=detail] [data-jr=shelf]');
  if(!open&&!back){if(travel)endTravel();return}
  if(travel)endTravel();
  const room=back?.closest('.rr-room'),tile=open?.closest('[data-jr-open-book]');
  const id=room?.dataset.rrBook||tile?.dataset.jrOpenBook||document.querySelector('#ltRail [data-jr-book][aria-current=true]')?.dataset.jrBook;
  const source=back?(onScreenPage(room)||back.closest('.jr-host')?.querySelector('.jr-empty')):(open.querySelector('canvas')||open.closest('.jr-host')?.querySelector('.jr-cover-tile canvas'));
  if(!id||!source||!source.getBoundingClientRect().width)return;
  event.preventDefault();event.stopImmediatePropagation();
  const state={ac:new AbortController(),animations:[],named:[],back:!!back,transition:null,actor:null};travel=state;
  document.documentElement.dataset.rrTravel=back?'back':'open';
  async function update(named){
   if(state.ac.signal.aborted)return null;
   forwarding=true;try{(open||back).click()}finally{forwarding=false}
   let target;
   if(back){
    target=document.querySelector('[data-jr-open-book="'+CSS.escape(id)+'"] canvas')||document.querySelector('.jr-host .jr-cover-tile canvas');
    if(target){
     if(!named){state.arriving=target;target.dataset.rrArriving=''}
     target.closest('button')?.scrollIntoView({behavior:'instant',block:'nearest'});await paintedCover(target,state.ac.signal);
    }
   }else{
    const next=document.querySelector('.rr-room');if(next)await revealJobs.get(next)?.();
    target=onScreenPage(next)||document.querySelector('.jr-host .jr-empty');
   }
   if(named&&target?.isConnected&&!state.ac.signal.aborted)nameFace(state,target);
   return target;
  }
  if(document.startViewTransition&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
   nameFace(state,source);
   const vt=document.startViewTransition(()=>update(true));state.transition=vt;
   vt.ready.catch(()=>{});vt.finished.catch(()=>{}).finally(()=>{state.transition=null;endTravel(state)});
  }else{fallback(state,source,update).catch(()=>endTravel(state))}
 },true);
 window.addEventListener('pagehide',()=>endTravel());
 window.addEventListener('resize',()=>{if(travel)endTravel()});
 function mount({holder,book,index,setIndex}){
  dispose?.();
  const n=book.pages.length,events=new AbortController(),renderJobs=new WeakMap();
  if(!holder.closest('#ltMain')||!n)return;
  const on=(t,name,f,opts={})=>t.addEventListener(name,f,{...opts,signal:events.signal});
  const rotation=matchMedia('(orientation:landscape) and (max-height:680px), (orientation:landscape) and (pointer:coarse)');
  const key=()=>book.id+(rotation.matches?'/wide':'/tall');
  const currentMode=()=>modes.get(key())||(rotation.matches?'spread':'flat');
  const bookmarkKey='roamind.reading.bookmark.'+book.id;
  let bookmark='';
  try{bookmark=localStorage.getItem(bookmarkKey)||''}catch{}
  const saved=book.pages.findIndex(page=>page.id===bookmark);
  let mode=currentMode(),current=opened.has(book.id)||saved<0?index:saved,io,indexObserver,monitoring=false,frame,marker,turn=null;
  const firstVisit=!opened.has(book.id)&&!bookmark;
  opened.add(book.id);
  const real=i=>Math.max(0,Math.min(n-1,i));
  const label=i=>String(i+1).padStart(2,'0');
  const stop=()=>{window.JournalPlayer?.stop?.();room.querySelectorAll('audio').forEach(el=>el.pause())};
  const selectable=holder.querySelector('[data-jr=route]')!==null;
  const hasUndo=holder.querySelector('[data-jr=undo]')!==null;
  const room=document.createElement('section');room.className='rr-room';room.dataset.rrBook=book.id;room.setAttribute('aria-label','手账阅读与编辑');
  const coverArt=mediaArt['field-'+book.template]||mediaArt['field-lake'];
  if(coverArt)room.style.setProperty('--rr-cover','url("'+coverArt+'")');
  if(mediaArt['field-plain'])room.style.setProperty('--rr-paper','url("'+mediaArt['field-plain']+'")');
  room.innerHTML='<header class="rr-head"><button type="button" data-jr="shelf" class="rr-back" aria-label="返回手账书架"><i aria-hidden="true"></i><span>书架</span></button><div class="rr-title"><strong>'+clean(book.title)+'</strong>'+(book.place?'<small>'+clean(book.place)+'</small>':'')+'</div>'+
   '<div class="rr-modes" role="group" aria-label="阅读方式"><button data-rr-mode="flat">平铺</button><button data-rr-mode="spread">双页</button></div><button class="rr-more" type="button" data-rr-menu aria-label="手账选项" aria-expanded="false"><i aria-hidden="true"></i></button>'+
   '<div class="rr-menu" hidden><button data-rr-design>游心排版手账</button><button data-rr-itinerary>行程安排</button><button data-jr="cover">编辑封面</button>'+(selectable?'<button data-jr="route">路线手记</button>':'')+'<button data-jr="summary">纪念卡与成书</button><button data-rr-storage>本机资料与备份</button><button data-rr-review>给这屏意见</button></div></header>'+
   '<div class="rr-viewport"><div class="rr-pages"></div><nav class="rr-index" aria-label="本册书页"><h3>书页目录</h3>'+book.pages.map((p,i)=>'<button type="button" data-rr-jump="'+i+'"><canvas aria-hidden="true"></canvas><em>'+label(i)+'</em><span><b>'+clean(p.title||'空白书页')+'</b>'+(p.place||p.date?'<small>'+clean([p.place,p.date].filter(Boolean).join(' · '))+'</small>':'')+'</span></button>').join('')+'</nav>'+
   (hasUndo?'<button class="rr-undo" data-jr="undo">撤销刚加入的书页</button>':'')+'</div>'+
   '<footer class="rr-foot"><button class="rr-add" type="button" data-jr="add"><i aria-hidden="true">＋</i>添一页</button><button class="rr-share-trip" type="button" data-jr="journey-plan" aria-label="行程与分享"><span>行程与</span>分享</button><div class="rr-pagekeys"><button aria-label="上一页" data-rr-step="-1">‹</button><output aria-label="页码"></output><button aria-label="下一页" data-rr-step="1">›</button></div></footer>';
  holder.replaceChildren(room);
  const head=room.querySelector('.rr-head'),scroller=room.querySelector('.rr-viewport'),stage=room.querySelector('.rr-pages'),menu=room.querySelector('.rr-menu'),menuButton=room.querySelector('[data-rr-menu]');
  function mark(i){const next=real(i);if(next!==current)stop();current=next;setIndex(current);
   try{const id=book.pages[current].id;if(id!==bookmark){localStorage.setItem(bookmarkKey,id);bookmark=id}}catch{}
   const pair=Math.floor(current/2)*2;
   const end=mode==='spread'?Math.min(pair+1,n-1):current;
   const start=mode==='spread'?pair:current;
   room.querySelector('output').textContent=label(start)+(start===end?'':'–'+label(end))+' / '+String(n).padStart(2,'0');
   room.querySelector('[data-rr-step="-1"]').disabled=start===0;room.querySelector('[data-rr-step="1"]').disabled=end===n-1;
   room.querySelectorAll('[data-rr-jump]').forEach(b=>b.setAttribute('aria-current',String(+b.dataset.rrJump===current)));
  }
  function markup(i){
   return '<article class="rr-leaf" data-rr-leaf="'+i+'"><div class="rr-page" data-rr-page="'+i+'"><canvas class="jr-leaf" role="img" aria-label="'+clean(book.pages[i].title||'空白书页')+'"></canvas></div>'+
    '<footer class="rr-leaf-foot"><small>'+label(i)+' / '+String(n).padStart(2,'0')+'</small><button type="button" class="rr-pencil" data-rr-edit="'+i+'" aria-label="编辑第 '+(i+1)+' 页"><span><i aria-hidden="true"></i>编辑此页</span></button></footer></article>';
  }
  function draw(el){
   if(renderJobs.has(el))return renderJobs.get(el);
   const i=Number(el.dataset.rrPage),canvas=el.querySelector('canvas');
   const job=XYBook.drawLeaf(canvas,book,book.pages[i],i,mode==='flat'?1000:800).then(()=>{
    if(el.isConnected&&!events.signal.aborted)XYBook.mountPlayer(el,canvas,book,i);
    return canvas;
   });renderJobs.set(el,job);return job;
  }
  function focusLeaf(i,behavior='instant'){
   const leaf=stage.querySelector('[data-rr-leaf="'+i+'"]');if(!leaf)return;
   scroller.scrollTo({top:i===0?0:Math.max(0,scroller.scrollTop+leaf.getBoundingClientRect().top-scroller.getBoundingClientRect().top-4),behavior});
  }
  function paintPages(scrollToCurrent=true){
   stop();turn?.cancel();io?.disconnect();monitoring=false;cancelAnimationFrame(marker);
   room.dataset.mode=mode;
   room.querySelectorAll('[data-rr-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.rrMode===mode)));
   const pair=Math.floor(current/2)*2;
   const indices=mode==='flat'?Array.from({length:n},(_,i)=>i):[pair,pair+1].filter(i=>i<n);
   stage.innerHTML=indices.map(markup).join('')+(mode==='spread'&&indices.length===1?'<div class="rr-endleaf" aria-label="封底内侧"></div>':'');
   io=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){draw(e.target);io.unobserve(e.target)}},{root:scroller,rootMargin:'130% 0px'});
   stage.querySelectorAll('.rr-page').forEach(p=>{io.observe(p);if(mode==='spread'||Number(p.dataset.rrPage)===current)draw(p)});
   mark(current);if(mode==='spread')scroller.scrollTop=0;else if(scrollToCurrent)focusLeaf(current);
   marker=requestAnimationFrame(()=>{if(mode==='flat'&&scrollToCurrent)focusLeaf(current);monitoring=true});
  }
  function copyCanvas(from){
   const copy=document.createElement('canvas');copy.width=from.width;copy.height=from.height;
   copy.getContext('2d').drawImage(from,0,0);return copy;
  }
  function flip(step){
   const to=mode==='spread'?Math.floor(current/2)*2+step*2:current+step;
   if(to<0||to>=n)return;
   if(mode==='flat'){stop();mark(to);focusLeaf(to);return}
   const moving=stage.querySelector(step>0?'.rr-leaf:nth-child(2) canvas':'.rr-leaf:first-child canvas');
   const still=stage.querySelector(step>0?'.rr-leaf:first-child canvas':'.rr-leaf:nth-child(2) canvas');
   const side=step>0?'from-right':'from-left',a=moving&&!reduced()?copyCanvas(moving):null,b=a&&still?copyCanvas(still):null;
   mark(to);paintPages(false);
   if(!a)return;
   const moved=stage.querySelector(step>0?'.rr-leaf:first-child .rr-page':'.rr-leaf:nth-child(2) .rr-page');
   if(!moved)return;
   const sheet=document.createElement('div'),back=document.createElement('div');sheet.className='rr-turn '+side;back.className='rr-verso';sheet.ariaHidden='true';
   if(b){b.className='rr-underlay '+side;b.ariaHidden='true';stage.append(b)}
   sheet.append(a,back);stage.append(sheet);
   draw(moved).then(cv=>{if(sheet.isConnected)back.append(copyCanvas(cv))});
   const sign=-step,anim=sheet.animate([{transform:'rotateY(0deg)'},{transform:'rotateY('+sign*77+'deg)',offset:.46},{transform:'rotateY('+sign*180+'deg)'}],{duration:380,easing:'cubic-bezier(.33,.07,.19,1)'});
   turn=anim;anim.onfinish=anim.oncancel=()=>{sheet.remove();b?.remove();if(turn===anim)turn=null};
  }
  function orient(){if(!room.isConnected)return;mode=currentMode();paintPages()}
  on(rotation,'change',orient);
  on(scroller,'scroll',()=>{
   if(!monitoring||mode!=='flat'||frame)return;
   frame=requestAnimationFrame(()=>{
    frame=0;
    if(scroller.scrollTop>0&&scroller.scrollHeight-scroller.clientHeight-scroller.scrollTop<=2){mark(n-1);return}
    const line=scroller.getBoundingClientRect().top+Math.min(90,scroller.clientHeight*.23);
    const under=document.elementFromPoint(stage.getBoundingClientRect().left+Math.min(18,stage.clientWidth*.15),Math.min(line,scroller.getBoundingClientRect().bottom-3))?.closest('[data-rr-leaf]');
    if(under&&room.contains(under)&&Number(under.dataset.rrLeaf)!==current)mark(+under.dataset.rrLeaf);
   });
  },{passive:true});
  function closeMenu(){menu.hidden=true;menuButton.setAttribute('aria-expanded','false')}
  on(document,'click',e=>{if(!head.contains(e.target))closeMenu()});
  on(room,'click',e=>{
   if(e.target.closest('.jr-motion'))return;
   const b=e.target.closest('button');
   if(b===menuButton){menu.hidden=!menu.hidden;menuButton.setAttribute('aria-expanded',String(!menu.hidden));return}
   if(!b&&!menu.hidden){closeMenu();return}if(b)closeMenu();
   if(b?.hasAttribute('data-rr-mode')){const m=b.dataset.rrMode;if(m!==mode){mode=m;modes.set(key(),mode);paintPages()}return}
   if(b?.hasAttribute('data-rr-step')){flip(+b.dataset.rrStep);return}
   if(b?.hasAttribute('data-rr-jump')){mark(+b.dataset.rrJump);paintPages();return}
   if(b?.hasAttribute('data-rr-review')){inspectScreen();return}
   if(b?.hasAttribute('data-rr-design')){JourneyBooks.designJournal(book.id,()=>enterBook(book.id));return}
   if(b?.hasAttribute('data-rr-itinerary')){enterPlan(book.id);return}
   if(b?.hasAttribute('data-rr-storage')){JournalStorage.settings();return}
   const target=b?.dataset.rrEdit??(!b?e.target.closest('.rr-page')?.dataset.rrPage:undefined);
   if(target!==undefined&&performance.now()>suppressUntil){mark(+target);stop();XYBook.editAt(book.id,+target,undefined,b?'layout':'words')}
  });
  let start=null,suppressUntil=0;
  on(stage,'pointerdown',e=>{
   start=mode==='spread'&&e.isPrimary&&e.button===0&&!e.target.closest('button,.jr-motion-keys,input,a,audio')?{x:e.clientX,y:e.clientY,id:e.pointerId}:null;
  },{passive:true});
  on(stage,'pointercancel',()=>{start=null});
  on(stage,'pointerup',e=>{if(!start||start.id!==e.pointerId)return;const dx=e.clientX-start.x,dy=e.clientY-start.y;start=null;if(Math.abs(dx)>38&&Math.abs(dx)>Math.abs(dy)*1.5){suppressUntil=performance.now()+350;flip(dx<0?1:-1)}});
  const watch=new MutationObserver(()=>{if(!room.isConnected)cleanup()});watch.observe(main,{childList:true,subtree:true});
  function cleanup(){stop();events.abort();io?.disconnect();indexObserver?.disconnect();watch.disconnect();turn?.cancel();cancelAnimationFrame(frame);cancelAnimationFrame(marker);if(dispose===cleanup)dispose=null}
  dispose=cleanup;paintPages();
  if(firstVisit&&!reduced()){
   const leaf=room.querySelector('[data-rr-page="'+current+'"]'),fly=document.createElement('div');
   if(leaf){
    fly.className='rr-flyleaf';fly.ariaHidden='true';
    const title=document.createElement('strong'),place=document.createElement('small');
    title.textContent=book.title;place.textContent=[book.startDate?.replaceAll('-','.'),book.destinations?.join('  /  ')].filter(Boolean).join('　');
    fly.append(place,title);leaf.append(fly);
    draw(leaf).finally(()=>{
     if(!fly.isConnected)return;
     const animation=fly.animate([{opacity:1},{opacity:.94,offset:.24},{opacity:0,transform:'translateX(-4%) scale(1.035)'}],{duration:980,easing:'cubic-bezier(.22,.61,.32,1)',fill:'forwards'});
     animation.finished.catch(()=>{}).finally(()=>fly.remove());
    });
   }
  }
  indexObserver=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){
   const btn=e.target;indexObserver.unobserve(btn);const i=+btn.dataset.rrJump;XYBook.drawLeaf(btn.querySelector('canvas'),book,book.pages[i],i,112);
  }},{root:scroller,rootMargin:'10% 0px'});
  room.querySelectorAll('[data-rr-jump]').forEach(btn=>indexObserver.observe(btn));
  revealJobs.set(room,()=>{
   const box=scroller.getBoundingClientRect();
   const visible=[...stage.querySelectorAll('.rr-page')].filter(el=>{const r=el.getBoundingClientRect();return r.bottom>box.top&&r.top<box.bottom});
   return Promise.all(visible.map(draw));
  });
 }
 return {mount};
})();
