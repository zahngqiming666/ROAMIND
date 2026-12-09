/* Recipient-only route. The reader never mounts the sender's private book in local storage. */
window.FolioReceiver=(()=>{
 const idPattern=/^[A-Za-z0-9_-]{6,128}$/;
 const insideURL=value=>{try{const url=new URL(value,location.href);return url.origin===location.origin&&url.pathname.startsWith('/api/shares/')?url.href:''}catch{return ''}};
 const source=(value,kind)=>typeof value==='string'?(value.startsWith('data:'+kind+'/')?value:insideURL(value)):'';
 const arrow=(forward=false)=>'<i aria-hidden="true" class="wxf-arrow'+(forward?' is-forward':'')+'"></i>';
 const sampleCredits=new Set(['demo-erhai','demo-xizhou','demo-sound','demo-yunnan-birds']);
 const audioCredits={'demo-sound':'湖岸风声 · 原创合成','demo-yunnan-birds':'云南村边 · 鸟鸣实录'};
 const mark=()=>'<span class="wxf-mark"><img alt="游心 ROAMIND" src="'+clean(mediaArt.brand)+'"></span>';
 let root,cleanup=()=>{};
 function surface(){
  if(!root){root=document.createElement('main');root.id='wxfReader';document.body.append(root)}
  document.documentElement.dataset.wxFolio='open';const app=document.getElementById('liteApp');if(app)app.inert=true;
  cleanup();cleanup=()=>{};root.replaceChildren();root.scrollTop=0;return root;
 }
 function readerBack(options){return typeof options?.onClose==='function'?'<button type="button" class="wxf-return" data-wxf-close aria-label="返回">'+arrow()+'</button>':''}
 function copyKey(id){return 'shared:'+id}
 function copied(id){
  const key=copyKey(id),found=JourneyBooks.list().find(b=>b.sourcePlan===key);
  if(found)return found.id;
  try{
   const previous=localStorage.getItem('roamind.received-link.'+id);
   if(previous&&JSON.parse(localStorage.getItem('roamind.journal-studio.v1.'+previous)||'null')?.sourcePlan===key)return previous;
  }catch{}
  return null;
 }
 function hasArrangement(schedule){return schedule.entries.length>0||schedule.days.some(day=>day.title)}
 function storeCopy(id,plan){
  const apply=()=>{
   const previous=copied(id);if(previous)return previous;
   const itinerary=ItineraryModel.read(plan);
   if(!hasArrangement(itinerary))throw Error('这份分享还没有可复制的安排。');
   const services=plan.services.map(({id,title,provider,place,duration,includes})=>({id,title,provider,place,duration,includes}));
   const book=JourneyBooks.create({kind:'plan',title:plan.title,startDate:'',destinations:plan.destinations,routes:plan.routes,services,itinerary,sourcePlan:copyKey(id)});
   if(!book)throw Error('本机没能保存行程安排。请检查存储空间后重试。');
   try{localStorage.setItem('roamind.received-link.'+id,book.id)}catch{}
   return book.id;
  };
  return navigator.locks?.request?navigator.locks.request('roamind.copy.'+id,apply):Promise.resolve().then(apply);
 }
 function openItinerary(id){const url=new URL('/',location.href);url.searchParams.set('plan',id);url.hash='itinerary';location.assign(url.href)}
 function chat(id,edition){
  const host=surface(),plan=edition.plan,items=ItineraryModel.read(plan),arrangement=!edition.pages.length&&hasArrangement(items);
  const summary=arrangement?'行程安排 · '+items.entries.length+' 项':'旅行手账 · '+edition.pages.length+' 页';
  const media=arrangement?'<span class="wxc-plan-stamp" aria-hidden="true">行程</span>':'<img alt="" src="'+clean(source(edition.cover,'image'))+'">';
  host.innerHTML='<section class="wxc-shell"><header><span aria-hidden="true">‹</span><h1>微信聊天</h1><span aria-hidden="true">···</span></header>'+
   '<p class="wxc-notice">聊天卡片 · 审稿模拟</p><div class="wxc-message"><div class="wxc-avatar" aria-hidden="true">旅</div><div><small>旅行搭子</small>'+
   '<a class="wxc-card" data-wx-open-card href="/s/'+encodeURIComponent(id)+'"><strong>'+clean(plan.title)+'</strong><span class="wxc-body"><em>'+clean(plan.destinations.join(' → '))+'<br>'+summary+'</em>'+media+'</span>'+
   '<span class="wxc-channel">'+mark()+'<span>游心 · '+(arrangement?'行程安排':'旅行手账')+'</span></span></a></div></div></section>';
 }
 function mediaMarkup(page,audio=''){
  let motion='';
  if(page.motion){
   const m=page.motion,r=m.frame||{},kind=m.kind==='live'?'live':'video',valid=[r.cx,r.cy,r.width,r.height,r.angle].every(Number.isFinite);
   if(valid&&r.width>0&&r.height>0){
    const rect='left:'+r.cx/384*100+'%;top:'+r.cy/480*100+'%;width:'+r.width/384*100+'%;height:'+r.height/480*100+'%;transform:translate(-50%,-50%) rotate('+r.angle+'deg)';
    motion='<div class="wxf-slot" style="'+rect+'"><video data-wxf-motion="'+kind+'" preload="none" playsinline webkit-playsinline '+(kind==='live'?'muted ':'')+'data-src="'+clean(source(m.src,'video'))+'" style="object-fit:'+(r.fit==='contain'?'contain':'cover')+'" hidden></video></div>'+
     '<img class="wxf-overlay" alt="" src="'+clean(source(m.overlay,'image'))+'" hidden>'+
     '<button class="wxf-play" style="'+rect+'" data-wxf-play="'+kind+'" aria-label="播放本页'+(kind==='live'?'动态照片':'视频')+'"><span>▶ '+(kind==='live'?'LIVE':'播放')+'</span></button>';
   }
  }
  return '<figure class="wxf-leaf" data-material="paper"><img class="wxf-paper" alt="'+clean(page.title||'旅行手账书页')+'" loading="lazy" src="'+clean(source(page.image,'image'))+'">'+motion+audio+'</figure>';
 }
 function reader(id,edition,initial=0,tab='book',options={}){
  const host=surface(),{plan,pages}=edition,total=pages.length;
  host.dataset.readOnly=String(!!options.readOnly);host.dataset.zen='false';
  const prev=options.readOnly?null:copied(id),schedule=ItineraryModel.read(plan),available=hasArrangement(schedule),planOnly=!total&&available;
  const bookmark='roamind.folio-position.'+id;
  let lastRead=0;
  try{const page=Number(localStorage.getItem(bookmark));if(Number.isInteger(page)&&page>0&&page<=total)lastRead=page}catch{}
  const openLabel=()=>lastRead?'继续读第 '+lastRead+' 页':'翻开手账';
  const cover=planOnly?'':'<img class="wxf-paper" alt="'+clean(plan.title)+'的封面" src="'+clean(source(edition.cover,'image'))+'">';
  const slides=['<article class="wxf-slide" data-wxf-index="0"><figure class="wxf-leaf is-cover" data-material="cover">'+cover+(total?'<button class="wxf-unseal" data-wxf-open><span>'+openLabel()+'</span><i aria-hidden="true">›</i></button>':'')+'</figure></article>'];
  for(const [i,p] of pages.entries()){
   const soundTitle=p.audioTitle||audioCredits[p.credit]||p.title||'本页录音';
   const audio=p.audio?'<div class="wxf-sound" data-no-page-turn="true"><div class="rec-device" data-recorder-inline="true" data-recorder-style="'+(RoamindRecorderFace.style(p.recorderStyle)||'deck')+'">'+
    RoamindRecorderFace.markup({title:soundTitle,offline:true})+'<audio aria-label="'+clean(soundTitle)+'" preload="metadata" src="'+clean(source(p.audio,'audio'))+'"></audio></div></div>':'';
   slides.push('<article class="wxf-slide" data-wxf-index="'+(i+1)+'">'+mediaMarkup(p,audio)+'</article>');
  }
  host.innerHTML='<div class="wxf-shell"><header class="wxf-head">'+readerBack(options)+mark()+'<span class="wxf-context">'+(planOnly?'朋友分享的行程安排':'朋友分享的手账')+'</span></header>'+
   '<section class="wxf-title"><p>'+clean([plan.startDate&&plan.startDate.replaceAll('-','.')+' 出发',planOnly?schedule.entries.length+' 项安排':total+' 页'].filter(Boolean).join(' · '))+'</p><h1>'+clean(plan.title)+'</h1></section>'+
   '<div class="wxf-switch" role="group" aria-label="分享内容"><button type="button" data-wxf-tab="book" '+(planOnly?'hidden':'')+'>阅读手账</button><button type="button" data-wxf-tab="plan">行程安排</button></div>'+
   '<section class="wxf-reading"><div class="wxf-reading-modes" role="group" aria-label="阅读方式"><button type="button" data-wxf-mode="book">翻页手账</button><button type="button" data-wxf-mode="pages">页面浏览</button></div><div class="wxf-track" role="group" aria-label="旅行手账书页" tabindex="0">'+slides.join('')+'</div><nav class="wxf-pager" aria-label="翻阅手账"><button data-wxf-prev aria-label="上一页">'+arrow()+'</button><p><b data-wxf-caption></b><span><output aria-live="polite"></output><a class="wxf-credit" href="/旅行影像来源.html" hidden>素材署名</a></span></p><button data-wxf-next aria-label="下一页">'+arrow(true)+'</button></nav></section>'+
   '<section class="wxf-plan jsv" aria-label="行程安排" hidden>'+JourneyShare.listMarkup(plan)+(available?'':'<p>这份分享没有行程安排。</p>')+'</section>'+
   (options.readOnly?'<footer class="wxf-foot wxf-offline-foot"><small class="wxf-feedback" role="status">可离线阅读</small></footer></div>':'<footer class="wxf-foot"><button class="wxf-primary" data-wxf-copy '+(!prev&&!available?'disabled':'')+'>'+ (prev?'查看我的行程':available?'复制行程':'暂无可复制的安排')+(prev||available?'<span aria-hidden="true">↗</span>':'')+'</button><small class="wxf-feedback" role="status">'+(prev?'行程已保存到本机。':available?'复制后，可调整日期、路线和服务。':'本次只分享了手账。')+'</small></footer></div>');
  const $=s=>host.querySelector(s),track=$('.wxf-track'),reading=$('.wxf-reading'),itinerary=$('.wxf-plan'),cap=$('[data-wxf-caption]'),counter=$('output');
  let current=-1,scheduled=0,turner=null,disposed=false,mediaEpoch=0,activeMedia=null,coverTarget=null;
  let readingMode=options.mode==='pages'?'pages':'book';
  try{if(!options.mode&&localStorage.getItem('roamind.folio-mode.'+id)==='pages')readingMode='pages'}catch{}
  const pageScroll=new Map();
  const isCurrent=el=>!disposed&&host.isConnected&&!reading.hidden&&Number(el.closest('[data-wxf-index]')?.dataset.wxfIndex)===current;
  const closeButton=$('[data-wxf-close]');if(closeButton)closeButton.onclick=()=>{cleanup();options.onClose()};
  const coverButton=$('[data-wxf-open]');
  function setZen(on){if(reading.hidden)return;host.dataset.zen=String(on);cancelOpening();requestAnimationFrame(()=>{if(!disposed)go(Math.max(0,current),true)})}
  const zen=document.createElement('button');zen.type='button';zen.textContent='关灯阅读';zen.dataset.wxfZen='';zen.onclick=()=>setZen(true);$('.wxf-reading-modes').append(zen);
  const hint=document.createElement('small');hint.className='wxf-zen-hint';hint.textContent='轻点空白处显示菜单';reading.append(hint);
  let tap=null;
  track.addEventListener('pointerdown',e=>{tap={id:e.pointerId,x:e.clientX,y:e.clientY}});
  track.addEventListener('pointerup',e=>{const start=tap;tap=null;if(!start||e.pointerId!==start.id||Math.hypot(e.clientX-start.x,e.clientY-start.y)>8||track.classList.contains('rpt-turning')||e.target.closest('button,a,audio,video,input,[data-no-page-turn]'))return;setZen(host.dataset.zen!=='true')});
  track.addEventListener('pointercancel',()=>{tap=null});
  host.onfocusin=event=>{if(event.target.closest('button,a,input'))setZen(false)};
  if(options.readOnly&&total&&window.RoamindTactile){
   const sound=document.createElement('button');sound.type='button';sound.className='wxf-paper-sound';
   const update=()=>{const on=RoamindTactile.isEnabled();sound.textContent=on?'关闭翻页音效':'开启翻页音效';sound.setAttribute('aria-pressed',String(on))};
   sound.onclick=()=>{if(RoamindTactile.toggle())RoamindTactile.preparePaper();update()};update();$('.wxf-reading-modes').append(sound);
  }
  if(options.readOnly){
   const credit=$('.wxf-credit');credit.removeAttribute('href');credit.setAttribute('role','button');credit.tabIndex=0;
   const showCredits=()=>{
    if(disposed)return;const dialog=document.createElement('dialog');dialog.className='wxf-offline-credits';
    dialog.innerHTML='<form method="dialog"><button aria-label="关闭素材署名">×</button></form><h2>影像与声音</h2><p>'+clean(options.creditsText||'素材署名：'+(pages[current-1]?.credit||'由分享者提供'))+'</p>';
    host.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
   };
   credit.onclick=showCredits;credit.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();showCredits()}};
  }
  function stop(figure){
   const v=figure?.querySelector('video');if(!v)return;
   v.pause();v.hidden=true;delete v.dataset.frame;v.removeAttribute('src');v.load();figure.querySelector('.wxf-overlay').hidden=true;
   const button=figure.querySelector('[data-wxf-play]');button.classList.remove('is-playing');button.removeAttribute('aria-busy');button.setAttribute('aria-pressed','false');button.setAttribute('aria-label',v.dataset.wxfMotion==='live'?'播放本页动态照片':'播放本页视频');button.querySelector('span').textContent='▶ '+(v.dataset.wxfMotion==='live'?'LIVE':'播放');
  }
  function quiet(except){
   mediaEpoch++;activeMedia=except||null;
   host.querySelectorAll('.wxf-leaf:has(video:not([hidden]))').forEach(f=>{if(f!==except)stop(f)});
   host.querySelectorAll('audio').forEach(a=>{if(a!==except&&!a.paused)a.pause()});
  }
  function markPage(at){
   at=Math.max(0,Math.min(total,at));if(current!==at){
    quiet();current=at;
    if(at&&at!==lastRead){lastRead=at;try{localStorage.setItem(bookmark,String(at))}catch{}}
   }
   host.dataset.currentPage=String(at);
   if(coverButton)coverButton.querySelector('span').textContent=openLabel();
   const credit=$('.wxf-credit'),creditId=pages[at-1]?.credit;
   credit.hidden=!sampleCredits.has(creditId);
   if(!credit.hidden&&!options.readOnly)credit.href='/旅行影像来源.html#'+creditId;
   cap.textContent=at?(pages[at-1].title||'手账书页'):'封面';
   counter.textContent=at?String(at).padStart(2,'0')+' / '+String(total).padStart(2,'0'):'共 '+total+' 页';
   $('[data-wxf-prev]').disabled=at===0;$('[data-wxf-next]').disabled=at===total;
   [...track.children].forEach((el,i)=>{el.inert=i!==at;el.setAttribute('aria-hidden',String(i!==at))});
  }
  function go(at,instant=false){
   const next=Math.max(0,Math.min(total,at)),slide=track.children[next];if(!slide)return;
   if(readingMode==='book'&&next!==current)slide.scrollTop=0;
   track.scrollTo({left:slide.offsetLeft-track.children[0].offsetLeft,behavior:instant||matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});if(instant)markPage(next);
  }
  function cancelOpening(){coverTarget=null;turner?.cancel()}
  function turnPage(at){
   const next=Math.max(0,Math.min(total,at));if(next===current||!total)return;
   if(readingMode==='book'&&turner&&(Math.abs(next-current)===1||current===0&&next>0)){coverTarget=current===0?next:null;return turner.turn(Math.sign(next-current));}
   cancelOpening();quiet();go(next,readingMode==='book');
  }
  function setMode(mode){
   if(!['book','pages'].includes(mode))return;
   cancelOpening();quiet();
   const selected=track.children[Math.max(0,current)];if(selected)pageScroll.set(readingMode+':'+current,selected.scrollTop);
   readingMode=mode;reading.dataset.mode=mode;
   host.querySelectorAll('[data-wxf-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.wxfMode===mode)));
   try{localStorage.setItem('roamind.folio-mode.'+id,mode)}catch{}
   go(Math.max(0,current),true);
   if(selected)selected.scrollTop=pageScroll.get(mode+':'+current)||0;
  }
  if(window.RoamindPageTurn)turner=RoamindPageTurn.attach({
   surface:track,getIndex:()=>Math.max(0,current),getCount:()=>total+1,getMaterial:index=>index===0?'cover':'paper',getPaperWeight:i=>pages[i-1]?.paperWeight||'classic',
   getBounds:(index=Math.max(0,current))=>{
    const slide=track.children[index],leaf=slide?.querySelector('.wxf-paper');if(!leaf)return null;
    const rect=leaf.getBoundingClientRect(),shift=slide.offsetLeft-track.children[0].offsetLeft-track.scrollLeft;
    // Project the target onto the current track position before starting the turn.
    return {left:rect.left-shift,top:rect.top+(index===current?0:slide.scrollTop),width:rect.width,height:rect.height};
   },
   getSource:async(index,{signal}={})=>{const img=track.children[index]?.querySelector('.wxf-paper');if(!img)throw Error('这页暂时无法读取');await img.decode();if(signal?.aborted)throw new DOMException('已取消翻页','AbortError');return img},
   getTurn:(from,direction)=>from===0&&direction>0&&coverTarget!==null?{to:coverTarget,front:0,back:coverTarget,under:coverTarget}:null,
   enabled:()=>readingMode==='book'&&!reading.hidden&&!disposed,
   beforeTurn:()=>quiet(),onCommit:index=>go(index,true),onState:({state})=>{if(state==='idle'||state==='error')coverTarget=null;}
  });
  host.querySelectorAll('[data-wxf-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.wxfMode));
  function sync(){
   if(!track.clientWidth)return;
   markPage(Math.round(track.scrollLeft/track.clientWidth));
  }
  track.onscroll=()=>{if(readingMode==='pages'&&!scheduled)scheduled=requestAnimationFrame(()=>{scheduled=0;sync()})};
  track.onkeydown=e=>{if(e.target!==track)return;if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();turnPage(current+(e.key==='ArrowRight'?1:-1))}};
  $('[data-wxf-prev]').onclick=()=>turnPage(current-1);$('[data-wxf-next]').onclick=()=>turnPage(current+1);
  if(coverButton)coverButton.onclick=()=>{setZen(true);requestAnimationFrame(()=>{if(!disposed)turnPage(lastRead||1)})};
  function switchTab(mode){
   cancelOpening();quiet();reading.hidden=mode!=='book';itinerary.hidden=mode==='book';
   host.querySelectorAll('[data-wxf-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.wxfTab===mode)));
   if(mode==='book')go(Math.max(0,current),true);
  }
  host.querySelectorAll('[data-wxf-tab]').forEach(b=>b.onclick=()=>switchTab(b.dataset.wxfTab));
  for(const figure of host.querySelectorAll('.wxf-leaf:has(video)')){
   const v=figure.querySelector('video'),button=figure.querySelector('[data-wxf-play]'),overlay=figure.querySelector('.wxf-overlay');
   const live=v.dataset.wxfMotion==='live';
   function playing(){
    if(!isCurrent(figure)||activeMedia!==figure){stop(figure);return}
    if(v.hidden||v.readyState<2)return;
    v.dataset.frame='ready';overlay.hidden=false;button.removeAttribute('aria-busy');
    button.classList.add('is-playing');button.setAttribute('aria-pressed','true');button.setAttribute('aria-label',live?'停止动态照片':'暂停本页视频');
    const t=Math.floor(v.currentTime||0);button.querySelector('span').textContent=live?'Ⅱ LIVE':'Ⅱ '+Math.floor(t/60)+':'+String(t%60).padStart(2,'0');
   }
   v.onplaying=playing;v.ontimeupdate=()=>{if(!v.hidden&&!v.paused)playing()};
   v.onended=()=>stop(figure);v.onerror=()=>{const relevant=isCurrent(figure)&&activeMedia===figure;stop(figure);if(relevant)$('.wxf-feedback').textContent='这段影音暂时无法播放，请重试。'};
   button.onclick=async()=>{
    if(!isCurrent(figure))return;
    if(!v.hidden&&live){stop(figure);return}
    if(!v.hidden&&!v.paused){v.pause();button.classList.remove('is-playing');button.setAttribute('aria-pressed','false');button.setAttribute('aria-label','继续播放本页视频');button.querySelector('span').textContent='▶ 继续';return}
    quiet(figure);const request=mediaEpoch;
    if(v.hidden){v.hidden=false;v.muted=live;button.setAttribute('aria-busy','true');button.querySelector('span').textContent='加载中…';v.src=v.dataset.src}
    try{await v.play();if(request!==mediaEpoch||!isCurrent(figure)||activeMedia!==figure)stop(figure)}catch(e){if(request===mediaEpoch&&isCurrent(figure)&&e.name!=='AbortError'){stop(figure);$('.wxf-feedback').textContent='这段影音暂时无法播放，请重试。'}}
   };
  }
  for(const bar of host.querySelectorAll('.wxf-sound')){
   const device=bar.querySelector('.rec-device'),audio=bar.querySelector('audio'),button=bar.querySelector('button'),seek=bar.querySelector('input');
   const reflect=()=>RoamindRecorderFace.reflect(device,audio);
   button.onclick=async()=>{if(!isCurrent(bar))return;if(!audio.paused){audio.pause();reflect();return}quiet(audio);const request=mediaEpoch;try{await audio.play();if(request!==mediaEpoch||!isCurrent(bar)||activeMedia!==audio)audio.pause()}catch(e){if(request===mediaEpoch&&isCurrent(bar)&&e.name!=='AbortError')$('.wxf-feedback').textContent='这段录音暂时无法播放，请重试。'}};
   seek.oninput=()=>{if(Number.isFinite(audio.duration))audio.currentTime=Number(seek.value)*audio.duration/1000};
   audio.onplay=()=>{if(!isCurrent(bar)||activeMedia!==audio)audio.pause();reflect()};audio.onpause=audio.ontimeupdate=audio.onloadedmetadata=audio.ondurationchange=audio.onended=reflect;reflect();
  }
  const vis=()=>{if(document.hidden){cancelOpening();quiet()}};document.addEventListener('visibilitychange',vis);
  const resize=()=>{cancelOpening();if(!reading.hidden)go(Math.max(current,0),true)};window.addEventListener('resize',resize);
  cleanup=()=>{disposed=true;coverTarget=null;turner?.destroy();quiet();if(scheduled)cancelAnimationFrame(scheduled);document.removeEventListener('visibilitychange',vis);window.removeEventListener('resize',resize)};
  const copy=$('[data-wxf-copy]');
  async function copyPlan(){
   if(copy.disabled||!copy.isConnected)return;copy.disabled=true;
   const feedback=$('.wxf-feedback');feedback.dataset.tone='progress';feedback.textContent='正在复制行程安排…';
   try{const saved=copied(id);if(saved){openItinerary(saved);return}const planId=await storeCopy(id,plan);if(copy.isConnected)success(id,edition,planId,Math.max(0,current),options)}
   catch(e){if(copy.isConnected){feedback.dataset.tone='error';feedback.textContent=e.message;copy.disabled=false}}
  }
  if(copy)copy.onclick=()=>{
   if(copy.disabled)return;
   if(window.RoamindAccount&&!RoamindAccount.authenticated&&window.requireSignedIn)return window.requireSignedIn(copyPlan,{v:1,action:'copy-shared-plan',id});
   return copyPlan();
  };
  markPage(initial);setMode(readingMode);switchTab(planOnly?'plan':tab);
  requestAnimationFrame(()=>{if(track.isConnected&&!reading.hidden)go(initial,true)});
 }
 function success(id,edition,planId,at,options={}){
  const plan=JourneyBooks.get(planId);
  if(!plan){openItinerary(planId);return}
  const host=surface(),schedule=ItineraryModel.read(plan);
  const scheduled=schedule.entries.filter(item=>item.dayId).length,pending=schedule.entries.length-scheduled;
  const counts=[[scheduled,'已排入日程'],[pending,'待安排']];
  host.innerHTML='<div class="wxf-success"><header class="wxf-head">'+readerBack(options)+mark()+'<span class="wxf-context">我的行程</span></header><section class="wxf-saved-body">'+
   '<header class="wxf-saved-title"><i aria-hidden="true"></i><h1>已复制行程安排</h1></header>'+
   '<article class="wxf-ticket"><p>'+clean([plan.startDate?plan.startDate.replaceAll('-','.')+' 出发':'出发日期待定',scheduled||schedule.days.some(day=>day.title)?schedule.days.length+' 天':''].filter(Boolean).join(' · '))+'</p><h2>'+clean(plan.title)+'</h2>'+
   (plan.destinations.length?'<div class="wxf-waypoints">'+clean(plan.destinations.join(' → '))+'</div>':'')+
   '<dl>'+counts.map(([n,label])=>'<div><dt>'+label+'</dt><dd>'+n+'<small> 项</small></dd></div>').join('')+'</dl></article>'+
   '<p class="wxf-saved-note">已保存到本机，可调整出发日和每天的安排。</p></section>'+
   '<footer><button type="button" class="wxf-primary" data-wxf-open-own>查看我的行程<span aria-hidden="true">↗</span></button><button type="button" class="wxf-back-read" data-wxf-read-again>'+(edition.pages.length?'继续读朋友的手账':'返回朋友分享的行程')+'</button></footer></div>';
  const heading=host.querySelector('h1');heading.tabIndex=-1;heading.focus({preventScroll:true});
  host.querySelector('[data-wxf-open-own]').onclick=()=>openItinerary(planId);
  host.querySelector('[data-wxf-read-again]').onclick=()=>reader(id,edition,at,'book',options);
  const back=host.querySelector('[data-wxf-close]');if(back)back.onclick=()=>{cleanup();options.onClose()};
 }
 async function openURL(id){
  if(!idPattern.test(id))return;
  const host=surface(),controller=new AbortController();cleanup=()=>controller.abort();host.innerHTML='<div class="wxf-state">'+mark()+'<p role="status">正在打开手账…</p></div>';
  try{
   const res=await fetch('/api/shares/'+encodeURIComponent(id),{headers:{Accept:'application/json'},signal:controller.signal});
   if(!res.ok)throw Error(res.status===404||res.status===410?'这份分享已失效':'暂时无法打开手账');
   const edition=await res.json();if(controller.signal.aborted||!host.isConnected)return;
   if(edition.version!==1||!Array.isArray(edition.pages)||!edition.plan?.title)throw Error('这份手账暂时无法读取');
   edition.plan=JourneyShare.planOf(edition.plan);document.title=edition.plan.title+(edition.pages.length?' · 游心旅行手账':' · 游心');
   const url=new URL(location.href);window.RoamindWeChat?.prepare({title:edition.plan.title,desc:edition.plan.destinations.join(' → '),link:url.origin+'/s/'+id,imgUrl:url.origin+'/api/shares/'+id+'/cover'});
   if(url.searchParams.get('scene')==='chat')chat(id,edition);else reader(id,edition);
  }catch(e){if(controller.signal.aborted||!host.isConnected)return;host.innerHTML='<section class="wxf-state">'+mark()+'<h1>'+clean(e.message)+'</h1><p>请重新打开，或请朋友重新分享。</p><button type="button" class="wxf-primary">重新打开</button></section>';host.querySelector('button').onclick=()=>openURL(id)}
 }
 function boot(){
  const share=location.pathname.match(/^\/s\/([\w-]+)\/?$/);
  if(share){openURL(share[1]);return}
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else queueMicrotask(boot);
 return {openURL};
})();
