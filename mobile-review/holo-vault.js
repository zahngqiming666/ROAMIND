/* Local 3D Tactile Paper Collector Card Vault ("珍藏") & Offline Playable HTML Card Exporter.
   Restrained museum-grade paper stocks: Cotton Rag (棉卡), Coated Art (铜版纸), Light Kraft (浅色牛皮纸).
   Supports Moment cards (photo/video/live/audio/text) and Journal single-page cards in portrait & landscape. */
window.RoamindVault=(()=>{
 const KEY='roamind.vault.v1',REMOVED_KEY='roamind.vault.removed.v1';
 const STOCKS=[
  ['cotton','棉卡','COTTON RAG 350G'],
  ['coated','铜版纸','COATED ART 300G'],
  ['kraft','浅色牛皮纸','LIGHT KRAFT 320G']
 ];
 const STOCK_MAP={aurora:'cotton',gold:'coated',pearl:'kraft',cotton:'cotton',coated:'coated',kraft:'kraft'};
 const ORIENTS=[['portrait','竖版纸卡'],['landscape','横版纸卡']];
 const normalizeStock=s=>STOCK_MAP[s]||'cotton';
 const stockMeta=s=>STOCKS.find(x=>x[0]===normalizeStock(s))||STOCKS[0];
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const uid=()=>crypto.randomUUID?.()||'hv-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
 const safeName=v=>String(v||'游心珍藏纸卡').replace(/[\u0000-\u001f<>:"/\\|?*]/g,' ').trim().slice(0,60)||'游心珍藏纸卡';
 const isDemo=()=>typeof Client==='undefined'||Client.demo!==false;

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
    message:vid.body||'风起的时候，水面铺满细碎暖光，把这一刻印成纸卡寄给你。',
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
    message:b.summary||p.text||'慢慢走过的每一页纸，都值得留作手边珍藏。',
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
  const out={imageUrl:'',videoUrl:'',audioUrl:'',isVideo:false,isAudio:false,isLive:false,bookPageCanvas:null};
  if(card.kind==='tour-promo'||card.kind==='service-promo'){
   out.imageUrl=card.coverUrl||(card.coverKey&&mediaArt[card.coverKey])||mediaArt['tour-poster-lake']||'';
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
  if(!m)return out;
  if(m.type==='photo'||m.type==='image'){
   out.imageUrl=m.file?await fileURL(m.file):(mediaArt[m.cover]||'');
  }else if(m.type==='video'||m.type==='live'){
   out.isVideo=true;out.isLive=m.type==='live';
   out.imageUrl=m.poster||(mediaArt[m.cover]||'');
   out.videoUrl=m.file?await fileURL(m.file):(mediaArt[m.clip]||'');
  }else if(m.type==='audio'){
   out.isAudio=true;
   out.imageUrl=m.poster||(mediaArt[m.cover]||mediaArt['field-plain']||'');
   out.audioUrl=m.file?await fileURL(m.file):(mediaArt[m.clip]||'');
  }else{
   out.imageUrl=mediaArt['field-plain']||'';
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
  return hit?{id:hit.id,title:hit.title,area:hit.area||hit.place||'',price:hit.yuan?('¥'+hit.yuan+'起'):''}:null;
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
  const options=Object.values(JournalStudio.kits).map(group=>'<optgroup label="'+esc(group.name)+'">'+group.pieces.map(([id,name])=>'<option value="'+id+'"'+(id===card.cutout?' selected':'')+'>'+esc(name)+'</option>').join('')+'</optgroup>').join('');
  return '<div class="hv-paper-picker"><label class="hv-field-title" for="hvPaperCutout">背面纸饰</label><div class="hv-paper-choice"><img alt="" data-hv-cutout-preview hidden><select id="hvPaperCutout" data-hv-cutout><option value="plain"'+(card.cutout==='plain'?' selected':'')+'>素纸</option>'+options+'</select></div>'+
   '<div class="hv-pills hv-paper-positions" role="group" aria-label="纸饰位置"'+(card.cutout==='plain'?' hidden':'')+'>'+Object.entries(cutoutPositions).map(([id,name])=>'<button type="button" data-hv-position="'+id+'" aria-pressed="'+(card.cutoutPosition===id)+'">'+name+'</button>').join('')+'</div></div>';
 }
 const petCorners='<span class="pet-corners" aria-hidden="true"><i></i><i></i><i></i><i></i></span>';
 function paperVariables(cotton,seal){
  return '--paper-cotton:url('+cotton+');--paper-seal:url('+seal+')';
 }
 function paperCutout(url,position){
  return '<img class="paper-cutout" alt="" data-position="'+position+'"'+(url?' src="'+esc(url)+'"':' hidden')+'>';
 }
 function buildOfflineHTML(card,assets){
  const mark=RoamindUI.sign('envelope',25);
  const title=esc(card.title||'游心珍藏纸卡');
  const place=esc(card.place||'沿途一隅');
  const date=esc(card.date||'');
  const msg=esc(card.message||'把沿途的风与光，印成一张手边纸卡寄给你。');
  const stock=normalizeStock(card.stock||card.foil);
  const metaStock=stockMeta(stock);
  const orient=card.orientation==='landscape'?'landscape':'portrait';
  const hasImg=Boolean(assets.imageData);
  const hasVid=Boolean(assets.videoData);
  const hasAud=Boolean(assets.audioData);
  const isPage=card.kind==='book-page';
  const isPromo=card.kind==='tour-promo'||card.kind==='service-promo';
  const promo=isPromo?(card.promo||{}):null;
  const advisor=esc(card.advisor||promo?.advisor||promo?.provider||'');
  const routeBadge=!isPromo&&card.attachRoute?card.attachRoute:null;
  const frontBadge=promo?.price?'<span class="promo-pill">'+esc(promo.price)+(promo.badge?' · '+esc(promo.badge):'')+'</span>':'';
  const mediaFront=hasVid
   ?'<div class="media-wrap"><video id="hvVid" playsinline webkit-playsinline preload="metadata" loop'+(assets.imageData?' poster="'+assets.imageData+'"':'')+' src="'+assets.videoData+'"></video>'+frontBadge+'<button type="button" class="play-pill" id="hvVidBtn" data-no-drag>▶ 播放影像</button>'+petCorners+'</div>'
   :hasImg
    ?'<div class="media-wrap"><img src="'+assets.imageData+'" alt="'+title+'">'+frontBadge+(hasAud?'<button type="button" class="play-pill" id="hvAudFrontBtn" data-no-drag>'+(isPromo?'♪ 向导原声':'♪ 聆听原声')+'</button>':'')+petCorners+'</div>'
    :'<div class="media-wrap text-art"><span class="seal">'+mark+'</span><p>'+msg+'</p></div>';
  const backMedia=(hasVid?'<div class="back-media" data-no-drag><video id="hvBackVid" controls playsinline webkit-playsinline'+(assets.imageData?' poster="'+assets.imageData+'"':'')+' src="'+assets.videoData+'"></video></div>':'')+
   (hasAud?'<div class="back-media" data-no-drag><audio id="hvAud" controls src="'+assets.audioData+'"></audio></div>':'');
  const promoPoints=isPromo&&Array.isArray(promo?.highlights)&&promo.highlights.length
   ?'<ul class="promo-list">'+promo.highlights.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'';
  const promoContract=isPromo&&promo?.contract?'<p class="promo-contract">✓ '+esc(promo.contract)+'</p>':'';
  const copyPayload=isPromo?('【游心核验 · '+String(card.title||'')+'】'+String(promo?.price||'')+'｜'+String(card.advisor||promo?.advisor||promo?.provider||'游心顾问')+'｜想了解最近可订档期与人均报价'):'';
  const promoCta=isPromo?'<button type="button" class="promo-cta" id="hvPromoCta" data-no-drag data-copy="'+esc(copyPayload)+'">'+esc(promo?.ctaLabel||'复制档期口令 · 联系顾问核位')+'</button>':'';
  const optInCorner=routeBadge?'<div class="optin-route" data-no-drag><span>同款灵感</span><b>'+esc(routeBadge.title)+'</b>'+(routeBadge.price?'<em>'+esc(routeBadge.price)+'</em>':'')+'</div>':'';
  const envSub=isPromo?(advisor||'游心合作机构 · 甄选路线'):(place+(date?' · '+date:''));

  return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>'+title+' · 游心 3D 珍藏纸卡</title><style>'+
   '*{box-sizing:border-box}html,body{margin:0;min-height:100%;background:radial-gradient(ellipse at 50% 24%,#1a3127 0%,#0e1d17 65%,#09130f 100%);color:#f6efe2;font-family:"Noto Serif CJK SC","Songti SC","PingFang SC",system-ui,sans-serif;-webkit-font-smoothing:antialiased}'+
   'body{display:flex;flex-direction:column;align-items:center;justify-content:center;padding:22px 14px 34px;gap:14px;overflow-x:hidden}'+
   '.main-wrap{display:flex;flex-direction:column;align-items:center;gap:14px;width:100%;transition:opacity 520ms ease,transform 560ms cubic-bezier(.22,.9,.32,1)}'+
   'body.is-sealed .main-wrap{opacity:.18;transform:translateY(26px) scale(.94);pointer-events:none}'+
   '.env-backdrop{position:fixed;inset:0;z-index:60;display:grid;place-items:center;padding:20px;background:radial-gradient(circle at 50% 32%,rgba(24,46,38,.92),rgba(8,18,14,.97));backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);transition:opacity 520ms ease,visibility 520ms ease}'+
   '.env-backdrop.is-opened{opacity:0;visibility:hidden;pointer-events:none}'+
   '.env-shell{position:relative;width:min(88vw,346px);aspect-ratio:4/2.82;perspective:1100px;touch-action:none;user-select:none;-webkit-user-select:none;transition:transform 540ms cubic-bezier(.22,.88,.32,1),opacity 480ms ease}'+
   '.env-backdrop.is-opened .env-shell{transform:translateY(42px) scale(.92);opacity:0}'+
   '.env-body{position:relative;width:100%;height:100%;border-radius:14px;background:linear-gradient(155deg,#254035,#162a22 72%,#11201a);border:1px solid rgba(226,193,144,.38);box-shadow:0 24px 48px rgba(2,9,6,.72),inset 0 1px 0 rgba(255,244,218,.14);overflow:hidden;display:flex;flex-direction:column;justify-content:flex-end;padding:18px 20px}'+
   '.env-shell[data-stock="kraft"] .env-body{background:linear-gradient(155deg,#dec59d,#c9aa7c);color:#332314;border-color:rgba(128,94,54,.44)}'+
   '.env-flap{position:absolute;left:0;right:0;top:0;height:56%;transform-origin:top center;background:linear-gradient(180deg,#2d4c3f,#1b3228);clip-path:polygon(0 0,100% 0,50% 100%);border-top-left-radius:14px;border-top-right-radius:14px;box-shadow:0 8px 18px rgba(3,10,7,.45);transition:transform 460ms cubic-bezier(.22,.88,.32,1);z-index:3}'+
   '.env-shell[data-stock="kraft"] .env-flap{background:linear-gradient(180deg,#e7d2ae,#cfa974)}'+
   '.env-backdrop.is-opening .env-flap{transform:rotateX(-168deg)}'+
   '.env-wax{position:absolute;left:50%;top:54%;transform:translate(-50%,-50%);z-index:5;width:62px;height:62px;border-radius:50%;border:2px solid rgba(255,222,196,.42);background:radial-gradient(circle at 34% 28%,#d86852,#a33928 62%,#6d2015 100%);color:#fbe5d5;font:700 25px/1 "Noto Serif CJK SC","Songti SC",serif;display:grid;place-items:center;cursor:pointer;box-shadow:0 8px 20px rgba(42,10,6,.62),inset 0 2px 5px rgba(255,228,205,.38);transition:transform 280ms ease,opacity 280ms ease;animation:waxPulse 2.4s ease-in-out infinite}'+
   '.env-backdrop.is-opening .env-wax{transform:translate(-50%,-66%) scale(1.16) rotate(-14deg);opacity:0;animation:none}'+
   '@keyframes waxPulse{0%,100%{box-shadow:0 8px 20px rgba(42,10,6,.62),0 0 0 0 rgba(216,104,82,.38)}50%{box-shadow:0 8px 22px rgba(42,10,6,.62),0 0 0 11px rgba(216,104,82,0)}}'+
   '.env-letter{text-align:center;position:relative;z-index:2;padding-top:34px}'+
   '.env-letter small{display:block;font:600 10px/1.3 system-ui,sans-serif;letter-spacing:.16em;color:#e5c391;opacity:.9}'+
   '.env-shell[data-stock="kraft"] .env-letter small{color:#6d4e2d}'+
   '.env-letter strong{display:block;margin-top:5px;font-size:17px;line-height:1.35;letter-spacing:.04em}'+
   '.env-letter span{display:block;margin-top:4px;font-size:11.5px;opacity:.78}'+
   '.env-hint{margin:16px 0 0;text-align:center;font-size:12px;color:#e4caa2;letter-spacing:.06em}'+
   '.env-wax .rm-sign,.wax .rm-sign,.seal .rm-sign{width:58%;height:58%}.env-letter strong,.env-letter span,.front-meta b{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.env-letter,.front-meta,.back,.main-wrap header{overflow-wrap:anywhere;min-width:0}.front-meta small{overflow-wrap:anywhere}.back>*{flex-shrink:0}.card[data-flipped="true"]{touch-action:pan-y}.env-shell{max-height:68dvh}.env-letter strong{line-height:1.25}.main-wrap header{max-width:100%}'+
   'header{text-align:center}header small{display:inline-block;padding:3px 10px;border-radius:999px;border:1px solid rgba(226,193,144,.32);background:rgba(226,193,144,.08);color:#e6c496;font:600 11px/1.3 system-ui,sans-serif;letter-spacing:.12em}'+
   'header h1{margin:8px 0 2px;font-size:20px;font-weight:600;letter-spacing:.04em}header p{margin:0;color:#b8c7bc;font-size:12px}'+
   '.stage{position:relative;perspective:1300px;width:min(92vw,420px);padding:14px 6px;user-select:none;-webkit-user-select:none}'+
   '.stage[data-orient="portrait"]{width:min(86vw,348px)}'+
   '.card{--rx:0deg;--ry:0deg;--px:58%;--py:36%;--hyp:.22;--sx:0px;--sy:16px;position:relative;width:100%;aspect-ratio:1050/720;transform-style:preserve-3d;transform:rotateX(var(--rx)) rotateY(var(--ry));transition:transform 540ms cubic-bezier(.22,.88,.32,1);cursor:grab;touch-action:none}'+
   '.stage[data-orient="portrait"] .card{aspect-ratio:3/4}'+
   '.card.is-dragging{transition:transform 45ms linear;cursor:grabbing}'+
   '.card[data-flipped="false"] .back{pointer-events:none}.card[data-flipped="true"] .front{pointer-events:none}'+
   '.face{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;border-radius:14px;overflow:hidden;background:#f7f1e3;color:#223229;box-shadow:0 1px 0 rgba(235,225,206,.88),0 2px 0 rgba(206,192,166,.78),0 3px 0 rgba(168,150,122,.5),var(--sx) var(--sy) 28px rgba(2,9,6,.68)}'+
   '.stage[data-stock="coated"] .face{background:#fcfaf5;color:#1e2b24;box-shadow:0 1px 0 rgba(250,248,243,.92),0 2px 0 rgba(218,214,205,.82),var(--sx) var(--sy) 28px rgba(2,9,6,.66)}'+
   '.stage[data-stock="kraft"] .face{background:#ebd9bc;color:#362719;box-shadow:0 1px 0 rgba(226,204,168,.88),0 2px 0 rgba(190,164,126,.78),0 3px 0 rgba(142,118,86,.52),var(--sx) var(--sy) 28px rgba(2,9,6,.68)}'+
   '.front{display:grid;grid-template-rows:minmax(0,1fr) auto}.stage[data-orient="landscape"] .front{grid-template-rows:1fr;grid-template-columns:1.22fr 1fr}'+
   '.stage[data-book="true"][data-orient="portrait"] .front{grid-template-rows:1fr;grid-template-columns:1fr}'+
   '.stage[data-book="true"][data-orient="landscape"] .front{grid-template-columns:1.06fr 1fr}'+
   '.media-wrap{position:relative;width:100%;height:100%;overflow:hidden;background:#162820}.media-wrap img,.media-wrap video{display:block;width:100%;height:100%;object-fit:cover;pointer-events:none}'+
   '.promo-pill{position:absolute;left:10px;top:10px;z-index:10;padding:4px 10px;border-radius:999px;background:rgba(16,33,27,.84);border:1px solid rgba(242,197,159,.45);color:#f7dfb7;font:600 11px/1.2 system-ui,sans-serif;backdrop-filter:blur(6px)}'+
   '.stage[data-book="true"] .media-wrap{padding:10px;background:transparent}.stage[data-book="true"] .media-wrap img{object-fit:contain;border-radius:6px;box-shadow:0 4px 14px rgba(26,22,16,.18)}'+
   '.media-wrap.text-art{display:grid;place-items:center;padding:24px;text-align:center;background:transparent;color:inherit}'+
   '.media-wrap.text-art .seal{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;background:radial-gradient(circle at 35% 30%,#c8604c,#9b3828 70%,#6f2318);color:#fae0cf;font:700 20px serif;box-shadow:0 3px 8px rgba(72,24,16,.32)}'+
   '.play-pill{position:absolute;right:12px;bottom:12px;z-index:12;min-height:34px;padding:6px 13px;border-radius:999px;border:1px solid rgba(255,244,218,.55);background:rgba(16,33,27,.84);color:#f8edd8;font:600 12px/1.2 system-ui,sans-serif;cursor:pointer;pointer-events:auto;touch-action:auto;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}'+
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
   '.optin-route span{padding:1px 6px;border-radius:999px;background:#243e33;color:#f5dfb8;font-size:10px}.optin-route b{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.optin-route em{font-style:normal;font-weight:700;color:#8a492a}'+
   '.back-media{position:relative;z-index:12;pointer-events:auto;touch-action:auto}.back-media video{width:100%;max-height:140px;border-radius:8px;background:#101e18;pointer-events:auto}.back-media audio{width:100%;height:36px;pointer-events:auto}'+
   '.back-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;padding-top:7px;border-top:1px dashed rgba(154,132,96,.42)}'+
   '.wax{width:34px;height:34px;border-radius:50%;display:grid;place-items:center;flex:none;background:radial-gradient(circle at 35% 30%,#c8604c,#9c3929 65%,#6e2217);color:#fbe0cf;font:700 14px serif;box-shadow:0 3px 8px rgba(70,22,14,.32)}'+
   '.grain,.light,.frame{position:absolute;inset:0;pointer-events:none;border-radius:inherit;z-index:4}'+
   '.stage[data-stock="cotton"] .light{opacity:calc(.12 + var(--hyp) * .18);background:radial-gradient(circle at var(--px) var(--py),rgba(255,252,244,.55) 0%,rgba(246,236,216,.14) 36%,transparent 72%)}'+
   '.stage[data-stock="cotton"] .frame{box-shadow:inset 0 0 0 1px rgba(176,154,122,.42),inset 0 0 0 6px rgba(247,241,227,.35),inset 0 0 0 7px rgba(176,154,122,.2)}'+
   '.stage[data-stock="coated"] .light{mix-blend-mode:soft-light;opacity:calc(.26 + var(--hyp) * .42);background-image:linear-gradient(120deg,transparent 24%,rgba(255,255,255,.52) 48%,rgba(255,252,246,.22) 56%,transparent 76%);background-size:220% 220%;background-position:calc(var(--px) * 1.15) calc(var(--py) * 1.15)}'+
   '.stage[data-stock="coated"] .frame{box-shadow:inset 0 0 0 1px rgba(206,198,184,.58),inset 0 1px 0 rgba(255,255,255,.72)}'+
   '.stage[data-stock="kraft"] .light{opacity:calc(.1 + var(--hyp) * .16);background:radial-gradient(circle at var(--px) var(--py),rgba(255,246,228,.42) 0%,transparent 68%)}'+
   '.stage[data-stock="kraft"] .frame{box-shadow:inset 0 0 0 1px rgba(138,108,72,.38),inset 0 0 0 5px rgba(235,217,188,.28),inset 0 0 0 6px rgba(138,108,72,.18)}'+
   '.controls{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;max-width:420px}'+
   '.controls button{padding:8px 13px;border-radius:999px;border:1px solid rgba(226,193,144,.32);background:rgba(24,46,38,.86);color:#f4ead6;font:600 12px/1.2 system-ui,sans-serif;cursor:pointer}'+
   '.controls button[aria-pressed="true"]{background:#f2c59f;color:#1a3126;border-color:transparent}'+
   '.tip{font-size:11.5px;color:rgba(232,212,180,.74);text-align:center;margin:0}'+
   '.copy-toast{position:fixed;bottom:22px;left:50%;transform:translateX(-50%);padding:8px 14px;border-radius:999px;background:rgba(16,33,27,.94);border:1px solid rgba(242,197,159,.48);color:#f7e2bc;font-size:12px;opacity:0;pointer-events:none;transition:opacity 200ms ease;z-index:80}'+
   '.copy-toast.show{opacity:1}'+
   (window.RoamindFolioAssets?.paperCardCSS||'')+'</style></head><body class="is-sealed" style="'+esc(paperVariables(assets.cotton||'',assets.seal||''))+'">'+
   '<div class="env-backdrop" id="hvEnvelope" role="dialog" aria-label="拆开游心火漆信封">'+
    '<div><div class="env-shell" id="hvEnvShell" data-stock="'+stock+'">'+
     '<div class="env-flap" aria-hidden="true"></div>'+
     '<button type="button" class="env-wax paper-seal" id="hvWaxBtn" aria-label="划开火漆拆封纸卡">'+mark+'</button>'+
     '<div class="env-body paper-envelope"><div class="env-letter"><small>ROAMIND · 游心火漆邮笺</small><strong>'+title+'</strong><span>'+envSub+'</span></div></div>'+
    '</div><p class="env-hint">轻点或向右轻划火漆印 · 拆封 3D 立体纸卡</p></div>'+
   '</div>'+
   '<main class="main-wrap" inert><header><small>'+(isPromo?'ROAMIND · 游心甄选 3D 推广卡':'ROAMIND · 游心 3D 珍藏纸卡')+'</small><h1>'+title+'</h1><p>'+envSub+'</p></header>'+
   '<div class="stage paper-postcard" id="stage" data-stock="'+stock+'" data-orient="'+orient+'" data-book="'+String(isPage)+'"><div class="card" id="card" data-flipped="false">'+
   '<section class="face front">'+mediaFront+'<div class="front-meta"><div><b>'+title+'</b><br><small>'+place+(date?' · '+date:'')+'</small></div><em id="stockTag">'+metaStock[2]+'</em></div><i class="paper-fibre" aria-hidden="true"></i><i class="light"></i><i class="frame"></i></section>'+
   '<section class="face back"><div class="back-head"><span>'+(isPromo?(card.kind==='service-promo'?'LOCAL EXPERT · 在地行家':'CURATED ROUTE · 游心精选'):'POST CARD · 旅途寄语')+'</span><span>'+(promo?.price?esc(promo.price):date)+'</span></div><p class="back-msg">'+msg+'</p>'+promoPoints+promoContract+backMedia+promoCta+optInCorner+paperCutout(assets.cutout,positionFor(card))+'<div class="back-foot"><div><strong>'+(advisor||place)+'</strong><br><small style="opacity:.74">游心 ROAMIND · '+(isPromo?'核验合作推广纸卡':'离线珍藏纸卡')+'</small></div><span class="wax paper-seal">'+mark+'</span></div><i class="paper-fibre" aria-hidden="true"></i><i class="light"></i><i class="frame"></i></section>'+
   '</div></div><p class="tip">指尖轻划或轻倾手机观察纸张微光 · 轻点翻转正反面</p>'+
   '<div class="controls"><button type="button" id="flipBtn">翻转背面 ↻</button>'+STOCKS.map(([k,l,t])=>'<button type="button" data-s="'+k+'" data-tag="'+t+'" aria-pressed="'+(stock===k)+'">'+l+'</button>').join('')+'<button type="button" id="oriBtn">'+(orient==='portrait'?'切换横版':'切换竖版')+'</button><button type="button" id="sealReplayBtn">重看拆封</button></div></main>'+
   '<div class="copy-toast" id="hvCopyToast"></div>'+
   '<script>'+
   'const stage=document.getElementById("stage"),card=document.getElementById("card"),flipBtn=document.getElementById("flipBtn"),oriBtn=document.getElementById("oriBtn"),stockTag=document.getElementById("stockTag");'+
   'const env=document.getElementById("hvEnvelope"),envShell=document.getElementById("hvEnvShell"),waxBtn=document.getElementById("hvWaxBtn"),replayBtn=document.getElementById("sealReplayBtn");'+
   'const vid=document.getElementById("hvVid"),backVid=document.getElementById("hvBackVid"),vbtn=document.getElementById("hvVidBtn"),aud=document.getElementById("hvAud"),abtn=document.getElementById("hvAudFrontBtn"),cta=document.getElementById("hvPromoCta"),toastEl=document.getElementById("hvCopyToast");'+
   'let spin=0,flipped=false,drag=null,sealed=true,gRx=0,gRy=0;'+
   'function playWaxSound(){try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return;const c=new C(),now=c.currentTime,buf=c.createBuffer(1,Math.floor(c.sampleRate*.16),c.sampleRate),d=buf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.sin(Math.PI*i/d.length)*.25;const s=c.createBufferSource();s.buffer=buf;const f=c.createBiquadFilter();f.type="bandpass";f.frequency.setValueAtTime(760,now);f.frequency.exponentialRampToValueAtTime(1680,now+.11);const g=c.createGain();g.gain.setValueAtTime(.22,now);g.gain.exponentialRampToValueAtTime(.001,now+.16);s.connect(f);f.connect(g);g.connect(c.destination);s.onended=()=>c.close().catch(()=>{});s.start(now);const o=c.createOscillator(),og=c.createGain();o.type="triangle";o.frequency.setValueAtTime(220,now);o.frequency.exponentialRampToValueAtTime(92,now+.08);og.gain.setValueAtTime(.14,now);og.gain.exponentialRampToValueAtTime(.001,now+.09);o.connect(og);og.connect(c.destination);o.start(now);o.stop(now+.1);}catch{}}'+
   'function openEnvelope(){if(!sealed)return;sealed=false;playWaxSound();env.classList.add("is-opening");setTimeout(()=>{env.classList.add("is-opened");document.body.classList.remove("is-sealed");document.querySelector("main").inert=false;flipBtn.focus({preventScroll:true});},340);}'+
   'function replayEnvelope(){stopMedia();sealed=true;document.querySelector("main").inert=true;document.body.classList.add("is-sealed");env.classList.remove("is-opening","is-opened");waxBtn.focus({preventScroll:true});}'+
   'window.openEnvelope=openEnvelope;waxBtn.onclick=openEnvelope;replayBtn.onclick=replayEnvelope;'+
   'let envStart=null;envShell.addEventListener("pointerdown",e=>{envStart={x:e.clientX,y:e.clientY};});envShell.addEventListener("pointermove",e=>{if(envStart&&Math.hypot(e.clientX-envStart.x,e.clientY-envStart.y)>28){envStart=null;openEnvelope();}});envShell.addEventListener("pointerup",()=>{envStart=null;});'+
   'function setH(rx,ry,px,py){const h=Math.min(1,Math.hypot(px-50,py-50)/52);card.style.setProperty("--rx",rx.toFixed(2)+"deg");card.style.setProperty("--ry",ry.toFixed(2)+"deg");card.style.setProperty("--px",px.toFixed(1)+"%");card.style.setProperty("--py",py.toFixed(1)+"%");card.style.setProperty("--hyp",h.toFixed(3));card.style.setProperty("--sx",(-ry*.65).toFixed(1)+"px");card.style.setProperty("--sy",(14+rx*.48).toFixed(1)+"px");}'+
   'function stopMedia(){[vid,backVid,aud].forEach(m=>{if(m&&!m.paused)m.pause()})}document.addEventListener("play",e=>{[vid,backVid,aud].forEach(m=>{if(m&&m!==e.target&&!m.paused)m.pause()})},true);document.addEventListener("visibilitychange",()=>{if(document.hidden)stopMedia()});function flip(d=1){stopMedia();flipped=!flipped;spin+=180*d;card.dataset.flipped=String(flipped);card.classList.remove("is-dragging");if(flipped&&vid&&!vid.paused)vid.pause();if(!flipped&&backVid&&!backVid.paused)backVid.pause();setH(0,spin,flipped?38:62,36);flipBtn.textContent=flipped?"翻回正面 ↺":"翻转背面 ↻";}'+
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
   'if(vid&&vbtn){const syncV=()=>{vbtn.textContent=vid.paused?"▶ 播放影像":"❚❚ 暂停";};vbtn.onclick=e=>{e.stopPropagation();if(vid.paused)vid.play().catch(()=>{});else vid.pause();};vid.addEventListener("play",syncV);vid.addEventListener("pause",syncV);vid.addEventListener("ended",syncV);}'+
   'if(aud&&abtn){const syncA=()=>{abtn.textContent=aud.paused?"'+(isPromo?'♪ 向导原声':'♪ 聆听原声')+'":"❚❚ 暂停原声";};abtn.onclick=e=>{e.stopPropagation();if(aud.paused)aud.play().catch(()=>{});else aud.pause();};aud.addEventListener("play",syncA);aud.addEventListener("pause",syncA);aud.addEventListener("ended",syncA);}'+
   'if(cta){cta.onclick=async e=>{e.stopPropagation();const txt=cta.dataset.copy||"";try{await navigator.clipboard.writeText(txt);toastEl.textContent="档期口令已复制";}catch{window.prompt("长按复制档期咨询口令",txt);return;}toastEl.classList.add("show");setTimeout(()=>toastEl.classList.remove("show"),2200);};}'+
   '<\/script></body></html>';
 }

 async function exportOfflineHtml(card,onStatus=()=>{}){
  card={...card};
  onStatus('正在内嵌影像与音频生成离线 3D 纸卡…','progress');
  const media=await resolveMedia(card);
  const [imageData,videoData,audioData,cotton,seal,cutout]=await Promise.all([
   media.imageUrl?urlToDataURI(media.imageUrl):'',
   media.videoUrl?urlToDataURI(media.videoUrl):'',
   media.audioUrl?urlToDataURI(media.audioUrl):'',
   urlToDataURI(mediaArt['paper-cotton']),urlToDataURI(mediaArt['paper-seal']),
   cutoutImage(cutoutFor(card))
  ]);
  const html=buildOfflineHTML(card,{imageData,videoData,audioData,cotton,seal,cutout});
  const blob=new Blob([html],{type:'text/html;charset=utf-8'});
  const file={blob,filename:safeName('游心3D纸卡-'+card.title)+'.html'};
  if(window.RoamindShare?.exportFiles){
   await RoamindShare.exportFiles([file],{mode:'share',title:card.title+' · 游心 3D 珍藏纸卡'});
  }else{
   const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=file.filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  onStatus('离线 3D 纸卡 HTML 已生成，任意浏览器直接打开即可倾斜翻面并播放影音。','success');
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
   if(flipBtn)flipBtn.textContent=flipped?'翻回正面 ↺':'翻转看背面 ↻';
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
   title:draft.title||'未命名珍藏',message:draft.message||'',place:draft.place||'',date:draft.date||'',
   mediaKind:draft.mediaKind||'photo',stock,foil:stock,cutout:cutoutFor(draft),cutoutPosition:positionFor(draft),
   orientation:draft.orientation||(draft.kind==='book-page'?'portrait':'landscape'),
   createdAt:draft.createdAt||Date.now(),
   coverUrl:draft.coverUrl||'',coverKey:draft.coverKey||'',audioKey:draft.audioKey||'',
   promo:draft.promo||null,advisor:draft.advisor||draft.promo?.advisor||'',
   attachRoute:draft.attachRoute||null
  };
  const isPage=card.kind==='book-page';
  const isPromo=card.kind==='tour-promo'||card.kind==='service-promo';
  const suggestedRoute=!isPromo?findMatchingRoute(card.place+' '+card.title):null;
  const promoListHtml=isPromo&&card.promo?.highlights?.length?'<ul class="hv-promo-list">'+card.promo.highlights.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'';
  const promoContractHtml=isPromo&&card.promo?.contract?'<p class="hv-promo-contract">✓ '+esc(card.promo.contract)+'</p>':'';
  const sheetTitle=isPromo?(card.kind==='service-promo'?'3D 在地行家名片卡':'3D 精选路线推广卡'):(existing?'珍藏 3D 纸卡':'制作 3D 纸卡');
  openSheet(sheetTitle,
   '<section class="hv-studio"><style>'+window.RoamindFolioAssets.paperCardCSS+'</style>'+
   '<div class="hv-stage paper-postcard" data-hv-stage data-stock="'+esc(card.stock)+'" data-orient="'+esc(card.orientation)+'" data-book="'+String(isPage)+'">'+
    '<div class="hv-ambient" aria-hidden="true"></div>'+
    '<div class="hv-card" data-hv-card data-flipped="false" role="button" tabindex="0" aria-pressed="false" aria-label="划动倾斜纸卡，轻点翻面">'+
     '<span class="hv-face hv-front">'+
      '<span class="hv-media" data-hv-front-media><span class="hv-loading">正在渲染纸卡…</span></span>'+
      '<span class="hv-front-meta"><b>'+esc(card.title)+'</b><small>'+esc([card.place,card.promo?.price||card.date].filter(Boolean).join(' · ')||'游心旅途珍藏')+'</small><em data-hv-stock-tag>'+esc(metaStock[2])+'</em></span>'+
      '<i class="paper-fibre" aria-hidden="true"></i><i class="hv-light" aria-hidden="true"></i><i class="hv-frame" aria-hidden="true"></i>'+
     '</span>'+
     '<span class="hv-face hv-back">'+
      '<span class="hv-back-head"><span>'+(isPromo?(card.kind==='service-promo'?'LOCAL EXPERT · 在地行家':'CURATED ROUTE · 游心精选'):'POST CARD · 旅途寄语')+'</span><span>'+esc(card.promo?.price||card.date)+'</span></span>'+
      '<p class="hv-back-msg" data-hv-back-msg>'+esc(card.message||'把沿途的风与光，印成一张手边纸卡寄给你。')+'</p>'+
      promoListHtml+promoContractHtml+
      '<div class="hv-back-media" data-hv-back-media></div>'+
      '<div class="hv-optin-badge" data-hv-optin-badge'+(card.attachRoute?'':' hidden')+'><span>同款灵感</span><b data-hv-optin-title>'+esc(card.attachRoute?.title||'')+'</b><em data-hv-optin-price>'+esc(card.attachRoute?.price||'')+'</em></div>'+
      paperCutout('',card.cutoutPosition)+'<span class="hv-back-foot"><span><b data-hv-foot-name>'+esc(card.advisor||card.place||'沿途一隅')+'</b><small>'+(isPromo?'游心 ROAMIND · 核验推广纸卡':'游心 ROAMIND · 立体珍藏纸卡')+'</small></span><i class="hv-wax paper-seal">'+RoamindUI.sign('envelope',19)+'</i></span>'+
      '<i class="paper-fibre" aria-hidden="true"></i><i class="hv-light" aria-hidden="true"></i><i class="hv-frame" aria-hidden="true"></i>'+
     '</span>'+
    '</div>'+
    '<div class="hv-preview-footer"><small class="hv-tip">轻拖纸卡，看纸面的光影</small><button type="button" class="hv-flip-btn" data-hv-flip>翻转看背面 ↻</button></div>'+
   '</div>'+
   '<div class="hv-controls-row">'+
    '<div><p class="hv-field-title">纸张材质</p><div class="hv-pills" role="group" aria-label="纸张材质">'+STOCKS.map(([k,l])=>'<button type="button" data-hv-stock="'+k+'" aria-pressed="'+(card.stock===k)+'"><i aria-hidden="true"></i>'+l+'</button>').join('')+'</div></div>'+
    '<div><p class="hv-field-title">卡片方向</p><div class="hv-pills hv-pills-2" role="group" aria-label="版式方向">'+ORIENTS.map(([k,l])=>'<button type="button" data-hv-orient="'+k+'" aria-pressed="'+(card.orientation===k)+'">'+l+'</button>').join('')+'</div></div>'+
   '</div>'+
   cutoutPicker(card)+
   '<label class="hv-note-field"><span>'+(isPromo?'推荐语 / 档期亮点':'背面寄语')+'</span><input type="text" maxlength="80" data-hv-msg value="'+esc(card.message)+'" placeholder="写一句给远方或未来自己的话…"></label>'+
   (isPromo?'<label class="hv-note-field"><span>合作顾问 / 旅行社署名（印在纸卡背面）</span><input type="text" maxlength="40" data-hv-advisor value="'+esc(card.advisor)+'" placeholder="如：苍洱慢行 · 顾问小周 / 微信联系"></label>':'')+
   (!isPromo&&suggestedRoute?'<label class="hv-optin-toggle"><input type="checkbox" data-hv-optin '+(card.attachRoute?'checked':'')+'><span>背面附带同款角标「'+esc(suggestedRoute.title)+'」<small>默认关闭 · 勾选后朋友翻面可见同款路线灵感</small></span></label>':'')+
   '<div class="hv-primary-actions">'+
    '<button type="button" class="hv-btn hv-btn-save" data-hv-save>'+(existing?'更新「珍藏」纸卡':'存入「珍藏」')+'</button>'+
    '<button type="button" class="hv-btn hv-btn-html" data-hv-html>'+(isPromo?'导出 3D 火漆推广卡 HTML（发微信私域）':'导出离线 3D 火漆信封纸卡 HTML')+'</button>'+
   '</div>'+
   (existing?'<button type="button" class="hv-btn hv-btn-danger" data-hv-delete>移出「珍藏」</button>':'')+
   '<p class="hv-status" role="status" data-tone="info" aria-live="polite"></p>'+
   extraHtml+
   '</section>',
  h=>{
   const root=h.querySelector('.hv-studio'),stage=root.querySelector('[data-hv-stage]'),cardEl=root.querySelector('[data-hv-card]'),flipBtn=root.querySelector('[data-hv-flip]');
   stage.style.setProperty('--paper-cotton','url('+mediaArt['paper-cotton']+')');
   stage.style.setProperty('--paper-seal','url('+mediaArt['paper-seal']+')');
   const frontMedia=root.querySelector('[data-hv-front-media]'),backMedia=root.querySelector('[data-hv-back-media]'),backMsg=root.querySelector('[data-hv-back-msg]');
   const stockTag=root.querySelector('[data-hv-stock-tag]'),status=root.querySelector('.hv-status'),msgInput=root.querySelector('[data-hv-msg]');
   const advisorInput=root.querySelector('[data-hv-advisor]'),footName=root.querySelector('[data-hv-foot-name]');
   const optInBox=root.querySelector('[data-hv-optin]'),optInBadge=root.querySelector('[data-hv-optin-badge]');
   const setStatus=(text,tone='info')=>{status.textContent=text;status.dataset.tone=tone};
   const stopHiddenMedia=isFlipped=>{
    const fVid=frontMedia.querySelector('video'),bVid=backMedia.querySelector('video');
    if(isFlipped&&fVid&&!fVid.paused)fVid.pause();
    if(!isFlipped&&bVid&&!bVid.paused)bVid.pause();
   };
   const stopAllMedia=()=>{root.querySelectorAll('video,audio').forEach(el=>{try{el.pause()}catch{}})};
   const cardCtl=bindInteractiveCard(stage,cardEl,flipBtn,stopHiddenMedia);

   for(const ev of ['pointerdown','pointerup','click'])backMedia.addEventListener(ev,e=>e.stopPropagation());

   const sheetHost=root.closest('#ltSheet')||document.getElementById('ltSheet');
   if(sheetHost){
    const obs=new MutationObserver(()=>{if(!root.isConnected){stopAllMedia();cardCtl.destroy?.();obs.disconnect()}});
    obs.observe(sheetHost,{childList:true,subtree:true});
   }

   resolveMedia(card).then(m=>{
    if(!root.isConnected)return;
    const badge=isPromo&&card.promo?.price?'<span class="hv-promo-pill">'+esc(card.promo.price)+'</span>':'';
    if(m.isVideo&&m.videoUrl){
     frontMedia.innerHTML='<video playsinline webkit-playsinline loop preload="metadata"'+(m.imageUrl?' poster="'+esc(m.imageUrl)+'"':'')+' src="'+esc(m.videoUrl)+'"></video>'+badge+'<button type="button" class="hv-play-pill" data-hv-media-ctl="video">▶ 播放影像</button>';
     backMedia.innerHTML='<video controls playsinline webkit-playsinline'+(m.imageUrl?' poster="'+esc(m.imageUrl)+'"':'')+' src="'+esc(m.videoUrl)+'" data-hv-media-ctl="native"></video>';
     const v=frontMedia.querySelector('video'),btn=frontMedia.querySelector('[data-hv-media-ctl="video"]');
     const syncV=()=>{btn.textContent=v.paused?'▶ 播放影像':'❚❚ 暂停'};
     btn.addEventListener('pointerdown',e=>e.stopPropagation());
     btn.onclick=e=>{e.stopPropagation();window.RoamindTactile?.haptic?.(8);if(v.paused)v.play().catch(()=>{});else v.pause()};
     v.addEventListener('play',syncV);v.addEventListener('pause',syncV);v.addEventListener('ended',syncV);
    }else if(m.imageUrl){
     frontMedia.innerHTML='<img src="'+esc(m.imageUrl)+'" alt="'+esc(card.title)+'">'+badge+(m.isAudio&&m.audioUrl?'<button type="button" class="hv-play-pill" data-hv-media-ctl="audio">'+(isPromo?'♪ 向导原声':'♪ 聆听原声')+'</button>':'');
    }else{
     frontMedia.innerHTML='<div class="hv-text-art"><span>游</span><p>'+esc(card.message||card.title)+'</p></div>';
    }
    if(m.imageUrl||m.isVideo&&m.videoUrl)frontMedia.insertAdjacentHTML('beforeend',petCorners);
    if(m.isAudio&&m.audioUrl){
     backMedia.innerHTML+='<audio controls src="'+esc(m.audioUrl)+'" data-hv-media-ctl="native"></audio>';
     const a=backMedia.querySelector('audio'),abtn=frontMedia.querySelector('[data-hv-media-ctl="audio"]');
     if(a&&abtn){
      const syncA=()=>{abtn.textContent=a.paused?(isPromo?'♪ 向导原声':'♪ 聆听原声'):'❚❚ 暂停原声'};
      abtn.addEventListener('pointerdown',e=>e.stopPropagation());
      abtn.onclick=e=>{e.stopPropagation();window.RoamindTactile?.haptic?.(8);if(a.paused)a.play().catch(()=>{});else a.pause()};
      a.addEventListener('play',syncA);a.addEventListener('pause',syncA);a.addEventListener('ended',syncA);
     }
    }
   }).catch(()=>{if(root.isConnected)frontMedia.innerHTML='<div class="hv-text-art"><span>游</span><p>'+esc(card.title)+'</p></div>'});

   const art=stage.querySelector('.paper-cutout'),thumb=root.querySelector('[data-hv-cutout-preview]'),positions=root.querySelector('.hv-paper-positions');
   async function showCutout(){
    const id=card.cutout;
    positions.hidden=id==='plain';
    for(const img of [art,thumb]){img.hidden=true;img.removeAttribute('src')}
    if(id==='plain')return;
    try{
     const src=await cutoutImage(id);if(!root.isConnected||id!==card.cutout)return;
     for(const img of [art,thumb]){img.src=src;img.hidden=false}
    }catch(error){if(root.isConnected&&id===card.cutout)setStatus(error.message,'error')}
   }
   root.querySelector('[data-hv-cutout]').onchange=e=>{
    card.cutout=e.target.value;showCutout();if(cardEl.dataset.flipped!=='true')flipBtn.click();
   };
   positions.onclick=e=>{
    const b=e.target.closest('[data-hv-position]');if(!b)return;
    card.cutoutPosition=b.dataset.hvPosition;art.dataset.position=card.cutoutPosition;
    positions.querySelectorAll('button').forEach(item=>item.setAttribute('aria-pressed',String(item===b)));
    if(cardEl.dataset.flipped!=='true')flipBtn.click();
   };
   showCutout();
   root.querySelectorAll('[data-hv-stock]').forEach(b=>b.onclick=()=>{
    card.stock=normalizeStock(b.dataset.hvStock);card.foil=card.stock;
    stage.dataset.stock=card.stock;
    if(stockTag)stockTag.textContent=stockMeta(card.stock)[2];
    root.querySelectorAll('[data-hv-stock]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
    window.RoamindTactile?.dialTick?.();
   });
   root.querySelectorAll('[data-hv-orient]').forEach(b=>b.onclick=()=>{
    card.orientation=b.dataset.hvOrient;stage.dataset.orient=card.orientation;
    root.querySelectorAll('[data-hv-orient]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
    window.RoamindTactile?.dialTick?.();
   });
   msgInput.oninput=()=>{card.message=msgInput.value;backMsg.textContent=card.message.trim()||'把沿途的风与光，印成一张手边纸卡寄给你。'};
   if(advisorInput)advisorInput.oninput=()=>{card.advisor=advisorInput.value.trim();if(footName)footName.textContent=card.advisor||card.place||'沿途一隅'};
   if(optInBox&&suggestedRoute){
    optInBox.onchange=()=>{
     card.attachRoute=optInBox.checked?suggestedRoute:null;
     if(optInBadge){
      optInBadge.hidden=!card.attachRoute;
      optInBadge.querySelector('[data-hv-optin-title]').textContent=card.attachRoute?.title||'';
      optInBadge.querySelector('[data-hv-optin-price]').textContent=card.attachRoute?.price||'';
     }
     window.RoamindTactile?.tick?.();
    };
   }
   root.querySelector('[data-hv-save]').onclick=()=>{
    const saved=saveCard(card);
    if(!saved){setStatus('本机空间不足或无法写入。请腾出空间后重新保存。','error');return}
    card.id=saved.id;
    window.RoamindTactile?.stamp?.();
    setStatus('已收进「珍藏」纸卡馆，可在回忆 → 珍藏中随时翻看。','success');
    toast('已存入「珍藏」',undefined,'success');
   };
   const htmlBtn=root.querySelector('[data-hv-html]');
   htmlBtn.onclick=async()=>{
    htmlBtn.disabled=true;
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

 function openForTour(p,options={}){
  if(!p)return;
  const coverUrl=(window.TourPosters?.source?.({art:mediaArt},p))||mediaArt[p.image]||mediaArt['tour-poster-lake']||'';
  const isLake=p.trip==='dianxi'||/湖|洱海|喜洲/.test((p.title||'')+(p.area||''));
  const unitLabel=window.TourPosters?.measure?.(p)||p.priceUnit||'人';
  const highlights=p.days?.length
   ?p.days.map(([t,stop])=>t+' · '+stop).slice(0,3)
   :(p.times||[]).map(([tm,stop])=>tm+' '+stop).slice(0,3);
  const defaultAdvisor=(p.supplier?.short||p.supplier?.name||'游心合作社')+' · 专属顾问';
  const advisorSig=window.RoamindAccount?.partnerSignature?.(defaultAdvisor)||defaultAdvisor;
  openStudio({
   kind:'tour-promo',
   title:p.title||'游心精选路线',
   message:p.summary||'纯玩小团慢走滇西，留足停下来拍照和发呆的时间。',
   place:(p.area||p.place||'滇西')+' · '+(p.length||'精选线'),
   date:p.supplier?.name||'游心合作旅行社',
   mediaKind:'tour-promo',
   stock:'cotton',
   orientation:'portrait',
   coverUrl,
   audioKey:isLake?'demo-shore':'demo-yunnan-birds',
   advisor:advisorSig,
   promo:{
    badge:p.length||p.kind||'精选路线',
    price:'¥'+(p.rate??p.yuan)+' 起/'+unitLabel,
    provider:p.supplier?.name||'游心合作旅行社',
    advisor:advisorSig,
    contract:'纯玩无购物 · '+(p.minimum>1?p.minimum+'人起成团':'精品小团')+' · 出发前'+(p.supplier?.policyHours||48)+'h可全退',
    highlights,
    ctaLabel:'复制档期口令 · 联系顾问核位',
    refId:p.id,refKind:'tour'
   }
  },options);
 }

 function openForService(o,options={}){
  if(!o)return;
  const {cityLabel}=RoamindUI;
  const cityCn=cityLabel(o.city);
  const coverUrl=mediaArt[o.image]||mediaArt['svc-portrait']||'';
  const isLake=/喜洲|洱海|大理/.test(cityCn+(o.place||''));
  const defaultSvcAdvisor=(o.provider||'在地行家')+' · 游心核验';
  const svcAdvisorSig=window.RoamindAccount?.partnerSignature?.(defaultSvcAdvisor)||defaultSvcAdvisor;
  openStudio({
   kind:'service-promo',
   title:o.title||'游心在地行家',
   message:o.summary||'在地慢游小众服务，提前确认档期与行程偏好。',
   place:cityCn+' · '+(o.place||'在地服务'),
   date:o.provider||'游心核验行家',
   mediaKind:'service-promo',
   stock:'kraft',
   orientation:'portrait',
   coverUrl,
   audioKey:isLake?'demo-shore':'demo-yunnan-birds',
   advisor:svcAdvisorSig,
   promo:{
    badge:cityCn+' · 在地行家',
    price:o.price?('参考 ¥'+o.price+'/'+(o.unit||'次')):'按项目答复',
    provider:o.provider||'在地行家',
    advisor:svcAdvisorSig,
    contract:[o.duration,o.place].filter(Boolean).join(' · ')||'顾问 1 对 1 核档期',
    highlights:[o.includes?'包含：'+o.includes:'',o.audience?'适合：'+o.audience:''].filter(Boolean).slice(0,3),
    ctaLabel:'复制预约口令 · 联系行家核档期',
    refId:o.id,refKind:'service'
   }
  },options);
 }

 function openForMoment(m,options={}){
  if(!m)return;
  openStudio({
   kind:'moment',momentId:m.id,title:m.title||'未命名片刻',
   message:m.body&&m.body!==m.title?m.body:'',place:m.place||'',date:m.date||'',
   mediaKind:m.type||'photo',stock:'cotton',orientation:m.type==='photo'?'portrait':'landscape'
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
    '<header class="hv-vault-head"><div><h1>旅途珍藏</h1><p>'+(all.length?'已收藏 '+all.length+' 张纸卡':hasMoments?'从片刻中选一张，做成自己的纸卡。':'记下旅途片刻，就能把它做成纸卡。')+'</p><button type="button" class="hv-vault-new" data-hv-pick-moment>'+(hasMoments?'制作纸卡':'记录片刻')+'<i aria-hidden="true">›</i></button></div><img class="hv-envelope-art" src="'+esc(mediaArt['atelier-envelope'])+'" alt="" width="152" height="128" decoding="async"></header>'+
    (all.length?'<div class="hv-filter-row" role="group" aria-label="筛选珍藏纸卡">'+
     [['all','全部'],['portrait','竖版'],['landscape','横版'],['moment','片刻'],['book-page','手账页']].map(([k,l])=>'<button type="button" data-hv-filter="'+k+'" aria-pressed="'+(filter===k)+'">'+l+'</button>').join('')+
    '</div>':'')+
    (shown.length
     ?'<div class="hv-grid">'+shown.map(c=>{
       const st=stockMeta(c.stock||c.foil);
       return '<button type="button" class="hv-tile hv-tile--'+esc(c.orientation||'portrait')+'" data-hv-open="'+esc(c.id)+'" data-stock="'+esc(st[0])+'">'+
        '<span class="hv-tile-card"><span class="hv-tile-art" data-hv-thumb="'+esc(c.id)+'"></span><i class="hv-tile-paper" aria-hidden="true"></i><em class="hv-tile-tag">'+esc(c.kind==='tour-promo'?'路线推广':c.kind==='service-promo'?'行家名片':c.kind==='book-page'?'手账页':c.mediaKind==='video'||c.mediaKind==='live'?'影像':c.mediaKind==='audio'?'声音':'片刻')+'</em></span>'+
        '<span class="hv-tile-info"><strong>'+esc(c.title)+'</strong><small>'+esc([c.place,st[1]].filter(Boolean).join(' · '))+'</small></span>'+
       '</button>';
      }).join('')+'</div>'
     :all.length?'<div class="hv-empty"><h2>这类纸卡还没有收藏</h2><button type="button" data-hv-filter="all">查看全部纸卡</button></div>':'')+
    '</section>';

   host.querySelectorAll('[data-hv-thumb]').forEach(slot=>{
    const c=get(slot.dataset.hvThumb);if(!c)return;
    resolveMedia(c).then(m=>{
     if(!slot.isConnected)return;
     if(m.imageUrl)slot.innerHTML='<img src="'+esc(m.imageUrl)+'" alt="">';
     else slot.innerHTML='<span class="hv-thumb-text">游</span>';
    }).catch(()=>{});
   });
   host.querySelectorAll('[data-hv-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.hvFilter;window.RoamindTactile?.dialTick?.();render()});
   host.querySelectorAll('[data-hv-open]').forEach(b=>b.onclick=()=>{
    const c=get(b.dataset.hvOpen);
    if(c)openStudio(c,{existing:true});
   });
   host.querySelectorAll('[data-hv-pick-moment]').forEach(b=>b.onclick=()=>{
    const moments=(typeof store!=='undefined'&&Array.isArray(store.moments)?store.moments:[]).slice(0,20);
    if(!moments.length){record();return}
    openSheet('选择片刻制作 3D 纸卡','<div class="hv-picker-list">'+moments.map(m=>'<button type="button" data-hv-m="'+esc(m.id)+'"><b>'+esc(m.title||'未命名片刻')+'</b><small>'+esc([m.date,m.place].filter(Boolean).join(' · '))+'</small></button>').join('')+'</div>',sh=>{
     sh.querySelectorAll('[data-hv-m]').forEach(btn=>btn.onclick=()=>{
      const m=findMoment(btn.dataset.hvM);if(m)openForMoment(m);
     });
    });
   });
  }
  const onChange=()=>{if(host.isConnected)render();else window.removeEventListener('roamind:vault-changed',onChange)};
  window.addEventListener('roamind:vault-changed',onChange);
  unbindVault=()=>window.removeEventListener('roamind:vault-changed',onChange);
  render();
 }

 return {list,get,saveCard,removeCard,openStudio,openForMoment,openForBookPage,openForTour,openForService,exportOfflineHtml,buildOfflineHTML,mount,unmount};
})();
