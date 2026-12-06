/* Shared soft-paper adapter. StPageFlip 2.0.7 is bundled locally under MIT.
   The host owns content, navigation, accessibility and media. This transient,
   inert visual layer never moves or replaces the host's readable DOM. */
window.RoamindPageTurn=(()=>{
 'use strict';
 const limit=(v,min,max)=>Math.max(min,Math.min(max,v));
 const interactive='button,a,input,select,textarea,audio,video,summary,details,[contenteditable=true],[data-no-page-turn]';
 let ghostGuard=null;
 function suppressReleasedPointer(id){
  ghostGuard?.();const ac=new AbortController();let timer;
  const finish=()=>{clearTimeout(timer);ac.abort();if(ghostGuard===finish)ghostGuard=null;};ghostGuard=finish;
  const matches=e=>e.pointerId===undefined||e.pointerId===id;
  window.addEventListener('pointerdown',finish,{capture:true,once:true,signal:ac.signal});
  window.addEventListener('pointerup',e=>{if(matches(e)){clearTimeout(timer);timer=setTimeout(finish,600);}},{capture:true,signal:ac.signal});
  window.addEventListener('click',e=>{if(e.detail>0&&matches(e)){e.preventDefault();e.stopImmediatePropagation();finish();}},{capture:true,signal:ac.signal});
  // A pointer can be cancelled while still held as its reader is removed. The
  // next release must not activate a newly exposed book tile beneath it.
  timer=setTimeout(finish,15000);
 }
 function visual(source){
  if(!source)return document.createElement('div');
  if(source instanceof HTMLCanvasElement){const img=document.createElement('img');img.src=source.toDataURL('image/png');img.className=source.className;img.style.cssText=source.style.cssText;img.style.width=source.style.width||'100%';img.style.height=source.style.height||'100%';img.style.display='block';img.alt='';img.draggable=false;return img;}
  if(source instanceof HTMLImageElement){const img=source.cloneNode(false);for(const name of ['id','hidden','inert','aria-hidden'])img.removeAttribute(name);img.loading='eager';img.alt='';img.draggable=false;return img;}
  const clone=source.cloneNode(true);for(const name of ['id','hidden','inert','aria-hidden'])clone.removeAttribute?.(name);
  clone.querySelectorAll?.('[id]').forEach(el=>el.removeAttribute('id'));
  clone.querySelectorAll?.('img').forEach(img=>{img.loading='eager';img.draggable=false;});
  const originals=source.querySelectorAll?.('canvas')||[],copies=clone.querySelectorAll?.('canvas')||[];
  copies.forEach((el,i)=>el.replaceWith(visual(originals[i])));
  clone.querySelectorAll?.('audio,video,iframe').forEach(el=>{const poster=el.getAttribute('poster'),still=document.createElement(poster?'img':'span');if(poster){still.src=poster;still.alt='';}el.replaceWith(still);});
  clone.querySelectorAll?.('input,textarea,select,button,a').forEach(el=>{el.tabIndex=-1;el.removeAttribute('autofocus');});
  return clone;
 }
 function attach({surface,getIndex,getCount,getBounds,getSource,enabled=()=>true,beforeTurn=()=>{},onCommit=()=>{},onState=()=>{},getTurn}){
  if(!surface)throw Error('A page-turn surface is required');
  const events=new AbortController(),motion=matchMedia('(prefers-reduced-motion:reduce)');
  let active=null,gesture=null,disposed=false,suppressUntil=0;
  surface.classList.add('rpt-surface');
  const on=(target,name,fn,options={})=>target.addEventListener(name,fn,{...options,signal:events.signal});
  const valid=s=>!disposed&&active===s&&!s.abort.signal.aborted&&surface.isConnected&&getIndex()===s.from;
  function state(s,value){if(s)s.state=value;surface.dataset.pageTurn=value;onState({state:value,from:s?.from,to:s?.to,direction:s?.direction});}
  function releaseCapture(){const old=gesture;gesture=null;if(old?.captured&&surface.hasPointerCapture?.(old.id))try{surface.releasePointerCapture(old.id);}catch{}if(old?.dragging){suppressUntil=performance.now()+450;suppressReleasedPointer(old.id);}}
  function clear(s){
   if(!s||s.cleared)return;s.cleared=true;s.abort.abort();cancelAnimationFrame(s.frame);s.book?.destroy();s.overlay?.remove();
   if(active===s){active=null;surface.classList.remove('rpt-turning');state(null,'idle');}
  }
  function cancel(){const s=active;releaseCapture();clear(s);}
  function settings(direction){
   const from=getIndex(),custom=getTurn?.(from,direction),to=custom?.to??from+direction;
   if(to<0||to>=getCount()||to===from)return null;
   return {from,to,direction,front:custom?.front??from,back:custom?.back??to,under:custom?.under??to,still:custom?.still??null,spread:!!custom?.spread};
  }
  function face(source,reverse){const leaf=document.createElement('div');leaf.className='rpt-leaf';leaf.dataset.density='soft';const content=document.createElement('div');content.className='rpt-face';if(reverse)content.classList.add('rpt-countermirror');content.append(visual(source));leaf.append(content);return leaf;}
  function point(s,distance=s.distance,dy=s.dy){
   const lift=Math.min(s.height*.23,Math.max(0,distance)*.28),base=s.corner==='bottom'?s.height-lift:lift;
   return {x:2*s.width-distance,y:limit(base+dy*.55,2,s.height-2)};
  }
  function fold(s){if(!valid(s)||!s.book)return;s.book.getFlipController().fold(point(s));s.overlay.dataset.progress=(limit(s.distance/(2*s.width),0,1)).toFixed(3);}
  async function begin(direction,origin=null,automatic=false){
   if(disposed||active||!enabled())return null;const plan=settings(direction);if(!plan)return null;
   const s=active={...plan,abort:new AbortController(),frame:0,overlay:null,book:null,distance:1,dy:0,state:'preparing',automatic,origin};
   state(s,'preparing');beforeTurn({from:s.from,to:s.to,direction});
   if(motion.matches||typeof St==='undefined'||!St.PageFlip){s.reduced=true;s.ready=true;if(automatic)commit(s);return s;}
   try{
    const bounds=getBounds(s.front),width=bounds?.width,height=bounds?.height;if(!width||!height){clear(s);return null;}
    s.width=width;s.height=height;s.corner=origin&&origin.y-bounds.top<height/2?'top':'bottom';
    const indices=[s.still,s.front,s.back,s.under];
    const sources=await Promise.all(indices.map(index=>index===null?null:getSource(index,{signal:s.abort.signal})));
    if(!valid(s))return null;
    const base=surface.getBoundingClientRect(),overlay=document.createElement('div'),bookHost=document.createElement('div');
    overlay.className='rpt-overlay';overlay.ariaHidden='true';overlay.inert=true;overlay.dataset.spread=String(s.spread);overlay.dataset.direction=String(direction);
    Object.assign(overlay.style,{left:(bounds.left-base.left+surface.scrollLeft-(direction>0?width:0))+'px',top:(bounds.top-base.top+surface.scrollTop)+'px',width:width*2+'px',height:height+'px'});
    bookHost.className='rpt-book';overlay.append(bookHost);surface.append(overlay);s.overlay=overlay;
    const pages=sources.map(source=>face(source,direction<0));
    await Promise.all(pages.flatMap(page=>[...page.querySelectorAll('img')].map(img=>img.decode?.().catch(()=>{}))));
    if(!valid(s)){overlay.remove();return null;}
    const book=s.book=new St.PageFlip(bookHost,{width,height,size:'fixed',usePortrait:false,autoSize:false,startPage:0,drawShadow:true,maxShadowOpacity:.34,flippingTime:650,showCover:false,useMouseEvents:false,showPageCorners:false,mobileScrollSupport:true,clickEventForward:false});
    book.loadFromHTML(pages);surface.classList.add('rpt-turning');s.ready=true;
    // Always use the soft forward geometry. Mirroring the whole book and each
    // face makes a genuine reverse curl, including on a single-page phone.
    book.getFlipController().fold({x:width*2-1,y:s.corner==='bottom'?height-2:2});
    if(automatic){s.distance=Math.min(width*.09,24);settle(s,true);}else if(s.released!==undefined)settle(s,s.released);else{state(s,'dragging');fold(s);}
    return s;
   }catch(error){if(valid(s)){clear(s);onState({state:'error',error,from:s.from,to:s.to,direction});}return null;}
  }
  function commit(s){
   if(!valid(s))return;state(s,'committing');
   // A cancelled/aborted turn never reaches this callback. The host commits its
   // own page index exactly once, after the paper has crossed the spine.
   try{const done=onCommit(s.to,{direction:s.direction,from:s.from});Promise.resolve(done).catch(()=>{}).finally(()=>clear(s));}catch(error){clear(s);onState({state:'error',error});}
  }
  function settle(s,complete){
   if(!valid(s))return;releaseCapture();s.released=complete;if(!s.ready)return;
   if(s.reduced){if(complete)commit(s);else clear(s);return;}
   state(s,complete?'settling':'returning');const distance=s.distance,dy=s.dy,end=complete?2*s.width-1:1,start=performance.now(),duration=complete?Math.max(280,560*(1-distance/(2*s.width))):240;
   function tick(now){
    if(!valid(s)){clear(s);return;}const t=limit((now-start)/duration,0,1),ease=1-Math.pow(1-t,3);s.distance=distance+(end-distance)*ease;s.dy=dy*(1-ease);fold(s);
    if(t<1)s.frame=requestAnimationFrame(tick);else if(complete)commit(s);else clear(s);
   }
   s.frame=requestAnimationFrame(tick);
  }
  function down(event){
   if(!enabled()||disposed||event.button!==0||!event.isPrimary||event.target.closest(interactive))return;
   if(active)cancel();gesture={id:event.pointerId,x:event.clientX,y:event.clientY,lastX:event.clientX,lastTime:performance.now(),dragging:false,captured:false};
  }
  function move(event){
   const g=gesture;if(!g||event.pointerId!==g.id)return;const dx=event.clientX-g.x,dy=event.clientY-g.y;
   if(!g.dragging){
    if(Math.abs(dy)>12&&Math.abs(dy)>Math.abs(dx)){releaseCapture();return;}
    if(Math.abs(dx)<9||Math.abs(dx)<Math.abs(dy)*1.2)return;
    const direction=dx<0?1:-1;if(!settings(direction)){releaseCapture();return;}g.dragging=true;g.direction=direction;
    try{surface.setPointerCapture(g.id);g.captured=true;}catch{}
    begin(direction,{x:g.x,y:g.y});
   }
   event.preventDefault();const s=active;if(!s)return;
   s.distance=Math.max(1,-g.direction*dx);s.dy=dy;g.velocity=(g.lastX-event.clientX)*g.direction/Math.max(1,performance.now()-g.lastTime);g.lastX=event.clientX;g.lastTime=performance.now();fold(s);
  }
  function up(event){
   const g=gesture;if(!g||event.pointerId!==g.id)return;if(!g.dragging){releaseCapture();return;}
   event.preventDefault();const s=active;if(!s){releaseCapture();return;}const width=s.width||getBounds(s.front)?.width||320;
   const complete=s.distance>=width*.30||s.distance>=45&&g.velocity>.45;
   settle(s,complete);
  }
  function lost(event){if(event.type==='lostpointercapture'&&event.target!==surface)return;if(gesture?.id===event.pointerId)cancel();}
  on(surface,'pointerdown',down,{passive:true});on(surface,'pointermove',move,{passive:false});on(surface,'pointerup',up);on(surface,'pointercancel',lost);on(surface,'lostpointercapture',lost);
  on(surface,'dragstart',event=>{if(enabled())event.preventDefault();},{capture:true});
  // Catch the click generated by a completed/cancelled drag before document
  // navigation guards can mistake it for a fresh reader or editor action.
  on(window,'click',event=>{if(surface.contains(event.target)&&(active||performance.now()<suppressUntil)){event.preventDefault();event.stopImmediatePropagation();}},{capture:true});
  on(window,'resize',cancel);on(window,'blur',cancel);on(window,'pagehide',cancel);on(document,'visibilitychange',()=>{if(document.hidden)cancel();});
  on(document,'keydown',event=>{if(event.key==='Escape'&&active){event.preventDefault();event.stopPropagation();cancel();}},{capture:true});
  on(motion,'change',cancel);
  state(null,'idle');
  return {turn(direction){if(!active)return begin(direction<0?-1:1,null,true);return Promise.resolve(null);},cancel,destroy(){if(disposed)return;cancel();disposed=true;events.abort();surface.classList.remove('rpt-surface');delete surface.dataset.pageTurn;},get busy(){return !!active;}};
 }
 return {attach};
})();
