window.ReadingRoom=(()=>{
 const modes=new Map(),revealJobs=new WeakMap(),snapshotJobs=new WeakMap(),opened=new Set();
 let dispose=null,leaveSpread=null,travel=null,forwarding=false,cancelTurn=null,recorderFacePromise=null;
 function loadRecorderFace(){
  if(recorderFacePromise)return recorderFacePromise;
  const src=(typeof mediaArt!=='undefined'&&mediaArt.recorder)||'';
  if(!src)return Promise.resolve(null);
  recorderFacePromise=new Promise(resolve=>{
   const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>resolve(null);img.src=src;
  });
  return recorderFacePromise;
 }
 function roundRectPath(ctx,x,y,w,h,r){
  const rr=Math.min(r,w/2,h/2);
  ctx.beginPath();
  ctx.moveTo(x+rr,y);ctx.arcTo(x+w,y,x+w,y+h,rr);ctx.arcTo(x+w,y+h,x,y+h,rr);
  ctx.arcTo(x,y+h,x,y,rr);ctx.arcTo(x,y,x+w,y,rr);ctx.closePath();
 }
 /* Build a pixel-accurate composited snapshot of a leaf (canvas + spine shading + video badge + in-page recorder)
    so the single-canvas curl overlay has 0.00ms visual pop-out/pop-in when turning pages or opening the cover. */
 async function composeLeafSnapshot(sourceCanvas,book,page,cssWidth){
  if(!sourceCanvas||!sourceCanvas.width||!sourceCanvas.height)return sourceCanvas;
  const W=sourceCanvas.width,H=sourceCanvas.height;
  const out=document.createElement('canvas');out.width=W;out.height=H;
  const ctx=out.getContext('2d');
  ctx.drawImage(sourceCanvas,0,0,W,H);

  // 1. Match .rr-page:after subtle spine/fore-edge shading
  const edge=ctx.createLinearGradient(0,0,W,0);
  edge.addColorStop(0,'rgba(68,60,43,0.168)');
  edge.addColorStop(0.05,'rgba(68,60,43,0)');
  edge.addColorStop(0.98,'rgba(68,60,43,0)');
  edge.addColorStop(1,'rgba(68,60,43,0.071)');
  ctx.fillStyle=edge;ctx.fillRect(0,0,W,H);

  const refW=cssWidth&&cssWidth>120?cssWidth:346;
  const s=W/refW;

  // 2. Video / Live Photo overlay badge (exact match to JournalPlayer geometry!)
  const descriptor=window.JournalPlayer?.sourceFor?.(sourceCanvas);
  if(descriptor?.frame&&descriptor?.media){
   const {frame,media}=descriptor,live=media.type==='live';
   const cx=W*frame.cx/384,cy=H*frame.cy/480,fw=W*frame.width/384,fh=H*frame.height/480;
   ctx.save();
   ctx.translate(cx,cy);
   ctx.rotate((frame.angle||0)*Math.PI/180);
   if(live){
    const text='◉ LIVE';
    ctx.font='600 '+(10.5*s)+'px "Roamind Source Han","Source Han Sans CN",sans-serif';
    const tw=ctx.measureText(text).width,pw=tw+18*s,ph=22*s;
    const bx=-fw/2+fw*0.04,by=fh/2-fh*0.06-ph;
    roundRectPath(ctx,bx,by,pw,ph,ph/2);
    ctx.fillStyle='rgba(16,33,27,0.78)';ctx.fill();
    ctx.strokeStyle='rgba(242,197,159,0.42)';ctx.lineWidth=1*s;ctx.stroke();
    ctx.fillStyle='#f6efe2';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(text,bx+pw/2,by+ph/2+0.5*s);
   }else{
    // Centered circular play badge (44px)
    const r=22*s;
    ctx.save();
    ctx.shadowColor='rgba(4,12,8,0.38)';ctx.shadowBlur=10*s;ctx.shadowOffsetY=3*s;
    ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);
    ctx.fillStyle='rgba(16,33,27,0.78)';ctx.fill();
    ctx.restore();
    ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);
    ctx.strokeStyle='rgba(242,197,159,0.42)';ctx.lineWidth=1*s;ctx.stroke();
    ctx.fillStyle='#f6efe2';
    ctx.beginPath();ctx.moveTo(-4*s,-6.5*s);ctx.lineTo(-4*s,6.5*s);ctx.lineTo(7.5*s,0);ctx.closePath();ctx.fill();
    // Bottom-right duration chip
    const chipText=media.duration||'视频';
    ctx.font='600 '+(10*s)+'px "Roamind Source Han","Source Han Sans CN",sans-serif';
    const cw=ctx.measureText(chipText).width+16*s,ch=19*s;
    const chx=fw/2-fw*0.04-cw,chy=fh/2-fh*0.06-ch;
    roundRectPath(ctx,chx,chy,cw,ch,ch/2);
    ctx.fillStyle='rgba(16,33,27,0.78)';ctx.fill();
    ctx.strokeStyle='rgba(242,197,159,0.42)';ctx.lineWidth=1*s;ctx.stroke();
    ctx.fillStyle='#f6efe2';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(chipText,chx+cw/2,chy+ch/2+0.5*s);
   }
   ctx.restore();
  }

  // 3. In-page recorder (exact match to .jr-folio-media--inpage + RoamindRecorder!)
  const audio=window.XYBook?.leafAudio?.(page);
  if(audio){
   const padX=10*s,padB=8*s,rw=W-padX*2;
   const pref=window.RoamindRecorder?.resolve?.({bookId:book.id,momentId:audio.id||page.momentId||page.id})||{style:'classic'};
   const title=audio.title||page.title||'本页录音';
   const dur=audio.duration||'00:00';
   if(pref.style==='classic'){
    const faceImg=await loadRecorderFace();
    const rh=rw/3.46,rx=padX,ry=H-padB-rh;
    ctx.save();
    ctx.shadowColor='rgba(24,30,22,0.26)';ctx.shadowBlur=10*s;ctx.shadowOffsetY=4*s;
    if(faceImg)ctx.drawImage(faceImg,rx,ry,rw,rh);
    ctx.restore();
    // Amber OLED screen copy + waveform bars matching recorder.css:7-15
    const lx=rx+rw*0.34,ly=ry+rh*0.23,lw=rw*0.405,lh=rh*0.44;
    ctx.save();
    ctx.beginPath();ctx.rect(lx,ly,lw,lh);ctx.clip();
    ctx.fillStyle='#f3d8a3';
    ctx.font='600 '+Math.max(10*s,Math.min(14*s,rw*0.038))+'px "Roamind Source Han",Georgia,serif';
    ctx.textBaseline='top';ctx.textAlign='left';
    ctx.fillText(title,lx,ly+lh*0.10,lw-10*s);
    const waves=[25,51,35,72,47,90,62,100,58,78,44,68,36,57,24];
    const barRowY=ly+lh*0.56,barMaxH=13*s,barAreaW=lw*0.62,gap=2*s;
    const bw=Math.max(1.2*s,(barAreaW-gap*(waves.length-1))/waves.length);
    ctx.fillStyle='rgba(243,216,163,0.78)';
    waves.forEach((pct,idx)=>{
     const bh=barMaxH*(pct/100);
     ctx.fillRect(lx+idx*(bw+gap),barRowY+(barMaxH-bh)/2,bw,bh);
    });
    ctx.fillStyle='#f3d8a3';
    ctx.font=(10*s)+'px Georgia,serif';ctx.textAlign='right';ctx.textBaseline='middle';
    ctx.fillText(dur,lx+lw-1*s,barRowY+barMaxH/2);
    ctx.fillStyle='rgba(243,216,163,0.18)';
    ctx.fillRect(lx,ly+lh-3*s,lw,2*s);
    ctx.restore();
   }else{
    // Cassette or walnut reel compact visual match
    const rh=rw/3.25,rx=padX,ry=H-padB-rh;
    ctx.save();
    ctx.shadowColor='rgba(24,30,22,0.28)';ctx.shadowBlur=10*s;ctx.shadowOffsetY=4*s;
    roundRectPath(ctx,rx,ry,rw,rh,12*s);
    ctx.fillStyle=pref.style==='reel'?'#7c5733':'#dfd7bd';ctx.fill();
    ctx.restore();
    roundRectPath(ctx,rx,ry,rw,rh,12*s);
    ctx.strokeStyle=pref.style==='reel'?'#5c4126':'#b8ab8e';ctx.lineWidth=2*s;ctx.stroke();
    ctx.fillStyle=pref.style==='reel'?'#f6efe2':'#38483c';
    ctx.font='600 '+(11.5*s)+'px "Roamind Source Han",Georgia,serif';
    ctx.textBaseline='middle';ctx.textAlign='left';
    ctx.fillText(title,rx+rw*0.12,ry+rh*0.24,rw*0.56);
   }
  }
  return out;
 }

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
 function rigidOpening(stage,leaf,lid,signal,underSnapshot){
  const paper=underSnapshot||leaf?.querySelector('canvas');
  if(!window.RoamindPageTurn||!stage?.isConnected||!paper||!lid?.width||signal?.aborted||matchMedia('(prefers-reduced-motion:reduce)').matches)return null;
  const bounds=leaf.getBoundingClientRect(),base=stage.getBoundingClientRect();if(!bounds.width||!bounds.height)return null;
  const layer=document.createElement('div'),front=document.createElement('div');
  layer.className='rr-opening';layer.ariaHidden='true';front.className='rr-opening-front';front.append(copyFace(lid));layer.append(front);
  Object.assign(layer.style,{left:(bounds.left-base.left+stage.scrollLeft)+'px',top:(bounds.top-base.top+stage.scrollTop)+'px',width:bounds.width+'px',height:bounds.height+'px'});stage.append(layer);
  stage.classList.add('rpt-turning');
  let controller,armed=false,settled=false,resolve;
  const opening={cancel:finish,finished:new Promise(done=>{resolve=done})};
  function finish(){
   if(settled)return;settled=true;signal?.removeEventListener('abort',finish);controller?.destroy();layer.remove();stage.classList.remove('rpt-turning');resolve();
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
   const room=target.closest('.rr-room');
   const snapFn=room&&snapshotJobs.get(room);
   const underSnap=snapFn?await snapFn(Number(target.dataset.rrPage)||0).catch(()=>null):null;
   if(state.ac.signal.aborted){endTravel(state);return}
   state.opening=rigidOpening(target.closest('.rr-pages'),target,lid,state.ac.signal,underSnap);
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
 function mount({holder,book,index,setIndex,hasRoute,hasUndo:undoOpt}){
  dispose?.();
  const n=book.pages.length,events=new AbortController(),renderJobs=new WeakMap(),pageImages=new Map(),readyCanvases=new Map(),snapshotCanvases=new Map();
  if(!holder.closest('#ltMain')||!n)return;
  const on=(t,name,f,opts={})=>t.addEventListener(name,f,{...opts,signal:events.signal});
  const rotation=matchMedia('(orientation:landscape) and (max-height:680px), (orientation:landscape) and (pointer:coarse)');

  const bookmarkKey='roamind.reading.bookmark.'+book.id;
  const pinKey='roamind.reading.pins.'+book.id;
  let bookmark='';
  try{bookmark=localStorage.getItem(bookmarkKey)||''}catch{}
  let pinnedIds=new Set();
  try{const raw=JSON.parse(localStorage.getItem(pinKey)||'[]');if(Array.isArray(raw))pinnedIds=new Set(raw)}catch{}
  function savePins(){try{localStorage.setItem(pinKey,JSON.stringify([...pinnedIds]))}catch{}}
  const saved=book.pages.findIndex(page=>page.id===bookmark);
  let mode=modes.get(book.id)||'page',current=opened.has(book.id)||saved<0?index:saved,io,indexObserver,monitoring=false,frame,marker,turner=null,paintVersion=0,directory=false,coverTurn=null,coverEpoch=0,warmTimer=0,zen=false,ambientAudio=null,capsuleAudio=null,capsuleActiveIdx=-1;
  const firstVisit=!opened.has(book.id);
  opened.add(book.id);
  const real=i=>Math.max(0,Math.min(n-1,i));
  const label=i=>String(i+1).padStart(2,'0');
  const audioEntries=book.pages.map((p,i)=>({i,page:p,track:XYBook.leafAudio?.(p)||null})).filter(x=>x.track);
  const ambientTrack=audioEntries[0]?.track||null;
  const uniquePlaces=new Set(book.pages.map(p=>String(p.place||'').trim()).filter(Boolean));
  function stopCapsule(){if(!capsuleAudio)return;try{capsuleAudio.pause();capsuleAudio.removeAttribute('src');capsuleAudio.load();}catch{}capsuleAudio.remove();capsuleAudio=null;capsuleActiveIdx=-1;syncCapsules();}
  function syncCapsules(){room.querySelectorAll('[data-rr-capsule]').forEach(btn=>btn.setAttribute('aria-pressed',String(+btn.dataset.rrCapsule===capsuleActiveIdx&&Boolean(capsuleAudio&&!capsuleAudio.paused))));}
  async function toggleCapsule(idx){
   const entry=audioEntries.find(x=>x.i===idx);if(!entry)return;
   if(capsuleActiveIdx===idx&&capsuleAudio&&!capsuleAudio.paused){stopCapsule();window.RoamindTactile?.tapeRelease?.();return}
   stop();stopAmbient();stopCapsule();
   window.RoamindTactile?.tapePress?.();
   try{
    const t=entry.track;
    const file=t.file||t.attachments?.find(a=>a.kind==='audio'&&a.file)?.file;
    const src=file?await fileURL(file):(mediaArt[t.clip||t.soundClip]||'');
    if(!src)throw Error('missing');
    capsuleAudio=document.createElement('audio');capsuleAudio.src=src;capsuleAudio.dataset.rrCapsuleAudio='true';room.append(capsuleAudio);
    capsuleActiveIdx=idx;
    capsuleAudio.addEventListener('ended',()=>{stopCapsule()},{once:true});
    await capsuleAudio.play();syncCapsules();
   }catch{stopCapsule();toast('这段旅途声音暂时无法播放',undefined,'warning')}
  }
  const stop=()=>{window.JournalPlayer?.stop?.();room.querySelectorAll('audio').forEach(el=>{if(el!==ambientAudio&&el!==capsuleAudio)el.pause()})};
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
  const selectable=hasRoute!==undefined?Boolean(hasRoute):holder.querySelector('[data-jr=route]')!==null;
  const hasUndo=undoOpt!==undefined?Boolean(undoOpt):holder.querySelector('[data-jr=undo]')!==null;
  const room=document.createElement('section');room.className='rr-room';room.dataset.rrBook=book.id;room.setAttribute('aria-label','手账阅读与编辑');
  const coverArt=mediaArt['field-'+book.template]||mediaArt['field-lake'];
  if(coverArt)room.style.setProperty('--rr-cover','url("'+coverArt+'")');
  if(mediaArt['field-plain'])room.style.setProperty('--rr-paper','url("'+mediaArt['field-plain']+'")');
  const soundOn=window.RoamindTactile?RoamindTactile.isEnabled():true;
  const statsStrip='<div class="rr-journey-stats" aria-label="本册旅程统计"><div><b>'+n+'</b><span>书页</span></div><div><b>'+Math.max(1,uniquePlaces.size)+'</b><span>足迹</span></div><div><b>'+audioEntries.length+'</b><span>留声</span></div><div><b data-rr-pin-count>'+pinnedIds.size+'</b><span>红绸书签</span></div></div>';
  const soundWall=audioEntries.length?'<div class="rr-sound-wall" aria-label="本册有声切片胶囊"><span class="rr-palette-label">♪ 旅途声音切片 · 轻点直听</span><div class="rr-sound-chips">'+audioEntries.map(({i,page,track})=>'<button type="button" class="rr-sound-chip" data-rr-capsule="'+i+'" aria-pressed="false"><i aria-hidden="true"></i><span>第 '+label(i)+' 页 · '+clean(track.title||page.title||'旅途留声')+'</span></button>').join('')+'</div></div>':'';
  room.innerHTML='<header class="rr-head"><button type="button" data-jr="shelf" class="rr-back" aria-label="返回手账书架"><i aria-hidden="true"></i><span>书架</span></button><div class="rr-title"><strong title="'+clean(book.title)+'">'+clean(book.title)+'</strong>'+(book.place?'<small>'+clean(book.place)+'</small>':'')+'</div>'+
   '<button class="rr-share-book" type="button" data-jr="share-book">分享</button><button class="rr-more" type="button" data-rr-menu aria-label="手账选项" aria-expanded="false"><i aria-hidden="true"></i></button>'+
   '<div class="rr-menu" hidden><button type="button" data-rr-spread-toggle>横屏看双页</button><button type="button" data-rr-share-image>分享当前页图片</button><button data-rr-zen>静心翻阅</button>'+(ambientTrack?'<button data-rr-ambient>随翻伴音：关闭</button>':'')+'<button data-rr-sound>翻页与按键拟音：'+(soundOn?'开':'关')+'</button><button data-rr-design>游心排版手账</button><button data-rr-itinerary>行程安排</button><button data-jr="cover">编辑封面</button>'+(selectable?'<button data-jr="route">路线手记</button>':'')+'<button data-jr="summary">纪念卡与成书</button><button data-rr-storage>本机资料与备份</button><button data-rr-review>给这屏意见</button><button class="rr-menu-danger" data-jr="delete-book">删除这本手账</button></div></header>'+
   '<nav class="rr-reading-modes" aria-label="阅读方式"><button type="button" data-rr-mode="page">翻页手账</button><button type="button" data-rr-mode="flat">长卷浏览</button><button type="button" data-rr-directory>全册总览</button></nav><div class="rr-viewport" tabindex="0" aria-label="当前书页，可上下滚动阅读，左右翻页"><button type="button" class="rr-zen-exit" data-rr-zen-exit hidden>退出静心</button><div class="rr-ambient-bar" data-rr-ambient-bar hidden><span>♪ 伴音中 · '+clean(ambientTrack?.title||'旅途原声')+'</span><button type="button" data-rr-ambient>暂停</button></div><div class="rr-pages"><button type="button" class="rr-ribbon-pin" data-rr-pin aria-pressed="false" aria-label="夹上红绸书签" title="夹上红绸书签"><span>'+RoamindUI.sign('bookmark',15)+'</span></button><div class="rr-leaf-host"></div></div><nav class="rr-index" aria-label="本册书页" hidden><h3><span>全册书页总览 · 共 '+n+' 页</span><button type="button" data-rr-directory-close>返回阅读</button></h3>'+statsStrip+soundWall+'<div class="rr-palette-strip" data-rr-palette hidden aria-label="本趟旅程色彩标本"></div><div class="rr-index-grid">'+book.pages.map((p,i)=>'<button type="button" data-rr-jump="'+i+'" data-rr-page-id="'+clean(p.id)+'"><span class="rr-index-thumb"><canvas aria-hidden="true"></canvas><em>'+label(i)+'</em><i class="rr-index-pin" aria-label="已夹红绸书签"'+(pinnedIds.has(p.id)?'':' hidden')+'></i></span><span class="rr-index-meta"><b>'+clean(p.title||'空白书页')+'</b>'+(p.place||p.date?'<small>'+clean([p.place,p.date].filter(Boolean).join(' · '))+'</small>':'<small>手账内页</small>')+'</span></button>').join('')+'</div></nav>'+
   (hasUndo?'<button class="rr-undo" data-jr="undo">撤销刚加入的书页</button>':'')+'</div>'+
   '<footer class="rr-foot"><button class="rr-add" type="button" data-jr="add"><i aria-hidden="true">＋</i>添一页</button><button class="rr-spread-shortcut" type="button" data-rr-spread-shortcut aria-pressed="false">'+RoamindUI.icon('book',17)+'<span>双页摊读</span></button><div class="rr-pagekeys"><button aria-label="上一页" data-rr-step="-1">‹</button><output aria-label="页码" aria-live="polite"></output><button aria-label="下一页" data-rr-step="1">›</button></div></footer>';
  holder.replaceChildren(room);
  const head=room.querySelector('.rr-head'),scroller=room.querySelector('.rr-viewport'),stage=room.querySelector('.rr-pages'),leafHost=room.querySelector('.rr-leaf-host'),menu=room.querySelector('.rr-menu'),menuButton=room.querySelector('[data-rr-menu]');
  on(window,'roamind:recorderchange',()=>{snapshotCanvases.clear();warmNeighbors(paintVersion);});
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
   const spBtn=room.querySelector('[data-rr-spread-toggle]');
   if(spBtn)spBtn.textContent=mode==='spread'?'回到单页':'横屏看双页';
   const shortcut=room.querySelector('[data-rr-spread-shortcut]');
   shortcut.setAttribute('aria-pressed',String(mode==='spread'));
   shortcut.querySelector('span').textContent=mode==='spread'?'单页阅读':'双页摊读';
   syncRibbon();
  }
  function syncRibbon(){
   const pageId=book.pages[current]?.id;
   const pinned=Boolean(pageId&&pinnedIds.has(pageId));
   const pinBtn=room.querySelector('[data-rr-pin]');
   if(pinBtn){pinBtn.setAttribute('aria-pressed',String(pinned));pinBtn.dataset.pinned=String(pinned);pinBtn.setAttribute('aria-label',pinned?'取下红绸书签':'夹上红绸书签');}
   const countNode=room.querySelector('[data-rr-pin-count]');
   if(countNode)countNode.textContent=String(pinnedIds.size);
   room.querySelectorAll('[data-rr-jump]').forEach(btn=>{
    const flag=btn.querySelector('.rr-index-pin');
    if(flag)flag.hidden=!pinnedIds.has(btn.dataset.rrPageId);
   });
  }
  function leafFootMarkup(i){
   const p=book.pages[i],notes=(p.notes||[]).filter(note=>note.text);
   const words=[p.text,...notes.map(note=>note.text)].filter(Boolean);
   const meta=[p.place,p.date].filter(Boolean).join(' · ')||(p.title?p.title:'第 '+label(i)+' 页手记');
   const hasTranscript=Boolean(p.title||words.length);
   const credit=window.XYBook?.leafCredit?.(p)||'';
   const creditHtml=credit?'<a class="rr-credit-link" href="旅行影像来源.html#'+clean(credit)+'" target="_blank" rel="noopener">署名</a>':'';
   return {meta,words,hasTranscript,actionsHtml:creditHtml+(hasTranscript?'<button type="button" class="rr-transcript-toggle" data-rr-transcript aria-expanded="false" aria-label="展开第 '+(i+1)+' 页全文与旁注"><span>全文</span></button>':'')+'<button type="button" class="rr-card3d-btn" data-rr-card3d="'+i+'" aria-label="把第 '+(i+1)+' 页做成 3D 火漆纸卡"><span>3D卡</span></button><button type="button" class="rr-pencil" data-rr-edit="'+i+'" aria-label="编辑第 '+(i+1)+' 页"><span><i aria-hidden="true"></i>编辑</span></button>'};
  }
  function markup(i){
   const p=book.pages[i],{meta,words,hasTranscript,actionsHtml}=leafFootMarkup(i);
   const transcript=hasTranscript?'<div class="rr-transcript-body" data-rr-transcript-body hidden>'+(p.title?'<h2>'+clean(p.title)+'</h2>':'')+words.map(text=>'<p>'+clean(text)+'</p>').join('')+'</div>':'';
   return '<article class="rr-leaf" data-material="paper" data-rr-leaf="'+i+'"><div class="rr-page" data-rr-page="'+i+'"><canvas class="jr-leaf" role="img" aria-label="'+clean(book.pages[i].title||'空白书页')+'"></canvas></div>'+
    '<footer class="rr-leaf-foot"><small>'+clean(meta)+'</small><div class="rr-leaf-actions">'+actionsHtml+'</div></footer>'+transcript+'</article>';
  }
  function pageImage(i){
   if(i<0||i>=n)return Promise.resolve(null);
   if(pageImages.has(i))return pageImages.get(i);
   const canvas=document.createElement('canvas'),job=XYBook.drawLeaf(canvas,book,book.pages[i],i,1000).then(()=>{if(!events.signal.aborted&&pageImages.get(i)===job)readyCanvases.set(i,canvas);return canvas});
   pageImages.set(i,job);while(pageImages.size>8){const oldest=pageImages.keys().next().value;if(oldest===current||oldest===current+1||oldest===current-1){const held=pageImages.get(oldest);pageImages.delete(oldest);pageImages.set(oldest,held);}else{pageImages.delete(oldest);readyCanvases.delete(oldest);snapshotCanvases.delete(oldest);}}
   return job;
  }
  async function getPageSnapshot(i){
   if(i<0||i>=n)return null;
   const cssW=stage.querySelector('.rr-page')?.getBoundingClientRect().width||346;
   const cached=snapshotCanvases.get(i);
   if(cached&&Math.abs(cached.refW-cssW)<2)return cached.canvas;
   const base=readyCanvases.get(i)||await pageImage(i);
   if(!base||events.signal.aborted)return null;
   const snap=await composeLeafSnapshot(base,book,book.pages[i],cssW);
   if(!events.signal.aborted&&readyCanvases.get(i)===base)snapshotCanvases.set(i,{canvas:snap,refW:cssW});
   return snap;
  }
  function warmNeighbors(version){
   clearTimeout(warmTimer);
   warmTimer=setTimeout(()=>{
    if(version!==paintVersion||events.signal.aborted||directory)return;
    const targets=mode==='spread'?[current,current+1,current+2,current+3,current-2,current-1]:[current,current+1,current-1];
    for(const idx of targets)if(idx>=0&&idx<n)getPageSnapshot(idx).catch(()=>{});
   },20);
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
  function cancelCover(){coverEpoch++;const opening=coverTurn;coverTurn=null;opening?.cancel()}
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
    const idx=indices[0],p=book.pages[idx],{meta,words,hasTranscript,actionsHtml}=leafFootMarkup(idx);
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
     if(acts)acts.innerHTML=actionsHtml;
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
   mark(current);room.querySelector('.rr-index').hidden=!directory;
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
  const paperWeightFor=i=>window.RoamindTactile?.pageWeight(book.pages[i])||'classic';
  if(window.RoamindPageTurn)turner=RoamindPageTurn.attach({
   surface:stage,getIndex:()=>current,getCount:()=>n,getMaterial:()=>'paper',getPaperWeight:paperWeightFor,enabled:()=>mode!=='flat'&&!directory&&!coverTurn&&!travel,
   getBounds:i=>stage.querySelector('[data-rr-page="'+i+'"]')?.getBoundingClientRect(),
   getSource:async(i,{signal})=>{
    if(i<0||i>=n)return null;
    const snap=await getPageSnapshot(i);
    return signal?.aborted?null:snap;
   },
   getTurn:(from,direction)=>{if(mode!=='spread')return null;const pair=Math.floor(from/2)*2;return direction>0?{to:pair+2,front:pair+1,back:pair+2,under:pair+3,still:pair,spread:true}:{to:pair-2,front:pair,back:pair-1,under:pair-2,still:pair+1,spread:true};},
   beforeTurn:()=>{stop();closeMenu();},
   onBoundary:({direction})=>notifyBoundary(direction),
   onCommit:to=>{mark(to);directory=false;paintPages(false,{committing:true});return Promise.all([...leafHost.querySelectorAll('.rr-page')].map(draw));}
  });
  cancelTurn=()=>{turner?.cancel();cancelCover()};
  function setMode(next){
   const wasSpread=mode==='spread';
   mode=next;directory=false;
   modes.set(book.id,next==='spread'?'page':next);
   if(wasSpread!==(next==='spread'))window.AndroidClient?.readerSpread?.(next==='spread');
   snapshotCanvases.clear();paintPages();
  }
  leaveSpread=()=>{if(mode!=='spread')return false;setMode('page');return true};
  function orient(){if(room.isConnected){snapshotCanvases.clear();paintPages()}}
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
   cancelCover();if(e.target.closest('.jr-motion,.jr-folio-media,.rec-wrap,audio,video,.rr-credit-link'))return;
   const b=e.target.closest('button');
   if(b===menuButton){menu.hidden=!menu.hidden;menuButton.setAttribute('aria-expanded',String(!menu.hidden));return}
   if(!b&&!menu.hidden){closeMenu();return}if(b)closeMenu();
   if(b?.hasAttribute('data-rr-mode')){const m=b.dataset.rrMode;if(m!==mode||directory)setMode(m);return}
   if(b?.matches('[data-rr-spread-toggle],[data-rr-spread-shortcut]')){setMode(mode==='spread'?'page':'spread');return}
   if(b?.hasAttribute('data-rr-directory')){if(mode==='spread')setMode('page');stop();turner?.cancel();directory=true;room.dataset.directory='true';stage.hidden=true;room.querySelector('.rr-index').hidden=false;room.querySelectorAll('[data-rr-mode]').forEach(x=>x.setAttribute('aria-pressed','false'));room.querySelectorAll('.rr-reading-modes [data-rr-directory]').forEach(x=>x.setAttribute('aria-pressed','true'));scroller.scrollTop=0;return}
   if(b?.hasAttribute('data-rr-directory-close')){directory=false;paintPages();return}
   if(b?.hasAttribute('data-rr-step')){flip(+b.dataset.rrStep);return}
   if(b?.hasAttribute('data-rr-jump')){mark(+b.dataset.rrJump);directory=false;paintPages();return}
   if(b?.hasAttribute('data-rr-zen')){zen=!zen;room.dataset.zen=String(zen);room.querySelector('[data-rr-zen-exit]').hidden=!zen;if(zen){directory=false;room.dataset.directory='false';stage.hidden=false;room.querySelector('.rr-index').hidden=true;toast('已进入静心翻阅 · 左右轻滑翻页',undefined,'info');}return}
   if(b?.hasAttribute('data-rr-zen-exit')){zen=false;room.dataset.zen='false';b.hidden=true;return}
   if(b?.hasAttribute('data-rr-pin')){
    const pid=book.pages[current]?.id;if(!pid)return;
    if(pinnedIds.has(pid)){pinnedIds.delete(pid);toast('已取下本页红绸书签',undefined,'neutral');}
    else{pinnedIds.add(pid);toast('已夹上红绸书签 · 可在全册总览快速回看',undefined,'success');}
    savePins();window.RoamindTactile?.stamp?.();syncRibbon();return;
   }
   if(b?.hasAttribute('data-rr-capsule')){toggleCapsule(+b.dataset.rrCapsule);return}
   if(b?.hasAttribute('data-rr-share-image')){
    if(b.disabled)return;
    b.disabled=true;stop();
    window.RoamindShare.sharePageImage(book,current,events.signal).catch(error=>{
     if(!events.signal.aborted&&error.name!=='AbortError')toast(error.message||'图片分享失败，请重试。',undefined,'error');
    }).finally(()=>{b.disabled=false});
    return;
   }
   if(b?.hasAttribute('data-rr-card3d')){stop();window.RoamindVault?.openForBookPage?.(book,+b.dataset.rrCard3d,{back:()=>closeSheet()});return}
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
  function cleanup(){stop();stopAmbient();stopCapsule();clearTimeout(warmTimer);events.abort();io?.disconnect();indexObserver?.disconnect();watch.disconnect();turner?.destroy();pageImages.clear();readyCanvases.clear();snapshotCanvases.clear();cancelCover();cancelAnimationFrame(frame);cancelAnimationFrame(marker);if(dispose===cleanup){if(mode==='spread')window.AndroidClient?.readerSpread?.(false);leaveSpread=null;dispose=null;cancelTurn=null}}
  dispose=cleanup;paintPages();
  if(firstVisit&&!travel&&!reduced()){
   const leaf=stage.querySelector('[data-rr-page="'+current+'"]'),lid=document.createElement('canvas');
   if(leaf){
    const version=paintVersion,epoch=coverEpoch;
    Promise.all([XYBook.drawCover(lid,book,900),draw(leaf).then(()=>getPageSnapshot(current))]).then(([,snap])=>{
     if(version!==paintVersion||epoch!==coverEpoch||!leaf.isConnected||events.signal.aborted)return;
     const opening=rigidOpening(stage,leaf,lid,events.signal,snap);coverTurn=opening;
     opening?.finished.finally(()=>{if(coverTurn===opening)coverTurn=null});
    }).catch(()=>{});
   }
  }
  indexObserver=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){
   const btn=e.target;indexObserver.unobserve(btn);const i=+btn.dataset.rrJump;XYBook.drawLeaf(btn.querySelector('canvas'),book,book.pages[i],i,260);
  }},{root:scroller,rootMargin:'20% 0px'});
  room.querySelectorAll('[data-rr-jump]').forEach(btn=>indexObserver.observe(btn));
  snapshotJobs.set(room,getPageSnapshot);
  revealJobs.set(room,()=>{
   const box=scroller.getBoundingClientRect();
   const visible=[...stage.querySelectorAll('.rr-page')].filter(el=>{const r=el.getBoundingClientRect();return r.bottom>box.top&&r.top<box.bottom});
   return Promise.all(visible.map(draw));
  });
 }
 return {mount,exitSpread:()=>leaveSpread?.()||false};
})();
