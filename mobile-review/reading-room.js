window.ReadingRoom=(()=>{
 const modes=new Map(),revealJobs=new WeakMap(),snapshotJobs=new WeakMap(),opened=new Set();
 let dispose=null,leaveSpread=null,travel=null,forwarding=false,cancelTurn=null;
 function roundRectPath(ctx,x,y,w,h,r){
  const rr=Math.min(r,w/2,h/2);
  ctx.beginPath();
  ctx.moveTo(x+rr,y);ctx.arcTo(x+w,y,x+w,y+h,rr);ctx.arcTo(x+w,y+h,x,y+h,rr);
  ctx.arcTo(x,y+h,x,y,rr);ctx.arcTo(x,y,x+w,y,rr);ctx.closePath();
 }
 /* Keep interactive video badges on the turning sheet; controls remain live DOM. */
 function composeLeafSnapshot(sourceCanvas,cssWidth){
  if(!sourceCanvas||!sourceCanvas.width||!sourceCanvas.height)return sourceCanvas;
  const W=sourceCanvas.width,H=sourceCanvas.height;
  const out=document.createElement('canvas');out.width=W;out.height=H;
  const ctx=out.getContext('2d');
  ctx.drawImage(sourceCanvas,0,0,W,H);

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
  let mode=modes.get(book.id)||'page',current=opened.has(book.id)||saved<0?index:saved,io,indexObserver,monitoring=false,frame,marker,turner=null,paintVersion=0,directory=false,showingCover=false,coverJob=null,coverTurn=null,coverEpoch=0,warmTimer=0,zen=true,lightsOff=false,ambientAudio=null,capsuleAudio=null,capsuleActiveIdx=-1,suppressClickUntil=0;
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
   }catch{stopCapsule();toast('这段录音暂时无法播放',undefined,'warning')}
  }
  const stop=()=>{window.JournalPlayer?.stop?.();room.querySelectorAll('audio').forEach(el=>{if(el!==ambientAudio&&el!==capsuleAudio)el.pause()})};
  function stopAmbient(){if(!ambientAudio)return;try{ambientAudio.pause();ambientAudio.removeAttribute('src');ambientAudio.load();}catch{}ambientAudio.remove();ambientAudio=null;syncAmbient();}
  function syncAmbient(){
   const on=Boolean(ambientAudio&&!ambientAudio.paused);
   const bar=room.querySelector('[data-rr-ambient-bar]');
   if(bar)bar.hidden=!on;
   const btn=room.querySelector('[data-rr-ambient]');
   if(btn)btn.textContent=on?'连续播放录音：播放中':'连续播放录音：关闭';
  }
  async function toggleAmbient(){
   if(!ambientTrack){toast('这本手账里还没有收录声音片刻',undefined,'info');return}
   if(ambientAudio&&!ambientAudio.paused){stopAmbient();window.RoamindTactile?.tapeRelease?.();toast('已暂停连续播放录音',undefined,'neutral');return}
   window.RoamindTactile?.tapePress?.();
   try{
    const file=ambientTrack.file||ambientTrack.attachments?.find(a=>a.kind==='audio'&&a.file)?.file;
    const src=file?await fileURL(file):(mediaArt[ambientTrack.clip||ambientTrack.soundClip]||'');
    if(!src)throw Error('missing');
    if(!ambientAudio){ambientAudio=document.createElement('audio');ambientAudio.loop=true;ambientAudio.volume=0.72;ambientAudio.dataset.rrAmbientAudio='true';room.append(ambientAudio);}
    ambientAudio.src=src;
    await ambientAudio.play();
    syncAmbient();
    toast('已开启连续播放录音 · 翻页时继续播放',undefined,'success');
   }catch{stopAmbient();toast('这段录音暂时无法播放',undefined,'warning')}
  }
  function notifyBoundary(direction){
   if(direction<0){
    if(!showingCover)showCover();
   }else{
    toast('已经是最后一页了',{label:'＋ 添一页',run:()=>room.querySelector('[data-jr="add"]')?.click()},'info');
   }
  }
  const selectable=hasRoute!==undefined?Boolean(hasRoute):holder.querySelector('[data-jr=route]')!==null;
  const hasUndo=undoOpt!==undefined?Boolean(undoOpt):holder.querySelector('[data-jr=undo]')!==null;
  const room=document.createElement('section');room.className='rr-room';room.dataset.rrBook=book.id;room.dataset.zen='true';room.dataset.lightsOff='false';room.dataset.hasAudio=String(audioEntries.length>0);room.setAttribute('aria-label','手账阅读与编辑');
  const coverArt=mediaArt['field-'+book.template]||mediaArt['field-lake'];
  if(coverArt)room.style.setProperty('--rr-cover','url("'+coverArt+'")');
  if(mediaArt['field-plain'])room.style.setProperty('--rr-paper','url("'+mediaArt['field-plain']+'")');
  const soundOn=window.RoamindTactile?RoamindTactile.isEnabled():true;
  const statsStrip='<div class="rr-journey-stats" aria-label="手账统计"><div><b>'+n+'</b><span>书页</span></div><div><b>'+uniquePlaces.size+'</b><span>地点</span></div><div><b>'+audioEntries.length+'</b><span>录音</span></div><div><b data-rr-pin-count>'+pinnedIds.size+'</b><span>红绸书签</span></div></div>';
  const soundWall=audioEntries.length?'<div class="rr-sound-wall" aria-label="本册录音"><span class="rr-palette-label">书页录音</span><div class="rr-sound-chips">'+audioEntries.map(({i,page,track})=>'<button type="button" class="rr-sound-chip" data-rr-capsule="'+i+'" aria-pressed="false"><i aria-hidden="true"></i><span>第 '+label(i)+' 页 · '+clean(track.title||page.title||'书页录音')+'</span></button>').join('')+'</div></div>':'';
  room.innerHTML='<header class="rr-head"><button type="button" data-jr="shelf" class="rr-back" aria-label="返回手账书架"><i aria-hidden="true"></i><span>书架</span></button><div class="rr-title"><strong title="'+clean(book.title)+'">'+clean(book.title)+'</strong>'+(book.place?'<small>'+clean(book.place)+'</small>':'')+'</div>'+
   '<button class="rr-zen-pill" type="button" data-rr-zen aria-pressed="true" aria-label="切换沉浸阅读">沉浸</button><button class="rr-share-book" type="button" data-jr="share-book">分享</button><button class="rr-more" type="button" data-rr-menu aria-label="手账选项" aria-expanded="false"><i aria-hidden="true"></i></button>'+
   '<div class="rr-menu" hidden><section class="rr-menu-group"><h3>阅读</h3><button type="button" data-rr-cover>回到封面</button><button type="button" data-rr-spread-toggle>双页摊读</button><button type="button" data-rr-lights aria-pressed="false">关灯阅读</button><button type="button" data-rr-zen aria-pressed="true">专注阅读</button>'+(ambientTrack?'<button type="button" data-rr-ambient>连续播放录音：关闭</button>':'')+'<button type="button" data-rr-sound>翻页音效：'+(soundOn?'开':'关')+'</button></section><section class="rr-menu-group"><h3>分享与保存</h3><button type="button" data-rr-share-image>分享本页</button><button type="button" data-jr="summary">导出与打印</button><button type="button" data-rr-storage>本机备份</button></section><details class="rr-menu-manage"><summary>编辑与管理</summary><div class="rr-menu-group"><button type="button" data-rr-design>整册排版</button><button type="button" data-rr-itinerary>行程安排</button><button type="button" data-jr="cover">编辑封面</button>'+(selectable?'<button type="button" data-jr="route">路线手记</button>':'')+'<button data-rr-review>给这屏意见</button><button type="button" class="rr-menu-danger" data-jr="delete-book">删除手账</button></div></details></div></header>'+
   '<nav class="rr-reading-modes" aria-label="阅读方式"><button type="button" data-rr-mode="page">翻页手账</button><button type="button" data-rr-mode="flat">长卷浏览</button><button type="button" data-rr-directory>全册总览</button></nav><div class="rr-viewport" tabindex="0" aria-label="当前书页，轻点左右翻页，轻点中间切换沉浸阅读"><div class="rr-ambient-bar" data-rr-ambient-bar hidden><span>♪ 正在播放： '+clean(ambientTrack?.title||'书页录音')+'</span><button type="button" data-rr-ambient>暂停</button></div><div class="rr-sheet-slot"><div class="rr-pages"><button type="button" class="rr-ribbon-pin" data-rr-pin aria-pressed="false" aria-label="夹上红绸书签" title="夹上红绸书签"><span>'+RoamindUI.sign('bookmark',15)+'</span></button><div class="rr-leaf-host"></div></div></div><div class="rr-audio-bank"></div><nav class="rr-index" aria-label="本册书页" hidden><h3><span>全册总览 · '+n+' 页</span><button type="button" data-rr-directory-close>返回阅读</button></h3>'+statsStrip+soundWall+'<div class="rr-palette-strip" data-rr-palette hidden aria-label="手账配色"></div><div class="rr-index-grid">'+book.pages.map((p,i)=>'<button type="button" data-rr-jump="'+i+'" data-rr-page-id="'+clean(p.id)+'"><span class="rr-index-thumb"><canvas aria-hidden="true"></canvas><em>'+label(i)+'</em><i class="rr-index-pin" aria-label="已夹红绸书签"'+(pinnedIds.has(p.id)?'':' hidden')+'></i></span><span class="rr-index-meta"><b>'+clean(p.title||'空白书页')+'</b>'+(p.place||p.date?'<small>'+clean([p.place,p.date].filter(Boolean).join(' · '))+'</small>':'<small>手账内页</small>')+'</span></button>').join('')+'</div></nav>'+
   (hasUndo?'<button class="rr-undo" data-jr="undo">撤销加页</button>':'')+'<button type="button" class="rr-zen-hud" data-rr-zen-exit aria-label="轻点呼出阅读菜单"><small data-rr-zen-page>01 / '+String(n).padStart(2,'0')+'</small><span>菜单</span></button><div class="rr-progress rr-zen-progress" aria-hidden="true"><i data-rr-progress></i></div>'+(firstVisit&&mode==='page'?'<div class="rr-edge-hint" aria-hidden="true"><span>‹ 上页</span><span>轻点呼出菜单</span><span>下页 ›</span></div>':'')+'</div>'+
   '<footer class="rr-foot"><div class="rr-progress" aria-hidden="true"><i data-rr-progress></i></div><button class="rr-add" type="button" data-jr="add"><i aria-hidden="true">＋</i>添页</button><button class="rr-foot-edit" type="button" data-rr-edit-current>编辑本页</button><button class="rr-spread-shortcut" type="button" data-rr-spread-shortcut aria-pressed="false">'+RoamindUI.icon('book',16)+'<span>双页</span></button><div class="rr-pagekeys"><button aria-label="上一页" data-rr-step="-1"><i aria-hidden="true"></i></button><output aria-label="页码" aria-live="polite"></output><button aria-label="下一页" data-rr-step="1"><i aria-hidden="true"></i></button></div></footer>';
  holder.replaceChildren(room);holder.scrollLeft=0;
  const head=room.querySelector('.rr-head'),scroller=room.querySelector('.rr-viewport'),stage=room.querySelector('.rr-pages'),leafHost=room.querySelector('.rr-leaf-host'),menu=room.querySelector('.rr-menu'),menuButton=room.querySelector('[data-rr-menu]');
  if(window.XYBook?.palette){
   XYBook.palette(book).then(colors=>{
    const strip=room.querySelector('[data-rr-palette]');
    if(!strip||!colors?.length||events.signal.aborted)return;
    strip.innerHTML='<span class="rr-palette-label">手账配色</span><div class="rr-palette-swatches">'+colors.map(hex=>'<span class="rr-swatch"><i style="background:'+clean(hex)+'"></i><small>'+clean(hex)+'</small></span>').join('')+'</div>';
    strip.hidden=false;
   }).catch(()=>{});
  }
  function mark(i){const next=real(i);if(next!==current)stop();current=next;setIndex(current);
   try{const id=book.pages[current].id;if(id!==bookmark){localStorage.setItem(bookmarkKey,id);bookmark=id}}catch{}
   const pair=Math.floor(current/2)*2;
   const end=mode==='spread'?Math.min(pair+1,n-1):current;
   const start=mode==='spread'?pair:current;
   const pageLabelText=label(start)+(start===end?'':'–'+label(end))+' / '+String(n).padStart(2,'0');
   room.querySelector('output').textContent=pageLabelText;
   const zenPage=room.querySelector('[data-rr-zen-page]');
   if(zenPage)zenPage.textContent=pageLabelText;
   const pct=n<=1?100:Math.round(((end+1)/n)*100);
   room.querySelectorAll('[data-rr-progress]').forEach(bar=>{bar.style.width=pct+'%'});
   room.querySelector('[data-rr-step="-1"]').setAttribute('aria-disabled','false');
   room.querySelector('[data-rr-step="-1"]').setAttribute('aria-label',start===0?'回到封面':'上一页');
   room.querySelector('[data-rr-step="1"]').setAttribute('aria-disabled',String(end===n-1));
   room.querySelectorAll('[data-rr-jump]').forEach(b=>b.setAttribute('aria-current',String(+b.dataset.rrJump===current)));
   const spBtn=room.querySelector('[data-rr-spread-toggle]');
   if(spBtn)spBtn.textContent=mode==='spread'?'回到单页':'双页摊读';
   const shortcut=room.querySelector('[data-rr-spread-shortcut]');
   shortcut.setAttribute('aria-pressed',String(mode==='spread'));
   shortcut.querySelector('span').textContent=mode==='spread'?'单页':'双页';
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
   const meta=[p.place,p.date].filter(Boolean).join(' · ')||(p.title?p.title:'第 '+label(i)+' 页');
   const hasTranscript=Boolean(p.title||words.length);
   const credit=window.XYBook?.leafCredit?.(p)||'';
   const creditHtml=credit?'<a class="rr-credit-link" href="旅行影像来源.html#'+clean(credit)+'" target="_blank" rel="noopener">署名</a>':'';
   return {meta,words,hasTranscript,actionsHtml:creditHtml+(hasTranscript?'<button type="button" class="rr-transcript-toggle" data-rr-transcript aria-expanded="false" aria-label="展开第 '+(i+1)+' 页全文与旁注"><span>全文</span></button>':'')+'<button type="button" class="rr-card3d-btn" data-rr-card3d="'+i+'" aria-label="把第 '+(i+1)+' 页做成旅行明信片"><span>明信片</span></button><button type="button" class="rr-pencil" data-rr-edit="'+i+'" aria-label="编辑第 '+(i+1)+' 页"><span><i aria-hidden="true"></i>编辑</span></button>'};
  }
  function markup(i){
   const {meta,actionsHtml}=leafFootMarkup(i);
   return '<article class="rr-leaf" data-material="paper" data-rr-leaf="'+i+'"><div class="rr-page" data-rr-page="'+i+'"><canvas class="jr-leaf" role="img" aria-label="'+clean(book.pages[i].title||'空白书页')+'"></canvas>'+audioSlot(i)+'</div>'+
    '<footer class="rr-leaf-foot"><small>'+clean(meta)+'</small><div class="rr-leaf-actions">'+actionsHtml+'</div></footer></article>';
  }
  function audioSlot(i){return XYBook.leafAudio(book.pages[i])?'<div class="rr-audio-slot" data-rr-audio-for="'+i+'"></div>':''}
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
   const snap=composeLeafSnapshot(base,cssW);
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
   if(el.hasAttribute('data-rr-cover'))return drawCover(el);
   const i=Number(el.dataset.rrPage),canvas=el.querySelector('canvas');
   function mountMedia(){XYBook.mountPlayer(el,canvas,book,i,room.querySelector('[data-rr-audio-for="'+i+'"]'))}
   const cached=readyCanvases.get(i);
   if(cached&&cached.width){
    if(canvas.width!==cached.width||canvas.height!==cached.height){canvas.width=cached.width;canvas.height=cached.height;}
    const ctx=canvas.getContext('2d');ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(cached,0,0);canvas.dataset.ready='true';
    if(window.JournalPlayer?.sourceFor)JournalPlayer.remember(canvas,JournalPlayer.sourceFor(cached));
    if(el.isConnected&&!events.signal.aborted)mountMedia();
    const done=Promise.resolve(canvas);renderJobs.set(el,done);return done;
   }
   const job=pageImage(i).then(source=>{
    if(events.signal.aborted||!el.isConnected||Number(el.dataset.rrPage)!==i)return canvas;
    if(canvas.width!==source.width||canvas.height!==source.height){canvas.width=source.width;canvas.height=source.height;}
    const ctx=canvas.getContext('2d');ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(source,0,0);canvas.dataset.ready='true';
    if(window.JournalPlayer?.sourceFor)JournalPlayer.remember(canvas,JournalPlayer.sourceFor(source));
    if(el.isConnected&&!events.signal.aborted)mountMedia();
    return canvas;
   });renderJobs.set(el,job);return job;
  }
  function focusLeaf(i,behavior='instant'){
   const leaf=leafHost.querySelector('[data-rr-leaf="'+i+'"]');if(!leaf)return;
   scroller.scrollTo({top:i===0?0:Math.max(0,scroller.scrollTop+leaf.getBoundingClientRect().top-scroller.getBoundingClientRect().top-4),behavior});
  }
  function cancelCover(){coverEpoch++;const opening=coverTurn;coverTurn=null;opening?.cancel()}
  function drawCover(el){
   if(!coverJob){const canvas=document.createElement('canvas');coverJob=XYBook.drawCover(canvas,book,1000).then(()=>canvas)}
   return coverJob.then(source=>{
    const canvas=el.querySelector('canvas');if(!canvas||!el.isConnected||events.signal.aborted)return canvas;
    canvas.width=source.width;canvas.height=source.height;canvas.getContext('2d').drawImage(source,0,0);canvas.dataset.ready='true';return canvas;
   });
  }
  function showCover(){
   if(mode==='spread')window.AndroidClient?.readerSpread?.(false);
   mode='page';directory=false;showingCover=true;closeMenu();paintPages();
  }
  function openCover(){showingCover=false;mark(0);paintPages()}
  function setZen(next,announce=false){
   zen=Boolean(next);room.dataset.zen=String(zen);
   const hud=room.querySelector('[data-rr-zen-exit]');if(hud)hud.hidden=!zen;
   room.querySelectorAll('[data-rr-zen]').forEach(btn=>btn.setAttribute('aria-pressed',String(zen)));
   if(zen){directory=false;room.dataset.directory='false';stage.hidden=false;room.querySelector('.rr-index').hidden=true;closeMenu();if(announce)toast('轻点书页或空白处呼出菜单',undefined,'info')}
  }
  function paintPages(scrollToCurrent=true,{committing=false}={}){
   stop();if(!committing)turner?.cancel();cancelCover();io?.disconnect();monitoring=false;cancelAnimationFrame(marker);const version=++paintVersion;
   room.dataset.mode=mode;room.dataset.directory=String(directory);room.dataset.cover=String(showingCover);stage.hidden=directory;
   room.querySelector('[data-rr-pin]').hidden=showingCover;
   room.querySelector('[data-rr-share-image]').hidden=showingCover;
   room.querySelector('[data-rr-edit-current]').textContent=showingCover?'编辑封面':'编辑本页';
   room.querySelectorAll('[data-rr-mode]').forEach(b=>b.setAttribute('aria-pressed',String(!directory&&(b.dataset.rrMode===mode||b.closest('.rr-reading-modes')&&b.dataset.rrMode==='page'&&mode==='spread'))));
   room.querySelectorAll('.rr-reading-modes [data-rr-directory]').forEach(b=>b.setAttribute('aria-pressed',String(directory)));
   if(showingCover){
    room.querySelector('.rr-audio-bank').replaceChildren();
    room.querySelector('.rr-index').hidden=!directory;
    leafHost.innerHTML='<article class="rr-leaf rr-cover-leaf" data-material="cover"><div class="rr-page" data-rr-cover><canvas class="jr-leaf" role="img" aria-label="'+clean(book.title)+'的封面"></canvas></div></article>';
    room.querySelector('output').textContent='封面';room.querySelector('[data-rr-zen-page]').textContent='封面 / '+String(n).padStart(2,'0')+' 页';
    room.querySelectorAll('[data-rr-progress]').forEach(bar=>bar.style.width='0%');
    room.querySelector('[data-rr-step="-1"]').setAttribute('aria-disabled','true');room.querySelector('[data-rr-step="-1"]').setAttribute('aria-label','已在封面');
    room.querySelector('[data-rr-step="1"]').setAttribute('aria-disabled','false');
    stage.setAttribute('aria-busy','true');drawCover(leafHost.querySelector('[data-rr-cover]')).finally(()=>{if(version===paintVersion)stage.removeAttribute('aria-busy')});
    scroller.scrollTop=0;return;
   }
   const pair=Math.floor(current/2)*2;
   const indices=mode==='flat'?Array.from({length:n},(_,i)=>i):mode==='page'?[current]:[pair,pair+1].filter(i=>i<n);
   const extraSlot=i=>'<div class="rr-page-extra" data-rr-extras-for="'+i+'"></div>';
   room.querySelector('.rr-audio-bank').innerHTML=mode==='flat'?'':indices.map(extraSlot).join('');
   // Reuse the existing single-page DOM node & canvas on page-turn commit so the GPU layer NEVER tears down or blinks.
   const existingLeaf=committing&&mode==='page'?leafHost.querySelector(':scope > .rr-leaf'):null;
   const existingPage=existingLeaf?.querySelector('.rr-page');
   const existingCanvas=existingPage?.querySelector('canvas.jr-leaf');
   if(existingLeaf&&existingPage&&existingCanvas&&indices.length===1){
    const idx=indices[0],p=book.pages[idx],{meta,actionsHtml}=leafFootMarkup(idx);
    existingLeaf.dataset.rrLeaf=String(idx);
    existingPage.dataset.rrPage=String(idx);
    existingCanvas.setAttribute('aria-label',p.title||'空白书页');
    renderJobs.delete(existingPage);
    existingPage.querySelector(':scope > .jr-motion')?.remove();
    existingPage.querySelector(':scope > .rr-audio-slot')?.remove();
    existingPage.insertAdjacentHTML('beforeend',audioSlot(idx));
    const foot=existingLeaf.querySelector('.rr-leaf-foot');
    if(foot){
     const sm=foot.querySelector('small');if(sm)sm.textContent=meta;
     const acts=foot.querySelector('.rr-leaf-actions');
     if(acts)acts.innerHTML=actionsHtml;
    }
    draw(existingPage);
   }else{
    leafHost.innerHTML=indices.map(i=>markup(i)+(mode==='flat'?extraSlot(i):'')).join('')+(mode==='spread'&&indices.length===1?'<div class="rr-endleaf" aria-label="封底内侧"></div>':'');
    io=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){draw(e.target);io.unobserve(e.target)}},{root:scroller,rootMargin:'130% 0px'});
    leafHost.querySelectorAll('.rr-page').forEach(p=>{io.observe(p);if(mode==='spread'||Number(p.dataset.rrPage)===current)draw(p)});
   }
   mark(current);room.querySelector('.rr-index').hidden=!directory;
   stage.setAttribute('aria-busy','true');Promise.all([...leafHost.querySelectorAll('.rr-page')].filter(el=>mode!=='flat'||+el.dataset.rrPage===current).map(draw)).finally(()=>{if(version===paintVersion&&!events.signal.aborted){stage.removeAttribute('aria-busy');warmNeighbors(version)}});
   if(mode!=='flat')scroller.scrollTop=0;else if(scrollToCurrent)focusLeaf(current);
   marker=requestAnimationFrame(()=>{if(mode==='flat'&&scrollToCurrent)focusLeaf(current);monitoring=true});
  }
  function flip(step){
   if(showingCover){if(step>0)openCover();return}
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
   surface:stage,getIndex:()=>current,getCount:()=>n,getMaterial:()=>'paper',getPaperWeight:paperWeightFor,enabled:()=>mode!=='flat'&&!directory&&!showingCover&&!coverTurn&&!travel,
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
   mode=next;directory=false;showingCover=false;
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
  let pointerStart=null;
  on(scroller,'pointerdown',e=>{if(e.target.closest('button,input,audio,video,.rec-wrap,.jr-motion'))return;pointerStart={x:e.clientX,y:e.clientY,id:e.pointerId}},{passive:true});
  on(scroller,'pointercancel',()=>{pointerStart=null},{passive:true});
  on(scroller,'pointerup',e=>{
   const start=pointerStart;pointerStart=null;if(!start||start.id!==e.pointerId)return;
   const dx=e.clientX-start.x,dy=e.clientY-start.y;if(Math.hypot(dx,dy)>14)suppressClickUntil=performance.now()+500;
   if(showingCover&&dx<-40&&Math.abs(dy)<45)openCover();
  },{passive:true});
  on(room,'click',e=>{
   if(performance.now()<suppressClickUntil&&!e.target.closest('button,input,a,summary'))return;
   cancelCover();if(e.target.closest('.jr-motion,.jr-folio-media,.rec-wrap,.rec-device,audio,video,input,.rr-credit-link'))return;
   const b=e.target.closest('button');
   if(b===menuButton){menu.hidden=!menu.hidden;menuButton.setAttribute('aria-expanded',String(!menu.hidden));return}
   if(e.target.closest('.rr-menu summary'))return;
   if(!b&&!menu.hidden){closeMenu();return}if(b)closeMenu();
   if(b?.hasAttribute('data-rr-mode')){const m=b.dataset.rrMode;if(m!==mode||directory||showingCover)setMode(m);return}
   if(b?.matches('[data-rr-spread-toggle],[data-rr-spread-shortcut]')){setMode(mode==='spread'?'page':'spread');return}
   if(b?.hasAttribute('data-rr-directory')){if(mode==='spread')setMode('page');showingCover=false;room.dataset.cover='false';setZen(false);stop();turner?.cancel();directory=true;room.dataset.directory='true';stage.hidden=true;room.querySelector('.rr-index').hidden=false;room.querySelectorAll('[data-rr-mode]').forEach(x=>x.setAttribute('aria-pressed','false'));room.querySelectorAll('.rr-reading-modes [data-rr-directory]').forEach(x=>x.setAttribute('aria-pressed','true'));scroller.scrollTop=0;return}
   if(b?.hasAttribute('data-rr-directory-close')){directory=false;paintPages();return}
   if(b?.hasAttribute('data-rr-step')){flip(+b.dataset.rrStep);return}
   if(b?.hasAttribute('data-rr-jump')){showingCover=false;mark(+b.dataset.rrJump);directory=false;paintPages();return}
   if(b?.hasAttribute('data-rr-cover')){showCover();return}
   if(b?.hasAttribute('data-rr-lights')){lightsOff=!lightsOff;room.dataset.lightsOff=String(lightsOff);b.setAttribute('aria-pressed',String(lightsOff));b.textContent=lightsOff?'开灯阅读':'关灯阅读';if(lightsOff)setZen(true);return}
   if(b?.hasAttribute('data-rr-zen')){setZen(!zen,false);return}
   if(b?.hasAttribute('data-rr-zen-exit')){setZen(false);return}
   if(b?.hasAttribute('data-rr-edit-current')&&!turner?.busy&&!coverTurn){stop();if(showingCover)room.querySelector('[data-jr="cover"]').click();else XYBook.editAt(book.id,current,undefined,'layout');return}
   if(b?.hasAttribute('data-rr-pin')){
    const pid=book.pages[current]?.id;if(!pid)return;
    if(pinnedIds.has(pid)){pinnedIds.delete(pid);toast('已取下本页红绸书签',undefined,'neutral');}
    else{pinnedIds.add(pid);toast('书签已添加，可在全册总览中查看',undefined,'success');}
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
   if(b?.hasAttribute('data-rr-sound')){if(window.RoamindTactile){const on=RoamindTactile.toggle();b.textContent='翻页音效：'+(on?'开':'关');if(on)RoamindTactile.stamp();toast(on?'纸张和录音机音效已开启':'纸张和录音机音效已关闭',undefined,'neutral');}return}
   if(b?.hasAttribute('data-rr-transcript')){
    const i=Number(b.closest('.rr-leaf').dataset.rrLeaf),slot=room.querySelector('[data-rr-extras-for="'+i+'"]'),old=slot.querySelector('[data-rr-transcript-body]');
    if(old)old.remove();
    else{
     const body=document.createElement('section'),p=book.pages[i];body.className='rr-transcript-body';body.dataset.rrTranscriptBody='';
     body.innerHTML=(p.title?'<h2>'+clean(p.title)+'</h2>':'')+leafFootMarkup(i).words.map(text=>'<p>'+clean(text)+'</p>').join('');
     slot.prepend(body);body.scrollIntoView({block:'nearest'});
    }
    b.setAttribute('aria-expanded',String(!old));b.querySelector('span').textContent=old?'全文':'收起';return
   }
   if(b?.hasAttribute('data-rr-review')){inspectScreen();return}
   if(b?.hasAttribute('data-rr-design')){JourneyBooks.designJournal(book.id,()=>enterBook(book.id));return}
   if(b?.hasAttribute('data-rr-itinerary')){enterPlan(book.id);return}
   if(b?.hasAttribute('data-rr-storage')){JournalStorage.settings();return}
   if(b?.dataset.rrEdit!==undefined&&!turner?.busy&&!coverTurn){
    mark(+b.dataset.rrEdit);stop();XYBook.editAt(book.id,+b.dataset.rrEdit,undefined,'layout');return;
   }
   const tappedPage=!b?e.target.closest('.rr-page'):null;
   if(tappedPage&&!turner?.busy&&!coverTurn&&!directory){
    const rect=tappedPage.getBoundingClientRect();
    const rx=(e.clientX-rect.left)/Math.max(1,rect.width);
    if(mode!=='flat'&&rx<0.22){flip(-1);return}
    if(mode!=='flat'&&rx>0.78){flip(1);return}
    setZen(!zen,false);window.RoamindTactile?.dialTick?.();
    return;
   }
   if(!b&&!directory&&!turner?.busy&&!coverTurn&&!e.target.closest('a,input,select,textarea,summary,.rr-menu,.rr-leaf-actions')){setZen(!zen);window.RoamindTactile?.dialTick?.()}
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
