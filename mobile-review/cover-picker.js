/* Changing the preview is deliberately separate from committing a book or its draft. */
window.CoverPicker=(()=>{
 function open({themes,selected,book,draw,commit,trigger,returnTo}){
  const choices=Object.entries(themes),start=Math.max(0,choices.findIndex(([key])=>key===selected));
  let index=start,frame=0,busy=false,stopped=false;
  function cleanup(){stopped=true;cancelAnimationFrame(frame)}
  function finish(){if(!returnTo)return closeSheet();if(stopped)return;cleanup();returnTo()}
  const slides=choices.map(([key,t])=>'<button type="button" class="cv-slide" data-cover-theme="'+clean(key)+'" aria-label="'+clean(t.name)+'">'+
   '<span class="cv-art"><canvas width="400" height="500" aria-hidden="true"></canvas></span></button>').join('');
  const body='<section class="cv-showcase"><div class="cv-rail" aria-label="封面样式，可左右滑动">'+slides+'</div>'+
   '<nav class="cv-pager" aria-label="切换封面样式"><button type="button" data-cover-step="-1" aria-label="上一款封面">‹</button>'+
   '<div aria-live="polite"><small data-cover-page></small><h3 data-cover-name></h3></div><button type="button" data-cover-step="1" aria-label="下一款封面">›</button></nav>'+
   '<footer><button type="button" data-cover-cancel>取消</button><button type="button" data-cover-confirm>使用这款封面</button></footer></section>';
  openSheet('选择封面',body,h=>{
   const root=h.querySelector('.cv-showcase'),rail=root.querySelector('.cv-rail'),cards=[...rail.children],prev=root.querySelector('[data-cover-step="-1"]'),next=root.querySelector('[data-cover-step="1"]');
   const stride=()=>cards.length>1?cards[1].offsetLeft-cards[0].offsetLeft:1;
   function paintNearby(i){for(let k=Math.max(0,i-2);k<=Math.min(cards.length-1,i+2);k++){
    const canvas=cards[k].querySelector('canvas');if(canvas.dataset.requested)continue;canvas.dataset.requested='true';draw(canvas,{...book,template:choices[k][0]},600);
   }}
   function sync(){
    const i=Math.min(cards.length-1,Math.max(0,Math.round(rail.scrollLeft/stride())));index=i;
    cards.forEach((card,k)=>{
     card.setAttribute('aria-pressed',String(k===i));card.tabIndex=k===i?0:-1;
     card.style.setProperty('--foil-x',(50+Math.max(-1,Math.min(1,rail.scrollLeft/stride()-k))*30)+'%');
    });
    root.querySelector('[data-cover-page]').textContent=(i+1)+' / '+cards.length;
    root.querySelector('[data-cover-name]').textContent=choices[i][1].name;prev.disabled=i===0;next.disabled=i===cards.length-1;paintNearby(i);
   }
   function jump(i,smooth=true){if(i<0||i>=cards.length)return;rail.scrollTo({left:i*stride(),behavior:smooth&&!matchMedia('(prefers-reduced-motion: reduce)').matches?'smooth':'instant'})}
   jump(start,false);sync();
   rail.onscroll=()=>{if(!frame)frame=requestAnimationFrame(()=>{frame=0;if(!stopped)sync()})};
   root.onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.hasAttribute('data-cover-cancel'))return finish();
    if(b.hasAttribute('data-cover-step'))return jump(index+Number(b.dataset.coverStep));
    if(b.dataset.coverTheme)return jump(cards.indexOf(b));
    if(b.hasAttribute('data-cover-confirm')&&!busy){
     sync();jump(index,false);busy=true;b.disabled=true;
     if(commit(choices[index][0])!==false)finish();else{busy=false;b.disabled=false}
    }
   };
   root.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();jump(index+(e.key==='ArrowLeft'?-1:1))}};
  },{kind:'cover-picker',back:finish,beforeClose:returnTo?()=>{finish();return false}:undefined,
   onClose:()=>{cleanup();trigger?.focus({preventScroll:true})}});
  markScreen('J11','选择封面','panel');
 }
 return {open};
})();
