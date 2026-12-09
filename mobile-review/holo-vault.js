/* Local 3D Tactile Paper Collector Card Vault ("珍藏") & Offline Playable HTML Card Exporter.
   Restrained museum-grade paper stocks: Cotton Rag (棉卡), Coated Art (铜版纸), Light Kraft (浅色牛皮纸).
   Supports Moment cards (photo/video/live/audio/text) and Journal single-page cards in portrait & landscape. */
window.RoamindVault=(()=>{
 const KEY='roamind.vault.v1',REMOVED_KEY='roamind.vault.removed.v1';
 const STOCKS=[
  ['cotton','棉纸纤维'],
  ['watercolor','细纹水彩'],
  ['linen','肌理麻布'],
  ['kraft','复古牛皮']
 ];
 const STOCK_MAP={aurora:'cotton',gold:'watercolor',pearl:'kraft',coated:'watercolor',cotton:'cotton',watercolor:'watercolor',linen:'linen',kraft:'kraft'};
 const ORIENTS=[['portrait','竖版纸卡'],['landscape','横版纸卡']];
 const normalizeStock=s=>STOCK_MAP[s]||'cotton';
 const stockMeta=s=>STOCKS.find(x=>x[0]===normalizeStock(s))||STOCKS[0];
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const uid=()=>crypto.randomUUID?.()||'hv-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
 const safeName=v=>String(v||'游心珍藏纸卡').replace(/[\u0000-\u001f<>:"/\\|?*]/g,' ').trim().slice(0,60)||'游心珍藏纸卡';
 const isDemo=()=>typeof Client==='undefined'||Client.demo!==false;

 function cardPrice(value){
  const price=RoamindShareCards.printPrice.parts(value);
  if(price.label)return '<strong class="card-money is-label">'+esc(price.label)+'</strong>';
  return '<strong class="card-money">'+(price.lead?'<small>'+esc(price.lead)+'</small>':'')+
   '<span class="card-money-value"><small>¥</small><span class="card-money-digits">'+esc(price.digits)+'</span></span>'+
   (price.unit?'<small>'+esc(price.unit)+'</small>':'')+'</strong>';
 }
 function printedTerms(promo){
  const terms=String(promo?.contract||'').trim();
  const oldDefault=/^纯玩无购物 · (?:(\d+)人起成团|精品小团) · 出发前\d+h可全退$/.exec(terms);
  if(oldDefault)return oldDefault[1]?oldDefault[1]+' 人起成团':'';
  return terms;
 }
 function readRaw(key,fallback){try{const v=JSON.parse(localStorage.getItem(key)||'null');return v??fallback}catch{return fallback}}
 function writeRaw(key,val){try{localStorage.setItem(key,JSON.stringify(val));return true}catch{return false}}
 function readList(key){const value=readRaw(key,[]);return Array.isArray(value)?value:[]}
 function removedSet(){return new Set(readList(REMOVED_KEY))}

 function normalizeCard(raw){
  if(!raw||typeof raw!=='object'||!raw.id)return null;
  const stock=normalizeStock(raw.stock||raw.foil);
  return {
   ...raw,
   stock,
   foil:stock,
   cutout:cutoutFor(raw),cutoutPosition:positionFor(raw),
   orientation:raw.orientation==='landscape'?'landscape':'portrait'
  };
 }

 function demoCards(){
  if(!isDemo())return [];
  const list=[],removed=removedSet();
  const moments=typeof store!=='undefined'&&Array.isArray(store.moments)?store.moments:[];
  const vid=moments.find(m=>m.type==='video'||m.type==='live')||moments[0];
  if(vid&&!removed.has('demo-moment-card')){
   list.push(normalizeCard({
    id:'demo-moment-card',demo:true,kind:'moment',momentId:vid.id,
    title:vid.title||'洱海日落 · 动态片刻',
    message:vid.body||'',
    place:vid.place||'大理 · 洱海',date:vid.date||'2025-10-12',
    mediaKind:vid.type||'photo',stock:'cotton',orientation:'landscape',createdAt:1760000000001
   }));
  }
  const books=window.JourneyBooks?.list?.().filter(b=>!JourneyBooks.isPlanOnly?.(b)&&b.pages?.length)||[];
  const b=books[0];
  if(b&&!removed.has('demo-book-card')){
   const p=b.pages[0];
   list.push(normalizeCard({
    id:'demo-book-card',demo:true,kind:'book-page',bookId:b.id,pageId:p.id,pageIndex:0,
    title:p.title||b.title||'滇西漫游手记',
    message:b.summary||p.text||'',
    place:p.place||b.place||'大理 · 沙溪',date:p.date||b.startDate||'',
    mediaKind:'book-page',stock:'kraft',orientation:'portrait',createdAt:1760000000000
   }));
  }
  return list;
 }

 function list(){
  const saved=readList(KEY).map(normalizeCard).filter(Boolean);
  const ids=new Set(saved.map(c=>c.id));
  const demos=demoCards().filter(d=>!ids.has(d.id));
  return [...saved,...demos].sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));
 }
 function get(id){return list().find(c=>c.id===id)||null}
 function saveCard(card){
  const saved=readList(KEY).filter(item=>item&&item.id);
  const stock=normalizeStock(card.stock||card.foil);
  const next={...card,stock,foil:stock,demo:false,id:card.id||uid(),createdAt:card.createdAt||Date.now()};
  const idx=saved.findIndex(c=>c.id===next.id);
  if(idx>=0)saved[idx]=next;else saved.unshift(next);
  if(!writeRaw(KEY,saved))return null;
  window.dispatchEvent(new CustomEvent('roamind:vault-changed'));
  return next;
 }
 function removeCard(id){
  const saved=readList(KEY).filter(c=>c&&c.id!==id);
  if(String(id).startsWith('demo-')){
   const rem=removedSet();rem.add(id);if(!writeRaw(REMOVED_KEY,[...rem]))return false;
  }
  if(!writeRaw(KEY,saved))return false;
  window.dispatchEvent(new CustomEvent('roamind:vault-changed'));
  return true;
 }

 function findMoment(id){return typeof store!=='undefined'&&Array.isArray(store.moments)?store.moments.find(m=>m.id===id)||null:null}

 async function resolveMedia(card){
  const out={imageUrl:'',videoUrl:'',audioUrl:'',isVideo:false,isAudio:false,isLive:false,isAudioCard:false,isTextCard:false,duration:'',bookPageCanvas:null};
  if(card.kind==='tour-promo'||card.kind==='service-promo'){
   out.imageUrl=card.coverUrl||(card.coverKey&&mediaArt[card.coverKey])||mediaArt['tour-poster-lake']||'';
   const vKey=card.videoKey||(card.kind==='service-promo'?'svc-atelier':'demo-erhai-film');
   if(vKey&&mediaArt[vKey]){out.isVideo=true;out.videoUrl=mediaArt[vKey];}
   if(card.audioKey&&mediaArt[card.audioKey]){out.isAudio=true;out.audioUrl=mediaArt[card.audioKey];}
   return out;
  }
  if(card.kind==='book-page'){
   const book=window.JourneyBooks?.get?.(card.bookId);
   const page=book?.pages?.find(p=>p.id===card.pageId)||book?.pages?.[card.pageIndex||0];
   if(book&&page&&window.XYBook?.drawLeaf){
    const idx=Math.max(0,book.pages.indexOf(page));
    const cv=document.createElement('canvas');
    await XYBook.drawLeaf(cv,book,page,idx,900);
    out.bookPageCanvas=cv;
    try{out.imageUrl=cv.toDataURL('image/jpeg',.92)}catch{out.imageUrl=cv.toDataURL('image/png')}
    const audio=XYBook.leafAudio?.(page);
    if(audio){
     out.isAudio=true;
     out.audioUrl=audio.file?await fileURL(audio.file):(mediaArt[audio.clip]||'');
    }
    const m=page.momentId?findMoment(page.momentId):null;
    if(m&&(m.type==='video'||m.type==='live')){
     out.isVideo=true;out.isLive=m.type==='live';
     out.videoUrl=m.file?await fileURL(m.file):(mediaArt[m.clip]||'');
    }
   }
   return out;
  }
  const m=findMoment(card.momentId);
  if(!m){
   if(card.mediaKind==='audio')out.isAudioCard=true;
   else if(card.mediaKind==='text'||card.mediaKind==='note')out.isTextCard=true;
   return out;
  }
  const realCover=m.poster||(m.cover&&m.cover!=='field-plain'?mediaArt[m.cover]||'':'');
  out.duration=m.duration||m.length||'';
  if(m.type==='photo'||m.type==='image'){
   out.imageUrl=m.file?await fileURL(m.file):realCover;
  }else if(m.type==='video'||m.type==='live'){
   out.isVideo=true;out.isLive=m.type==='live';
   out.imageUrl=realCover;
   out.videoUrl=m.file?await fileURL(m.file):(mediaArt[m.clip]||'');
  }else if(m.type==='audio'){
   out.isAudio=true;
   out.imageUrl=realCover;
   out.isAudioCard=!realCover;
   out.audioUrl=m.file?await fileURL(m.file):(mediaArt[m.clip]||'');
  }else{
   out.imageUrl=realCover;
   out.isTextCard=!realCover;
  }
  if(!out.audioUrl&&(m.soundFile||m.soundClip)){
   out.isAudio=true;
   out.audioUrl=m.soundFile?await fileURL(m.soundFile):(mediaArt[m.soundClip]||'');
  }
  return out;
 }

 async function urlToDataURI(url){
  if(!url)return '';
  if(url.startsWith('data:'))return url;
  const res=await fetch(url);
  if(!res.ok)throw Error('纸卡素材读取失败，请重新打开后重试');
  const blob=await res.blob();
  return new Promise((resolve,reject)=>{
   const r=new FileReader();
   r.onload=()=>resolve(String(r.result||''));
   r.onerror=()=>reject(Error('媒体读取失败'));
   r.readAsDataURL(blob);
  });
 }

 function findMatchingRoute(placeText){
  const list=window.CommerceTours?.baseProducts?.()||[];
  if(!list.length)return null;
  const text=String(placeText||'');
  const hit=list.find(p=>[p.area,p.place,p.title].some(v=>v&&text&&text.includes(String(v).slice(0,2))))||
   list.find(p=>(/沙溪/.test(text)&&p.trip==='shaxi')||(/喜洲|洱海|大理/.test(text)&&p.trip==='dianxi')||(/丽江|雪山|蓝月/.test(text)&&p.trip==='snow'))||
   list[0];
  return hit?{id:hit.id,title:hit.title,area:hit.area||hit.place||'',price:RoamindShareCards.printPrice.catalog(hit,'tour')}:null;
 }

 const cutoutPositions={left:'靠左',center:'居中',right:'靠右'};
 const positionFor=card=>Object.hasOwn(cutoutPositions,card.cutoutPosition)?card.cutoutPosition:'right';
 function cutoutFor(card){
  if(card.cutout==='map')return 'paper-mountains';
  if(card.cutout==='sprig')return 'paper-sprig';
  if(card.cutout==='plain'||Object.hasOwn(JournalStudio.keepsakes,card.cutout))return card.cutout;
  return card.id||card.promo?'plain':'paper-mountains';
 }
 const cutoutImages=new Map();
 function cutoutImage(id){
  if(id==='plain')return Promise.resolve('');
  if(cutoutImages.has(id))return cutoutImages.get(id);
  const {kit,cell}=JournalStudio.keepsakes[id];
  const job=JournalStudio.loadKeepsakes(kit).then(atlas=>{
   if(!atlas)throw Error('纸饰图片暂时无法读取，请重试。');
   const image=document.createElement('canvas'),w=atlas.naturalWidth/3,h=atlas.naturalHeight/2;
   image.width=w;image.height=h;
   image.getContext('2d').drawImage(atlas,(cell%3)*w,Math.floor(cell/3)*h,w,h,0,0,w,h);
   return image.toDataURL('image/webp',.95);
  }).catch(error=>{cutoutImages.delete(id);throw error});
  cutoutImages.set(id,job);return job;
 }
 function cutoutPicker(card){
  const activeKit=JournalStudio.keepsakes[card.cutout]?.kit||'paper-keepsakes';
  const kitTabs=Object.entries(JournalStudio.kits).map(([k,g])=>'<button type="button" data-hv-cutout-kit="'+k+'" aria-pressed="'+(k===activeKit)+'">'+esc(g.name)+'</button>').join('');
  return '<div class="hv-paper-picker" data-hv-sec="cutout" data-active="false">'+
   '<div class="hv-cutout-kits" role="group" aria-label="邮饰分类">'+kitTabs+'</div>'+
   '<div class="hv-cutout-grid" data-hv-cutout-grid role="group" aria-label="选择明信片邮饰"></div>'+
   '<div class="hv-pills hv-paper-positions" role="group" aria-label="邮饰位置"'+(card.cutout==='plain'?' hidden':'')+'>'+Object.entries(cutoutPositions).map(([id,name])=>'<button type="button" data-hv-position="'+id+'" aria-pressed="'+(card.cutoutPosition===id)+'">'+name+'</button>').join('')+'</div></div>';
 }
 function momentThumbHtml(m){
  const src=m.poster||(m.cover&&mediaArt[m.cover])||'';
  if(src)return '<img src="'+esc(src)+'" alt="" loading="lazy" decoding="async">'+(m.type==='video'||m.type==='live'?'<em class="hv-pick-badge">'+(m.type==='live'?'LIVE':'视频')+'</em>':'');
  if(m.type==='audio')return '<span class="hv-thumb-audio">'+(mediaArt['recorder-deck']?'<img src="'+esc(mediaArt['recorder-deck'])+'" alt="">':'')+'<b>录音</b></span>';
  return '<span class="hv-thumb-text"><i>游</i><p>'+esc((m.body||m.title||'文字片刻').slice(0,26))+'</p></span>';
 }
 function openVisualMomentPicker(titleText,onChoose,{back}={}){
  const moments=(typeof store!=='undefined'&&Array.isArray(store.moments)?store.moments:[]).slice(0,30);
  if(!moments.length){record();return}
  openSheet(titleText,'<div class="hv-visual-picker"><p class="hv-picker-sub">轻点任意一张素材卡片，立即生成可视化 3D 纸卡</p><div class="hv-picker-grid">'+
   moments.map(m=>'<button type="button" class="hv-pick-card" data-hv-m="'+esc(m.id)+'"><span class="hv-pick-thumb">'+momentThumbHtml(m)+'</span><span class="hv-pick-meta"><b>'+esc(m.title||'未命名片刻')+'</b><small>'+esc([m.place,m.date].filter(Boolean).join(' · ')||'旅行片刻')+'</small></span></button>').join('')+
  '</div></div>',sh=>{
   sh.querySelectorAll('[data-hv-m]').forEach(btn=>btn.onclick=()=>{
    const m=findMoment(btn.dataset.hvM);if(m)onChoose(m);
   });
  },{back,kind:'holo-picker'});
 }
 const petCorners='<span class="pet-corners" aria-hidden="true"><i></i><i></i><i></i><i></i></span>';
 function formatClock(sec){const n=Math.max(0,Math.floor(Number(sec)||0));return Math.floor(n/60)+':'+String(n%60).padStart(2,'0')}
 const waveBarsSvg='<span class="hv-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>';
 const noteOrnamentSvg='<svg class="hv-note-ornament" viewBox="0 0 120 18" fill="none" aria-hidden="true"><path d="M4 9h38M78 9h38" stroke="currentColor" stroke-width="1" stroke-opacity=".38"/><path d="M51 9c3-4.5 6-6 9-6s6 1.5 9 6c-3 4.5-6 6-9 6s-6-1.5-9-6Z" stroke="currentColor" stroke-width="1.2" stroke-opacity=".7"/><circle cx="60" cy="9" r="2.2" fill="currentColor" fill-opacity=".85"/></svg>';
 function audioDeckFront({title,duration='',deckUrl='',offline=false,badge=''}){
  const btnAttr=offline?'id="hvAudFrontBtn" data-no-drag':'data-hv-media-ctl="audio"';
  const barAttr=offline?'id="hvAudProg"':'data-hv-aud-prog';
  const curAttr=offline?'id="hvAudCur"':'data-hv-aud-cur';
  const totAttr=offline?'id="hvAudTot"':'data-hv-aud-tot';
  return '<div class="hv-audio-art" data-playing="false">'+badge+
   '<div class="hv-audio-visual">'+(deckUrl?'<img class="hv-audio-deck-img" src="'+esc(deckUrl)+'" alt="">':'')+'</div>'+
   '<div class="hv-audio-console">'+
    '<button type="button" class="hv-audio-btn" '+btnAttr+' aria-label="播放录音：'+esc(title||'现场录音')+'"><span class="hv-audio-tri" aria-hidden="true"></span><span data-hv-aud-label>播放录音</span></button>'+
    '<div class="hv-audio-meter">'+waveBarsSvg+
     '<div class="hv-audio-track"><i '+barAttr+' style="width:0%"></i></div>'+
     '<div class="hv-audio-time"><time '+curAttr+'>0:00</time><time '+totAttr+'>'+esc(duration||'录音')+'</time></div>'+
    '</div>'+
   '</div>'+
  '</div>';
 }
 function textStationeryFront({title,message,place,date,hasAudio=false,mark='游',offline=false,badge=''}){
  const excerpt=String(message||'').trim()||String(title||'沿途片刻').trim();
  const colophon=[place,date].filter(Boolean).join(' · ')||'游心手记';
  const btnAttr=offline?'id="hvAudFrontBtn" data-no-drag':'data-hv-media-ctl="audio"';
  const audioChip=hasAudio?'<button type="button" class="hv-note-audio-pill" '+btnAttr+' data-playing="false"><span class="hv-audio-tri" aria-hidden="true"></span><span data-hv-aud-label>聆听现场声</span>'+waveBarsSvg+'</button>':'';
  return '<div class="hv-text-art">'+badge+
   '<div class="hv-note-sheet">'+
    '<div class="hv-note-top">'+noteOrnamentSvg+'<span class="hv-note-seal">'+mark+'</span></div>'+
    '<blockquote class="hv-note-quote"><span class="hv-quote-mark" aria-hidden="true">“</span><p>'+esc(excerpt)+'</p></blockquote>'+
    audioChip+
    '<div class="hv-note-colophon"><span>'+esc(colophon)+'</span></div>'+
   '</div>'+
  '</div>';
 }
 function paperVariables(cotton,seal){
  return '--paper-cotton:url('+cotton+');--paper-seal:url('+seal+')';
 }
 function paperCutout(url,position){
  return '<img class="paper-cutout" alt="" data-position="'+position+'"'+(url?' src="'+esc(url)+'"':' hidden')+'>';
 }
 function stampPostmarkSvg(place=''){
  const city=esc((String(place||'游心').split(/[·\s,，]+/)[0]||'游心').slice(0,4));
  return '<span class="hv-postmark" aria-hidden="true"><svg viewBox="0 0 112 58" width="88" height="46" fill="none">'+
   '<g opacity=".58" stroke="currentColor" stroke-width="1">'+
    '<circle cx="26" cy="29" r="18" stroke-dasharray="2.4 1.8"/>'+
    '<circle cx="26" cy="29" r="13"/>'+
    '<text x="26" y="27" text-anchor="middle" fill="currentColor" stroke="none" font-size="6.6" font-weight="700" font-family="serif">'+city+'</text>'+
    '<text x="26" y="35.2" text-anchor="middle" fill="currentColor" stroke="none" font-size="4.8" font-family="sans-serif" letter-spacing=".7">ROAMIND</text>'+
    '<path d="M43 21q6-3 12 0t12 0M43 29q6-3 12 0t12 0M43 37q6-3 12 0t12 0" stroke-linecap="round"/>'+
   '</g>'+
   '<g transform="translate(66,4)">'+
    '<rect x="1.5" y="1.5" width="41" height="47" rx="2" fill="#fbf6ea" stroke="#a43932" stroke-width="1.35" stroke-dasharray="3 2.2"/>'+
    '<rect x="5.5" y="5.5" width="33" height="39" rx="1" fill="#f3e5cc" stroke="#a43932" stroke-opacity=".42" stroke-width=".85"/>'+
    '<path d="M9 32.5l8-11 6 7 4-5 8 9z" fill="#2f5643" opacity=".84"/>'+
    '<circle cx="31" cy="14" r="3.4" fill="#c85f46" opacity=".88"/>'+
    '<text x="22" y="41.5" text-anchor="middle" fill="#8b3029" font-size="6" font-weight="700" font-family="sans-serif" letter-spacing=".5">游心邮票</text>'+
   '</g>'+
  '</svg></span>';
 }
 function buildOfflineHTML(card,assets){
  const mark=RoamindUI.sign('envelope',25);
  const title=esc(card.title||'游心珍藏纸卡');
  const place=esc(card.place||'');
  const date=esc(card.date||'');
  const msg=esc(card.message||'');
  const stock=normalizeStock(card.stock||card.foil);
  const metaStock=stockMeta(stock);
  const orient=card.orientation==='landscape'?'landscape':'portrait';
  const hasImg=Boolean(assets.imageData);
  const hasVid=Boolean(assets.videoData);
  const hasAud=Boolean(assets.audioData);
  const isAudioOnly=Boolean(assets.isAudioCard)&&!hasImg&&!hasVid;
  const isPage=card.kind==='book-page';
  const isPromo=card.kind==='tour-promo'||card.kind==='service-promo';
  const promo=isPromo?(card.promo||{}):null;
  const advisor=esc(card.advisor||promo?.advisor||promo?.provider||'');
  const routeBadge=!isPromo&&card.attachRoute?card.attachRoute:null;
  const frontBadge=isPromo?'<span class="promo-pill">'+cardPrice(promo.price)+'</span>':'';
  const mediaFront=hasVid
   ?'<div class="media-wrap"><video id="hvVid" playsinline webkit-playsinline preload="auto" loop'+(assets.imageData?' poster="'+assets.imageData+'"':'')+' src="'+assets.videoData+'"></video>'+frontBadge+'<button type="button" class="play-pill" id="hvVidBtn" data-no-drag>▶ 播放影像</button>'+petCorners+'</div>'
   :hasImg
    ?'<div class="media-wrap"><img src="'+assets.imageData+'" alt="'+title+'">'+frontBadge+(hasAud?'<button type="button" class="play-pill" id="hvAudFrontBtn" data-no-drag>播放录音</button>':'')+petCorners+'</div>'
    :isAudioOnly
     ?'<div class="media-wrap is-audio-wrap">'+audioDeckFront({title:card.title,duration:assets.duration||'',deckUrl:assets.deckData||'',offline:true,badge:frontBadge})+'</div>'
     :'<div class="media-wrap is-text-wrap">'+textStationeryFront({title:card.title,message:card.message,place:card.place,date:card.date,hasAudio:hasAud,mark,offline:true,badge:frontBadge})+'</div>';
  const backMedia=(hasVid?'<div class="back-media" data-no-drag><video id="hvBackVid" controls playsinline webkit-playsinline'+(assets.imageData?' poster="'+assets.imageData+'"':'')+' src="'+assets.videoData+'"></video></div>':'')+
   (hasAud?'<div class="back-media" data-no-drag><audio id="hvAud" controls src="'+assets.audioData+'"></audio></div>':'');
  const promoPoints=isPromo&&Array.isArray(promo?.highlights)&&promo.highlights.length
   ?'<ul class="promo-list">'+promo.highlights.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'';
  const terms=printedTerms(promo),promoContract=terms?'<p class="promo-contract">'+esc(terms)+'</p>':'';
  const copyPayload=isPromo?[card.title,promo.price,card.advisor||promo.advisor||promo.provider,'想了解可预订的日期和价格'].filter(value=>value!=null&&value!=='').join(' · '):'';
  const promoCta=isPromo?'<button type="button" class="promo-cta" id="hvPromoCta" data-no-drag data-copy="'+esc(copyPayload)+'">复制咨询信息</button>':'';
  const optInCorner=routeBadge?'<div class="optin-route" data-no-drag><span>相关路线</span><b>'+esc(routeBadge.title)+'</b>'+(routeBadge.price?'<em>'+cardPrice(routeBadge.price)+'</em>':'')+'</div>':'';
  const locationDate=[place,date].filter(Boolean).join(' · '),envSub=isPromo?advisor:locationDate;
  const envPreviewSrc=assets.imageData||assets.deckData||'';
  const envPeek=envPreviewSrc
   ?'<div class="env-peek" aria-hidden="true"><img src="'+envPreviewSrc+'" alt=""><span>'+(isAudioOnly?'现场声音':'封面预览')+'</span></div>'
   :'<div class="env-peek env-peek-note" aria-hidden="true"><span>游心手记</span><p>'+esc((card.message||card.title||'').slice(0,26))+'</p></div>';
  const ogImgMeta=envPreviewSrc?'<meta property="og:image" content="'+envPreviewSrc+'">':'';
  const ogDesc=esc((card.message||locationDate||'点击拆开来自游心的 3D 珍藏纸卡').slice(0,110));

  return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>'+title+' · 游心 3D 珍藏纸卡</title>'+
   '<meta name="description" content="'+ogDesc+'"><meta property="og:type" content="website"><meta property="og:title" content="'+title+' · 游心 3D 珍藏纸卡"><meta property="og:description" content="'+ogDesc+'">'+ogImgMeta+'<style>'+
   '*{box-sizing:border-box}html,body{margin:0;min-height:100%;background:radial-gradient(ellipse at 50% 24%,#1a3127 0%,#0e1d17 65%,#09130f 100%);color:#f6efe2;font-family:"Noto Serif CJK SC","Songti SC","PingFang SC",system-ui,sans-serif;-webkit-font-smoothing:antialiased;-webkit-tap-highlight-color:transparent}'+
   'body{display:flex;flex-direction:column;align-items:center;justify-content:center;padding:22px 14px 34px;gap:14px;overflow-x:hidden}'+
   '.env-check{position:fixed;opacity:0;pointer-events:none;width:1px;height:1px}'+
   '.wx-banner{width:min(92vw,390px);padding:11px 14px;border-radius:14px;border:1px solid rgba(242,197,159,.45);background:rgba(20,40,32,.92);color:#f7e4c5;font:500 12.5px/1.6 system-ui,sans-serif;text-align:left;box-shadow:0 10px 24px rgba(2,9,6,.4)}'+
   '.wx-banner b{color:#f5cfa4;font-weight:700}.wx-banner[hidden]{display:none!important}'+
   '.wx-guide{width:min(88vw,346px);margin:12px auto 0;border-radius:12px;border:1px solid rgba(242,197,159,.24);background:rgba(16,33,27,.72);color:#d7e1d7;font:12px/1.55 system-ui,sans-serif;text-align:left;overflow:hidden}'+
   '.wx-guide summary{padding:9px 13px;cursor:pointer;color:#edd0a8;font-weight:600;list-style:none;display:flex;align-items:center;justify-content:space-between}'+
   '.wx-guide summary::-webkit-details-marker{display:none}.wx-guide summary::after{content:"›";font-size:16px;transform:rotate(90deg);transition:transform 180ms ease}'+
   '.wx-guide[open] summary::after{transform:rotate(-90deg)}.wx-guide p{margin:0;padding:0 13px 11px;color:#d6e0d6}.wx-guide b{color:#f5cfa4}'+
   '.main-wrap{display:flex;flex-direction:column;align-items:center;gap:14px;width:100%;transition:opacity 520ms ease,transform 560ms cubic-bezier(.22,.9,.32,1)}'+
   'body.is-sealed .main-wrap{opacity:.14;transform:translateY(26px) scale(.94);pointer-events:none}'+
   '.env-backdrop{position:fixed;inset:0;z-index:60;display:grid;place-items:center;padding:24px 18px;background:radial-gradient(circle at 50% 28%,rgba(24,46,38,.94),rgba(8,18,14,.98));backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);transition:opacity 500ms ease,visibility 500ms ease;overflow:auto}'+
   '.env-backdrop.is-opened,.env-check:checked ~ .env-backdrop{opacity:0;visibility:hidden;pointer-events:none}'+
   '.env-check:checked ~ .main-wrap{opacity:1!important;transform:none!important;pointer-events:auto!important}'+
   '.env-stage{display:flex;flex-direction:column;align-items:center;width:100%;padding-top:58px}'+
   '.env-shell{--seal-y:clamp(92px,27vw,108px);position:relative;width:min(88vw,346px);perspective:1100px;touch-action:manipulation;user-select:none;-webkit-user-select:none;transition:transform 540ms cubic-bezier(.22,.88,.32,1),opacity 480ms ease;cursor:pointer}'+
   '.env-backdrop.is-opened .env-shell,.env-check:checked ~ .env-backdrop .env-shell{transform:translateY(42px) scale(.92);opacity:0}'+
   '.env-peek{position:absolute;left:50%;top:-58px;transform:translateX(-50%) rotate(-2deg);z-index:2;width:66%;aspect-ratio:16/10;border-radius:9px;padding:4px;background:#fbf5e8;box-shadow:0 10px 22px rgba(4,12,8,.48),0 0 0 1px rgba(140,114,78,.28);overflow:hidden;transition:transform 420ms cubic-bezier(.22,.88,.32,1)}'+
   '.env-peek img{display:block;width:100%;height:100%;object-fit:cover;border-radius:6px}'+
   '.env-peek>span{position:absolute;left:9px;bottom:8px;padding:2px 7px;border-radius:999px;background:rgba(16,33,27,.8);color:#f5dfb8;font:600 9.5px/1.3 system-ui,sans-serif;letter-spacing:.08em}'+
   '.env-peek-note{display:grid;place-content:center;gap:4px;padding:10px 12px;text-align:center;color:#2c3b30;background:linear-gradient(180deg,#fcf6ea,#efe1c7)}'+
   '.env-peek-note>span{position:static;background:none;color:#994330;padding:0;font-size:10px;letter-spacing:.14em}'+
   '.env-peek-note p{margin:0;font-size:12px;line-height:1.45;color:#2b3a2f;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}'+
   '.env-backdrop.is-opening .env-peek{transform:translateX(-50%) translateY(-28px) rotate(0deg) scale(1.04)}'+
   '.env-body{position:relative;z-index:3;width:100%;min-height:224px;border-radius:14px;background:linear-gradient(160deg,#f3e3c6,#dec39b);border:1px solid rgba(118,88,52,.42);box-shadow:0 24px 48px rgba(2,9,6,.72),inset 0 1px 0 rgba(255,248,232,.45);overflow:hidden;display:flex;flex-direction:column;justify-content:flex-end;padding:calc(var(--seal-y) + 34px) 18px 18px}'+
   '.env-body::before{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(29deg,rgba(126,93,54,.16) 0%,transparent 48%),linear-gradient(151deg,rgba(126,93,54,.16) 0%,transparent 48%),linear-gradient(0deg,rgba(104,74,40,.14),transparent 36%)}'+
   '.env-body::after{content:"";position:absolute;left:0;right:0;top:0;height:8px;background:linear-gradient(180deg,rgba(24,46,38,.78),rgba(24,46,38,.12) 65%,transparent);pointer-events:none}'+
   '.env-shell[data-stock="kraft"] .env-body{background:linear-gradient(160deg,#e0c69e,#c8a878);color:#332314;border-color:rgba(128,94,54,.48)}'+
   '.env-flap-wrap{position:absolute;left:0;right:0;top:0;height:calc(var(--seal-y) + 12px);z-index:4;pointer-events:none;filter:drop-shadow(0 5px 8px rgba(42,26,12,.28));transform-origin:top center;transition:transform 460ms cubic-bezier(.22,.88,.32,1)}'+
   '.env-flap{width:100%;height:100%;background:linear-gradient(180deg,#f8edd7,#e8d3ae 72%,#dfc499);clip-path:polygon(0 0,100% 0,50% 94%);border-top-left-radius:14px;border-top-right-radius:14px;box-shadow:inset 0 1px 0 rgba(255,252,244,.65)}'+
   '.env-shell[data-stock="kraft"] .env-flap{background:linear-gradient(180deg,#ead5b1,#d3b282 72%,#c6a16d)}'+
   '.env-backdrop.is-opening .env-flap-wrap{transform:rotateX(-168deg)}'+
   '.env-wax{position:absolute;left:50%;top:var(--seal-y);transform:translate(-50%,-50%);z-index:6;width:66px;height:66px;border-radius:50%;border:2px solid rgba(255,222,196,.42);background:radial-gradient(circle at 34% 28%,#d86852,#a33928 62%,#6d2015 100%);color:#fbe5d5;font:700 25px/1 "Noto Serif CJK SC","Songti SC",serif;display:grid;place-items:center;cursor:pointer;box-shadow:0 8px 20px rgba(42,10,6,.56),inset 0 2px 5px rgba(255,228,205,.38);transition:transform 280ms ease,opacity 280ms ease;-webkit-tap-highlight-color:transparent}'+
   '.env-backdrop.is-opening .env-wax{transform:translate(-50%,-66%) scale(1.16) rotate(-14deg);opacity:0}'+
   '.env-open-label{position:absolute;inset:0;z-index:5;cursor:pointer;display:block}'+
   '.env-letter{text-align:center;position:relative;z-index:2;color:#30271c}'+
   '.env-letter small{display:block;font:600 10px/1.3 system-ui,sans-serif;letter-spacing:.14em;color:#5a4832}'+
   '.env-shell[data-stock="kraft"] .env-letter small{color:#523d25}'+
   '.env-letter strong{display:block;margin-top:5px;font-size:17.5px;line-height:1.3;letter-spacing:.04em}'+
   '.env-letter span{display:block;margin-top:4px;font-size:12px;color:#4a3b2a}'+
   '.env-hint{margin:16px 0 0;text-align:center;font-size:12.5px;color:#ead0a8;letter-spacing:.06em}'+
   '.env-wax .rm-sign,.wax .rm-sign,.seal .rm-sign{width:58%;height:58%}.env-letter strong,.env-letter span,.front-meta b{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.env-letter,.front-meta,.back,.main-wrap header{overflow-wrap:anywhere;min-width:0}.front-meta small{overflow-wrap:anywhere}.back>*{flex-shrink:0}.card[data-flipped="true"]{touch-action:pan-y}.main-wrap header{max-width:100%}'+
   'header{text-align:center}header small{display:inline-block;padding:3px 10px;border-radius:999px;border:1px solid rgba(226,193,144,.32);background:rgba(226,193,144,.08);color:#e6c496;font:600 11px/1.3 system-ui,sans-serif;letter-spacing:.12em}'+
   'header h1{margin:8px 0 2px;font-size:20px;font-weight:600;letter-spacing:.04em}header p{margin:0;color:#b8c7bc;font-size:12px}'+
   '.stage{position:relative;perspective:1300px;width:min(92vw,420px);padding:14px 6px;user-select:none;-webkit-user-select:none}'+
   '.stage[data-orient="portrait"]{width:min(86vw,348px)}'+
   '.card{--rx:0deg;--ry:0deg;--px:58%;--py:36%;--hyp:.22;--sx:0px;--sy:16px;position:relative;width:100%;aspect-ratio:1050/720;transform-style:preserve-3d;transform:rotateX(var(--rx)) rotateY(var(--ry));transition:transform 540ms cubic-bezier(.22,.88,.32,1);cursor:grab;touch-action:none}'+
   '.stage[data-orient="portrait"] .card{aspect-ratio:3/4}'+
   '.card.is-dragging{transition:transform 45ms linear;cursor:grabbing}'+
   '.card[data-playing-video="true"]{transform:none!important;transform-style:flat!important}.card[data-playing-video="true"] .front{backface-visibility:visible!important;-webkit-backface-visibility:visible!important}.card[data-playing-video="true"] .back{opacity:0!important;visibility:hidden!important;pointer-events:none!important}.card[data-playing-video="true"] .media-wrap video{pointer-events:auto!important}'+
   '.card[data-flipped="false"] .back{pointer-events:none}.card[data-flipped="true"] .front{pointer-events:none}'+
   '.face{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;border-radius:14px;overflow:hidden;background:radial-gradient(circle at 18% 15%,rgba(255,253,246,.88),transparent 52%),repeating-linear-gradient(0deg,rgba(148,128,96,.03) 0 1px,transparent 1px 3px),#f6efe0;color:#223229;box-shadow:0 1px 0 rgba(235,225,206,.88),0 2px 0 rgba(206,192,166,.78),0 3px 0 rgba(168,150,122,.5),var(--sx) var(--sy) 28px rgba(2,9,6,.68)}'+
   '.stage[data-stock="watercolor"] .face{background:radial-gradient(rgba(138,126,108,.11) .7px,transparent .7px),radial-gradient(rgba(255,255,255,.72) .7px,transparent .7px),#faf7f0;background-size:7px 7px,11px 11px,auto;color:#1e2b24;box-shadow:0 1px 0 rgba(250,248,243,.92),0 2px 0 rgba(218,214,205,.82),var(--sx) var(--sy) 28px rgba(2,9,6,.66)}'+
   '.stage[data-stock="linen"] .face{background:repeating-linear-gradient(0deg,rgba(130,108,78,.065) 0 1px,transparent 1px 4px),repeating-linear-gradient(90deg,rgba(130,108,78,.055) 0 1px,transparent 1px 4px),#efe6d4;color:#2b271e;box-shadow:0 1px 0 rgba(232,222,202,.88),0 2px 0 rgba(196,182,154,.78),0 3px 0 rgba(154,136,108,.5),var(--sx) var(--sy) 28px rgba(2,9,6,.68)}'+
   '.stage[data-stock="kraft"] .face{background:radial-gradient(1.2px 1.2px at 18% 24%,rgba(92,62,32,.22) 80%,transparent),radial-gradient(1px 1px at 72% 64%,rgba(116,78,42,.18) 80%,transparent),linear-gradient(160deg,#e9d6b6,#dcc298);background-size:22px 22px,28px 28px,auto;color:#362719;box-shadow:0 1px 0 rgba(226,204,168,.88),0 2px 0 rgba(190,164,126,.78),0 3px 0 rgba(142,118,86,.52),var(--sx) var(--sy) 28px rgba(2,9,6,.68)}'+
   '.front{display:grid;grid-template-rows:minmax(0,1fr) auto}.stage[data-orient="landscape"] .front{grid-template-rows:1fr;grid-template-columns:1.22fr 1fr}'+
   '.stage[data-book="true"][data-orient="portrait"] .front{grid-template-rows:1fr;grid-template-columns:1fr}'+
   '.stage[data-book="true"][data-orient="landscape"] .front{grid-template-columns:1.06fr 1fr}'+
   '.media-wrap{position:relative;width:100%;height:100%;overflow:hidden;background:#162820}.media-wrap img,.media-wrap video{display:block;width:100%;height:100%;object-fit:cover;pointer-events:none}'+
   '.media-wrap.is-audio-wrap,.media-wrap.is-text-wrap{background:transparent}'+
   '.hv-audio-art{position:relative;display:grid;grid-template-rows:minmax(0,1fr) auto;width:100%;height:100%;padding:10px;gap:8px;background:radial-gradient(circle at 50% 24%,#294538,#152720 82%);color:#f4e6cc;overflow:hidden}'+
   '.hv-audio-visual{position:relative;display:grid;place-items:center;border-radius:8px;overflow:hidden;background:linear-gradient(155deg,#1d332a,#101f19);border:1px solid rgba(235,204,154,.24);min-height:0;padding:4px}'+
   '.media-wrap .hv-audio-deck-img{width:100%;height:100%;object-fit:contain;padding:2px;opacity:.98;pointer-events:none}'+
   '.hv-audio-reels{position:absolute;inset:auto 12px 8px;display:flex;justify-content:space-between;pointer-events:none;opacity:.4}'+
   '.hv-reel{width:18px;height:18px;border-radius:50%;border:2px dashed #f2c59f}'+
   '.hv-audio-art[data-playing="true"] .hv-reel{animation:hvSpin 2.6s linear infinite;opacity:.85}'+
   '.hv-audio-console{display:grid;gap:7px;padding:8px 9px;border-radius:9px;background:rgba(12,25,20,.78);border:1px solid rgba(235,204,154,.24)}'+
   '.hv-audio-btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;width:100%;min-height:36px;padding:5px 10px;border-radius:999px;border:0;background:linear-gradient(180deg,#f5cfa7,#e2b27c);color:#172c22;font:700 12px/1.2 system-ui,sans-serif;cursor:pointer;pointer-events:auto;touch-action:manipulation}'+
   '.hv-audio-tri{width:0;height:0;border-style:solid;border-width:5px 0 5px 8px;border-color:transparent transparent transparent currentColor;display:inline-block}'+
   '[data-playing="true"] .hv-audio-tri{width:8px;height:9px;border:0;border-left:2.5px solid currentColor;border-right:2.5px solid currentColor}'+
   '.hv-audio-meter{display:grid;gap:4px}'+
   '.hv-wave{display:inline-flex;align-items:center;justify-content:center;gap:3px;height:14px}'+
   '.hv-wave i{display:block;width:2.5px;border-radius:2px;background:#e8c18e;opacity:.55;height:4px;transition:height 180ms ease}'+
   '.hv-wave i:nth-child(2n){height:9px}.hv-wave i:nth-child(3n){height:12px}.hv-wave i:nth-child(5){height:14px}'+
   '[data-playing="true"] .hv-wave i{opacity:1;animation:hvWave 780ms ease-in-out infinite alternate}'+
   '[data-playing="true"] .hv-wave i:nth-child(2){animation-delay:90ms}[data-playing="true"] .hv-wave i:nth-child(3){animation-delay:180ms}[data-playing="true"] .hv-wave i:nth-child(4){animation-delay:260ms}[data-playing="true"] .hv-wave i:nth-child(5){animation-delay:140ms}[data-playing="true"] .hv-wave i:nth-child(6){animation-delay:320ms}[data-playing="true"] .hv-wave i:nth-child(7){animation-delay:210ms}[data-playing="true"] .hv-wave i:nth-child(8){animation-delay:120ms}'+
   '.hv-audio-track{height:4px;border-radius:999px;background:rgba(242,197,159,.2);overflow:hidden}.hv-audio-track i{display:block;height:100%;background:#f2c59f;border-radius:999px}'+
   '.hv-audio-time{display:flex;justify-content:space-between;font:600 10px/1.2 system-ui,sans-serif;color:#d6cbb8;font-variant-numeric:tabular-nums}'+
   '.hv-text-art{position:relative;display:grid;width:100%;height:100%;padding:8px;background:linear-gradient(160deg,#fbf4e6,#efe1c7);color:#26372c;overflow:hidden}'+
   '.hv-note-sheet{position:relative;display:flex;flex-direction:column;justify-content:space-between;gap:4px;height:100%;padding:8px 10px 7px;border-radius:6px;border:1px solid rgba(154,126,86,.42);background:repeating-linear-gradient(0deg,transparent 0 19px,rgba(154,126,86,.13) 19px 20px),rgba(255,251,242,.62);box-shadow:inset 0 0 0 3px rgba(255,250,240,.65)}'+
   '.hv-note-top{display:flex;align-items:center;justify-content:space-between;gap:6px;color:#8e6840}'+
   '.hv-note-ornament{width:76px;height:12px;flex:1;max-width:96px}'+
   '.hv-note-seal{width:22px;height:22px;border-radius:50%;flex:none;display:grid;place-items:center;background:radial-gradient(circle at 35% 30%,#c8604c,#9b3828 70%,#6f2318);color:#fae0cf;font:700 11px serif;box-shadow:0 2px 6px rgba(72,24,16,.28)}'+
   '.hv-note-seal .rm-sign{width:12px;height:12px}'+
   '.hv-note-quote{margin:0;flex:1;display:flex;flex-direction:column;justify-content:center;gap:1px;min-height:0;text-align:left}'+
   '.hv-quote-mark{font:700 18px/0.7 Georgia,serif;color:#b27a4d;opacity:.75}'+
   '.hv-note-quote p{margin:0;font:500 12px/1.5 "Noto Serif CJK SC","Songti SC",serif;color:#233329;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}'+
   '.hv-note-audio-pill{display:inline-flex;align-items:center;justify-content:center;gap:5px;min-height:26px;padding:2px 10px;border-radius:999px;border:1px solid rgba(36,62,48,.22);background:#20382d;color:#f5dfb8;font:600 10.5px/1.2 system-ui,sans-serif;cursor:pointer;pointer-events:auto;touch-action:manipulation;align-self:flex-start}'+
   '.hv-note-audio-pill .hv-wave{height:9px}.hv-note-audio-pill .hv-wave i{width:2px;background:#f2c59f}'+
   '.hv-note-colophon{padding-top:4px;border-top:1px dashed rgba(154,126,86,.38);font:600 9.5px/1.2 system-ui,sans-serif;color:#735e44;letter-spacing:.06em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
   '@keyframes hvSpin{to{transform:rotate(360deg)}}@keyframes hvWave{0%{transform:scaleY(.35)}100%{transform:scaleY(1.15)}}'+
   '.promo-pill{position:absolute;left:10px;top:10px;z-index:10;padding:4px 10px;border-radius:999px;background:rgba(16,33,27,.84);border:1px solid rgba(242,197,159,.45);color:#f7dfb7;font:600 11px/1.2 system-ui,sans-serif;backdrop-filter:blur(6px)}'+
   '.stage[data-book="true"] .media-wrap{padding:10px;background:transparent}.stage[data-book="true"] .media-wrap img{object-fit:contain;border-radius:6px;box-shadow:0 4px 14px rgba(26,22,16,.18)}'+
   '.play-pill{position:absolute;right:12px;bottom:12px;z-index:12;min-width:48px;min-height:48px;padding:6px 13px;border-radius:999px;border:1px solid rgba(255,244,218,.55);background:rgba(16,33,27,.84);color:#f8edd8;font:600 12px/1.2 system-ui,sans-serif;cursor:pointer;pointer-events:auto;touch-action:auto;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}'+
   '.front-meta{padding:14px 16px;display:flex;flex-direction:column;justify-content:space-between;gap:6px;background:transparent}'+
   '.stage[data-book="true"][data-orient="portrait"] .front-meta{display:none}'+
   '.front-meta b{font-size:17px;line-height:1.35;color:inherit}.front-meta small{font-size:11.5px;color:#626b5e}.stage[data-stock="kraft"] .front-meta small{color:#6f5b44}'+
   '.front-meta em{font-style:normal;font:700 9.5px/1.2 system-ui,sans-serif;color:#9d7b4a;letter-spacing:.12em}.stage[data-stock="kraft"] .front-meta em{color:#7c5b37}'+
   '.back{transform:rotateY(180deg);padding:16px 18px;display:flex;flex-direction:column;justify-content:space-between;gap:8px;background-image:repeating-linear-gradient(0deg,transparent 0 28px,rgba(154,132,96,.18) 28px 29px);overflow:auto;touch-action:pan-y;-webkit-overflow-scrolling:touch}'+
   '.back-head{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(154,132,96,.38);padding-bottom:7px;font-size:11px;color:#6f6655;letter-spacing:.08em}'+
   '.back-msg{margin:0;font-size:14px;line-height:1.75;color:inherit;white-space:pre-wrap}'+
   '.promo-list{margin:0;padding:0 0 0 16px;font-size:12.5px;line-height:1.6;color:inherit;display:grid;gap:2px}'+
   '.promo-contract{margin:0;font-size:11.5px;line-height:1.45;color:#2e5540;font-weight:600}'+
   '.promo-cta{position:relative;z-index:12;min-height:38px;padding:8px 12px;border-radius:9px;border:0;background:#1f382e;color:#f6e2bb;font:600 12.5px/1.2 system-ui,sans-serif;cursor:pointer;pointer-events:auto;touch-action:auto}'+
   '.optin-route{display:flex;align-items:center;gap:6px;padding:6px 9px;border-radius:8px;background:rgba(33,57,47,.08);border:1px dashed rgba(132,108,72,.42);font-size:11px;color:#3d493c}'+
   '.optin-route>span{padding:1px 6px;border-radius:999px;background:#243e33;color:#f5dfb8;font-size:10px}.optin-route b{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.optin-route em{font-style:normal;font-weight:700;color:#8a492a}'+
   '.back-media{position:relative;z-index:12;pointer-events:auto;touch-action:auto}.back-media video{width:100%;max-height:140px;border-radius:8px;background:#101e18;pointer-events:auto}.back-media audio{width:100%;height:36px;pointer-events:auto}'+
   '.back-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;padding-top:7px;border-top:1px dashed rgba(154,132,96,.42)}'+
   '.wax{width:34px;height:34px;border-radius:50%;display:grid;place-items:center;flex:none;background:radial-gradient(circle at 35% 30%,#c8604c,#9c3929 65%,#6e2217);color:#fbe0cf;font:700 14px serif;box-shadow:0 3px 8px rgba(70,22,14,.32)}'+
   '.grain,.light,.frame{position:absolute;inset:0;pointer-events:none;border-radius:inherit;z-index:4}'+
   '.stage[data-stock="cotton"] .light{opacity:calc(.16 + var(--hyp) * .26);background:radial-gradient(ellipse 68% 58% at var(--px) var(--py),rgba(255,253,246,.72) 0%,rgba(246,236,216,.2) 38%,transparent 74%)}'+
   '.stage[data-stock="cotton"] .frame{box-shadow:inset 0 0 0 1px rgba(176,154,122,.42),inset 0 0 0 6px rgba(247,241,227,.35),inset 0 0 0 7px rgba(176,154,122,.2)}'+
   '.stage[data-stock="watercolor"] .light{mix-blend-mode:soft-light;opacity:calc(.26 + var(--hyp) * .42);background:radial-gradient(circle at var(--px) var(--py),rgba(255,255,255,.78) 0%,rgba(255,252,244,.22) 40%,transparent 74%)}'+
   '.stage[data-stock="watercolor"] .frame{box-shadow:inset 0 0 0 1px rgba(206,198,184,.58),inset 0 1px 0 rgba(255,255,255,.72)}'+
   '.stage[data-stock="linen"] .light{opacity:calc(.18 + var(--hyp) * .28);background:radial-gradient(ellipse 72% 52% at var(--px) var(--py),rgba(255,250,238,.62) 0%,rgba(232,216,188,.18) 42%,transparent 74%)}'+
   '.stage[data-stock="linen"] .frame{box-shadow:inset 0 0 0 1px rgba(154,132,98,.44),inset 0 0 0 5px rgba(239,230,212,.3),inset 0 0 0 6px rgba(154,132,98,.2)}'+
   '.stage[data-stock="kraft"] .light{opacity:calc(.14 + var(--hyp) * .22);background:radial-gradient(circle at var(--px) var(--py),rgba(255,246,228,.54) 0%,transparent 70%)}'+
   '.stage[data-stock="kraft"] .frame{box-shadow:inset 0 0 0 1px rgba(138,108,72,.38),inset 0 0 0 5px rgba(235,217,188,.28),inset 0 0 0 6px rgba(138,108,72,.18)}'+
   '.hv-postmark{display:inline-flex;align-items:center;color:#7a654a;flex:none;line-height:0}.hv-postmark svg{display:block;width:78px;height:40px}'+
   '.controls{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;max-width:420px}'+
   '.controls button{padding:8px 13px;border-radius:999px;border:1px solid rgba(226,193,144,.32);background:rgba(24,46,38,.86);color:#f4ead6;font:600 12px/1.2 system-ui,sans-serif;cursor:pointer}'+
   '.controls button[aria-pressed="true"]{background:#f2c59f;color:#1a3126;border-color:transparent}'+
   '.tip{font-size:11.5px;color:rgba(232,212,180,.74);text-align:center;margin:0}'+
   '.copy-toast{position:fixed;bottom:22px;left:50%;transform:translateX(-50%);padding:8px 14px;border-radius:999px;background:rgba(16,33,27,.94);border:1px solid rgba(242,197,159,.48);color:#f7e2bc;font-size:12px;opacity:0;pointer-events:none;transition:opacity 200ms ease;z-index:80}'+
   '.copy-toast.show{opacity:1}'+
   (window.RoamindFolioAssets?.paperCardCSS||'')+(window.RoamindFolioAssets?.cardActionCSS||'')+'</style><noscript><style>.env-open-label{z-index:10!important}.env-wax{pointer-events:none!important}</style></noscript></head><body class="is-sealed" style="'+esc(paperVariables(assets.cotton||'',assets.seal||''))+'">'+
   '<input type="checkbox" id="hvEnvOpen" class="env-check" aria-hidden="true">'+
   '<div class="env-backdrop" id="hvEnvelope" role="dialog" aria-label="拆开游心火漆信封">'+
    '<div class="env-stage">'+
     '<div class="env-shell" id="hvEnvShell" data-stock="'+stock+'">'+
      envPeek+
      '<div class="env-body paper-envelope"><div class="env-letter"><small>游心纸卡</small><strong>'+title+'</strong><span>'+envSub+'</span></div></div>'+
      '<div class="env-flap-wrap" aria-hidden="true"><div class="env-flap"></div></div>'+
      '<label for="hvEnvOpen" class="env-open-label" aria-hidden="true"></label>'+
      '<button type="button" class="env-wax paper-seal" id="hvWaxBtn" aria-label="打开信封">'+mark+'</button>'+
     '</div>'+
     '<p class="env-hint">点击火漆或信封即可拆开</p>'+
     '<noscript><div class="wx-banner" style="margin-top:12px">当前环境限制了互动脚本。直接点上方信封可查看纸卡；如需 <b>3D 旋转与声音播放</b>，请点右上角 <b>「···」</b> → 选择 <b>「在浏览器中打开」</b> 或 <b>「用其他应用打开」</b>。</div></noscript>'+
     '<div class="wx-banner" id="hvWxBanner" hidden style="margin-top:12px">检测到微信内嵌页面：如点不开或想体验完整 <b>3D 翻转与播放</b>，请点右上角 <b>「···」</b> → 选择 <b>「在浏览器中打开」</b> 或 <b>「用其他应用打开」</b>。</div>'+
     '<details class="wx-guide"><summary>在微信里打不开或没有反应？</summary><p>微信内置文件预览常会拦截 HTML 互动脚本。请点击右上角 <b>「···」</b>，选择 <b>「在浏览器中打开」</b> 或 <b>「用其他应用打开」</b> 即可完整拆封并旋转纸卡。</p></details>'+
    '</div>'+
   '</div>'+
   '<main class="main-wrap" id="hvMain"><header><small>'+(isPromo?'合作推广卡':'珍藏纸卡')+'</small><h1>'+title+'</h1><p>'+envSub+'</p></header>'+
   '<noscript><div class="wx-banner">微信文件预览模式已禁用脚本：点右上角 <b>「···」</b> → <b>「在浏览器中打开」</b> 即可体验 3D 翻转、换纸张与播放影音。</div></noscript>'+
   '<div class="stage paper-postcard" id="stage" data-stock="'+stock+'" data-orient="'+orient+'" data-book="'+String(isPage)+'"><div class="card" id="card" data-flipped="false">'+
   '<section class="face front">'+mediaFront+'<div class="front-meta"><div><b>'+title+'</b><br><small>'+locationDate+'</small></div><em id="stockTag">'+metaStock[1]+'</em></div><i class="paper-fibre" aria-hidden="true"></i><i class="light"></i><i class="frame"></i></section>'+
   '<section class="face back"><div class="back-head"><span>'+(isPromo?(card.kind==='service-promo'?'在地行家':'精选路线'):'POSTCARD · 游心邮记')+'</span>'+(isPromo?cardPrice(promo.price):stampPostmarkSvg(card.place||''))+'</div><p class="back-msg">'+msg+'</p>'+promoPoints+promoContract+backMedia+promoCta+optInCorner+paperCutout(assets.cutout,positionFor(card))+'<div class="back-foot"><div><strong>'+(advisor||place)+'</strong><br><small style="opacity:.74">游心 ROAMIND</small></div><span class="wax paper-seal">'+mark+'</span></div><i class="paper-fibre" aria-hidden="true"></i><i class="light"></i><i class="frame"></i></section>'+
   '</div></div><p class="tip">拖动查看侧面</p>'+
   '<div class="controls"><button type="button" id="flipBtn">看背面</button>'+STOCKS.map(([k,l])=>'<button type="button" data-s="'+k+'" data-tag="'+l+'" aria-pressed="'+(stock===k)+'">'+l+'</button>').join('')+'<button type="button" id="oriBtn">'+(orient==='portrait'?'切换横版':'切换竖版')+'</button><button type="button" id="sealReplayBtn">重看拆封</button></div>'+
   '<details class="wx-guide"><summary>在微信里无法交互或播放？</summary><p>请点击右上角 <b>「···」</b>，选择 <b>「在浏览器中打开」</b> 或 <b>「用其他应用打开」</b>。</p></details></main>'+
   '<div class="copy-toast" id="hvCopyToast"></div>'+
   '<script>'+
   'const mainEl=document.getElementById("hvMain"),envCheck=document.getElementById("hvEnvOpen"),wxBanner=document.getElementById("hvWxBanner");'+
   'if(mainEl)mainEl.inert=true;'+
   'if(wxBanner&&/MicroMessenger/i.test(navigator.userAgent||""))wxBanner.hidden=false;'+
   'const stage=document.getElementById("stage"),card=document.getElementById("card"),flipBtn=document.getElementById("flipBtn"),oriBtn=document.getElementById("oriBtn"),stockTag=document.getElementById("stockTag");'+
   'const env=document.getElementById("hvEnvelope"),envShell=document.getElementById("hvEnvShell"),waxBtn=document.getElementById("hvWaxBtn"),replayBtn=document.getElementById("sealReplayBtn");'+
   'const vid=document.getElementById("hvVid"),backVid=document.getElementById("hvBackVid"),vbtn=document.getElementById("hvVidBtn"),aud=document.getElementById("hvAud"),abtn=document.getElementById("hvAudFrontBtn"),cta=document.getElementById("hvPromoCta"),toastEl=document.getElementById("hvCopyToast");'+
   'let spin=0,flipped=false,drag=null,sealed=true,gRx=0,gRy=0;'+
   'function fmtClk(s){const n=Math.max(0,Math.floor(Number(s)||0));return Math.floor(n/60)+":"+String(n%60).padStart(2,"0");}'+
   'function playWaxSound(){try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return;const c=new C(),now=c.currentTime,buf=c.createBuffer(1,Math.floor(c.sampleRate*.16),c.sampleRate),d=buf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.sin(Math.PI*i/d.length)*.25;const s=c.createBufferSource();s.buffer=buf;const f=c.createBiquadFilter();f.type="bandpass";f.frequency.setValueAtTime(760,now);f.frequency.exponentialRampToValueAtTime(1680,now+.11);const g=c.createGain();g.gain.setValueAtTime(.22,now);g.gain.exponentialRampToValueAtTime(.001,now+.16);s.connect(f);f.connect(g);g.connect(c.destination);s.onended=()=>c.close().catch(()=>{});s.start(now);const o=c.createOscillator(),og=c.createGain();o.type="triangle";o.frequency.setValueAtTime(220,now);o.frequency.exponentialRampToValueAtTime(92,now+.08);og.gain.setValueAtTime(.14,now);og.gain.exponentialRampToValueAtTime(.001,now+.09);o.connect(og);og.connect(c.destination);o.start(now);o.stop(now+.1);}catch{}}'+
   'function openEnvelope(){if(!sealed)return;sealed=false;if(envCheck)envCheck.checked=true;playWaxSound();env.classList.add("is-opening");setTimeout(()=>{env.classList.add("is-opened");document.body.classList.remove("is-sealed");if(mainEl)mainEl.inert=false;flipBtn.focus({preventScroll:true});},340);}'+
   'function replayEnvelope(){stopMedia();sealed=true;if(envCheck)envCheck.checked=false;if(mainEl)mainEl.inert=true;document.body.classList.add("is-sealed");env.classList.remove("is-opening","is-opened");waxBtn.focus({preventScroll:true});}'+
   'window.openEnvelope=openEnvelope;waxBtn.onclick=e=>{e.preventDefault();e.stopPropagation();openEnvelope();};replayBtn.onclick=replayEnvelope;if(envCheck)envCheck.onchange=()=>{if(envCheck.checked)openEnvelope();};'+
   'let envStart=null;envShell.addEventListener("pointerdown",e=>{envStart={x:e.clientX,y:e.clientY};});envShell.addEventListener("pointermove",e=>{if(envStart&&Math.hypot(e.clientX-envStart.x,e.clientY-envStart.y)>24){envStart=null;openEnvelope();}});envShell.addEventListener("pointerup",e=>{if(envStart){envStart=null;openEnvelope();}});envShell.addEventListener("click",()=>openEnvelope());'+
   'function setH(rx,ry,px,py){const h=Math.min(1,Math.hypot(px-50,py-50)/52);card.style.setProperty("--rx",rx.toFixed(2)+"deg");card.style.setProperty("--ry",ry.toFixed(2)+"deg");card.style.setProperty("--px",px.toFixed(1)+"%");card.style.setProperty("--py",py.toFixed(1)+"%");card.style.setProperty("--hyp",h.toFixed(3));card.style.setProperty("--sx",(-ry*.65).toFixed(1)+"px");card.style.setProperty("--sy",(14+rx*.48).toFixed(1)+"px");}'+
   'function stopMedia(){[vid,backVid,aud].forEach(m=>{if(m&&!m.paused)m.pause()})}document.addEventListener("play",e=>{[vid,backVid,aud].forEach(m=>{if(m&&m!==e.target&&!m.paused)m.pause()})},true);document.addEventListener("visibilitychange",()=>{if(document.hidden)stopMedia()});function flip(d=1){stopMedia();flipped=!flipped;spin+=180*d;card.dataset.flipped=String(flipped);card.classList.remove("is-dragging");if(flipped&&vid&&!vid.paused)vid.pause();if(!flipped&&backVid&&!backVid.paused)backVid.pause();setH(0,spin,flipped?38:62,36);flipBtn.textContent=flipped?"看正面":"看背面";}'+
   'function rest(){card.classList.remove("is-dragging");setH(0,spin,52,44);}'+
   'window.addEventListener("deviceorientation",e=>{if(drag||sealed||e.beta==null||e.gamma==null)return;const tx=Math.max(-6,Math.min(6,(e.beta-42)*-.16)),ty=Math.max(-6,Math.min(6,e.gamma*.18));gRx+=(tx-gRx)*.14;gRy+=(ty-gRy)*.14;setH(gRx,spin+gRy,50+gRy*4.2,48-gRx*4.2);},{passive:true});'+
   'document.querySelectorAll("[data-no-drag]").forEach(el=>{el.addEventListener("pointerdown",e=>e.stopPropagation());el.addEventListener("click",e=>e.stopPropagation());});'+
   'card.addEventListener("pointerdown",e=>{if(e.target.closest("[data-no-drag],video,audio,button")||flipped&&card.querySelector(".back").scrollHeight>card.querySelector(".back").clientHeight)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,t:Date.now(),m:false,dx:0};card.setPointerCapture&&card.setPointerCapture(e.pointerId);card.classList.add("is-dragging");});'+
   'card.addEventListener("pointermove",e=>{const r=card.getBoundingClientRect(),nx=Math.max(0,Math.min(1,(e.clientX-r.left)/Math.max(1,r.width))),ny=Math.max(0,Math.min(1,(e.clientY-r.top)/Math.max(1,r.height)));if(drag&&drag.id===e.pointerId){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.dx=dx;if(Math.hypot(dx,dy)>10)drag.m=true;setH(Math.max(-22,Math.min(22,-dy*.16-(ny-.5)*10)),spin+Math.max(-32,Math.min(32,dx*.2+(nx-.5)*12)),nx*100,ny*100);}else if(e.pointerType==="mouse"&&!drag){setH(-(ny-.5)*18,spin+(nx-.5)*22,nx*100,ny*100);}});'+
   'function end(e){if(!drag||drag.id!==e.pointerId)return;const d=drag;drag=null;try{card.releasePointerCapture&&card.releasePointerCapture(e.pointerId)}catch{}const v=Math.abs(d.dx)/Math.max(1,Date.now()-d.t);if(!d.m)flip(1);else if(Math.abs(d.dx)>60||(v>.45&&Math.abs(d.dx)>32))flip(d.dx>=0?1:-1);else rest();}'+
   'card.addEventListener("pointerup",end);card.addEventListener("pointercancel",()=>{drag=null;rest();});card.addEventListener("pointerleave",e=>{if(e.pointerType==="mouse"&&!drag)rest();});'+
   'flipBtn.onclick=()=>flip(1);'+
   'oriBtn.onclick=()=>{const next=stage.dataset.orient==="portrait"?"landscape":"portrait";stage.dataset.orient=next;oriBtn.textContent=next==="portrait"?"切换横版":"切换竖版";};'+
   'document.querySelectorAll("[data-s]").forEach(b=>b.onclick=()=>{stage.dataset.stock=b.dataset.s;envShell.dataset.stock=b.dataset.s;if(stockTag)stockTag.textContent=b.dataset.tag;document.querySelectorAll("[data-s]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)));});'+
   'if(vid&&vbtn){const syncV=()=>{const on=!vid.paused&&!vid.ended;card.dataset.playingVideo=String(on);vbtn.textContent=on?"❚❚ 暂停":"▶ 播放影像";};const toggleV=e=>{e.stopPropagation();if(vid.paused){vid.muted=false;vid.play().catch(()=>{vid.muted=true;vid.play().catch(()=>{});});}else vid.pause();};vbtn.onclick=toggleV;vid.onclick=e=>{if(!vid.paused)toggleV(e);};vid.addEventListener("play",syncV);vid.addEventListener("pause",syncV);vid.addEventListener("ended",syncV);}'+
   'if(aud&&abtn){const audWrap=abtn.closest(".hv-audio-art")||abtn,lbl=abtn.querySelector("[data-hv-aud-label]"),prog=document.getElementById("hvAudProg"),cur=document.getElementById("hvAudCur"),tot=document.getElementById("hvAudTot");const idleTxt=lbl?lbl.textContent:"播放录音";const syncA=()=>{const p=!aud.paused&&!aud.ended;audWrap.dataset.playing=String(p);if(lbl)lbl.textContent=p?"暂停录音":idleTxt;else abtn.textContent=p?"暂停录音":"播放录音";if(cur)cur.textContent=fmtClk(aud.currentTime);if(tot&&Number.isFinite(aud.duration)&&aud.duration>0)tot.textContent=fmtClk(aud.duration);if(prog&&Number.isFinite(aud.duration)&&aud.duration>0)prog.style.width=Math.min(100,(aud.currentTime/aud.duration)*100)+"%";};abtn.onclick=e=>{e.stopPropagation();if(aud.paused)aud.play().catch(()=>{});else aud.pause();};["play","pause","ended","timeupdate","loadedmetadata"].forEach(ev=>aud.addEventListener(ev,syncA));}'+
   'if(cta){cta.onclick=async e=>{e.stopPropagation();const txt=cta.dataset.copy||"";try{await navigator.clipboard.writeText(txt);toastEl.textContent="咨询信息已复制";}catch{window.prompt("请复制咨询信息",txt);return;}toastEl.classList.add("show");setTimeout(()=>toastEl.classList.remove("show"),2200);};}'+
   '<\/script></body></html>';
 }

 async function exportOfflineHtml(card,onStatus=()=>{}){
  card={...card};
  onStatus('正在生成离线纸卡…','progress');
  const media=await resolveMedia(card);
  const [imageData,videoData,audioData,deckData,cotton,seal,cutout]=await Promise.all([
   media.imageUrl?urlToDataURI(media.imageUrl):'',
   media.videoUrl?urlToDataURI(media.videoUrl):'',
   media.audioUrl?urlToDataURI(media.audioUrl):'',
   media.isAudioCard&&mediaArt['recorder-deck']?urlToDataURI(mediaArt['recorder-deck']):'',
   urlToDataURI(mediaArt['paper-cotton']),urlToDataURI(mediaArt['paper-seal']),
   cutoutImage(cutoutFor(card))
  ]);
  const html=buildOfflineHTML(card,{imageData,videoData,audioData,deckData,isAudioCard:media.isAudioCard,duration:media.duration,cotton,seal,cutout});
  const blob=new Blob([html],{type:'text/html;charset=utf-8'});
  const file={blob,filename:safeName('纸卡-'+card.title)+'.html'};
  if(window.RoamindShare?.exportFiles){
   await RoamindShare.exportFiles([file],{mode:'share',title:card.title+' · 游心 3D 珍藏纸卡'});
  }else{
   const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=file.filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  onStatus('纸卡文件已生成，可用浏览器离线打开。','success');
 }

 function bindInteractiveCard(stage,cardEl,flipBtn,onFlip){
  let drag=null,spin=0,flipped=false;
  cardEl.dataset.flipped='false';
  const setH=(rx,ry,px,py)=>{
   const hyp=Math.min(1,Math.hypot(px-50,py-50)/52);
   cardEl.style.setProperty('--rx',rx.toFixed(2)+'deg');
   cardEl.style.setProperty('--ry',ry.toFixed(2)+'deg');
   cardEl.style.setProperty('--px',px.toFixed(1)+'%');
   cardEl.style.setProperty('--py',py.toFixed(1)+'%');
   cardEl.style.setProperty('--hyp',hyp.toFixed(3));
   cardEl.style.setProperty('--sx',(-ry*.64).toFixed(1)+'px');
   cardEl.style.setProperty('--sy',(14+rx*.46).toFixed(1)+'px');
  };
  const rest=()=>{cardEl.classList.remove('is-dragging');setH(0,spin,54,42)};
  const flip=(dir=1)=>{
   flipped=!flipped;spin+=180*dir;
   cardEl.dataset.flipped=String(flipped);
   window.RoamindTactile?.stamp?.();
   cardEl.classList.remove('is-dragging');
   cardEl.setAttribute('aria-pressed',String(flipped));
   onFlip?.(flipped);
   setH(0,spin,flipped?38:62,38);
   if(flipBtn)flipBtn.textContent=flipped?'看正面':'看背面';
  };
  const moveTilt=(e,start)=>{
   const r=cardEl.getBoundingClientRect();
   const nx=Math.max(0,Math.min(1,(e.clientX-r.left)/Math.max(1,r.width)));
   const ny=Math.max(0,Math.min(1,(e.clientY-r.top)/Math.max(1,r.height)));
   const dx=e.clientX-start.x,dy=e.clientY-start.y;
   setH(Math.max(-22,Math.min(22,-dy*.16-(ny-.5)*10)),spin+Math.max(-32,Math.min(32,dx*.2+(nx-.5)*12)),nx*100,ny*100);
   return {dx,dy};
  };
  cardEl.addEventListener('pointerdown',e=>{
   if(e.button&&e.button!==0)return;
   if(e.target.closest('[data-hv-media-ctl],.hv-back-media,video,audio,button,a,input,textarea'))return;
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,t:Date.now(),moved:false,dx:0};
   cardEl.setPointerCapture?.(e.pointerId);
   cardEl.classList.add('is-dragging');
   moveTilt(e,drag);
  });
  cardEl.addEventListener('pointermove',e=>{
   if(drag&&drag.id===e.pointerId){
    const {dx,dy}=moveTilt(e,drag);drag.dx=dx;if(Math.hypot(dx,dy)>10)drag.moved=true;
   }else if(e.pointerType==='mouse'&&!drag){
    const r=cardEl.getBoundingClientRect();
    const nx=Math.max(0,Math.min(1,(e.clientX-r.left)/Math.max(1,r.width)));
    const ny=Math.max(0,Math.min(1,(e.clientY-r.top)/Math.max(1,r.height)));
    setH(-(ny-.5)*18,spin+(nx-.5)*22,nx*100,ny*100);
   }
  });
  const end=e=>{
   if(!drag||drag.id!==e.pointerId)return;
   const d=drag;drag=null;
   try{cardEl.releasePointerCapture?.(e.pointerId)}catch{}
   const vel=Math.abs(d.dx)/Math.max(1,Date.now()-d.t);
   if(!d.moved)flip(1);
   else if(Math.abs(d.dx)>60||(vel>.45&&Math.abs(d.dx)>32))flip(d.dx>=0?1:-1);
   else rest();
  };
  cardEl.addEventListener('pointerup',end);
  cardEl.addEventListener('pointercancel',()=>{drag=null;rest()});
  cardEl.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'&&!drag)rest()});
  cardEl.addEventListener('keydown',e=>{
   if(e.target===cardEl&&(e.key==='Enter'||e.key===' ')){e.preventDefault();flip(1)}
  });
  let gRx=0,gRy=0;
  const onGyro=e=>{
   if(!cardEl.isConnected){window.removeEventListener('deviceorientation',onGyro);return}
   if(drag||e.beta==null||e.gamma==null)return;
   const tx=Math.max(-6,Math.min(6,(e.beta-42)*-.16));
   const ty=Math.max(-6,Math.min(6,e.gamma*.18));
   gRx+=(tx-gRx)*.14;gRy+=(ty-gRy)*.14;
   setH(gRx,spin+gRy,50+gRy*4.2,48-gRx*4.2);
  };
  window.addEventListener('deviceorientation',onGyro,{passive:true});
  if(flipBtn)flipBtn.onclick=()=>flip(1);
  return {flip,rest,destroy:()=>window.removeEventListener('deviceorientation',onGyro)};
 }

 function openStudio(draft,{existing=false,back,extraHtml='',onExtraBind}={}){
  const stock=normalizeStock(draft.stock||draft.foil);
  const metaStock=stockMeta(stock);
  const card={
   id:draft.id||'',kind:draft.kind||'moment',momentId:draft.momentId||'',bookId:draft.bookId||'',pageId:draft.pageId||'',pageIndex:draft.pageIndex||0,
   title:draft.title||'未命名纸卡',message:draft.message||'',place:draft.place||'',date:draft.date||'',
   mediaKind:draft.mediaKind||'photo',stock,foil:stock,cutout:cutoutFor(draft),cutoutPosition:positionFor(draft),
   orientation:draft.orientation||(draft.kind==='book-page'?'portrait':'landscape'),
   createdAt:draft.createdAt||Date.now(),
   coverUrl:draft.coverUrl||'',coverKey:draft.coverKey||'',videoKey:draft.videoKey||'',audioKey:draft.audioKey||'',
   promo:draft.promo||null,advisor:draft.advisor||draft.promo?.advisor||'',
   attachRoute:draft.attachRoute||null
  };
  const isPage=card.kind==='book-page';
  const isPromo=card.kind==='tour-promo'||card.kind==='service-promo';
  const suggestedRoute=!isPromo?findMatchingRoute(card.place+' '+card.title):null;
  const promoListHtml=isPromo&&card.promo?.highlights?.length?'<ul class="hv-promo-list">'+card.promo.highlights.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'';
  const terms=isPromo?printedTerms(card.promo):'',promoContractHtml=terms?'<p class="hv-promo-contract">'+esc(terms)+'</p>':'';
  const sheetTitle=isPromo?(card.kind==='service-promo'?'行家视频明信片':'路线视频明信片'):(existing?'珍藏明信片':'制作旅行明信片');
  openSheet(sheetTitle,
   '<section class="hv-studio" data-hv-drawer="open"><style>'+window.RoamindFolioAssets.paperCardCSS+'</style>'+
   '<div class="hv-studio-stage-wrap"><div class="hv-stage paper-postcard" data-hv-stage data-stock="'+esc(card.stock)+'" data-orient="'+esc(card.orientation)+'" data-book="'+String(isPage)+'">'+
    '<div class="hv-ambient" aria-hidden="true"></div>'+
    '<div class="hv-card" data-hv-card data-flipped="false" data-playing-video="false" role="button" tabindex="0" aria-pressed="false" aria-label="划动倾斜纸卡，轻点翻面">'+
     '<span class="hv-face hv-front">'+
      '<span class="hv-media" data-hv-front-media><span class="hv-loading">正在生成明信片…</span></span>'+
      '<span class="hv-front-meta"><b data-hv-front-title>'+esc(card.title)+'</b><small data-hv-front-sub>'+esc([card.place,card.date].filter(Boolean).join(' · '))+'</small><em data-hv-stock-tag>'+esc(metaStock[1])+'</em></span>'+
      '<i class="paper-fibre" aria-hidden="true"></i><i class="hv-light" aria-hidden="true"></i><i class="hv-frame" aria-hidden="true"></i>'+
     '</span>'+
     '<span class="hv-face hv-back">'+
      '<span class="hv-back-head"><span>'+(isPromo?(card.kind==='service-promo'?'在地行家':'精选路线'):'POSTCARD · 游心邮记')+'</span>'+stampPostmarkSvg(card.place||card.title)+'</span>'+
      '<p class="hv-back-msg" data-hv-back-msg>'+esc(card.message||'')+'</p>'+
      promoListHtml+promoContractHtml+
      '<div class="hv-back-media" data-hv-back-media></div>'+
      '<div class="hv-optin-badge" data-hv-optin-badge'+(card.attachRoute?'':' hidden')+'><span>相关路线</span><b data-hv-optin-title>'+esc(card.attachRoute?.title||'')+'</b><em data-hv-optin-price>'+(card.attachRoute?.price!=null?cardPrice(card.attachRoute.price):'')+'</em></div>'+
      paperCutout('',card.cutoutPosition)+'<span class="hv-back-foot"><span><b data-hv-foot-name>'+esc(card.advisor||card.place||'')+'</b><small>游心 ROAMIND</small></span><i class="hv-wax paper-seal" data-hv-wax>'+RoamindUI.sign('envelope',19)+'</i></span>'+
      '<i class="paper-fibre" aria-hidden="true"></i><i class="hv-light" aria-hidden="true"></i><i class="hv-frame" aria-hidden="true"></i>'+
     '</span>'+
    '</div>'+
    '<div class="hv-preview-footer"><small class="hv-tip">拖动倾斜 · 轻点翻面</small><div class="hv-stage-btns"><button type="button" class="hv-swap-btn" data-hv-drawer-toggle aria-expanded="true">大屏赏卡</button>'+(!isPromo&&!isPage?'<button type="button" class="hv-swap-btn" data-hv-swap-moment>换素材</button>':'')+'<button type="button" class="hv-flip-btn" data-hv-flip>看背面</button></div></div>'+
   '</div>'+
   '<nav class="hv-studio-tabs" role="tablist" aria-label="明信片定制"><button type="button" data-hv-jump="style" aria-selected="true">纸质版式</button><button type="button" data-hv-jump="cutout" aria-selected="false">背面邮饰</button><button type="button" data-hv-jump="copy" aria-selected="false">写寄语</button></nav></div>'+
   '<div class="hv-studio-scroll">'+
   '<div class="hv-controls-row" data-hv-sec="style" data-active="true">'+
    '<div><p class="hv-field-title">艺术纸张纹理</p><div class="hv-pills hv-pills-stocks" role="group" aria-label="纸张材质">'+STOCKS.map(([k,l])=>'<button type="button" data-hv-stock="'+k+'" aria-pressed="'+(card.stock===k)+'"><i aria-hidden="true"></i><span>'+l+'</span></button>').join('')+'</div></div>'+
    '<div><p class="hv-field-title">明信片方向</p><div class="hv-pills hv-pills-2" role="group" aria-label="版式方向">'+ORIENTS.map(([k,l])=>'<button type="button" data-hv-orient="'+k+'" aria-pressed="'+(card.orientation===k)+'">'+l.replace('纸卡','明信片')+'</button>').join('')+'</div></div>'+
   '</div>'+
   cutoutPicker(card)+
   '<div class="hv-copy-group" data-hv-sec="copy" data-active="false">'+
    '<div class="hv-copy-grid">'+
     '<label class="hv-note-field"><span>正面标题</span><input type="text" maxlength="36" data-hv-title value="'+esc(card.title)+'" placeholder="输入标题"></label>'+
     '<label class="hv-note-field"><span>地点署名</span><input type="text" maxlength="28" data-hv-place value="'+esc(card.place)+'" placeholder="如：大理 · 洱海"></label>'+
    '</div>'+
    '<label class="hv-note-field"><span>'+(isPromo?'推荐语':'背面寄语')+'</span><input type="text" maxlength="80" data-hv-msg value="'+esc(card.message)+'" placeholder="写一句寄给远方的话，翻面即见"></label>'+
    (isPromo?'<label class="hv-note-field"><span>背面署名</span><input type="text" maxlength="40" data-hv-advisor value="'+esc(card.advisor)+'" placeholder="如：苍洱慢行 · 顾问小周"></label>':'')+
    (!isPromo&&suggestedRoute?'<label class="hv-optin-toggle"><input type="checkbox" data-hv-optin '+(card.attachRoute?'checked':'')+'><span>附上同城路线<small>'+esc(suggestedRoute.title)+'</small></span></label>':'')+
   '</div>'+
   (existing?'<button type="button" class="hv-btn hv-btn-danger" data-hv-delete>移出珍藏</button>':'')+
   extraHtml+
   '</div>'+
   '<div class="hv-studio-foot">'+
    '<p class="hv-status" role="status" data-tone="info" aria-live="polite"></p>'+
    '<div class="hv-primary-actions">'+
     '<button type="button" class="hv-btn hv-btn-save" data-hv-save>'+(existing?'保存修改':'存入珍藏')+'</button>'+
     '<button type="button" class="hv-btn hv-btn-html" data-hv-html>分享明信片</button>'+
    '</div>'+
   '</div>'+
   '</section>',
  h=>{
   const root=h.querySelector('.hv-studio'),stage=root.querySelector('[data-hv-stage]'),cardEl=root.querySelector('[data-hv-card]'),flipBtn=root.querySelector('[data-hv-flip]');
   stage.style.setProperty('--paper-cotton','url('+mediaArt['paper-cotton']+')');
   stage.style.setProperty('--paper-seal','url('+mediaArt['paper-seal']+')');
   const frontMedia=root.querySelector('[data-hv-front-media]'),backMedia=root.querySelector('[data-hv-back-media]'),backMsg=root.querySelector('[data-hv-back-msg]');
   const stockTag=root.querySelector('[data-hv-stock-tag]'),status=root.querySelector('.hv-status'),msgInput=root.querySelector('[data-hv-msg]');
   const advisorInput=root.querySelector('[data-hv-advisor]'),footName=root.querySelector('[data-hv-foot-name]');
   const optInBox=root.querySelector('[data-hv-optin]'),optInBadge=root.querySelector('[data-hv-optin-badge]');
   const waxSeal=root.querySelector('[data-hv-wax]');
   const pulseWax=()=>{
    if(!waxSeal)return;
    waxSeal.classList.remove('is-stamping');
    void waxSeal.offsetWidth;
    waxSeal.classList.add('is-stamping');
   };
   const setStatus=(text,tone='info')=>{status.textContent=text;status.dataset.tone=tone};
   const stopHiddenMedia=isFlipped=>{
    const fVid=frontMedia.querySelector('video'),bVid=backMedia.querySelector('video');
    if(isFlipped&&fVid&&!fVid.paused)fVid.pause();
    if(!isFlipped&&bVid&&!bVid.paused)bVid.pause();
    cardEl.dataset.playingVideo='false';
    stage.dataset.playingVideo='false';
    if(isFlipped)setTimeout(pulseWax,240);
   };
   const stopAllMedia=()=>{
    root.querySelectorAll('video,audio').forEach(el=>{try{el.pause()}catch{}});
    cardEl.dataset.playingVideo='false';
    stage.dataset.playingVideo='false';
   };
   const cardCtl=bindInteractiveCard(stage,cardEl,flipBtn,stopHiddenMedia);
   const drawerToggle=root.querySelector('[data-hv-drawer-toggle]');
   const setDrawer=mode=>{
    root.dataset.hvDrawer=mode;
    if(drawerToggle){
     drawerToggle.setAttribute('aria-expanded',String(mode==='open'));
     drawerToggle.textContent=mode==='open'?'大屏赏卡':'展开编辑';
    }
   };
   if(drawerToggle)drawerToggle.onclick=()=>{
    setDrawer(root.dataset.hvDrawer==='collapsed'?'open':'collapsed');
    window.RoamindTactile?.dialTick?.();
   };

   for(const ev of ['pointerdown','pointerup','click'])backMedia.addEventListener(ev,e=>e.stopPropagation());

   const sheetHost=root.closest('#ltSheet')||document.getElementById('ltSheet');
   if(sheetHost){
    const obs=new MutationObserver(()=>{if(!root.isConnected){stopAllMedia();cardCtl.destroy?.();obs.disconnect()}});
    obs.observe(sheetHost,{childList:true,subtree:true});
   }

   resolveMedia(card).then(m=>{
    if(!root.isConnected)return;
    const badge=isPromo?'<span class="hv-promo-pill">'+cardPrice(card.promo?.price)+'</span>':'';
    if(m.isVideo&&m.videoUrl){
     frontMedia.innerHTML='<video playsinline webkit-playsinline loop preload="auto"'+(m.imageUrl?' poster="'+esc(m.imageUrl)+'"':'')+' src="'+esc(m.videoUrl)+'"></video>'+badge+'<div class="hv-video-bar" data-hv-media-ctl="bar"><button type="button" class="hv-mute-pill" data-hv-media-ctl="mute" hidden aria-label="开启声音">开声</button><button type="button" class="hv-play-pill" data-hv-media-ctl="video">▶ 播放</button></div>';
     backMedia.innerHTML='<video controls playsinline webkit-playsinline preload="metadata"'+(m.imageUrl?' poster="'+esc(m.imageUrl)+'"':'')+' src="'+esc(m.videoUrl)+'" data-hv-media-ctl="native"></video>';
     const v=frontMedia.querySelector('video'),btn=frontMedia.querySelector('[data-hv-media-ctl="video"]'),muteBtn=frontMedia.querySelector('[data-hv-media-ctl="mute"]');
     const syncMute=()=>{if(muteBtn){muteBtn.textContent=v.muted?'开声':'静音';muteBtn.setAttribute('aria-label',v.muted?'开启声音':'静音')}};
     const syncV=()=>{
      const playing=!v.paused&&!v.ended;
      cardEl.dataset.playingVideo=String(playing);
      stage.dataset.playingVideo=String(playing);
      btn.textContent=playing?'❚❚ 暂停':'▶ 播放';
      if(muteBtn)muteBtn.hidden=!playing;
      syncMute();
     };
     const togglePlay=async e=>{
      e?.stopPropagation?.();
      window.RoamindTactile?.haptic?.(8);
      if(v.paused||v.ended){
       try{v.muted=false;await v.play();}
       catch{
        try{v.muted=true;await v.play();setStatus('已静音播放影像，轻点「开声」可打开声轨。','info');}
        catch{setStatus('影像暂无法播放，请稍后重试。','warning');}
       }
      }else{v.pause();}
     };
     for(const ev of ['pointerdown','pointerup']){
      btn.addEventListener(ev,e=>e.stopPropagation());
      muteBtn?.addEventListener(ev,e=>e.stopPropagation());
     }
     btn.onclick=togglePlay;
     if(muteBtn)muteBtn.onclick=e=>{e.stopPropagation();v.muted=!v.muted;syncMute();window.RoamindTactile?.dialTick?.()};
     v.addEventListener('pointerdown',e=>{if(!v.paused)e.stopPropagation()});
     v.addEventListener('pointerup',e=>{if(!v.paused)e.stopPropagation()});
     v.addEventListener('click',e=>{if(!v.paused)togglePlay(e)});
     v.addEventListener('play',syncV);v.addEventListener('pause',syncV);v.addEventListener('ended',syncV);
    }else if(m.imageUrl){
     frontMedia.innerHTML='<img src="'+esc(m.imageUrl)+'" alt="'+esc(card.title)+'">'+badge+(m.isAudio&&m.audioUrl?'<button type="button" class="hv-play-pill" data-hv-media-ctl="audio">播放录音</button>':'');
    }else if(m.isAudioCard){
     frontMedia.classList.add('is-audio-wrap');
     frontMedia.innerHTML=audioDeckFront({title:card.title,duration:m.duration,deckUrl:mediaArt['recorder-deck']||'',offline:false,badge});
    }else{
     frontMedia.classList.add('is-text-wrap');
     frontMedia.innerHTML=textStationeryFront({title:card.title,message:card.message,place:card.place,date:card.date,hasAudio:Boolean(m.isAudio&&m.audioUrl),mark:RoamindUI.sign('envelope',14),offline:false,badge});
    }
    if(m.imageUrl||m.isVideo&&m.videoUrl)frontMedia.insertAdjacentHTML('beforeend',petCorners);
    if(m.isAudio&&m.audioUrl){
     backMedia.innerHTML+='<audio controls src="'+esc(m.audioUrl)+'" data-hv-media-ctl="native"></audio>';
     const a=backMedia.querySelector('audio'),abtn=frontMedia.querySelector('[data-hv-media-ctl="audio"]');
     if(a&&abtn){
      const audWrap=abtn.closest('.hv-audio-art')||abtn;
      const lbl=abtn.querySelector('[data-hv-aud-label]');
      const prog=frontMedia.querySelector('[data-hv-aud-prog]');
      const cur=frontMedia.querySelector('[data-hv-aud-cur]');
      const tot=frontMedia.querySelector('[data-hv-aud-tot]');
      const idleTxt=lbl?lbl.textContent:'播放录音';
      const syncA=()=>{
       const playing=!a.paused&&!a.ended;
       audWrap.dataset.playing=String(playing);
       if(lbl)lbl.textContent=playing?'暂停录音':idleTxt;
       else abtn.textContent=playing?'暂停录音':'播放录音';
       if(cur)cur.textContent=formatClock(a.currentTime);
       if(tot&&Number.isFinite(a.duration)&&a.duration>0)tot.textContent=formatClock(a.duration);
       if(prog&&Number.isFinite(a.duration)&&a.duration>0)prog.style.width=Math.min(100,(a.currentTime/a.duration)*100)+'%';
      };
      abtn.addEventListener('pointerdown',e=>e.stopPropagation());
      abtn.onclick=e=>{e.stopPropagation();window.RoamindTactile?.haptic?.(8);if(a.paused)a.play().catch(()=>{});else a.pause()};
      ['play','pause','ended','timeupdate','loadedmetadata'].forEach(ev=>a.addEventListener(ev,syncA));
     }
    }
   }).catch(()=>{if(root.isConnected)frontMedia.innerHTML=textStationeryFront({title:card.title,message:card.message,place:card.place,date:card.date,mark:'游',badge:isPromo?'<span class="hv-promo-pill">'+cardPrice(card.promo?.price)+'</span>':''})});

   const art=stage.querySelector('.paper-cutout'),thumb=root.querySelector('[data-hv-cutout-preview]'),positions=root.querySelector('.hv-paper-positions');
   const cutoutSelect=root.querySelector('[data-hv-cutout]'),cutoutGrid=root.querySelector('[data-hv-cutout-grid]');
   let activeCutoutKit=JournalStudio.keepsakes[card.cutout]?.kit||'paper-keepsakes';
   function renderCutoutGrid(){
    if(!cutoutGrid)return;
    const pieces=JournalStudio.kits[activeCutoutKit]?.pieces||[];
    cutoutGrid.innerHTML='<button type="button" class="hv-cutout-tile" data-hv-cutout-tile="plain" aria-pressed="'+(card.cutout==='plain')+'"><span class="hv-cutout-plain-icon">素</span><span>素纸</span></button>'+
     pieces.map(([id,name])=>'<button type="button" class="hv-cutout-tile" data-hv-cutout-tile="'+esc(id)+'" aria-pressed="'+(card.cutout===id)+'"><img data-hv-cutout-tile-img="'+esc(id)+'" alt=""><span>'+esc(name)+'</span></button>').join('');
    cutoutGrid.querySelectorAll('[data-hv-cutout-tile-img]').forEach(img=>{
     const id=img.dataset.hvCutoutTileImg;
     cutoutImage(id).then(src=>{if(img.isConnected&&src)img.src=src}).catch(()=>{});
    });
    root.querySelectorAll('[data-hv-cutout-kit]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.hvCutoutKit===activeCutoutKit)));
   }
   async function showCutout(){
    const id=card.cutout;
    positions.hidden=id==='plain';
    cutoutGrid?.querySelectorAll('[data-hv-cutout-tile]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.hvCutoutTile===id)));
    for(const img of [art,thumb].filter(Boolean)){img.hidden=true;img.removeAttribute('src')}
    if(id==='plain')return;
    try{
     const src=await cutoutImage(id);if(!root.isConnected||id!==card.cutout)return;
     for(const img of [art,thumb].filter(Boolean)){img.src=src;img.hidden=false}
    }catch(error){if(root.isConnected&&id===card.cutout)setStatus(error.message,'error')}
   }
   root.querySelectorAll('[data-hv-cutout-kit]').forEach(b=>b.onclick=()=>{
    activeCutoutKit=b.dataset.hvCutoutKit;renderCutoutGrid();window.RoamindTactile?.dialTick?.();
   });
   cutoutGrid?.addEventListener('click',e=>{
    const tile=e.target.closest('[data-hv-cutout-tile]');if(!tile)return;
    card.cutout=tile.dataset.hvCutoutTile;
    window.RoamindTactile?.dialTick?.();
    showCutout();if(cardEl.dataset.flipped!=='true')flipBtn.click();
   });
   positions.onclick=e=>{
    const b=e.target.closest('[data-hv-position]');if(!b)return;
    card.cutoutPosition=b.dataset.hvPosition;art.dataset.position=card.cutoutPosition;
    positions.querySelectorAll('button').forEach(item=>item.setAttribute('aria-pressed',String(item===b)));
    if(cardEl.dataset.flipped!=='true')flipBtn.click();
   };
   renderCutoutGrid();
   showCutout();
   // Exclusive single-tab panel switching (eliminates giant stacked menu)
   const scrollArea=root.querySelector('.hv-studio-scroll');
   root.querySelectorAll('[data-hv-jump]').forEach(b=>b.onclick=()=>{
    const key=b.dataset.hvJump;
    if(root.dataset.hvDrawer==='collapsed')setDrawer('open');
    root.querySelectorAll('[data-hv-jump]').forEach(x=>x.setAttribute('aria-selected',String(x===b)));
    scrollArea?.querySelectorAll('[data-hv-sec]').forEach(sec=>{sec.dataset.active=String(sec.dataset.hvSec===key)});
    scrollArea?.scrollTo(0,0);
    if(key==='cutout'&&cardEl.dataset.flipped!=='true')flipBtn.click();
    if(key==='style'&&cardEl.dataset.flipped==='true')flipBtn.click();
    window.RoamindTactile?.dialTick?.();
   });
   const swapBtn=root.querySelector('[data-hv-swap-moment]');
   if(swapBtn)swapBtn.onclick=()=>{
    openVisualMomentPicker('更换片刻素材',m=>{
     openStudio({...card,momentId:m.id,title:m.title||card.title,place:m.place||card.place,date:m.date||card.date,message:m.body&&m.body!==m.title?m.body:card.message,mediaKind:m.type||'photo'},{existing,back,extraHtml,onExtraBind});
    },{back:()=>openStudio(card,{existing,back,extraHtml,onExtraBind})});
   };
   root.querySelectorAll('[data-hv-stock]').forEach(b=>b.onclick=()=>{
    card.stock=normalizeStock(b.dataset.hvStock);card.foil=card.stock;
    stage.dataset.stock=card.stock;
    if(stockTag)stockTag.textContent=stockMeta(card.stock)[1];
    root.querySelectorAll('[data-hv-stock]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
    window.RoamindTactile?.dialTick?.();
   });
   root.querySelectorAll('[data-hv-orient]').forEach(b=>b.onclick=()=>{
    card.orientation=b.dataset.hvOrient;stage.dataset.orient=card.orientation;
    root.querySelectorAll('[data-hv-orient]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
    window.RoamindTactile?.dialTick?.();
   });
   const titleInput=root.querySelector('[data-hv-title]'),placeInput=root.querySelector('[data-hv-place]');
   const frontTitle=root.querySelector('[data-hv-front-title]'),frontSub=root.querySelector('[data-hv-front-sub]');
   if(titleInput){
    titleInput.onfocus=()=>{if(cardEl.dataset.flipped==='true')flipBtn.click()};
    titleInput.oninput=()=>{card.title=titleInput.value.trim()||'未命名纸卡';if(frontTitle)frontTitle.textContent=card.title};
   }
   if(placeInput){
    placeInput.onfocus=()=>{if(cardEl.dataset.flipped==='true')flipBtn.click()};
    placeInput.oninput=()=>{
     card.place=placeInput.value.trim();
     if(frontSub)frontSub.textContent=[card.place,card.date].filter(Boolean).join(' · ');
     if(!card.advisor&&footName)footName.textContent=card.place||'';
    };
   }
   msgInput.onfocus=()=>{if(cardEl.dataset.flipped!=='true')flipBtn.click()};
   msgInput.oninput=()=>{card.message=msgInput.value;backMsg.textContent=card.message.trim()||'把沿途的风与光，印成一张手边纸卡寄给你。'};
   if(advisorInput)advisorInput.oninput=()=>{card.advisor=advisorInput.value.trim();if(footName)footName.textContent=card.advisor||card.place||''};
   if(optInBox&&suggestedRoute){
    optInBox.onchange=()=>{
     card.attachRoute=optInBox.checked?suggestedRoute:null;
     if(optInBadge){
      optInBadge.hidden=!card.attachRoute;
      optInBadge.querySelector('[data-hv-optin-title]').textContent=card.attachRoute?.title||'';
      optInBadge.querySelector('[data-hv-optin-price]').innerHTML=card.attachRoute?.price!=null?cardPrice(card.attachRoute.price):'';
     }
     window.RoamindTactile?.tick?.();
    };
   }
   root.querySelector('[data-hv-save]').onclick=()=>{
    const saved=saveCard(card);
    if(!saved){setStatus('本机空间不足或无法写入。请腾出空间后重新保存。','error');return}
    card.id=saved.id;
    pulseWax();
    window.RoamindTactile?.stamp?.();
    setStatus('纸卡已保存到珍藏。','success');
    toast('已保存',undefined,'success');
   };
   const htmlBtn=root.querySelector('[data-hv-html]');
   htmlBtn.onclick=async()=>{
    htmlBtn.disabled=true;
    pulseWax();
    window.RoamindTactile?.stamp?.();
    try{await exportOfflineHtml(card,setStatus)}
    catch(e){setStatus(e.name==='AbortError'?'已取消导出。':(e.message||'离线纸卡生成失败，请重试。'),e.name==='AbortError'?'neutral':'error')}
    finally{if(htmlBtn.isConnected)htmlBtn.disabled=false}
   };
   const delBtn=root.querySelector('[data-hv-delete]');
   if(delBtn)delBtn.onclick=()=>{
    if(!removeCard(card.id)){setStatus('移出失败，请检查本机空间后重试。','error');return}
    stopAllMedia();cardCtl.destroy?.();closeSheet();toast('已从「珍藏」移出',undefined,'neutral');
   };
   onExtraBind?.(root,setStatus);
  },{back,kind:'holo-vault'});
 }

 function pickPromoVideo(kind,text='',trip=''){
  const s=String(text||'');
  if(kind==='service-promo'){
   if(/扎染|工坊|手作|旅拍|跟拍|人像|写真|妆造|咖啡|茶/.test(s))return 'svc-atelier';
   if(/沙溪|古镇|古桥|巷/.test(s))return 'demo-bridge-live';
   if(/雪山|玉龙|蓝月|丽江/.test(s))return 'xy-valley-film';
   if(/洱海|大理|喜洲|湖/.test(s))return 'demo-erhai-film';
   return 'svc-atelier';
  }
  if(trip==='snow'||/雪山|玉龙|蓝月|丽江/.test(s))return 'xy-valley-film';
  if(trip==='shaxi'||/沙溪|古镇|古桥/.test(s))return 'demo-bridge-live';
  if(trip==='dianxi'||/洱海|大理|喜洲|湖/.test(s))return 'demo-erhai-film';
  return 'townclip';
 }

 function openForTour(p,options={}){
  if(!p)return;
  const coverUrl=(window.TourPosters?.source?.({art:mediaArt},p))||mediaArt[p.image]||mediaArt['tour-poster-lake']||'';
  const videoKey=pickPromoVideo('tour-promo',(p.title||'')+(p.area||''),p.trip||'');
  const highlights=p.days?.length
   ?p.days.map(([t,stop])=>t+' · '+stop).slice(0,3)
   :(p.times||[]).map(([tm,stop])=>tm+' '+stop).slice(0,3);
  const defaultAdvisor=p.supplier?.short||p.supplier?.name||'';
  const advisorSig=window.RoamindAccount?.partnerSignature?.(defaultAdvisor)||defaultAdvisor;
  openStudio({
   kind:'tour-promo',
   title:p.title||'游心精选路线',
   message:p.summary||'',
   place:[p.area||p.place,p.length].filter(Boolean).join(' · '),
   date:p.supplier?.name||'',
   mediaKind:'video',
   stock:'cotton',
   orientation:'portrait',
   coverUrl,
   videoKey,
   advisor:advisorSig,
   promo:{
    badge:p.length||p.kind||'精选路线',
    price:RoamindShareCards.printPrice.catalog(p,'tour'),
    provider:p.supplier?.name||'',
    advisor:advisorSig,
    contract:[p.minimum>1?p.minimum+' 人起成团':'',p.supplier?.cancellationPolicy||''].filter(Boolean).join(' · '),
    highlights,
    refId:p.id,refKind:'tour'
   }
  },options);
 }

 function openForService(o,options={}){
  if(!o)return;
  const {cityLabel}=RoamindUI;
  const cityCn=cityLabel(o.city);
  const coverUrl=mediaArt[o.image]||mediaArt['svc-portrait']||'';
  const videoKey=pickPromoVideo('service-promo',cityCn+(o.place||'')+(o.title||'')+(o.type||''));
  const defaultSvcAdvisor=o.provider||'';
  const svcAdvisorSig=window.RoamindAccount?.partnerSignature?.(defaultSvcAdvisor)||defaultSvcAdvisor;
  openStudio({
   kind:'service-promo',
   title:o.title||'游心在地行家',
   message:o.summary||'',
   place:cityCn+' · '+(o.place||'在地服务'),
   date:o.provider||'',
   mediaKind:'video',
   stock:'linen',
   orientation:'portrait',
   coverUrl,
   videoKey,
   advisor:svcAdvisorSig,
   promo:{
    badge:cityCn+' · 在地行家',
    price:RoamindShareCards.printPrice.catalog(o,'service'),
    provider:o.provider||'在地行家',
    advisor:svcAdvisorSig,
    contract:[o.duration,o.place].filter(Boolean).join(' · ')||'',
    highlights:[o.includes?'包含：'+o.includes:'',o.audience?'适合：'+o.audience:''].filter(Boolean).slice(0,3),
    refId:o.id,refKind:'service'
   }
  },options);
 }

 function openForMoment(m,options={}){
  if(!m)return;
  openStudio({
   kind:'moment',momentId:m.id,title:m.title||'未命名片刻',
   message:m.body&&m.body!==m.title?m.body:'',place:m.place||'',date:m.date||'',
   mediaKind:m.type||'photo',stock:'cotton',orientation:'landscape'
  },options);
 }
 function openForBookPage(book,pageIndex,options={}){
  const p=book?.pages?.[pageIndex]||book?.pages?.[0];
  if(!book||!p)return;
  openStudio({
   kind:'book-page',bookId:book.id,pageId:p.id,pageIndex:Math.max(0,book.pages.indexOf(p)),
   title:p.title||book.title||'手账单页',message:book.summary||p.text||'',
   place:p.place||book.place||'',date:p.date||book.startDate||'',
   mediaKind:'book-page',stock:'kraft',orientation:'portrait'
  },options);
 }

 let unbindVault=null;
 function unmount(){unbindVault?.();unbindVault=null}
 function mount(host,ctx={}){
  unmount();
  let filter='all';
  function render(){
   const all=list();
   const hasMoments=typeof store!=='undefined'&&Boolean(store.moments?.length);
   const shown=all.filter(c=>filter==='all'||(filter==='portrait'?c.orientation==='portrait':filter==='landscape'?c.orientation==='landscape':c.kind===filter));
     host.innerHTML='<section class="hv-vault">'+
      '<header class="hv-vault-head jr-shelf-head jr-library-head"><div class="jr-shelf-scene rm-atelier-hero"><div class="jr-shelf-title"><h1>珍藏</h1>'+(all.length?'<p>'+all.length+' 张纸卡</p>':hasMoments?'<p>将旅途光影印成实体纸卡</p>':'<p>先记录片刻，再制作纸卡。</p>')+'<button type="button" class="hv-vault-new" data-hv-pick-moment>'+(window.RoamindUI?.icon('plus',17)||'')+(hasMoments?'制作纸卡':'记录片刻')+'</button></div><img class="jr-shelf-art hv-envelope-art" src="'+esc(mediaArt['atelier-envelope'])+'" alt="" width="152" height="128" decoding="async"></div></header>'+
      (all.length?'<div class="hv-shelf-bar"><h2>纸卡陈列</h2><small>共 '+shown.length+' 张</small></div><div class="hv-filter-row" role="group" aria-label="筛选珍藏纸卡">'+
       [['all','全部'],['portrait','竖版'],['landscape','横版'],['moment','片刻'],['book-page','手账页']].map(([k,l])=>'<button type="button" data-hv-filter="'+k+'" aria-pressed="'+(filter===k)+'">'+l+'</button>').join('')+
      '</div>':'')+
      (shown.length
       ?'<div class="hv-grid">'+shown.map(c=>{
         const st=stockMeta(c.stock||c.foil);
         const orient=c.orientation==='landscape'?'landscape':'portrait';
         return '<button type="button" class="hv-tile hv-tile--'+orient+'" data-hv-open="'+esc(c.id)+'" data-stock="'+esc(st[0])+'">'+
          '<span class="hv-tile-mat"><em class="hv-tile-tag">'+esc(c.kind==='tour-promo'?'路线推广':c.kind==='service-promo'?'行家名片':c.kind==='book-page'?'手账页':c.mediaKind==='video'||c.mediaKind==='live'?'影像':c.mediaKind==='audio'?'声音':'片刻')+'</em><span class="hv-tile-card"><span class="hv-tile-art" data-hv-thumb="'+esc(c.id)+'"></span><i class="hv-tile-paper" aria-hidden="true"></i></span><span class="hv-tile-orient">'+(orient==='landscape'?'横版':'竖版')+'</span></span>'+
          '<span class="hv-tile-info"><strong>'+esc(c.title)+'</strong><small>'+esc([c.place,st[1]].filter(Boolean).join(' · '))+'</small></span>'+
         '</button>';
        }).join('')+'</div>'
       :all.length?'<div class="hv-empty"><h2>暂无这类纸卡</h2><button type="button" data-hv-filter="all">查看全部纸卡</button></div>':'')+
      '</section>';

   host.querySelectorAll('[data-hv-thumb]').forEach(slot=>{
    const c=get(slot.dataset.hvThumb);if(!c)return;
    resolveMedia(c).then(m=>{
     if(!slot.isConnected)return;
     if(m.imageUrl)slot.innerHTML='<img src="'+esc(m.imageUrl)+'" alt="">';
     else if(m.isAudioCard||c.mediaKind==='audio')slot.innerHTML='<span class="hv-thumb-audio">'+(mediaArt['recorder-deck']?'<img src="'+esc(mediaArt['recorder-deck'])+'" alt="">':'')+'<b>现场声音</b></span>';
     else slot.innerHTML='<span class="hv-thumb-text"><i>游</i><p>'+esc((c.message||c.title||'游心手记').slice(0,32))+'</p></span>';
    }).catch(()=>{});
   });
   host.querySelectorAll('[data-hv-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.hvFilter;window.RoamindTactile?.dialTick?.();render()});
   host.querySelectorAll('[data-hv-open]').forEach(b=>b.onclick=()=>{
    const c=get(b.dataset.hvOpen);
    if(c)openStudio(c,{existing:true});
   });
   host.querySelectorAll('[data-hv-pick-moment]').forEach(b=>b.onclick=()=>{
    openVisualMomentPicker('选择片刻制作纸卡',m=>openForMoment(m));
   });
  }
  const onChange=()=>{if(host.isConnected)render();else window.removeEventListener('roamind:vault-changed',onChange)};
  window.addEventListener('roamind:vault-changed',onChange);
  unbindVault=()=>window.removeEventListener('roamind:vault-changed',onChange);
  render();
 }

 return {list,get,saveCard,removeCard,openStudio,openForMoment,openForBookPage,openForTour,openForService,exportOfflineHtml,buildOfflineHTML,mount,unmount};
})();
