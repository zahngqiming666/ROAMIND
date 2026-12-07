/* Shared book-material adapter. StPageFlip 2.0.7 is bundled locally under MIT.
   The host owns content, navigation, accessibility and media. This transient,
   inert visual layer never moves or replaces the host's readable DOM. */
window.RoamindPageTurn=(()=>{
 'use strict';
 const limit=(v,min,max)=>Math.max(min,Math.min(max,v));
 const interactive='button:not([data-jr-play]),a,input,select,textarea,audio,video,summary,details,[contenteditable=true],[data-no-page-turn],.jr-folio-media,.rec-wrap';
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
  if(!source){const blank=document.createElement('div');blank.className='rpt-paper-back';blank.ariaHidden='true';return blank;}
  if(source instanceof HTMLCanvasElement){
   const copy=document.createElement('canvas');copy.width=source.width;copy.height=source.height;
   if(source.width&&source.height)copy.getContext('2d').drawImage(source,0,0);
   copy.className=source.className;copy.style.cssText=source.style.cssText;copy.style.width=source.style.width||'100%';copy.style.height=source.style.height||'100%';copy.style.display='block';
   return copy;
  }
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
 function attach({surface,getIndex,getCount,getBounds,getSource,getMaterial=()=> 'paper',enabled=()=>true,beforeTurn=()=>{},onCommit=()=>{},onState=()=>{},onBoundary=()=>{},getTurn}){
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
   const opening=getMaterial(from)==='cover',closing=getMaterial(to)==='cover';
   return {from,to,direction,front:custom?.front??from,back:custom?.spread?(custom.back??null):null,under:custom?.under??to,still:custom?.still??null,spread:!!custom?.spread,material:opening||closing?'cover':'paper',opening};
  }
  function face(source,reverse){const leaf=document.createElement('div');leaf.className='rpt-leaf';leaf.dataset.density='soft';const content=document.createElement('div');content.className='rpt-face';if(reverse)content.classList.add('rpt-countermirror');content.append(visual(source));const sheen=document.createElement('i');sheen.className='rpt-paper-sheen';sheen.ariaHidden='true';content.append(sheen);leaf.append(content);return leaf;}
  function point(s,distance=s.distance,dy=s.dy){
   const lift=Math.min(s.height*.23,Math.max(0,distance)*.28),base=s.corner==='bottom'?s.height-lift:lift;
   return {x:2*s.width-distance,y:limit(base+dy*.55,2,s.height-2)};
  }
  function fold(s){
   if(!valid(s)||!s.overlay)return;const progress=limit(s.distance/s.span,0,1);s.overlay.dataset.progress=progress.toFixed(3);
   if(s.material==='cover'){
    if(!s.board)return;
    // The free edge follows the drag across the spine. A half-page pull is
    // about 60 degrees, not an already edge-on 90-degree board.
    const angle=-Math.acos(limit(s.opening?1-2*progress:2*progress-1,-1,1))*180/Math.PI,lift=Math.sin(-angle*Math.PI/180);
    s.board.style.transform='rotateY('+angle+'deg)';s.overlay.dataset.angle=angle.toFixed(2);
    s.overlay.style.setProperty('--rpt-contact-width',(8+s.width*.28*lift).toFixed(2)+'px');
    s.overlay.style.setProperty('--rpt-contact-opacity',(.08+.42*lift).toFixed(3));
   }else if(s.book){
    s.book.getFlipController().fold(point(s));
    const arc=Math.sin(Math.PI*progress);
    s.overlay.style.setProperty('--rpt-shadow-strength',(.28*arc).toFixed(4));
    s.overlay.style.setProperty('--rpt-curl-light',(.22*arc).toFixed(4));
    s.overlay.style.setProperty('--rpt-curl-pos',(Math.max(8,Math.min(92,(1-progress)*100))).toFixed(1)+'%');
   }
  }
  async function rigid(s,bounds){
   const coverIndex=s.opening?s.from:s.to,paperIndex=s.opening?s.to:s.from;
   const [cover,paper]=await Promise.all([coverIndex,paperIndex].map(index=>getSource(index,{signal:s.abort.signal})));
   if(!valid(s))return false;
   const usable=value=>value&&Number.isFinite(value.left)&&Number.isFinite(value.top)&&Number.isFinite(value.width)&&Number.isFinite(value.height)&&value.width>0&&value.height>0;
   // Hosts may project an offscreen page into its eventual reading position.
   // Media controls can leave that page a different amount of space. Keep its
   // exact print frame beneath the board so commit never resizes the content.
   const measuredCover=getBounds(coverIndex),measuredPaper=getBounds(paperIndex);
   const coverBounds=usable(measuredCover)?measuredCover:bounds,paperBounds=usable(measuredPaper)?measuredPaper:bounds;
   s.width=coverBounds.width;s.height=coverBounds.height;s.span=2*s.width;
   const base=surface.getBoundingClientRect(),overlay=document.createElement('div'),under=document.createElement('div'),board=document.createElement('div');
   overlay.className='rpt-overlay';overlay.ariaHidden='true';overlay.inert=true;overlay.dataset.material='cover';overlay.dataset.spread=String(s.spread);overlay.dataset.direction=String(s.direction);overlay.dataset.coverAction=s.opening?'open':'close';
   Object.assign(overlay.style,{left:(coverBounds.left-base.left+surface.scrollLeft)+'px',top:(coverBounds.top-base.top+surface.scrollTop)+'px',width:s.width+'px',height:s.height+'px',perspective:Math.max(2000,s.width*7)+'px'});
   overlay.style.setProperty('--rpt-board-thickness',limit(s.width/110,2.4,4).toFixed(2)+'px');
   under.className='rpt-rigid-under';const paperFace=document.createElement('div');paperFace.className='rpt-face';paperFace.append(visual(paper));under.append(paperFace);
   const printFrame={left:(paperBounds.left-coverBounds.left)+'px',top:(paperBounds.top-coverBounds.top)+'px',width:paperBounds.width+'px',height:paperBounds.height+'px'};
   Object.assign(under.style,printFrame);
   const contact=document.createElement('div');contact.className='rpt-rigid-contact';
   Object.assign(contact.style,{left:printFrame.left,top:printFrame.top,height:printFrame.height,maxWidth:printFrame.width});
   board.className='rpt-rigid-board';
   const front=document.createElement('div');front.className='rpt-rigid-face rpt-rigid-front';const coverFace=document.createElement('div');coverFace.className='rpt-face';coverFace.append(visual(cover));front.append(coverFace);
   // The inside of a board is an endpaper lining, never a duplicate of the
   // next printed page. The printed page remains one stationary layer below.
   const back=document.createElement('div');back.className='rpt-rigid-face rpt-rigid-back';
   const lining=document.createElement('div');lining.className='rpt-rigid-lining';back.append(lining);board.append(front,back);
   for(const side of ['spine','fore','top','bottom']){const edge=document.createElement('span');edge.className='rpt-rigid-edge rpt-rigid-edge-'+side;board.append(edge);}
   overlay.append(under,contact,board);s.overlay=overlay;s.board=board;surface.append(overlay);fold(s);
   await Promise.all([...overlay.querySelectorAll('img')].map(img=>img.decode?.().catch(()=>{})));
   return valid(s);
  }
  async function begin(direction,origin=null,automatic=false){
   if(disposed||active||!enabled())return null;const plan=settings(direction);if(!plan)return null;
   const s=active={...plan,abort:new AbortController(),frame:0,overlay:null,book:null,distance:1,dy:0,state:'preparing',automatic,origin};
   state(s,'preparing');beforeTurn({from:s.from,to:s.to,direction});
   if(motion.matches||s.material==='paper'&&(typeof St==='undefined'||!St.PageFlip)){s.reduced=true;s.ready=true;if(automatic)commit(s);return s;}
   try{
    const bounds=getBounds(s.front),width=bounds?.width,height=bounds?.height;if(!width||!height){clear(s);return null;}
    s.width=width;s.height=height;s.span=2*width;s.corner=origin&&origin.y-bounds.top<height/2?'top':'bottom';
    if(s.material==='cover'){
     if(!await rigid(s,bounds)){clear(s);return null;}surface.classList.add('rpt-turning');s.ready=true;
     if(automatic){s.distance=0;fold(s);settle(s,true);}else if(s.released!==undefined)settle(s,s.released);else{state(s,'dragging');fold(s);}
     return s;
    }
    const indices=[s.still,s.front,s.back,s.under];
    const sources=await Promise.all(indices.map(index=>index===null?null:getSource(index,{signal:s.abort.signal})));
    if(!valid(s))return null;
    const base=surface.getBoundingClientRect(),overlay=document.createElement('div'),bookHost=document.createElement('div');
    overlay.className='rpt-overlay';overlay.ariaHidden='true';overlay.inert=true;overlay.dataset.material='paper';overlay.dataset.spread=String(s.spread);overlay.dataset.direction=String(direction);overlay.style.setProperty('--rpt-shadow-strength','0');
    Object.assign(overlay.style,{left:(bounds.left-base.left+surface.scrollLeft-(direction>0?width:0))+'px',top:(bounds.top-base.top+surface.scrollTop)+'px',width:width*2+'px',height:height+'px'});
    bookHost.className='rpt-book';overlay.append(bookHost);surface.append(overlay);s.overlay=overlay;
    const pages=sources.map(source=>face(source,direction<0));
    await Promise.all(pages.flatMap(page=>[...page.querySelectorAll('img')].map(img=>img.decode?.().catch(()=>{}))));
    if(!valid(s)){overlay.remove();return null;}
    const book=s.book=new St.PageFlip(bookHost,{width,height,size:'fixed',usePortrait:false,autoSize:false,startPage:0,drawShadow:true,maxShadowOpacity:.3,flippingTime:680,showCover:false,useMouseEvents:false,showPageCorners:false,mobileScrollSupport:true,clickEventForward:false});
    book.loadFromHTML(pages);surface.classList.add('rpt-turning');s.ready=true;
    // Always use the soft forward geometry. Mirroring the whole book and each
    // face makes a genuine reverse curl, including on a single-page phone.
    book.getFlipController().fold({x:width*2-1,y:s.corner==='bottom'?height-2:2});
    if(automatic){s.distance=2;settle(s,true);}else if(s.released!==undefined)settle(s,s.released);else{state(s,'dragging');fold(s);}
    return s;
   }catch(error){if(valid(s)){clear(s);onState({state:'error',error,from:s.from,to:s.to,direction});}return null;}
  }
  function commit(s){
   if(!valid(s))return;state(s,'committing');
   // A cancelled/aborted turn never reaches this callback. The host commits its
   // own page index exactly once, after the paper has crossed the spine.
   // Keep the transient overlay for two paint frames after commit settles so
   // the newly rendered target leaf is fully composited on GPU with zero blink.
   const finish=()=>{if(!s.cleared)requestAnimationFrame(()=>requestAnimationFrame(()=>clear(s)));};
   try{const done=onCommit(s.to,{direction:s.direction,from:s.from});Promise.resolve(done).catch(()=>{}).finally(finish);}catch(error){clear(s);onState({state:'error',error});}
  }
  function bounceEdge(direction){
   if(!motion.matches&&surface.animate){
    const shift=direction>0?-13:13;
    surface.animate([{transform:'translateX(0)'},{transform:'translateX('+shift+'px)',offset:.35},{transform:'translateX(0)'}],{duration:260,easing:'cubic-bezier(.22,.85,.32,1)'});
   }
   window.RoamindTactile?.edgeBump?.();
   onBoundary({direction,index:getIndex(),count:getCount()});
  }
  function settle(s,complete,velocity=0){
   if(!valid(s))return;releaseCapture();s.released=complete;if(!s.ready)return;
   if(s.reduced){if(complete)commit(s);else clear(s);return;}
   state(s,complete?'settling':'returning');
   if(complete)window.RoamindTactile?.paperTurn?.(s.direction);
   const distance=s.distance,dy=s.dy,end=complete?s.span-(s.material==='cover'?0:1):s.material==='cover'?0:1,start=performance.now();
   const remain=limit(Math.abs(end-distance)/Math.max(1,s.span),0,1);
   const speedBoost=s.automatic?1:limit(1+Math.max(0,velocity)*.35,1,1.65);
   const baseMs=s.automatic?(s.material==='cover'?520:580):complete?Math.max(250,510*remain/speedBoost):Math.max(200,290*(1-remain*.3));
   const duration=Math.round(baseMs);
   function tick(now){
    if(!valid(s)){clear(s);return;}
    const t=limit((now-start)/duration,0,1);
    const ease=s.automatic?(t<.5?8*t*t*t*t:1-Math.pow(-2*t+2,4)/2):(1-Math.pow(1-t,3.6));
    s.distance=distance+(end-distance)*ease;s.dy=dy*(1-ease);fold(s);
    if(t<1)s.frame=requestAnimationFrame(tick);else if(complete)commit(s);else clear(s);
   }
   s.frame=requestAnimationFrame(tick);
  }
  function down(event){
   if(!enabled()||disposed||event.button!==0||!event.isPrimary||event.target.closest(interactive))return;
   if(active?.state==='committing')return;
   if(active)cancel();gesture={id:event.pointerId,x:event.clientX,y:event.clientY,lastX:event.clientX,lastTime:performance.now(),velocity:0,dragging:false,captured:false};
  }
  function move(event){
   const g=gesture;if(!g||event.pointerId!==g.id)return;const dx=event.clientX-g.x,dy=event.clientY-g.y;
   if(!g.dragging){
    if(Math.abs(dy)>12&&Math.abs(dy)>Math.abs(dx)){releaseCapture();return;}
    if(Math.abs(dx)<7||Math.abs(dx)<Math.abs(dy)*1.15)return;
    const direction=dx<0?1:-1;if(!settings(direction)){releaseCapture();bounceEdge(direction);return;}g.dragging=true;g.direction=direction;
    try{surface.setPointerCapture(g.id);g.captured=true;}catch{}
    begin(direction,{x:g.x,y:g.y});
   }
   event.preventDefault();const s=active;if(!s)return;
   const now=performance.now(),dt=Math.max(1,now-g.lastTime);
   const instant=(g.lastX-event.clientX)*g.direction/dt;
   g.velocity=g.velocity*.45+instant*.55;
   s.distance=Math.max(1,-g.direction*dx);s.dy=dy;g.lastX=event.clientX;g.lastTime=now;fold(s);
  }
  function up(event){
   const g=gesture;if(!g||event.pointerId!==g.id)return;if(!g.dragging){releaseCapture();return;}
   event.preventDefault();const s=active;if(!s){releaseCapture();return;}const width=s.width||getBounds(s.front)?.width||320;
   const velocity=g.velocity||0;
   const complete=s.distance>=width*.26||s.distance>=36&&velocity>.36;
   settle(s,complete,velocity);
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
