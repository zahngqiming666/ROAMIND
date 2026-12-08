/* A brief in-trip projection, anchored at its first moment in the date index. */
window.MemoryCinema=(()=>{
 function render(items,assets,tripName){
  const esc=clean;
  const cards=items.map((m,i)=>{
   const video=m.type==='video'||m.type==='live',src=m.poster||assets[m.cover]||'';
   const ratio=Number(m.width)/Number(m.height),measured=Number.isFinite(ratio)&&ratio>0;
   const portrait=measured&&ratio<1;
   const time=String(m.date||'').split(/\s+/).at(-1);
   return '<div class="cine-card" data-cine-id="'+esc(m.id)+'" data-cine-format="'+(portrait?'portrait':'wide')+'" '+(measured?'style="--rm-image-ratio:'+ratio+'"':'data-auto-aspect')+' role="group" aria-label="'+(i+1)+' / '+items.length+'">'+
    '<div class="cine-projection"><button type="button" class="cine-still" '+(video?'data-media':'data-detail')+'="'+esc(m.id)+'" aria-label="'+(video?'播放':'打开')+esc(m.title)+'">'+
    '<img src="'+esc(src)+'" alt="" draggable="false"><span class="cine-scrim"></span><span class="cine-place">'+esc(m.place||tripName)+'</span>'+
    (video?'<span class="cine-run" data-kind="'+(m.type==='live'?'live':'video')+'"><i aria-hidden="true"></i>'+esc(m.type==='live'?'LIVE':m.duration||'播放')+'</span>':'')+
    '</button></div><div class="cine-caption cine-wide-caption"><span>'+esc(time)+'<i></i>'+esc(tripName)+'</span><button type="button" data-detail="'+esc(m.id)+'">'+esc(m.title)+'</button>'+
    (m.body?'<p>'+esc(m.body)+'</p>':'')+'</div><div class="cine-caption rm-film-note">'+PortraitNote.markup(m,tripName)+'</div></div>';
  });
  return '<div class="cine-reel" aria-label="行程照片与视频"><div class="cine-track" tabindex="0" aria-label="同一行程的影像，可左右滑动">'+cards.join('')+'</div>'+
    (items.length>1?'<div class="cine-nav"><span>行程照片与视频</span><div class="cine-index" aria-hidden="true">'+items.map((_,i)=>'<i '+(!i?'class="on"':'')+'></i>').join('')+'</div><div class="cine-navkeys"><button data-cine-step="-1" aria-label="上一张照片或视频" disabled>‹</button><output>1 / '+items.length+'</output><button data-cine-step="1" aria-label="下一张照片或视频">›</button></div></div>':'')+'</div>';
 }
 function bind(host,signal){
  const on=(el,type,fn,opts={})=>el.addEventListener(type,fn,{...opts,signal});
  const rail=host.querySelector('.cine-track');
  if(rail&&rail.children.length>1){
   const reel=rail.parentElement,slides=[...rail.children],keys=[...reel.querySelectorAll('[data-cine-step]')];
   let current=0,frame=0;
   function fitActive(){
    const height=slides[current].offsetHeight;
    if(height>0&&height!==rail.clientHeight)rail.style.height=height+'px';
   }
   const resizer=new ResizeObserver(fitActive);slides.forEach(slide=>resizer.observe(slide));
   slides.forEach((slide,i)=>{slide.inert=i!==current});fitActive();
   const position=()=>Math.max(0,Math.min(slides.length-1,Math.round(rail.scrollLeft/(slides[1].offsetLeft-slides[0].offsetLeft))));
   function sync(){
    frame=0;const pos=position();if(!Number.isFinite(pos))return;
    if(current!==pos){
     const previous=slides[current];previous.querySelectorAll('video,audio').forEach(el=>el.pause());
     if(previous.contains(document.activeElement))rail.focus({preventScroll:true});
     previous.inert=true;current=pos;slides[current].inert=false;fitActive();
    }
    keys[0].disabled=current===0;keys[1].disabled=current===slides.length-1;
    reel.querySelector('output').textContent=(current+1)+' / '+slides.length;
    reel.querySelectorAll('.cine-index i').forEach((el,i)=>el.classList.toggle('on',i===current));
   }
   function go(step){const i=Math.max(0,Math.min(slides.length-1,position()+step));rail.scrollTo({left:slides[i].offsetLeft-slides[0].offsetLeft,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}
   on(rail,'scroll',()=>{if(!frame)frame=requestAnimationFrame(sync)},{passive:true});
   keys.forEach(b=>on(b,'click',()=>go(+b.dataset.cineStep)));
   on(rail,'keydown',e=>{if(e.target===rail&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();go(e.key==='ArrowRight'?1:-1)}});
   signal.addEventListener('abort',()=>{resizer.disconnect();cancelAnimationFrame(frame)},{once:true});
  }
  window.MomentActions?.bind(host);
 }
 return {render,bind};
})();
