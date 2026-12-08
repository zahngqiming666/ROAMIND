/* Unified single-canvas physical paper-curl & rigid hardcover engine.
   Zero competing StPageFlip DOM/rAF loops, zero parseInt sub-pixel jumps,
   zero scaleX(-1) reverse-mirror artifacts, and zero end-of-turn stuck wedge. */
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
  window.addEventListener('pointerup',e=>{if(matches(e)){clearTimeout(timer);timer=setTimeout(finish,520);}},{capture:true,signal:ac.signal});
  window.addEventListener('click',e=>{if(e.detail>0&&matches(e)){e.preventDefault();e.stopImmediatePropagation();finish();}},{capture:true,signal:ac.signal});
  timer=setTimeout(finish,12000);
 }

 function visual(source){
  if(!source){const blank=document.createElement('div');blank.className='rpt-paper-back';blank.ariaHidden='true';return blank;}
  if(source instanceof HTMLCanvasElement){
   const copy=document.createElement('canvas');copy.width=source.width;copy.height=source.height;
   if(source.width&&source.height)copy.getContext('2d').drawImage(source,0,0);
   copy.className=source.className;copy.style.cssText=source.style.cssText;copy.style.width='100%';copy.style.height='100%';copy.style.display='block';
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

 /* Resolve any host source (HTMLCanvasElement, HTMLImageElement, or container holding one) into a drawable bitmap. */
 async function toDrawable(source){
  if(!source)return null;
  if(source instanceof HTMLCanvasElement)return source.width&&source.height?source:null;
  if(source instanceof HTMLImageElement){
   if(!source.complete)await source.decode?.().catch(()=>{});
   return source.naturalWidth?source:null;
  }
  const inner=source.querySelector?.('canvas,img');
  return inner?toDrawable(inner):null;
 }

 function drawBitmap(ctx,bmp,x,y,w,h){
  if(bmp){
   ctx.drawImage(bmp,x,y,w,h);
  }else{
   const g=ctx.createLinearGradient(x,y,x+w,y);
   g.addColorStop(0,'#e8dec7');g.addColorStop(.16,'#f4ecd9');g.addColorStop(1,'#efe5cf');
   ctx.fillStyle=g;ctx.fillRect(x,y,w,h);
  }
 }

 /* Draw soft cotton paper back-leaf gradient + subtle horizontal laid-paper fibers. */
 function fillCottonReverse(ctx,xStart,xEnd,y0,h,dir){
  const g=ctx.createLinearGradient(xStart,0,xEnd,0);
  if(dir>0){
   g.addColorStop(0,'#dfd2b7');
   g.addColorStop(.26,'#f6eedb');
   g.addColorStop(.68,'#fffaf0');
   g.addColorStop(.90,'#e1d4b9');
   g.addColorStop(1,'#c6b596');
  }else{
   g.addColorStop(0,'#c6b596');
   g.addColorStop(.10,'#e1d4b9');
   g.addColorStop(.32,'#fffaf0');
   g.addColorStop(.74,'#f6eedb');
   g.addColorStop(1,'#dfd2b7');
  }
  ctx.fillStyle=g;ctx.fill();
  ctx.save();ctx.clip();
  ctx.strokeStyle='rgba(128,108,76,0.055)';ctx.lineWidth=1;
  for(let y=y0+3;y<y0+h;y+=5){ctx.beginPath();ctx.moveTo(Math.min(xStart,xEnd)-40,y);ctx.lineTo(Math.max(xStart,xEnd)+40,y);ctx.stroke();}
  ctx.restore();
 }

 /* Draw a single-page physical cylindrical paper curl (exact 0-pixel delta at p=0 and p=1). */
 function drawSinglePaper(ctx,s,p){
  const pad=s.pad,W=s.width,H=s.height,dir=s.direction;
  ctx.clearRect(0,0,W+pad*2,H+pad*2);
  ctx.save();ctx.translate(pad,pad);

  if(p<=0.0005){
   drawBitmap(ctx,s.frontBmp,0,0,W,H);
   ctx.restore();return;
  }
  if(p>=0.9995){
   drawBitmap(ctx,s.underBmp,0,0,W,H);
   ctx.restore();return;
  }

  const arc=Math.sin(Math.PI*p);
  const cornerSign=s.corner==='top'?-1:1;
  // Natural diagonal corner tilt that gracefully flattens to 0 at BOTH start (p=0) and end (p=1)!
  const slant=H*0.17*arc*Math.pow(1-p*0.45,0.65)*cornerSign;
  const dyBias=limit((s.dy||0)*0.12,-28,28)*arc;

  if(dir>0){
   // Forward turn: right edge curls smoothly right -> left across [W .. 0]
   const foldMid=W*(1-p);
   const xTop=limit(foldMid+slant*0.5+dyBias*0.3,-W*0.08,W*1.02);
   const xBot=limit(foldMid-slant*0.5-dyBias*0.3,-W*0.08,W*1.02);

   // 1. Revealed target page (underBmp) across the full leaf
   drawBitmap(ctx,s.underBmp,0,0,W,H);

   // 2. Soft cast shadow falling onto revealed target page (right of the rising crease)
   const castW=(W*0.24+14)*arc;
   if(castW>1){
    ctx.save();
    ctx.beginPath();ctx.rect(0,0,W,H);ctx.clip();
    ctx.beginPath();ctx.moveTo(xTop,0);ctx.lineTo(xTop+castW,0);ctx.lineTo(xBot+castW,H);ctx.lineTo(xBot,H);ctx.closePath();
    const cg=ctx.createLinearGradient(foldMid,0,foldMid+castW,0);
    cg.addColorStop(0,'rgba(16,24,19,'+(0.34*arc).toFixed(3)+')');
    cg.addColorStop(0.45,'rgba(22,30,24,'+(0.13*arc).toFixed(3)+')');
    cg.addColorStop(1,'rgba(16,24,19,0)');
    ctx.fillStyle=cg;ctx.fill();
    ctx.restore();
   }

   // 3. Remaining uncurled portion of front page (left of the crease)
   ctx.save();
   ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(xTop,0);ctx.lineTo(xBot,H);ctx.lineTo(0,H);ctx.closePath();ctx.clip();
   drawBitmap(ctx,s.frontBmp,0,0,W,H);
   // Subtle pre-crease ambient shading just left of the rising ridge
   const preW=Math.max(12,W*0.14*arc);
   const pg=ctx.createLinearGradient(foldMid-preW,0,foldMid,0);
   pg.addColorStop(0,'rgba(28,22,14,0)');
   pg.addColorStop(1,'rgba(28,22,14,'+(0.14*arc).toFixed(3)+')');
   ctx.fillStyle=pg;ctx.fillRect(0,0,W,H);
   ctx.restore();

   // 4. Cylindrical back-leaf curling toward the spine (width smoothly tapers to 0 at p=0 and p=1!)
   const maxCurl=Math.min(W*0.44,(W-foldMid)*0.68);
   const curlW=maxCurl*Math.pow(arc,0.82);
   if(curlW>1.5){
    const liftY=Math.min(pad*0.58,curlW*0.09)*arc;
    const tx0=xTop-curlW*0.94,bx0=xBot-curlW;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(xTop,0);
    ctx.lineTo(xBot,H);
    ctx.lineTo(bx0,H-(cornerSign>0?liftY:-liftY*0.35));
    ctx.lineTo(tx0,cornerSign<0?liftY:-liftY*0.35);
    ctx.closePath();
    ctx.shadowColor='rgba(12,20,16,'+(0.28*arc).toFixed(3)+')';
    ctx.shadowBlur=18*arc;
    ctx.shadowOffsetX=-6*arc;
    ctx.shadowOffsetY=3*arc;
    fillCottonReverse(ctx,Math.min(tx0,bx0),Math.max(xTop,xBot),0,H,1);
    // Crisp paper edge hairline
    ctx.shadowColor='transparent';
    ctx.strokeStyle='rgba(156,138,108,'+(0.38*arc).toFixed(3)+')';
    ctx.lineWidth=1;ctx.stroke();
    ctx.restore();
   }
  }else{
   // Reverse turn (dir < 0): native left-to-right page return! Previous page unfurls cleanly from spine [0 .. W]
   const foldMid=W*p;
   const xTop=limit(foldMid-slant*0.5+dyBias*0.3,-W*0.02,W*1.08);
   const xBot=limit(foldMid+slant*0.5-dyBias*0.3,-W*0.02,W*1.08);

   // 1. Current page (frontBmp) sits underneath on the right
   drawBitmap(ctx,s.frontBmp,0,0,W,H);

   // 2. Soft cast shadow falling onto current page (right of the arriving previous page)
   const castW=(W*0.24+14)*arc;
   if(castW>1){
    ctx.save();
    ctx.beginPath();ctx.rect(0,0,W,H);ctx.clip();
    ctx.beginPath();ctx.moveTo(xTop,0);ctx.lineTo(xTop+castW,0);ctx.lineTo(xBot+castW,H);ctx.lineTo(xBot,H);ctx.closePath();
    const cg=ctx.createLinearGradient(foldMid,0,foldMid+castW,0);
    cg.addColorStop(0,'rgba(16,24,19,'+(0.32*arc).toFixed(3)+')');
    cg.addColorStop(0.45,'rgba(22,30,24,'+(0.12*arc).toFixed(3)+')');
    cg.addColorStop(1,'rgba(16,24,19,0)');
    ctx.fillStyle=cg;ctx.fill();
    ctx.restore();
   }

   // 3. Arriving previous page (underBmp) unfurling smoothly on the left of the crease
   ctx.save();
   ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(xTop,0);ctx.lineTo(xBot,H);ctx.lineTo(0,H);ctx.closePath();ctx.clip();
   drawBitmap(ctx,s.underBmp,0,0,W,H);
   // Soft specular sheen near the laying-down curve
   const sheenW=Math.max(12,W*0.16*arc);
   const sg=ctx.createLinearGradient(foldMid-sheenW,0,foldMid,0);
   sg.addColorStop(0,'rgba(255,252,240,0)');
   sg.addColorStop(0.55,'rgba(255,252,240,'+(0.22*arc).toFixed(3)+')');
   sg.addColorStop(1,'rgba(40,32,20,'+(0.12*arc).toFixed(3)+')');
   ctx.fillStyle=sg;ctx.fillRect(0,0,W,H);
   ctx.restore();

   // 4. Gently curled back-leaf lip trailing just to the right of the laying-down crease (tapers cleanly to 0!)
   const maxCurl=Math.min(W*0.38,(W-foldMid)*0.72);
   const curlW=maxCurl*Math.pow(arc,0.85);
   if(curlW>1.5){
    const liftY=Math.min(pad*0.5,curlW*0.08)*arc;
    const tx1=xTop+curlW*0.92,bx1=xBot+curlW;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(xTop,0);
    ctx.lineTo(xBot,H);
    ctx.lineTo(bx1,H-(cornerSign>0?liftY:-liftY*0.3));
    ctx.lineTo(tx1,cornerSign<0?liftY:-liftY*0.3);
    ctx.closePath();
    ctx.shadowColor='rgba(12,20,16,'+(0.24*arc).toFixed(3)+')';
    ctx.shadowBlur=16*arc;
    ctx.shadowOffsetX=5*arc;
    ctx.shadowOffsetY=3*arc;
    fillCottonReverse(ctx,Math.min(xTop,xBot),Math.max(tx1,bx1),0,H,-1);
    ctx.shadowColor='transparent';
    ctx.strokeStyle='rgba(156,138,108,'+(0.34*arc).toFixed(3)+')';
    ctx.lineWidth=1;ctx.stroke();
    ctx.restore();
   }
  }
  ctx.restore();
 }

 /* Draw a two-page landscape spread turn natively on one canvas. */
 function drawSpreadPaper(ctx,s,p){
  const pad=s.pad,W=s.width,H=s.height,dir=s.direction;
  ctx.clearRect(0,0,W*2+pad*2,H+pad*2);
  ctx.save();ctx.translate(pad,pad);

  const leftBase=dir>0?s.stillBmp:s.underBmp;
  const rightBase=dir>0?s.underBmp:s.stillBmp;
  drawBitmap(ctx,leftBase,0,0,W,H);
  drawBitmap(ctx,rightBase,W,0,W,H);

  // Center gutter crease
  const gutter=ctx.createLinearGradient(W-16,0,W+16,0);
  gutter.addColorStop(0,'rgba(24,20,14,0)');
  gutter.addColorStop(0.5,'rgba(24,20,14,0.22)');
  gutter.addColorStop(1,'rgba(24,20,14,0)');
  ctx.fillStyle=gutter;ctx.fillRect(W-16,0,32,H);

  const arc=Math.sin(Math.PI*p);
  const turningX=dir>0?(2*W*(1-p)):(2*W*p);
  if(p<0.5){
   const k=1-p*2; // 1 -> 0 as turning face rotates up to spine
   const faceW=Math.max(1,W*k);
   if(dir>0){
    ctx.save();ctx.beginPath();ctx.rect(W,0,faceW,H);ctx.clip();
    ctx.drawImage(s.frontBmp||s.stillBmp,W,0,faceW,H);
    const sh=ctx.createLinearGradient(W,0,W+faceW,0);
    sh.addColorStop(0,'rgba(20,18,14,'+(0.22*(1-k)).toFixed(3)+')');
    sh.addColorStop(1,'rgba(255,250,238,'+(0.14*arc).toFixed(3)+')');
    ctx.fillStyle=sh;ctx.fillRect(W,0,faceW,H);
    ctx.restore();
   }else{
    ctx.save();ctx.beginPath();ctx.rect(W-faceW,0,faceW,H);ctx.clip();
    ctx.drawImage(s.frontBmp||s.stillBmp,W-faceW,0,faceW,H);
    const sh=ctx.createLinearGradient(W-faceW,0,W,0);
    sh.addColorStop(0,'rgba(255,250,238,'+(0.14*arc).toFixed(3)+')');
    sh.addColorStop(1,'rgba(20,18,14,'+(0.22*(1-k)).toFixed(3)+')');
    ctx.fillStyle=sh;ctx.fillRect(W-faceW,0,faceW,H);
    ctx.restore();
   }
  }else{
   const k=(p-0.5)*2; // 0 -> 1 as back face lays down onto opposite side
   const faceW=Math.max(1,W*k);
   if(dir>0){
    ctx.save();ctx.beginPath();ctx.rect(W-faceW,0,faceW,H);ctx.clip();
    drawBitmap(ctx,s.backBmp,W-faceW,0,faceW,H);
    const sh=ctx.createLinearGradient(W-faceW,0,W,0);
    sh.addColorStop(0,'rgba(255,250,238,'+(0.12*arc).toFixed(3)+')');
    sh.addColorStop(1,'rgba(20,18,14,'+(0.20*(1-k)).toFixed(3)+')');
    ctx.fillStyle=sh;ctx.fillRect(W-faceW,0,faceW,H);
    ctx.restore();
   }else{
    ctx.save();ctx.beginPath();ctx.rect(W,0,faceW,H);ctx.clip();
    drawBitmap(ctx,s.backBmp,W,0,faceW,H);
    const sh=ctx.createLinearGradient(W,0,W+faceW,0);
    sh.addColorStop(0,'rgba(20,18,14,'+(0.20*(1-k)).toFixed(3)+')');
    sh.addColorStop(1,'rgba(255,250,238,'+(0.12*arc).toFixed(3)+')');
    ctx.fillStyle=sh;ctx.fillRect(W,0,faceW,H);
    ctx.restore();
   }
  }
  // Traveling cast shadow near moving edge
  if(arc>0.01){
   const sw=36*arc;
   const sg=ctx.createLinearGradient(turningX-sw,0,turningX+sw,0);
   sg.addColorStop(0,'rgba(14,20,16,0)');
   sg.addColorStop(0.5,'rgba(14,20,16,'+(0.22*arc).toFixed(3)+')');
   sg.addColorStop(1,'rgba(14,20,16,0)');
   ctx.fillStyle=sg;ctx.fillRect(Math.max(0,turningX-sw),0,sw*2,H);
  }
  ctx.restore();
 }

 function attach({surface,getIndex,getCount,getBounds,getSource,getMaterial=()=>'paper',getPaperWeight=()=>'classic',enabled=()=>true,beforeTurn=()=>{},onCommit=()=>{},onState=()=>{},onBoundary=()=>{},getTurn}){
  if(!surface)throw Error('A page-turn surface is required');
  const events=new AbortController(),motion=matchMedia('(prefers-reduced-motion:reduce)');
  let active=null,gesture=null,disposed=false,suppressUntil=0;
  surface.classList.add('rpt-surface');
  const on=(target,name,fn,options={})=>target.addEventListener(name,fn,{...options,signal:events.signal});
  const valid=s=>!disposed&&active===s&&!s.abort.signal.aborted&&surface.isConnected&&getIndex()===s.from;

  function state(s,value){if(s)s.state=value;surface.dataset.pageTurn=value;onState({state:value,from:s?.from,to:s?.to,direction:s?.direction});}
  function releaseCapture(){const old=gesture;gesture=null;if(old?.captured&&surface.hasPointerCapture?.(old.id))try{surface.releasePointerCapture(old.id);}catch{}if(old?.dragging){suppressUntil=performance.now()+420;suppressReleasedPointer(old.id);}}

  function clear(s){
   if(!s||s.cleared)return;s.cleared=true;s.abort.abort();cancelAnimationFrame(s.frame);s.overlay?.remove();
   if(active===s){active=null;surface.classList.remove('rpt-turning');state(null,'idle');}
  }
  function cancel(){const s=active;releaseCapture();clear(s);}

  function settings(direction){
   const from=getIndex(),custom=getTurn?.(from,direction),to=custom?.to??from+direction;
   if(to<0||to>=getCount()||to===from)return null;
   const opening=getMaterial(from)==='cover',closing=getMaterial(to)==='cover';
   const weight=getPaperWeight(from)||'classic';
   return {from,to,direction,front:custom?.front??from,back:custom?.spread?(custom.back??null):null,under:custom?.under??to,still:custom?.still??null,spread:!!custom?.spread,material:opening||closing?'cover':'paper',opening,weight};
  }

  function fold(s){
   if(!valid(s)||!s.overlay)return;
   const progress=limit(s.distance/s.span,0,1);
   s.overlay.dataset.progress=progress.toFixed(3);
   if(s.material==='cover'){
    if(!s.board)return;
    const angle=-Math.acos(limit(s.opening?1-2*progress:2*progress-1,-1,1))*180/Math.PI,lift=Math.sin(-angle*Math.PI/180);
    s.board.style.transform='rotateY('+angle+'deg)';s.overlay.dataset.angle=angle.toFixed(2);
    s.overlay.style.setProperty('--rpt-contact-width',(8+s.width*.28*lift).toFixed(2)+'px');
    s.overlay.style.setProperty('--rpt-contact-opacity',(.08+.42*lift).toFixed(3));
   }else if(s.ctx){
    if(s.spread)drawSpreadPaper(s.ctx,s,progress);
    else drawSinglePaper(s.ctx,s,progress);
   }
  }

  async function rigid(s,bounds){
   const coverIndex=s.opening?s.from:s.to,paperIndex=s.opening?s.to:s.from;
   const [cover,paper]=await Promise.all([coverIndex,paperIndex].map(index=>getSource(index,{signal:s.abort.signal})));
   if(!valid(s))return false;
   const usable=value=>value&&Number.isFinite(value.left)&&Number.isFinite(value.top)&&Number.isFinite(value.width)&&Number.isFinite(value.height)&&value.width>0&&value.height>0;
   const measuredCover=getBounds(coverIndex),measuredPaper=getBounds(paperIndex);
   const coverBounds=usable(measuredCover)?measuredCover:bounds,paperBounds=usable(measuredPaper)?measuredPaper:bounds;
   s.width=coverBounds.width;s.height=coverBounds.height;s.span=coverBounds.width;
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
   const back=document.createElement('div');back.className='rpt-rigid-face rpt-rigid-back';
   const lining=document.createElement('div');lining.className='rpt-rigid-lining';back.append(lining);board.append(front,back);
   for(const side of ['spine','fore','top','bottom']){const edge=document.createElement('span');edge.className='rpt-rigid-edge rpt-rigid-edge-'+side;board.append(edge);}
   overlay.append(under,contact,board);s.overlay=overlay;s.board=board;surface.append(overlay);fold(s);
   await Promise.all([...overlay.querySelectorAll('img')].map(img=>img.decode?.().catch(()=>{})));
   return valid(s);
  }

  async function begin(direction,origin=null,automatic=false){
   if(disposed||!enabled())return null;
   if(active){
    if(active.state==='committing')return null;
    // Allow rapid button taps to fast-finish the previous automatic turn seamlessly
    if(automatic&&active.automatic&&active.ready&&active.distance/Math.max(1,active.span)>0.35){
     cancelAnimationFrame(active.frame);
     active.distance=active.span;fold(active);
     const prev=active;commit(prev,true);
    }else return null;
   }
   const plan=settings(direction);if(!plan)return null;
   const s=active={...plan,abort:new AbortController(),frame:0,overlay:null,ctx:null,distance:0,dy:0,state:'preparing',automatic,origin,pad:22};
   state(s,'preparing');beforeTurn({from:s.from,to:s.to,direction});
   if(motion.matches){s.reduced=true;s.ready=true;if(automatic)commit(s);return s;}
   try{
    const bounds=getBounds(s.front),width=bounds?.width,height=bounds?.height;
    if(!width||!height){clear(s);return null;}
    s.width=width;s.height=height;
    s.span=s.spread?width*2:width;
    s.corner=origin&&origin.y-bounds.top<height/2?'top':'bottom';
    if(s.material==='cover'){
     if(!await rigid(s,bounds)){clear(s);return null;}
     surface.classList.add('rpt-turning');s.ready=true;
     if(automatic){s.distance=0;fold(s);settle(s,true);}else if(s.released!==undefined)settle(s,s.released,s.releaseVel||0);else{state(s,'dragging');fold(s);}
     return s;
    }

    const indices=[s.still,s.front,s.back,s.under];
    const sources=await Promise.all(indices.map(index=>index===null?null:getSource(index,{signal:s.abort.signal})));
    if(!valid(s))return null;
    const [stillBmp,frontBmp,backBmp,underBmp]=await Promise.all(sources.map(toDrawable));
    if(!valid(s)||!frontBmp||!underBmp){clear(s);return null;}
    s.stillBmp=stillBmp;s.frontBmp=frontBmp;s.backBmp=backBmp;s.underBmp=underBmp;

    // Re-measure right before mounting so sub-pixel alignment is 100% locked
    const fresh=getBounds(s.front)||bounds;
    s.width=fresh.width;s.height=fresh.height;s.span=s.spread?fresh.width*2:fresh.width;
    const base=surface.getBoundingClientRect(),pad=s.pad;
    const cssW=(s.spread?s.width*2:s.width)+pad*2,cssH=s.height+pad*2;
    const leftOffset=(fresh.left-base.left+surface.scrollLeft)-(s.spread&&direction>0?s.width:0)-pad;
    const topOffset=(fresh.top-base.top+surface.scrollTop)-pad;
    const dpr=Math.min(window.devicePixelRatio||1,2.5);

    const overlay=document.createElement('div');
    overlay.className='rpt-overlay';overlay.ariaHidden='true';overlay.inert=true;
    overlay.dataset.material='paper';overlay.dataset.spread=String(s.spread);overlay.dataset.direction=String(direction);
    Object.assign(overlay.style,{left:leftOffset+'px',top:topOffset+'px',width:cssW+'px',height:cssH+'px'});

    const cv=document.createElement('canvas');
    cv.className='rpt-curl-canvas';
    cv.width=Math.max(1,Math.round(cssW*dpr));
    cv.height=Math.max(1,Math.round(cssH*dpr));
    cv.style.width=cssW+'px';cv.style.height=cssH+'px';
    const ctx=cv.getContext('2d');
    ctx.setTransform(dpr,0,0,dpr,0,0);
    overlay.append(cv);

    s.overlay=overlay;s.ctx=ctx;
    // Draw initial frame (exact match to resting page!) BEFORE inserting into DOM & toggling .rpt-turning
    fold(s);
    surface.append(overlay);
    surface.classList.add('rpt-turning');
    s.ready=true;

    if(automatic){settle(s,true);}
    else if(s.released!==undefined){settle(s,s.released,s.releaseVel||0);}
    else{state(s,'dragging');fold(s);}
    return s;
   }catch(error){if(valid(s)){clear(s);onState({state:'error',error,from:s.from,to:s.to,direction});}return null;}
  }

  function commit(s,immediate=false){
   if(!valid(s))return;
   state(s,'committing');
   if(!s.reduced){s.distance=s.span;fold(s);}
   const finish=()=>{
    if(s.cleared)return;
    if(immediate){clear(s);return;}
    // Keep the exact 1.000 target frame painted over one compositor tick so the newly drawn host canvas is GPU-ready -> zero blink!
    requestAnimationFrame(()=>clear(s));
   };
   try{
    const done=onCommit(s.to,{direction:s.direction,from:s.from});
    if(immediate){clear(s);return;}
    Promise.resolve(done).catch(()=>{}).finally(finish);
   }catch(error){clear(s);onState({state:'error',error});}
  }

  function bounceEdge(direction){
   if(!motion.matches&&surface.animate){
    const shift=direction>0?-12:12;
    surface.animate([{transform:'translateX(0)'},{transform:'translateX('+shift+'px)',offset:.35},{transform:'translateX(0)'}],{duration:240,easing:'cubic-bezier(.22,.85,.32,1)'});
   }
   window.RoamindTactile?.edgeBump?.();
   onBoundary({direction,index:getIndex(),count:getCount()});
  }

  function settle(s,complete,velocity=0){
   if(!valid(s))return;
   releaseCapture();s.released=complete;s.releaseVel=velocity;
   if(!s.ready)return;
   if(s.reduced){if(complete)commit(s);else clear(s);return;}
   state(s,complete?'settling':'returning');
   const startDist=s.distance,startDy=s.dy,endDist=complete?s.span:0,start=performance.now();
   const remain=limit(Math.abs(endDist-startDist)/Math.max(1,s.span),0,1);
   const speedBoost=s.automatic?1:limit(1+Math.max(0,velocity)*0.45,1,1.75);
   const weightMs=s.weight==='heavy'?485:s.weight==='crisp'?385:440;
   const dragScale=s.weight==='heavy'?445:s.weight==='crisp'?365:410;
   const baseMs=s.automatic?(s.material==='cover'?460:weightMs):complete?Math.max(180,dragScale*remain/speedBoost):Math.max(165,260*(0.35+remain*0.65));
   const duration=Math.round(baseMs);
   if(complete)window.RoamindTactile?.paperTurn?.(s.direction,s.material==='cover'?'cover':s.weight,duration/1000);
   function tick(now){
    if(!valid(s)){clear(s);return;}
    const t=limit((now-start)/duration,0,1);
    const ease=s.automatic?(t<0.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2):(1-Math.pow(1-t,3.2));
    s.distance=startDist+(endDist-startDist)*ease;
    s.dy=startDy*(1-ease);
    fold(s);
    if(t<1)s.frame=requestAnimationFrame(tick);
    else if(complete)commit(s);
    else clear(s);
   }
   s.frame=requestAnimationFrame(tick);
  }

  function down(event){
   if(!enabled()||disposed||event.button!==0||!event.isPrimary||event.target.closest(interactive))return;
   if(active?.state==='committing')return;
   if(active)cancel();
   gesture={id:event.pointerId,x:event.clientX,y:event.clientY,lastX:event.clientX,lastTime:performance.now(),velocity:0,dragging:false,captured:false};
  }

  function move(event){
   const g=gesture;if(!g||event.pointerId!==g.id)return;
   const dx=event.clientX-g.x,dy=event.clientY-g.y;
   if(!g.dragging){
    if(Math.abs(dy)>12&&Math.abs(dy)>Math.abs(dx)){releaseCapture();return;}
    if(Math.abs(dx)<7||Math.abs(dx)<Math.abs(dy)*1.15)return;
    const direction=dx<0?1:-1;
    if(!settings(direction)){releaseCapture();bounceEdge(direction);return;}
    g.dragging=true;g.direction=direction;
    try{surface.setPointerCapture(g.id);g.captured=true;}catch{}
    begin(direction,{x:g.x,y:g.y});
   }
   event.preventDefault();
   const s=active;if(!s)return;
   const now=performance.now(),dt=Math.max(1,now-g.lastTime);
   const instant=(g.lastX-event.clientX)*g.direction/dt;
   g.velocity=g.velocity*0.45+instant*0.55;
   s.distance=limit(-g.direction*dx,0,s.span||1000);
   s.dy=dy;g.lastX=event.clientX;g.lastTime=now;
   if(s.ready)fold(s);
  }

  function up(event){
   const g=gesture;if(!g||event.pointerId!==g.id)return;
   if(!g.dragging){releaseCapture();return;}
   event.preventDefault();
   const s=active;if(!s){releaseCapture();return;}
   const span=s.span||getBounds(s.front)?.width||320;
   const velocity=g.velocity||0;
   const complete=s.distance>=span*0.24||(s.distance>=30&&velocity>0.32);
   if(complete)window.RoamindTactile?.preparePaper?.();
   settle(s,complete,velocity);
  }

  function lost(event){if(event.type==='lostpointercapture'&&event.target!==surface)return;if(gesture?.id===event.pointerId)cancel();}

  on(surface,'pointerdown',down,{passive:true});
  on(surface,'pointermove',move,{passive:false});
  on(surface,'pointerup',up);
  on(surface,'pointercancel',lost);
  on(surface,'lostpointercapture',lost);
  on(surface,'dragstart',event=>{if(enabled())event.preventDefault();},{capture:true});
  on(window,'click',event=>{if(surface.contains(event.target)&&(active||performance.now()<suppressUntil)){event.preventDefault();event.stopImmediatePropagation();}},{capture:true});
  on(window,'resize',cancel);on(window,'blur',cancel);on(window,'pagehide',cancel);
  on(document,'visibilitychange',()=>{if(document.hidden)cancel();});
  on(document,'keydown',event=>{if(event.key==='Escape'&&active){event.preventDefault();event.stopPropagation();cancel();}},{capture:true});
  on(motion,'change',cancel);
  state(null,'idle');

  return {
   turn(direction){window.RoamindTactile?.preparePaper?.();return begin(direction<0?-1:1,null,true);},
   cancel,
   destroy(){if(disposed)return;cancel();disposed=true;events.abort();surface.classList.remove('rpt-surface');delete surface.dataset.pageTurn;},
   get busy(){return !!active;}
  };
 }

 return {attach};
})();
