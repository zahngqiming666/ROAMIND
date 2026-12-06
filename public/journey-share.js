/* Public projected content only: no app bootstrap, private store or account is needed. */
(()=>{
 const offline=document.body.dataset.folioOffline==='true';
 let hidden=document.visibilityState==='hidden',revalidating=false;
 const dispose=[];
 function quietAll(){document.querySelectorAll('.jsv-publication audio,.jsv-publication video').forEach(media=>media.pause())}
 function cancelAll(){quietAll();dispose.forEach(reader=>reader.cancel())}
 function refresh(){if(revalidating||offline)return;revalidating=true;cancelAll();document.body.replaceChildren();location.reload()}
 window.addEventListener('pageshow',event=>{if(event.persisted){if(offline)cancelAll();else refresh()}});
 window.addEventListener('pagehide',cancelAll);
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){hidden=true;cancelAll()}else if(hidden&&!offline)refresh()});
 for(const publication of document.querySelectorAll('.jsv-publication'))enhance(publication);

 function enhance(publication){
  const story=publication.querySelector('.jsv-story'),pages=Array.from(story?.children||[]).filter(node=>node.classList.contains('jsv-entry'));
  if(!pages.length)return;
  const material=index=>pages[index]?.dataset.folioRole==='cover'?'cover':'paper';
  pages.forEach((page,index)=>{page.dataset.material=material(index)});
  const key='roamind.published-reading.'+location.pathname;
  let current=0,mode='book',turner=null,scheduled=0,scrollSuppressed=false;
  try{const old=JSON.parse(localStorage.getItem(key)||'null');if(old?.mode==='pages')mode='pages';if(Number.isInteger(old?.page)&&old.page>=0&&old.page<pages.length)current=old.page}catch{}
  const modes=document.createElement('div');modes.className='jsv-reading-modes';modes.setAttribute('role','group');modes.setAttribute('aria-label','阅读方式');
  modes.innerHTML='<button type="button" data-jsv-mode="book">翻页手账</button><button type="button" data-jsv-mode="pages">页面浏览</button>';
  const stage=document.createElement('div');stage.className='jsv-book-stage';stage.tabIndex=0;stage.setAttribute('role','group');stage.setAttribute('aria-label','分享的手账书页');
  const pager=document.createElement('nav');pager.className='jsv-reading-pager';pager.setAttribute('aria-label','翻阅手账');
  pager.innerHTML='<button type="button" data-jsv-prev aria-label="上一页">‹</button><output aria-live="polite"></output><button type="button" data-jsv-next aria-label="下一页">›</button>';
  story.before(modes,stage);stage.append(story);stage.after(pager);
  const before=pager.querySelector('[data-jsv-prev]'),after=pager.querySelector('[data-jsv-next]'),counter=pager.querySelector('output');
  const scrollPositions=new Map();
  function save(){try{localStorage.setItem(key,JSON.stringify({mode,page:current}))}catch{}}
  function quiet(except){publication.querySelectorAll('audio,video').forEach(media=>{if(media!==except)media.pause()})}
  function reflect(){
   publication.dataset.readingMode=mode;publication.dataset.currentPage=String(current);story.dataset.material=material(current);
   pages.forEach((page,index)=>{page.hidden=mode==='book'&&index!==current;page.inert=mode==='book'&&index!==current;page.setAttribute('aria-hidden',String(mode==='book'&&index!==current));page.dataset.readingCurrent=String(index===current)});
   const cover=pages[current].dataset.folioRole==='cover';
   counter.textContent=(cover?'封面 · ':'')+String(current+1).padStart(2,'0')+' / '+String(pages.length).padStart(2,'0');
   before.disabled=current===0;after.disabled=current===pages.length-1;
   modes.querySelectorAll('button').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.jsvMode===mode)));
   save();
  }
  function go(index,{scroll=false}={}){
   const next=Math.max(0,Math.min(pages.length-1,index));
   if(next!==current){quiet();current=next}reflect();
   if(mode==='pages'&&scroll){scrollSuppressed=true;pages[current].scrollIntoView({block:'start',behavior:'instant'});requestAnimationFrame(()=>{scrollSuppressed=false})}
  }
  function visiblePage(){
   let best=current,area=0;
   for(const [index,page] of pages.entries()){
    const rect=page.getBoundingClientRect(),visible=Math.max(0,Math.min(rect.bottom,innerHeight)-Math.max(rect.top,0));
    if(visible>area){area=visible;best=index}
   }
   return best;
  }
  function setMode(next){
   if(!['book','pages'].includes(next))return;
   turner?.cancel();quiet();if(mode==='pages')current=visiblePage();
   scrollPositions.set(mode+':'+current,pages[current].scrollTop);
   mode=next;reflect();pages[current].scrollTop=scrollPositions.get(mode+':'+current)||0;
   if(mode==='pages')requestAnimationFrame(()=>go(current,{scroll:true}));
   else requestAnimationFrame(()=>stage.scrollIntoView({block:'center',behavior:'instant'}));
  }
  function step(direction){
   if(mode==='book'&&turner)return turner.turn(direction);
   turner?.cancel();go(current+direction,{scroll:true});
  }
  if(window.RoamindPageTurn)turner=RoamindPageTurn.attach({
   surface:stage,getIndex:()=>current,getCount:()=>pages.length,getMaterial:material,getBounds:index=>pages[index]?.getBoundingClientRect(),
   getSource:index=>{
    const wrapper=document.createElement('div');wrapper.className='jsv-publication jsv-turn-source';wrapper.dataset.readingMode='book';
    const leaf=pages[index].cloneNode(true);leaf.hidden=false;leaf.inert=true;leaf.removeAttribute('aria-hidden');leaf.dataset.readingCurrent='true';
    wrapper.append(leaf);return wrapper;
   },enabled:()=>mode==='book'&&!document.hidden&&stage.isConnected,beforeTurn:()=>quiet(),onCommit:index=>go(index)
  });
  modes.querySelectorAll('button').forEach(button=>button.onclick=()=>setMode(button.dataset.jsvMode));
  before.onclick=()=>step(-1);after.onclick=()=>step(1);
  stage.addEventListener('keydown',event=>{
   if(event.key==='Escape'){turner?.cancel();return}
   if(event.target!==stage)return;
   if(event.key==='ArrowRight'||event.key==='ArrowLeft'){event.preventDefault();step(event.key==='ArrowRight'?1:-1)}
  });
  publication.addEventListener('play',event=>{
   const media=event.target;if(!media.matches('audio,video'))return;
   const index=pages.findIndex(page=>page.contains(media));
   const rect=media.getBoundingClientRect(),visible=rect.bottom>0&&rect.top<innerHeight&&rect.width>0;
   if(document.hidden||index<0||mode==='book'&&index!==current||mode==='pages'&&!visible){media.pause();return}
   if(mode==='pages'&&index!==current){current=index;reflect()}quiet(media);
  },true);
  function track(){if(mode==='pages'&&!scrollSuppressed&&!scheduled)scheduled=requestAnimationFrame(()=>{scheduled=0;go(visiblePage())})}
  window.addEventListener('scroll',track,{passive:true});
  window.addEventListener('resize',()=>{turner?.cancel();track()});
  dispose.push({cancel(){turner?.cancel();if(scheduled)cancelAnimationFrame(scheduled);scheduled=0}});
  reflect();
  if(mode==='pages'&&current)requestAnimationFrame(()=>go(current,{scroll:true}));
 }
})();
