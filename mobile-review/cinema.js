/* A brief in-trip projection, anchored at its first moment in the date index. */
window.MemoryCinema=(()=>{
 function render(items,assets,tripName){
  const esc=clean;
  const cards=items.map((m,i)=>{
   const video=m.type==='video'||m.type==='live',src=m.poster||assets[m.cover]||'';
   const time=String(m.date||'').split(/\s+/).at(-1);
   return '<div class="cine-card" data-cine-id="'+esc(m.id)+'" data-cine-format="frame" role="group" aria-label="'+(i+1)+' / '+items.length+'">'+
    '<div class="cine-projection"><button type="button" class="cine-still" '+(video?'data-media':'data-detail')+'="'+esc(m.id)+'" aria-label="'+(video?'播放':'打开')+esc(m.title)+'">'+
    '<img src="'+esc(src)+'" alt="" draggable="false"><span class="cine-scrim"></span><span class="cine-place">'+esc(m.place||tripName)+'</span>'+
    (video?'<span class="cine-run" data-kind="'+(m.type==='live'?'live':'video')+'"><i aria-hidden="true"></i>'+esc(m.type==='live'?'LIVE':m.duration||'播放')+'</span>':'')+
    '</button></div><div class="cine-caption cine-wide-caption"><span>'+esc(time)+'<i></i>'+esc(tripName)+'</span><button type="button" data-detail="'+esc(m.id)+'">'+esc(m.title)+'</button>'+
    '<p>'+esc(m.body||'')+'</p></div></div>';
  });
  return '<div class="cine-reel" aria-label="行程照片与视频"><div class="cine-track" tabindex="0" aria-label="同一行程的影像，可左右滑动">'+cards.join('')+'</div>'+
    (items.length>1?'<div class="cine-nav"><span>行程照片与视频</span><div class="cine-index" aria-hidden="true">'+items.map((_,i)=>'<i '+(!i?'class="on"':'')+'></i>').join('')+'</div><div class="cine-navkeys"><button type="button" class="cine-auto" data-cine-auto aria-pressed="true" aria-label="暂停自动轮播">Ⅱ</button><button data-cine-step="-1" aria-label="上一张照片或视频" disabled>‹</button><output>1 / '+items.length+'</output><button data-cine-step="1" aria-label="下一张照片或视频">›</button></div></div>':'')+'</div>';
 }
 function bind(host,signal){
  const on=(el,type,fn,opts={})=>el.addEventListener(type,fn,{...opts,signal});
  const rail=host.querySelector('.cine-track');
  if(rail&&rail.children.length>1){
   const reel=rail.parentElement,slides=[...rail.children],keys=[...reel.querySelectorAll('[data-cine-step]')],auto=reel.querySelector('[data-cine-auto]');
   const reduced=matchMedia('(prefers-reduced-motion: reduce)');
   let current=0,frame=0,timer=0,inView=false,paused=reduced.matches;
   slides.forEach((slide,i)=>{slide.inert=i!==current});
   const position=()=>{const step=slides[1].offsetLeft-slides[0].offsetLeft;return step>0?Math.max(0,Math.min(slides.length-1,Math.round(rail.scrollLeft/step))):0};
   const playing=()=>[...reel.querySelectorAll('audio,video')].some(media=>!media.paused&&!media.ended);
   function schedule(){
    clearTimeout(timer);timer=0;
    reel.dataset.autoplay=String(!paused);auto.setAttribute('aria-pressed',String(!paused));auto.setAttribute('aria-label',paused?'继续自动轮播':'暂停自动轮播');auto.textContent=paused?'▷':'Ⅱ';
    if(paused||document.hidden||!inView||playing()||signal.aborted)return;
    timer=setTimeout(()=>{goTo((current+1)%slides.length);schedule()},5000);
   }
   function pause(){paused=true;schedule()}
   function sync(){
    frame=0;const pos=position();
    if(current!==pos){
     const previous=slides[current];previous.querySelectorAll('video,audio').forEach(el=>el.pause());
     if(previous.contains(document.activeElement))rail.focus({preventScroll:true});
     previous.inert=true;current=pos;slides[current].inert=false;
    }
    keys[0].disabled=current===0;keys[1].disabled=current===slides.length-1;
    reel.querySelector('output').textContent=(current+1)+' / '+slides.length;
    reel.querySelectorAll('.cine-index i').forEach((el,i)=>el.classList.toggle('on',i===current));
   }
   function goTo(index){rail.scrollTo({left:slides[index].offsetLeft-slides[0].offsetLeft,behavior:reduced.matches?'instant':'smooth'})}
   on(rail,'scroll',()=>{if(!frame)frame=requestAnimationFrame(sync)},{passive:true});
   keys.forEach(b=>on(b,'click',()=>{pause();goTo(Math.max(0,Math.min(slides.length-1,position()+Number(b.dataset.cineStep))))}));
   on(reel,'pointerdown',e=>{if(!e.target.closest('[data-cine-auto]'))pause()},{passive:true});
   on(reel,'focusin',e=>{if(!e.target.closest('[data-cine-auto]'))pause()});
   on(reel,'play',schedule,{capture:true});on(reel,'pause',schedule,{capture:true});on(reel,'ended',schedule,{capture:true});
   on(auto,'click',()=>{paused=!paused;schedule()});
   on(rail,'keydown',e=>{if(e.target===rail&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();pause();goTo(Math.max(0,Math.min(slides.length-1,position()+(e.key==='ArrowRight'?1:-1))))}});
   on(document,'visibilitychange',schedule);
   on(reduced,'change',()=>{if(reduced.matches)pause()});
   const observer=new IntersectionObserver(entries=>{inView=entries[0]?.isIntersecting&&entries[0].intersectionRatio>=.55;schedule()},{threshold:[0,.55]});observer.observe(reel);
   signal.addEventListener('abort',()=>{observer.disconnect();clearTimeout(timer);cancelAnimationFrame(frame)},{once:true});
   sync();schedule();
  }
  window.MomentActions?.bind(host);
 }
 return {render,bind};
})();
