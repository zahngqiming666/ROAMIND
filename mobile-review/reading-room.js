window.ReadingRoom=(()=>{
 const modes=new Map(),revealJobs=new WeakMap(),opened=new Set();
 let dispose=null,travel=null,forwarding=false,cancelTurn=null;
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
 function copyFace(canvas){
  const copy=document.createElement('canvas');copy.width=canvas.width;copy.height=canvas.height;copy.getContext('2d').drawImage(canvas,0,0);return copy;
 }
 function rigidOpening(stage,leaf,lid,signal){
  const paper=leaf?.querySelector('canvas');
  if(!window.RoamindPageTurn||!stage?.isConnected||!paper||!lid?.width||signal?.aborted||matchMedia('(prefers-reduced-motion:reduce)').matches)return null;
  const bounds=leaf.getBoundingClientRect(),base=stage.getBoundingClientRect();if(!bounds.width||!bounds.height)return null;
  const layer=document.createElement('div'),front=document.createElement('div');
  layer.className='rr-opening';layer.ariaHidden='true';front.className='rr-opening-front';front.append(copyFace(lid));layer.append(front);
  Object.assign(layer.style,{left:(bounds.left-base.left+stage.scrollLeft)+'px',top:(bounds.top-base.top+stage.scrollTop)+'px',width:bounds.width+'px',height:bounds.height+'px'});stage.append(layer);
  let controller,armed=false,settled=false,resolve;
  const opening={cancel:finish,finished:new Promise(done=>{resolve=done})};
  function finish(){
   if(settled)return;settled=true;signal?.removeEventListener('abort',finish);controller?.destroy();layer.remove();resolve();
  }
  controller=RoamindPageTurn.attach({
   surface:layer,getIndex:()=>0,getCount:()=>2,getMaterial:index=>index===0?'cover':'paper',
   getBounds:()=>leaf.getBoundingClientRect(),getSource:index=>index===0?lid:paper,
   enabled:()=>!settled&&stage.isConnected&&!signal?.aborted,
   onCommit:finish,onState:({state})=>{if(!armed)return;if(state==='dragging'||state==='settling')front.hidden=true;if(state==='idle'||state==='error')finish();}
  });
  signal?.addEventListener('abort',finish,{once:true});armed=true;
  controller.turn(1).then(value=>{if(!value)finish()}).catch(finish);
  return opening;
 }
 function endTravel(state=travel){
  if(!state||state.ended)return;state.ended=true;state.ac.abort();state.opening?.cancel();
  if(travel===state){travel=null;delete document.documentElement.dataset.rrTravel}
 }
 async function openAtPage(state,source,update){
  const canvas=source.matches('canvas')?source:source.querySelector('canvas');
  if(!state.back)await paintedCover(canvas,state.ac.signal);
  const lid=!state.back&&canvas?.width?copyFace(canvas):null;
  const target=await update();if(state.ac.signal.aborted){endTravel(state);return}
  if(lid&&target){
   state.opening=rigidOpening(target.closest('.rr-pages'),target,lid,state.ac.signal);
   await state.opening?.finished;
  }
  endTravel(state);
 }
 document.addEventListener('click',event=>{
  if(forwarding)return;
  const open=event.target.closest('.jr-host[data-view=shelf] [data-jr=open]'),back=event.target.closest('.jr-host[data-view=detail] [data-jr=shelf]');
  if(!open&&!back){if(travel)endTravel();return}
  if(back)cancelTurn?.();
  if(travel)endTravel();
  const room=back?.closest('.rr-room'),tile=open?.closest('[data-jr-open-book]');
  const id=room?.dataset.rrBook||tile?.dataset.jrOpenBook||document.querySelector('#ltRail [data-jr-book][aria-current=true]')?.dataset.jrBook;
  const source=back?(onScreenPage(room)||back.closest('.jr-host')?.querySelector('.jr-empty')):(open.querySelector('canvas')||open.closest('.jr-host')?.querySelector('.jr-cover-tile canvas'));
  if(!id||!source||!source.getBoundingClientRect().width)return;
  event.preventDefault();event.stopImmediatePropagation();
  const state={ac:new AbortController(),back:!!back,opening:null};travel=state;
  document.documentElement.dataset.rrTravel=back?'back':'open';
  async function update(){
   if(state.ac.signal.aborted)return null;
   forwarding=true;try{(open||back).click()}finally{forwarding=false}
   let target;
   if(back){
    target=document.querySelector('[data-jr-open-book="'+CSS.escape(id)+'"] canvas')||document.querySelector('.jr-host .jr-cover-tile canvas');
    if(target){target.closest('button')?.scrollIntoView({behavior:'instant',block:'nearest'});await paintedCover(target,state.ac.signal)}
   }else{
    const next=document.querySelector('.rr-room');if(next)await revealJobs.get(next)?.();
    target=onScreenPage(next)||document.querySelector('.jr-host .jr-empty');
   }
   return target;
  }
  openAtPage(state,source,update).catch(()=>endTravel(state));
 },true);
 window.addEventListener('pagehide',()=>endTravel());
 window.addEventListener('resize',()=>{if(travel)endTravel()});
 function mount({holder,book,index,setIndex}){
  dispose?.();
  const n=book.pages.length,events=new AbortController(),renderJobs=new WeakMap(),pageImages=new Map(),readyCanvases=new Map();
  if(!holder.closest('#ltMain')||!n)return;
  const on=(t,name,f,opts={})=>t.addEventListener(name,f,{...opts,signal:events.signal});
  const rotation=matchMedia('(orientation:landscape) and (max-height:680px), (orientation:landscape) and (pointer:coarse)');
  const key=()=>book.id+(rotation.matches?'/wide':'/tall');
  const currentMode=()=>modes.get(key())||'page';
  const bookmarkKey='roamind.reading.bookmark.'+book.id;
  let bookmark='';
  try{bookmark=localStorage.getItem(bookmarkKey)||''}catch{}
  const saved=book.pages.findIndex(page=>page.id===bookmark);
  let mode=currentMode(),current=opened.has(book.id)||saved<0?index:saved,io,indexObserver,monitoring=false,frame,marker,turner=null,paintVersion=0,directory=false,coverTurn=null,coverEpoch=0,warmTimer=0,zen=false,ambientAudio=null;
  const firstVisit=!opened.has(book.id);
  opened.add(book.id);
  const real=i=>Math.max(0,Math.min(n-1,i));
  const label=i=>String(i+1).padStart(2,'0');
  const ambientTrack=book.pages.map(p=>XYBook.leafAudio?.(p)).find(Boolean)||null;
  const stop=()=>{window.JournalPlayer?.stop?.();room.querySelectorAll('audio').forEach(el=>{if(el!==ambientAudio)el.pause()})};
  function stopAmbient(){if(!ambientAudio)return;try{ambientAudio.pause();ambientAudio.removeAttribute('src');ambientAudio.load();}catch{}ambientAudio.remove();ambientAudio=null;syncAmbient();}
  function syncAmbient(){
   const on=Boolean(ambientAudio&&!ambientAudio.paused);
   const bar=room.querySelector('[data-rr-ambient-bar]');
   if(bar)bar.hidden=!on;
   const btn=room.querySelector('[data-rr-ambient]');
   if(btn)btn.textContent=on?'随翻伴音：播放中':'随翻伴音：关闭';
  }
  async function toggleAmbient(){
   if(!ambientTrack){toast('这本手账里还没有收录声音片刻',undefined,'info');return}
   if(ambientAudio&&!ambientAudio.paused){stopAmbient();window.RoamindTactile?.tapeRelease?.();toast('已暂停随翻伴音',undefined,'neutral');return}
   window.RoamindTactile?.tapePress?.();
   try{
    const file=ambientTrack.file||ambientTrack.attachments?.find(a=>a.kind==='audio'&&a.file)?.file;
    const src=file?await fileURL(file):(mediaArt[ambientTrack.clip||ambientTrack.soundClip]||'');
    if(!src)throw Error('missing');
    if(!ambientAudio){ambientAudio=document.createElement('audio');ambientAudio.loop=true;ambientAudio.volume=0.72;ambientAudio.dataset.rrAmbientAudio='true';room.append(ambientAudio);}
    ambientAudio.src=src;
    await ambientAudio.play();
    syncAmbient();
    toast('已开启随翻伴音 · 翻页不中断',undefined,'success');
   }catch{stopAmbient();toast('暂时无法播放这段伴音',undefined,'warning')}
  }
  function notifyBoundary(direction){
   if(direction<0){
    toast('已经是第一页了',undefined,'info');
   }else{
    toast('已经是最后一页了',{label:'＋ 添一页',run:()=>room.querySelector('[data-jr="add"]')?.click()},'info');
   }
  }
  const selectable=holder.querySelector('[data-jr=route]')!==null;
  const hasUndo=holder.querySelector('[data-jr=undo]')!==null;
  const room=document.createElement('section');room.className='rr-room';room.dataset.rrBook=book.id;room.setAttribute('aria-label','手账阅读与编辑');
  const coverArt=mediaArt['field-'+book.template]||mediaArt['field-lake'];
  if(coverArt)room.style.setProperty('--rr-cover','url("'+coverArt+'")');
  if(mediaArt['field-plain'])room.style.setProperty('--rr-paper','url("'+mediaArt['field-plain']+'")');
  const soundOn=window.RoamindTactile?RoamindTactile.isEnabled():true;
  room.innerHTML='<header class="rr-head"><button type="button" data-jr="shelf" class="rr-back" aria-label="返回手账书架"><i aria-hidden="true"></i><span>书架</span></button><div class="rr-title"><strong title="'+clean(book.title)+'">'+clean(book.title)+'</strong>'+(book.place?'<small>'+clean(book.place)+'</small>':'')+'</div>'+
   '<button class="rr-share-book" type="button" data-jr="share-book">分享</button><button class="rr-more" type="button" data-rr-menu aria-label="手账选项" aria-expanded="false"><i aria-hidden="true"></i></button>'+
   '<div class="rr-menu" hidden><div class="rr-modes" role="group" aria-label="阅读方式"><button data-rr-mode="page">逐页</button><button data-rr-mode="flat">连续</button><button data-rr-mode="spread">双页</button></div><button data-rr-zen>静心翻阅</button>'+(ambientTrack?'<button data-rr-ambient>随翻伴音：关闭</button>':'')+'<button data-rr-sound>翻页与按键拟音：'+(soundOn?'开':'关')+'</button><button data-rr-directory>书页目录</button><button data-rr-design>游心排版手账</button><button data-rr-itinerary>行程安排</button><button data-jr="cover">编辑封面</button>'+(selectable?'<button data-jr="route">路线手记</button>':'')+'<button data-jr="summary">纪念卡与成书</button><button data-rr-storage>本机资料与备份</button><button data-rr-review>给这屏意见</button><button class="rr-menu-danger" data-jr="delete-book">删除这本手账</button></div></header>'+
   '<nav class="rr-reading-modes" aria-label="阅读方式"><button type="button" data-rr-mode="page">翻页手账</button><button type="button" data-rr-mode="flat">长卷浏览</button><button type="button" data-rr-directory>全册总览</button></nav><div class="rr-viewport" tabindex="0" aria-label="当前书页，可上下滚动阅读，左右翻页"><button type="button" class="rr-zen-exit" data-rr-zen-exit hidden>退出静心</button><div class="rr-ambient-bar" data-rr-ambient-bar hidden><span>♪ 伴音中 · '+clean(ambientTrack?.title||'旅途原声')+'</span><button type="button" data-rr-ambient>暂停</button></div><div class="rr-pages"><div class="rr-leaf-host"></div></div><nav class="rr-index" aria-label="本册书页" hidden><h3><span>全册书页总览 · 共 '+n+' 页</span><button type="button" data-rr-directory-close>返回阅读</button></h3><div class="rr-palette-strip" data-rr-palette hidden aria-label="本趟旅程色彩标本"></div><div class="rr-index-grid">'+book.pages.map((p,i)=>'<button type="button" data-rr-jump="'+i+'"><span class="rr-index-thumb"><canvas aria-hidden="true"></canvas><em>'+label(i)+'</em></span><span class="rr-index-meta"><b>'+clean(p.title||'空白书页')+'</b>'+(p.place||p.date?'<small>'+clean([p.place,p.date].filter(Boolean).join(' · '))+'</small>':'<small>手账内页</small>')+'</span></button>').join('')+'</div></nav>'+
   (hasUndo?'<button class="rr-undo" data-jr="undo">撤销刚加入的书页</button>':'')+'</div>'+
   '<footer class="rr-foot"><button class="rr-add" type="button" data-jr="add"><i aria-hidden="true">＋</i>添一页</button><button class="rr-share-trip" type="button" data-rr-itinerary>行程</button><div class="rr-pagekeys"><button aria-label="上一页" data-rr-step="-1">‹</button><output aria-label="页码" aria-live="polite"></output><button aria-label="下一页" data-rr-step="1">›</button></div></footer>';
  holder.replaceChildren(room);
  const head=room.querySelector('.rr-head'),scroller=room.querySelector('.rr-viewport'),stage=room.querySelector('.rr-pages'),leafHost=room.querySelector('.rr-leaf-host'),menu=room.querySelector('.rr-menu'),menuButton=room.querySelector('[data-rr-menu]');
  if(window.XYBook?.palette){
   XYBook.palette(book).then(colors=>{
    const strip=room.querySelector('[data-rr-palette]');
    if(!strip||!colors?.length||events.signal.aborted)return;
    strip.innerHTML='<span class="rr-palette-label">旅程色彩标本</span><div class="rr-palette-swatches">'+colors.map(hex=>'<span class="rr-swatch"><i style="background:'+clean(hex)+'"></i><small>'+clean(hex)+'</small></span>').join('')+'</div>';
    strip.hidden=false;
   }).catch(()=>{});
  }
  function mark(i){const next=real(i);if(next!==current)stop();current=next;setIndex(current);
   try{const id=book.pages[current].id;if(id!==bookmark){localStorage.setItem(bookmarkKey,id);bookmark=id}}catch{}
   const pair=Math.floor(current/2)*2;
   const end=mode==='spread'?Math.min(pair+1,n-1):current;
   const start=mode==='spread'?pair:current;
   room.querySelector('output').textContent=label(start)+(start===end?'':'–'+label(end))+' / '+String(n).padStart(2,'0');
   room.querySelector('[data-rr-step="-1"]').setAttribute('aria-disabled',String(start===0));
   room.querySelector('[data-rr-step="1"]').setAttribute('aria-disabled',String(end===n-1));
   room.querySelectorAll('[data-rr-jump]').forEach(b=>b.setAttribute('aria-current',String(+b.dataset.rrJump===current)));
  }
  function markup(i){
   const p=book.pages[i],notes=(p.notes||[]).filter(note=>note.text);
   const words=[p.text,...notes.map(note=>note.text)].filter(Boolean);
   const meta=[p.place,p.date].filter(Boolean).join(' · ')||(p.title?p.title:'第 '+label(i)+' 页手记');
   const hasTranscript=Boolean(p.title||words.length);
   const transcript=hasTranscript?'<div class="rr-transcript-body" data-rr-transcript-body hidden>'+(p.title?'<h2>'+clean(p.title)+'</h2>':'')+words.map(text=>'<p>'+clean(text)+'</p>').join('')+'</div>':'';
   return '<article class="rr-leaf" data-material="paper" data-rr-leaf="'+i+'"><div class="rr-page" data-rr-page="'+i+'"><canvas class="jr-leaf" role="img" aria-label="'+clean(book.pages[i].title||'空白书页')+'"></canvas></div>'+
    '<footer class="rr-leaf-foot"><small>'+clean(meta)+'</small><div class="rr-leaf-actions">'+(hasTranscript?'<button type="button" class="rr-transcript-toggle" data-rr-transcript aria-expanded="false" aria-label="展开第 '+(i+1)+' 页全文与旁注"><span>全文</span></button>':'')+'<button type="button" class="rr-pencil" data-rr-edit="'+i+'" aria-label="编辑第 '+(i+1)+' 页"><span><i aria-hidden="true"></i>编辑</span></button></div></footer>'+transcript+'</article>';
  }
  function pageImage(i){
   if(i<0||i>=n)return Promise.resolve(null);
   if(pageImages.has(i))return pageImages.get(i);
   const canvas=document.createElement('canvas'),job=XYBook.drawLeaf(canvas,book,book.pages[i],i,1000).then(()=>{readyCanvases.set(i,canvas);return canvas});
   pageImages.set(i,job);while(pageImages.size>8){const oldest=pageImages.keys().next().value;if(oldest===current||oldest===current+1||oldest===current-1){const held=pageImages.get(oldest);pageImages.delete(oldest);pageImages.set(oldest,held);}else{pageImages.delete(oldest);readyCanvases.delete(oldest);}}
   return job;
  }
  function warmNeighbors(version){
   clearTimeout(warmTimer);
   warmTimer=setTimeout(()=>{
    if(version!==paintVersion||events.signal.aborted||directory)return;
    const targets=mode==='spread'?[current+2,current+3,current-2,current-1]:[current+1,current-1];
    for(const idx of targets)if(idx>=0&&idx<n)pageImage(idx);
   },90);
  }
  function draw(el){
   if(renderJobs.has(el))return renderJobs.get(el);
   const i=Number(el.dataset.rrPage),canvas=el.querySelector('canvas');
   const cached=readyCanvases.get(i);
   if(cached&&cached.width){
    if(canvas.width!==cached.width||canvas.height!==cached.height){canvas.width=cached.width;canvas.height=cached.height;}
    const ctx=canvas.getContext('2d');ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(cached,0,0);canvas.dataset.ready='true';
    if(window.JournalPlayer?.sourceFor)JournalPlayer.remember(canvas,JournalPlayer.sourceFor(cached));
    if(el.isConnected&&!events.signal.aborted)XYBook.mountPlayer(el,canvas,book,i);
    const done=Promise.resolve(canvas);renderJobs.set(el,done);return done;
   }
   const job=pageImage(i).then(source=>{
    if(canvas.width!==source.width||canvas.height!==source.height){canvas.width=source.width;canvas.height=source.height;}
    const ctx=canvas.getContext('2d');ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(source,0,0);canvas.dataset.ready='true';
    if(window.JournalPlayer?.sourceFor)JournalPlayer.remember(canvas,JournalPlayer.sourceFor(source));
    if(el.isConnected&&!events.signal.aborted)XYBook.mountPlayer(el,canvas,book,i);
    return canvas;
   });renderJobs.set(el,job);return job;
  }
  function focusLeaf(i,behavior='instant'){
   const leaf=leafHost.querySelector('[data-rr-leaf="'+i+'"]');if(!leaf)return;
   scroller.scrollTo({top:i===0?0:Math.max(0,scroller.scrollTop+leaf.getBoundingClientRect().top-scroller.getBoundingClientRect().top-4),behavior});
  }
  function cancelCover(){coverEpoch++;coverTurn?.cancel()}
  function paintPages(scrollToCurrent=true,{committing=false}={}){
   stop();if(!committing)turner?.cancel();cancelCover();io?.disconnect();monitoring=false;cancelAnimationFrame(marker);const version=++paintVersion;
   room.dataset.mode=mode;room.dataset.directory=String(directory);stage.hidden=directory;
   room.querySelectorAll('[data-rr-mode]').forEach(b=>b.setAttribute('aria-pressed',String(!directory&&(b.dataset.rrMode===mode||b.closest('.rr-reading-modes')&&b.dataset.rrMode==='page'&&mode==='spread'))));
   room.querySelectorAll('.rr-reading-modes [data-rr-directory]').forEach(b=>b.setAttribute('aria-pressed',String(directory)));
   const pair=Math.floor(current/2)*2;
   const indices=mode==='flat'?Array.from({length:n},(_,i)=>i):mode==='page'?[current]:[pair,pair+1].filter(i=>i<n);
   // Reuse the existing single-page DOM node & canvas on page-turn commit so the GPU layer NEVER tears down or blinks.
   const existingLeaf=committing&&mode==='page'?leafHost.querySelector(':scope > .rr-leaf'):null;
   const existingPage=existingLeaf?.querySelector('.rr-page');
   const existingCanvas=existingPage?.querySelector('canvas.jr-leaf');
   if(existingLeaf&&existingPage&&existingCanvas&&indices.length===1){
    const idx=indices[0],p=book.pages[idx],notes=(p.notes||[]).filter(note=>note.text);
    const words=[p.text,...notes.map(note=>note.text)].filter(Boolean);
    const meta=[p.place,p.date].filter(Boolean).join(' · ')||(p.title?p.title:'第 '+label(idx)+' 页手记');
    const hasTranscript=Boolean(p.title||words.length);
    existingLeaf.dataset.rrLeaf=String(idx);
    existingPage.dataset.rrPage=String(idx);
    existingCanvas.setAttribute('aria-label',p.title||'空白书页');
    renderJobs.delete(existingPage);
    existingPage.querySelector(':scope > .jr-folio-media')?.remove();
    existingPage.querySelector(':scope > .jr-motion')?.remove();
    const foot=existingLeaf.querySelector('.rr-leaf-foot');
    if(foot){
     const sm=foot.querySelector('small');if(sm)sm.textContent=meta;
     const acts=foot.querySelector('.rr-leaf-actions');
     if(acts)acts.innerHTML=(hasTranscript?'<button type="button" class="rr-transcript-toggle" data-rr-transcript aria-expanded="false" aria-label="展开第 '+(idx+1)+' 页全文与旁注"><span>全文</span></button>':'')+'<button type="button" class="rr-pencil" data-rr-edit="'+idx+'" aria-label="编辑第 '+(idx+1)+' 页"><span><i aria-hidden="true"></i>编辑</span></button>';
    }
    existingLeaf.querySelector('.rr-transcript-body')?.remove();
    if(hasTranscript){
     const div=document.createElement('div');div.className='rr-transcript-body';div.dataset.rrTranscriptBody='';div.hidden=true;
     div.innerHTML=(p.title?'<h2>'+clean(p.title)+'</h2>':'')+words.map(text=>'<p>'+clean(text)+'</p>').join('');
     existingLeaf.append(div);
    }
    draw(existingPage);
   }else{
    leafHost.innerHTML=indices.map(markup).join('')+(mode==='spread'&&indices.length===1?'<div class="rr-endleaf" aria-label="封底内侧"></div>':'');
    io=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){draw(e.target);io.unobserve(e.target)}},{root:scroller,rootMargin:'130% 0px'});
    leafHost.querySelectorAll('.rr-page').forEach(p=>{io.observe(p);if(mode==='spread'||Number(p.dataset.rrPage)===current)draw(p)});
   }
   mark(current);room.querySelector('.rr-index').hidden=!directory&&mode!=='spread';
   stage.setAttribute('aria-busy','true');Promise.all([...leafHost.querySelectorAll('.rr-page')].filter(el=>mode!=='flat'||+el.dataset.rrPage===current).map(draw)).finally(()=>{if(version===paintVersion&&!events.signal.aborted){stage.removeAttribute('aria-busy');warmNeighbors(version)}});
   if(mode!=='flat')scroller.scrollTop=0;else if(scrollToCurrent)focusLeaf(current);
   marker=requestAnimationFrame(()=>{if(mode==='flat'&&scrollToCurrent)focusLeaf(current);monitoring=true});
  }
  function flip(step){
   const to=mode==='spread'?Math.floor(current/2)*2+step*2:current+step;
   if(directory)return;
   if(to<0||to>=n){
    if(stage.animate&&!reduced()){
     const shift=step>0?-12:12;
     stage.animate([{transform:'translateX(0)'},{transform:'translateX('+shift+'px)',offset:.35},{transform:'translateX(0)'}],{duration:240,easing:'cubic-bezier(.22,.85,.32,1)'});
    }
    window.RoamindTactile?.edgeBump?.();
    notifyBoundary(step);
    return;
   }
   if(mode==='flat'){stop();mark(to);focusLeaf(to);return;}
   if(turner){turner.turn(step);return;}
   mark(to);paintPages(false);
  }
  if(window.RoamindPageTurn)turner=RoamindPageTurn.attach({
   surface:stage,getIndex:()=>current,getCount:()=>n,getMaterial:()=> 'paper',enabled:()=>mode!=='flat'&&!directory&&!coverTurn&&!travel,
   getBounds:i=>stage.querySelector('[data-rr-page="'+i+'"]')?.getBoundingClientRect(),
   getSource:async(i,{signal})=>{
    if(i<0||i>=n)return null;
    const cached=readyCanvases.get(i);
    if(cached&&cached.width)return cached;
    const live=stage.querySelector('[data-rr-page="'+i+'"] > canvas.jr-leaf');
    if(live&&live.width&&live.dataset.ready==='true')return live;
    const img=await pageImage(i);
    return signal.aborted?null:img;
   },
   getTurn:(from,direction)=>{if(mode!=='spread')return null;const pair=Math.floor(from/2)*2;return direction>0?{to:pair+2,front:pair+1,back:pair+2,under:pair+3,still:pair,spread:true}:{to:pair-2,front:pair,back:pair-1,under:pair-2,still:pair+1,spread:true};},
   beforeTurn:()=>{stop();closeMenu();},
   onBoundary:({direction})=>notifyBoundary(direction),
   onCommit:to=>{mark(to);directory=false;paintPages(false,{committing:true});return Promise.all([...leafHost.querySelectorAll('.rr-page')].map(draw));}
  });
  cancelTurn=()=>{turner?.cancel();cancelCover()};
  function orient(){if(!room.isConnected)return;mode=currentMode();directory=false;paintPages()}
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
   cancelCover();if(e.target.closest('.jr-motion,.jr-folio-media,.rec-wrap,audio,video'))return;
   const b=e.target.closest('button');
   if(b===menuButton){menu.hidden=!menu.hidden;menuButton.setAttribute('aria-expanded',String(!menu.hidden));return}
   if(!b&&!menu.hidden){closeMenu();return}if(b)closeMenu();
   if(b?.hasAttribute('data-rr-mode')){const m=b.dataset.rrMode;if(m!==mode||directory){mode=m;directory=false;modes.set(key(),mode);paintPages()}return}
   if(b?.hasAttribute('data-rr-directory')){stop();turner?.cancel();directory=true;room.dataset.directory='true';stage.hidden=true;room.querySelector('.rr-index').hidden=false;room.querySelectorAll('[data-rr-mode]').forEach(x=>x.setAttribute('aria-pressed','false'));room.querySelectorAll('.rr-reading-modes [data-rr-directory]').forEach(x=>x.setAttribute('aria-pressed','true'));scroller.scrollTop=0;return}
   if(b?.hasAttribute('data-rr-directory-close')){directory=false;paintPages();return}
   if(b?.hasAttribute('data-rr-step')){flip(+b.dataset.rrStep);return}
   if(b?.hasAttribute('data-rr-jump')){mark(+b.dataset.rrJump);directory=false;paintPages();return}
   if(b?.hasAttribute('data-rr-zen')){zen=!zen;room.dataset.zen=String(zen);room.querySelector('[data-rr-zen-exit]').hidden=!zen;if(zen){directory=false;room.dataset.directory='false';stage.hidden=false;room.querySelector('.rr-index').hidden=true;toast('已进入静心翻阅 · 左右轻滑翻页',undefined,'info');}return}
   if(b?.hasAttribute('data-rr-zen-exit')){zen=false;room.dataset.zen='false';b.hidden=true;return}
   if(b?.hasAttribute('data-rr-ambient')){toggleAmbient();return}
   if(b?.hasAttribute('data-rr-sound')){if(window.RoamindTactile){const on=RoamindTactile.toggle();b.textContent='翻页与按键拟音：'+(on?'开':'关');if(on)RoamindTactile.stamp();toast(on?'已开启翻页与录音机拟音':'已静音翻页与按键拟音',undefined,'neutral');}return}
   if(b?.hasAttribute('data-rr-transcript')){const leaf=b.closest('.rr-leaf'),body=leaf?.querySelector('[data-rr-transcript-body]');if(body){const open=body.hidden;body.hidden=!open;b.setAttribute('aria-expanded',String(open));b.querySelector('span').textContent=open?'收起':'全文';}return}
   if(b?.hasAttribute('data-rr-review')){inspectScreen();return}
   if(b?.hasAttribute('data-rr-design')){JourneyBooks.designJournal(book.id,()=>enterBook(book.id));return}
   if(b?.hasAttribute('data-rr-itinerary')){enterPlan(book.id);return}
   if(b?.hasAttribute('data-rr-storage')){JournalStorage.settings();return}
   const target=b?.dataset.rrEdit??(!b?e.target.closest('.rr-page')?.dataset.rrPage:undefined);
   if(target!==undefined&&!turner?.busy&&!coverTurn){mark(+target);stop();XYBook.editAt(book.id,+target,undefined,b?'layout':'words')}
  });
  on(scroller,'keydown',e=>{if(e.target!==scroller||!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();flip(e.key==='ArrowRight'?1:-1)});
  const watch=new MutationObserver(()=>{if(!room.isConnected)cleanup()});watch.observe(main,{childList:true,subtree:true});
  function cleanup(){stop();stopAmbient();clearTimeout(warmTimer);events.abort();io?.disconnect();indexObserver?.disconnect();watch.disconnect();turner?.destroy();pageImages.clear();readyCanvases.clear();cancelCover();cancelAnimationFrame(frame);cancelAnimationFrame(marker);if(dispose===cleanup){dispose=null;cancelTurn=null}}
  dispose=cleanup;paintPages();
  if(firstVisit&&!travel&&!reduced()){
   const leaf=stage.querySelector('[data-rr-page="'+current+'"]'),lid=document.createElement('canvas');
   if(leaf){
    const version=paintVersion,epoch=coverEpoch;
    Promise.all([XYBook.drawCover(lid,book,900),draw(leaf)]).then(()=>{
     if(version!==paintVersion||epoch!==coverEpoch||!leaf.isConnected||events.signal.aborted)return;
     const opening=rigidOpening(stage,leaf,lid,events.signal);coverTurn=opening;
     opening?.finished.finally(()=>{if(coverTurn===opening)coverTurn=null});
    }).catch(()=>{});
   }
  }
  indexObserver=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){
   const btn=e.target;indexObserver.unobserve(btn);const i=+btn.dataset.rrJump;XYBook.drawLeaf(btn.querySelector('canvas'),book,book.pages[i],i,260);
  }},{root:scroller,rootMargin:'20% 0px'});
  room.querySelectorAll('[data-rr-jump]').forEach(btn=>indexObserver.observe(btn));
  revealJobs.set(room,()=>{
   const box=scroller.getBoundingClientRect();
   const visible=[...stage.querySelectorAll('.rr-page')].filter(el=>{const r=el.getBoundingClientRect();return r.bottom>box.top&&r.top<box.bottom});
   return Promise.all(visible.map(draw));
  });
 }
 return {mount};
})();
