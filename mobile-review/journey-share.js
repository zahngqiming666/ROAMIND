/* An immutable public edition contains the selected folios and a separate copyable itinerary. */
window.JourneyShare=(()=>{
 const text=value=>typeof value==='string'?value.trim():'';
 function item(value,kind){
  if(!value||!['routes','services'].includes(kind)||typeof value.id!=='string'||!/^[\w-]{1,120}$/.test(value.id)||!text(value.title))throw Error('路线或服务资料不完整。');
  const result={id:value.id,title:text(value.title),provider:text(value.provider),place:text(value.place)};
  if(kind==='routes'){
   result.stops=Array.isArray(value.stops)?value.stops.map(text).filter(Boolean):[];
   result.segments=Array.isArray(value.segments)?value.segments.map(s=>({when:text(s?.when),where:text(s?.where),note:text(s?.note)})):[];
  }else{
   result.duration=text(value.duration);result.includes=text(value.includes);result.priceHint=text(value.priceHint);
  }
  return result;
 }
 function planOf(book){
  const itinerary=ItineraryModel.read(book);
  const routes=new Set(),services=new Set();
  for(const entry of itinerary.entries){
   if(entry.kind==='route')routes.add(entry.refId);
   if(entry.kind==='service')services.add(entry.refId);
  }
  return {title:text(book.title),startDate:text(book.startDate),destinations:JourneyBooks.places(book.destinations),template:book.template,itinerary,
   routes:(book.routes||[]).filter(v=>routes.has(v.id)).map(v=>item(v,'routes')),services:(book.services||[]).filter(v=>services.has(v.id)).map(v=>item(v,'services'))};
 }
 function listMarkup(plan,interactive=false){
  const schedule=ItineraryModel.read(plan),byDay=new Map(),refs={route:new Map(),service:new Map()};
  for(const [type,list] of [['route',plan.routes],['service',plan.services]])list.forEach((v,i)=>refs[type].set(v.id,{v,i}));
  for(const e of schedule.entries){if(!byDay.has(e.dayId))byDay.set(e.dayId,[]);byDay.get(e.dayId).push(e)}
  function row(e){
   const ref=refs[e.kind]?.get(e.refId),v=ref?.v;
   const source=v?(e.kind==='route'?[v.title,v.provider]:[v.provider,v.duration,v.includes]).filter(Boolean).join(' · '):'';
   const secondary=[e.place!==e.title?e.place:'',source].filter(Boolean).join(' · ');
   const visit=interactive&&v?'<button type="button" data-trip-visit="'+(e.kind==='route'?'routes':'services')+'" data-index="'+ref.i+'">查看</button>':'';
   return '<li class="jsv-row jsv-stop"><div>'+(e.time?'<time>'+clean(e.time)+'</time>':'')+'<b>'+clean(e.title)+'</b>'+(secondary?'<small>'+clean(secondary)+'</small>':'')+(e.note?'<p>'+clean(e.note)+'</p>':'')+'</div>'+visit+'</li>';
  }
  const destinations=plan.destinations.length?'<p class="jsv-destinations">'+clean(plan.destinations.join(' → '))+'</p>':'';
  function group(label,subtitle,entries){
   return '<section class="jsv-day"><h3>'+clean(label)+'</h3>'+(subtitle?'<small>'+clean(subtitle)+'</small>':'')+
    (entries.length?'<ol class="jsv-items">'+entries.map(row).join('')+'</ol>':'<p>当天还没有安排。</p>')+'</section>';
  }
  const days=schedule.days.map((d,i)=>group('第 '+(i+1)+' 天'+(d.title?' · '+d.title:''),ItineraryModel.dateFor(plan.startDate,i),byDay.get(d.id)||[]));
  const pending=byDay.get('')||[];
  const hasDays=schedule.days.some(d=>d.title||byDay.has(d.id))||schedule.days.length>1;
  return destinations+(hasDays?days.join(''):'')+(pending.length?group('待安排','',pending):'');
 }
 async function asDataURL(source){
  if(!source)throw Error('找不到本页原始影音，请检查本机文件。');
  if(source.startsWith('data:'))return source;
  const res=await fetch(source);if(!res.ok)throw Error('本页影音未能读取，请重试。');
  const blob=await res.blob();
  return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(Error('本页影音未能读取。'));r.readAsDataURL(blob)});
 }
 async function sourceOf(media){return asDataURL(media.file?await fileURL(media.file):mediaArt[media.clip||media.soundClip])}
 async function edition(book,report=()=>{}){
  const plan=planOf(book),cv=document.createElement('canvas');
  await XYBook.drawCover(cv,book,832);
  const result={version:1,plan,cover:cv.toDataURL('image/jpeg',.91),pages:[]};
  for(const [i,leaf] of book.pages.entries()){
   report('正在整理书页 '+(i+1)+' / '+book.pages.length);
   await XYBook.drawLeaf(cv,book,leaf,i,920);
   // Include only text the sender placed on this page, never the private source
   // Moment. A selectable transcript keeps long captions readable off canvas.
   const page={title:text(leaf.title),text:[text(leaf.text),...(leaf.notes||[]).map(n=>text(n.text))].filter(Boolean).join('\n\n'),image:cv.toDataURL('image/jpeg',.9)},motion=JournalPlayer.sourceFor(cv);
   if(motion){
    const {frame,media}=motion;
    page.motion={kind:media.type==='live'?'live':'video',src:await sourceOf(media),overlay:motion.makeOverlay().toDataURL('image/png'),
     frame:{cx:frame.cx,cy:frame.cy,width:frame.width,height:frame.height,angle:frame.angle,fit:frame.fit==='contain'?'contain':'cover'}};
   }
   const audio=XYBook.leafAudio(leaf),credit=XYBook.leafCredit(leaf);
   if(audio){
    page.audio=await sourceOf(audio);
    page.audioTitle=text(audio.title||leaf.title);
    page.recorderStyle=window.RoamindRecorder?.resolve({bookId:book.id,momentId:audio.id||leaf.momentId||leaf.id}).style||'deck';
   }
   if(credit)page.credit=credit;
   result.pages.push(page);
  }
  return result;
 }
 function sheet(title,html,ready,back){
  openSheet(title,'<section class="jsv">'+html+'</section>',h=>ready(h.firstElementChild),{kind:'journey',back});
 }
 function picker(route,back){
  const books=JourneyBooks.list();
  sheet('将路线加入行程','<h2>'+clean(route.title)+'</h2><label>选择行程<select>'+books.map(b=>'<option value="'+clean(b.id)+'"'+(b.id===window.planCatalogTarget?' selected':'')+'>'+clean(b.title)+'</option>').join('')+'</select></label><button type="button" data-trip-save>保存路线</button>',h=>{
   h.querySelector('button').onclick=()=>{
    const id=h.querySelector('select').value;
    if(JourneyBooks.savePlanItem(id,'routes',route)){if(!window.returnToPlanIfChoosing?.(id))back();toast('路线已加入行程安排')}
   };
  },back);
 }
 async function copyLink(link,field,status){
  try{
   if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(link);status.textContent='链接已复制';return}
  }catch{}
  field.hidden=false;field.value=link;field.focus();field.select();
  try{if(document.execCommand('copy')){status.textContent='链接已复制';return}}catch{}
  status.textContent='长按上方链接即可复制。';
 }
 function controls(host,book,plan,share){
  const base=new URL(location.href),link=new URL(share.publicUrl||share.url,base),cover=new URL('/api/shares/'+encodeURIComponent(share.id)+'/cover',link);
  if(!/^https?:$/.test(link.protocol)||link.origin!==base.origin&&link.protocol!=='https:'||link.pathname!=='/s/'+share.id)throw Error('分享服务返回的链接无效。');
  const desc=[plan.destinations.join(' → '),book.pages.length+' 页旅行手账'].filter(Boolean).join(' · ');
  const wechat=/MicroMessenger/i.test(navigator.userAgent),info={title:book.title,desc,link:link.href,imgUrl:cover.href};
  const local=['127.0.0.1','localhost','[::1]'].includes(link.hostname);
  host.innerHTML='<p class="jsv-ready">'+(local?'本机预览链接已生成。':'分享链接已生成。')+'</p><div class="jsv-link-actions"><button type="button" data-trip-copy-link>复制链接</button>'+
    (!wechat&&navigator.share?'<button type="button" data-trip-system-share>系统分享</button>':'')+'</div><input type="text" class="jsv-link-field" aria-label="分享链接" readonly hidden><a data-trip-preview-link href="'+clean(link.href)+'">预览分享内容</a><small role="status" aria-live="polite"></small>';
  const status=host.querySelector('[role=status]'),field=host.querySelector('input');
  host.querySelector('[data-trip-copy-link]').onclick=()=>copyLink(link.href,field,status);
  const system=host.querySelector('[data-trip-system-share]');
  if(system)system.onclick=async()=>{try{await navigator.share({title:info.title,text:info.desc,url:info.link})}catch(e){if(e.name!=='AbortError')status.textContent='系统分享暂不可用，可以使用复制链接。'}};
  if(wechat&&!local)Promise.resolve().then(()=>window.RoamindWeChat?.prepare(info)).then(ok=>{if(host.isConnected)status.textContent=ok?'点微信右上角「···」转发手账。':'可复制链接，或打开手账后用微信菜单转发。'}).catch(()=>{});
 }
 function show(id){
  const book=JourneyBooks.get(id);if(!book)return;
  const plan=planOf(book);
  sheet('行程与分享','<div class="jsv-edition"><canvas role="img" aria-label="手账封面"></canvas><div><small>旅行手账</small><h2>'+clean(book.title)+'</h2><span>'+clean([book.startDate&&book.startDate+' 出发',book.pages.length+' 页'].filter(Boolean).join(' · '))+'</span></div></div>'+
   '<div class="jsv-send"><button type="button" data-trip-publish>生成分享链接</button><p>打开链接的人可以阅读这 '+book.pages.length+' 页手账和影音，并复制行程安排。</p><small role="status" aria-live="polite"></small></div>'+listMarkup(plan,true),h=>{
   XYBook.drawCover(h.querySelector('canvas'),book,256);
   h.querySelectorAll('[data-trip-visit]').forEach(b=>b.onclick=()=>{const kind=b.dataset.tripVisit,ref=plan[kind][+b.dataset.index],mod=kind==='routes'?CommerceTours:CommerceService;
    if(!mod.openItem?.(ref.id,()=>show(id)))toast('当前目录已下架，原行程仍保留此项。')});
   const host=h.querySelector('.jsv-send'),button=host.querySelector('[data-trip-publish]'),status=host.querySelector('[role=status]');
   button.onclick=async()=>{
    if(button.disabled)return;
    if(!/^https?:$/.test(location.protocol)){status.textContent='请从游心分享服务打开手账，再生成可转发的链接。';return}
    button.disabled=true;status.textContent='正在整理手账…';
    const update=message=>{if(h.isConnected)status.textContent=message};
    try{
     const snapshot=await edition(book,update);update('正在生成链接…');
     const response=await fetch('/api/shares',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(snapshot)});
     if(!response.ok)throw Error(response.status===413?'这本手账的影音超过分享容量。':'分享服务暂不可用，请重试。');
     const share=await response.json();if(!share.id||!share.url)throw Error('尚未收到分享链接。');
     if(h.isConnected)controls(host,book,plan,share);
    }catch(e){update(e.message||'生成链接失败，请重试。');button.disabled=false}
   };
  });
 }
 return {show,picker,edition,planOf,listMarkup};
})();
