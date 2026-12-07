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
 function removedSet(){return new Set(readRaw(REMOVED_KEY,[]))}

 function normalizeCard(raw){
  if(!raw)return null;
  const stock=normalizeStock(raw.stock||raw.foil);
  return {
   ...raw,
   stock,
   foil:stock,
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
  const saved=readRaw(KEY,[]).map(normalizeCard).filter(Boolean);
  const ids=new Set(saved.map(c=>c.id));
  const demos=demoCards().filter(d=>!ids.has(d.id));
  return [...saved,...demos].sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));
 }
 function get(id){return list().find(c=>c.id===id)||null}
 function saveCard(card){
  const saved=readRaw(KEY,[]);
  const stock=normalizeStock(card.stock||card.foil);
  const next={...card,stock,foil:stock,demo:false,id:card.id||uid(),createdAt:card.createdAt||Date.now()};
  const idx=saved.findIndex(c=>c.id===next.id);
  if(idx>=0)saved[idx]=next;else saved.unshift(next);
  writeRaw(KEY,saved);
  window.dispatchEvent(new CustomEvent('roamind:vault-changed'));
  return next;
 }
 function removeCard(id){
  const saved=readRaw(KEY,[]).filter(c=>c.id!==id);
  writeRaw(KEY,saved);
  if(String(id).startsWith('demo-')){
   const rem=removedSet();rem.add(id);writeRaw(REMOVED_KEY,[...rem]);
  }
  window.dispatchEvent(new CustomEvent('roamind:vault-changed'));
  return true;
 }

 function findMoment(id){return typeof store!=='undefined'&&Array.isArray(store.moments)?store.moments.find(m=>m.id===id)||null:null}

 async function resolveMedia(card){
  const out={imageUrl:'',videoUrl:'',audioUrl:'',isVideo:false,isAudio:false,isLive:false,bookPageCanvas:null};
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
  if(!res.ok)return '';
  const blob=await res.blob();
  return new Promise((resolve,reject)=>{
   const r=new FileReader();
   r.onload=()=>resolve(String(r.result||''));
   r.onerror=()=>reject(Error('媒体读取失败'));
   r.readAsDataURL(blob);
  });
 }

 function buildOfflineHTML(card,assets){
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
  const mediaFront=hasVid
   ?'<div class="media-wrap"><video id="hvVid" playsinline webkit-playsinline preload="metadata" loop'+(assets.imageData?' poster="'+assets.imageData+'"':'')+' src="'+assets.videoData+'"></video><button type="button" class="play-pill" id="hvVidBtn" data-no-drag>▶ 播放影像</button></div>'
   :hasImg
    ?'<div class="media-wrap"><img src="'+assets.imageData+'" alt="'+title+'">'+(hasAud?'<button type="button" class="play-pill" id="hvAudFrontBtn" data-no-drag>♪ 聆听原声</button>':'')+'</div>'
    :'<div class="media-wrap text-art"><span class="seal">游</span><p>'+msg+'</p></div>';
  const backMedia=(hasVid?'<div class="back-media" data-no-drag><video id="hvBackVid" controls playsinline webkit-playsinline'+(assets.imageData?' poster="'+assets.imageData+'"':'')+' src="'+assets.videoData+'"></video></div>':'')+
   (hasAud?'<div class="back-media" data-no-drag><audio id="hvAud" controls src="'+assets.audioData+'"></audio></div>':'');

  return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>'+title+' · 游心 3D 珍藏纸卡</title><style>'+
   '*{box-sizing:border-box}html,body{margin:0;min-height:100%;background:radial-gradient(ellipse at 50% 24%,#1a3127 0%,#0e1d17 65%,#09130f 100%);color:#f6efe2;font-family:"Noto Serif CJK SC","Songti SC","PingFang SC",system-ui,sans-serif;-webkit-font-smoothing:antialiased}'+
   'body{display:flex;flex-direction:column;align-items:center;justify-content:center;padding:22px 14px 34px;gap:14px;overflow-x:hidden}'+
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
   '.stage[data-book="true"] .media-wrap{padding:10px;background:transparent}.stage[data-book="true"] .media-wrap img{object-fit:contain;border-radius:6px;box-shadow:0 4px 14px rgba(26,22,16,.18)}'+
   '.media-wrap.text-art{display:grid;place-items:center;padding:24px;text-align:center;background:transparent;color:inherit}'+
   '.media-wrap.text-art .seal{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;background:radial-gradient(circle at 35% 30%,#c8604c,#9b3828 70%,#6f2318);color:#fae0cf;font:700 20px serif;box-shadow:0 3px 8px rgba(72,24,16,.32)}'+
   '.play-pill{position:absolute;right:12px;bottom:12px;z-index:12;min-height:34px;padding:6px 13px;border-radius:999px;border:1px solid rgba(255,244,218,.55);background:rgba(16,33,27,.84);color:#f8edd8;font:600 12px/1.2 system-ui,sans-serif;cursor:pointer;pointer-events:auto;touch-action:auto;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}'+
   '.front-meta{padding:14px 16px;display:flex;flex-direction:column;justify-content:space-between;gap:6px;background:transparent}'+
   '.stage[data-book="true"][data-orient="portrait"] .front-meta{display:none}'+
   '.front-meta b{font-size:17px;line-height:1.35;color:inherit}.front-meta small{font-size:11.5px;color:#626b5e}.stage[data-stock="kraft"] .front-meta small{color:#6f5b44}'+
   '.front-meta em{font-style:normal;font:700 9.5px/1.2 system-ui,sans-serif;color:#9d7b4a;letter-spacing:.12em}.stage[data-stock="kraft"] .front-meta em{color:#7c5b37}'+
   '.back{transform:rotateY(180deg);padding:18px;display:flex;flex-direction:column;justify-content:space-between;gap:10px;background-image:repeating-linear-gradient(0deg,transparent 0 28px,rgba(154,132,96,.18) 28px 29px);overflow:auto;touch-action:pan-y;-webkit-overflow-scrolling:touch}'+
   '.back-head{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(154,132,96,.38);padding-bottom:8px;font-size:11px;color:#6f6655;letter-spacing:.08em}'+
   '.back-msg{margin:0;font-size:15px;line-height:1.85;color:inherit;white-space:pre-wrap;flex:1}'+
   '.back-media{position:relative;z-index:12;pointer-events:auto;touch-action:auto}.back-media video{width:100%;max-height:160px;border-radius:8px;background:#101e18;pointer-events:auto}.back-media audio{width:100%;height:38px;pointer-events:auto}'+
   '.back-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;padding-top:8px;border-top:1px dashed rgba(154,132,96,.42)}'+
   '.wax{width:36px;height:36px;border-radius:50%;display:grid;place-items:center;flex:none;background:radial-gradient(circle at 35% 30%,#c8604c,#9c3929 65%,#6e2217);color:#fbe0cf;font:700 15px serif;box-shadow:0 3px 8px rgba(70,22,14,.32)}'+
   '.grain,.light,.frame{position:absolute;inset:0;pointer-events:none;border-radius:inherit;z-index:4}'+
   '.stage[data-stock="cotton"] .grain{opacity:.44;background-image:repeating-linear-gradient(0deg,rgba(124,104,76,.035) 0 1px,transparent 1px 3px),repeating-linear-gradient(90deg,rgba(124,104,76,.03) 0 1px,transparent 1px 3px),radial-gradient(circle at 22% 30%,rgba(148,128,96,.08) 0 1px,transparent 1.5px),radial-gradient(circle at 76% 68%,rgba(148,128,96,.07) 0 1px,transparent 1.5px);background-size:auto,auto,18px 18px,24px 24px}'+
   '.stage[data-stock="cotton"] .light{opacity:calc(.12 + var(--hyp) * .18);background:radial-gradient(circle at var(--px) var(--py),rgba(255,252,244,.55) 0%,rgba(246,236,216,.14) 36%,transparent 72%)}'+
   '.stage[data-stock="cotton"] .frame{box-shadow:inset 0 0 0 1px rgba(176,154,122,.42),inset 0 0 0 6px rgba(247,241,227,.35),inset 0 0 0 7px rgba(176,154,122,.2)}'+
   '.stage[data-stock="coated"] .grain{opacity:.14;background-image:linear-gradient(180deg,rgba(255,255,255,.32),rgba(0,0,0,.02))}'+
   '.stage[data-stock="coated"] .light{mix-blend-mode:soft-light;opacity:calc(.26 + var(--hyp) * .42);background-image:linear-gradient(120deg,transparent 24%,rgba(255,255,255,.52) 48%,rgba(255,252,246,.22) 56%,transparent 76%);background-size:220% 220%;background-position:calc(var(--px) * 1.15) calc(var(--py) * 1.15)}'+
   '.stage[data-stock="coated"] .frame{box-shadow:inset 0 0 0 1px rgba(206,198,184,.58),inset 0 1px 0 rgba(255,255,255,.72)}'+
   '.stage[data-stock="kraft"] .grain{opacity:.58;background-image:repeating-linear-gradient(108deg,rgba(104,76,44,.045) 0 1px,transparent 1px 4px),radial-gradient(1.1px 1.1px at 16% 24%,rgba(92,64,36,.24) 80%,transparent),radial-gradient(1px 1px at 42% 72%,rgba(116,84,48,.2) 80%,transparent),radial-gradient(1.2px 1.2px at 78% 36%,rgba(88,60,32,.22) 80%,transparent),radial-gradient(1px 1px at 64% 82%,rgba(126,96,60,.18) 80%,transparent);background-size:auto,28px 28px,34px 34px,26px 26px,40px 40px}'+
   '.stage[data-stock="kraft"] .light{opacity:calc(.1 + var(--hyp) * .16);background:radial-gradient(circle at var(--px) var(--py),rgba(255,246,228,.42) 0%,transparent 68%)}'+
   '.stage[data-stock="kraft"] .frame{box-shadow:inset 0 0 0 1px rgba(138,108,72,.38),inset 0 0 0 5px rgba(235,217,188,.28),inset 0 0 0 6px rgba(138,108,72,.18)}'+
   '.controls{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;max-width:420px}'+
   '.controls button{padding:8px 13px;border-radius:999px;border:1px solid rgba(226,193,144,.32);background:rgba(24,46,38,.86);color:#f4ead6;font:600 12px/1.2 system-ui,sans-serif;cursor:pointer}'+
   '.controls button[aria-pressed="true"]{background:#f2c59f;color:#1a3126;border-color:transparent}'+
   '.tip{font-size:11.5px;color:rgba(232,212,180,.74);text-align:center}'+
   '</style></head><body><header><small>ROAMIND · 游心 3D 珍藏纸卡</small><h1>'+title+'</h1><p>'+place+(date?' · '+date:'')+'</p></header>'+
   '<div class="stage" id="stage" data-stock="'+stock+'" data-orient="'+orient+'" data-book="'+String(isPage)+'"><div class="card" id="card" data-flipped="false">'+
   '<section class="face front">'+mediaFront+'<div class="front-meta"><div><b>'+title+'</b><br><small>'+place+(date?' · '+date:'')+'</small></div><em id="stockTag">'+metaStock[2]+'</em></div><i class="grain"></i><i class="light"></i><i class="frame"></i></section>'+
   '<section class="face back"><div class="back-head"><span>POST CARD · 旅途寄语</span><span>'+date+'</span></div><p class="back-msg">'+msg+'</p>'+backMedia+'<div class="back-foot"><div><strong>'+place+'</strong><br><small style="opacity:.74">游心 ROAMIND · 离线珍藏纸卡</small></div><span class="wax">游</span></div><i class="grain"></i><i class="light"></i><i class="frame"></i></section>'+
   '</div></div><p class="tip">指尖轻划倾斜观察纸张肌理与光影 · 轻点或快划翻转正反面</p>'+
   '<div class="controls"><button type="button" id="flipBtn">翻转背面 ↻</button>'+STOCKS.map(([k,l,t])=>'<button type="button" data-s="'+k+'" data-tag="'+t+'" aria-pressed="'+(stock===k)+'">'+l+'</button>').join('')+'<button type="button" id="oriBtn">'+(orient==='portrait'?'切换横版':'切换竖版')+'</button></div>'+
   '<script>'+
   'const stage=document.getElementById("stage"),card=document.getElementById("card"),flipBtn=document.getElementById("flipBtn"),oriBtn=document.getElementById("oriBtn"),stockTag=document.getElementById("stockTag");'+
   'const vid=document.getElementById("hvVid"),backVid=document.getElementById("hvBackVid"),vbtn=document.getElementById("hvVidBtn"),aud=document.getElementById("hvAud"),abtn=document.getElementById("hvAudFrontBtn");'+
   'let spin=0,flipped=false,drag=null;'+
   'function setH(rx,ry,px,py){const h=Math.min(1,Math.hypot(px-50,py-50)/52);card.style.setProperty("--rx",rx.toFixed(2)+"deg");card.style.setProperty("--ry",ry.toFixed(2)+"deg");card.style.setProperty("--px",px.toFixed(1)+"%");card.style.setProperty("--py",py.toFixed(1)+"%");card.style.setProperty("--hyp",h.toFixed(3));card.style.setProperty("--sx",(-ry*.65).toFixed(1)+"px");card.style.setProperty("--sy",(14+rx*.48).toFixed(1)+"px");}'+
   'function flip(d=1){flipped=!flipped;spin+=180*d;card.dataset.flipped=String(flipped);card.classList.remove("is-dragging");if(flipped&&vid&&!vid.paused)vid.pause();if(!flipped&&backVid&&!backVid.paused)backVid.pause();setH(0,spin,flipped?38:62,36);flipBtn.textContent=flipped?"翻回正面 ↺":"翻转背面 ↻";}'+
   'function rest(){card.classList.remove("is-dragging");setH(0,spin,52,44);}'+
   'document.querySelectorAll("[data-no-drag]").forEach(el=>{el.addEventListener("pointerdown",e=>e.stopPropagation());el.addEventListener("click",e=>e.stopPropagation());});'+
   'card.addEventListener("pointerdown",e=>{if(e.target.closest("[data-no-drag],video,audio,button"))return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,t:Date.now(),m:false,dx:0};card.setPointerCapture&&card.setPointerCapture(e.pointerId);card.classList.add("is-dragging");});'+
   'card.addEventListener("pointermove",e=>{const r=card.getBoundingClientRect(),nx=Math.max(0,Math.min(1,(e.clientX-r.left)/Math.max(1,r.width))),ny=Math.max(0,Math.min(1,(e.clientY-r.top)/Math.max(1,r.height)));if(drag&&drag.id===e.pointerId){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.dx=dx;if(Math.hypot(dx,dy)>10)drag.m=true;setH(Math.max(-22,Math.min(22,-dy*.16-(ny-.5)*10)),spin+Math.max(-32,Math.min(32,dx*.2+(nx-.5)*12)),nx*100,ny*100);}else if(e.pointerType==="mouse"&&!drag){setH(-(ny-.5)*18,spin+(nx-.5)*22,nx*100,ny*100);}});'+
   'function end(e){if(!drag||drag.id!==e.pointerId)return;const d=drag;drag=null;try{card.releasePointerCapture&&card.releasePointerCapture(e.pointerId)}catch{}const v=Math.abs(d.dx)/Math.max(1,Date.now()-d.t);if(!d.m)flip(1);else if(Math.abs(d.dx)>60||(v>.45&&Math.abs(d.dx)>32))flip(d.dx>=0?1:-1);else rest();}'+
   'card.addEventListener("pointerup",end);card.addEventListener("pointercancel",()=>{drag=null;rest();});card.addEventListener("pointerleave",e=>{if(e.pointerType==="mouse"&&!drag)rest();});'+
   'flipBtn.onclick=()=>flip(1);'+
   'oriBtn.onclick=()=>{const next=stage.dataset.orient==="portrait"?"landscape":"portrait";stage.dataset.orient=next;oriBtn.textContent=next==="portrait"?"切换横版":"切换竖版";};'+
   'document.querySelectorAll("[data-s]").forEach(b=>b.onclick=()=>{stage.dataset.stock=b.dataset.s;if(stockTag)stockTag.textContent=b.dataset.tag;document.querySelectorAll("[data-s]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)));});'+
   'if(vid&&vbtn){const syncV=()=>{vbtn.textContent=vid.paused?"▶ 播放影像":"❚❚ 暂停";};vbtn.onclick=e=>{e.stopPropagation();if(vid.paused)vid.play().catch(()=>{});else vid.pause();};vid.addEventListener("play",syncV);vid.addEventListener("pause",syncV);vid.addEventListener("ended",syncV);}'+
   'if(aud&&abtn){const syncA=()=>{abtn.textContent=aud.paused?"♪ 聆听原声":"❚❚ 暂停原声";};abtn.onclick=e=>{e.stopPropagation();if(aud.paused)aud.play().catch(()=>{});else aud.pause();};aud.addEventListener("play",syncA);aud.addEventListener("pause",syncA);aud.addEventListener("ended",syncA);}'+
   '<\/script></body></html>';
 }

 async function exportOfflineHtml(card,onStatus=()=>{}){
  onStatus('正在内嵌影像与音频生成离线 3D 纸卡…','progress');
  const media=await resolveMedia(card);
  const [imageData,videoData,audioData]=await Promise.all([
   media.imageUrl?urlToDataURI(media.imageUrl):'',
   media.videoUrl?urlToDataURI(media.videoUrl):'',
   media.audioUrl?urlToDataURI(media.audioUrl):''
  ]);
  const html=buildOfflineHTML(card,{imageData,videoData,audioData});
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
  if(flipBtn)flipBtn.onclick=()=>flip(1);
  return {flip,rest};
 }

 function openStudio(draft,{existing=false,back,extraHtml='',onExtraBind}={}){
  const stock=normalizeStock(draft.stock||draft.foil);
  const metaStock=stockMeta(stock);
  const card={
   id:draft.id||'',kind:draft.kind||'moment',momentId:draft.momentId||'',bookId:draft.bookId||'',pageId:draft.pageId||'',pageIndex:draft.pageIndex||0,
   title:draft.title||'未命名珍藏',message:draft.message||'',place:draft.place||'',date:draft.date||'',
   mediaKind:draft.mediaKind||'photo',stock,foil:stock,
   orientation:draft.orientation||(draft.kind==='book-page'?'portrait':'landscape'),
   createdAt:draft.createdAt||Date.now()
  };
  const isPage=card.kind==='book-page';
  openSheet(existing?'珍藏 3D 纸卡':'制作 3D 纸卡',
   '<section class="hv-studio">'+
   '<div class="hv-stage" data-hv-stage data-stock="'+esc(card.stock)+'" data-orient="'+esc(card.orientation)+'" data-book="'+String(isPage)+'">'+
    '<div class="hv-ambient" aria-hidden="true"></div>'+
    '<div class="hv-card" data-hv-card data-flipped="false" role="button" tabindex="0" aria-pressed="false" aria-label="划动倾斜纸卡，轻点翻面">'+
     '<span class="hv-face hv-front">'+
      '<span class="hv-media" data-hv-front-media><span class="hv-loading">正在渲染纸卡…</span></span>'+
      '<span class="hv-front-meta"><b>'+esc(card.title)+'</b><small>'+esc([card.place,card.date].filter(Boolean).join(' · ')||'游心旅途珍藏')+'</small><em data-hv-stock-tag>'+esc(metaStock[2])+'</em></span>'+
      '<i class="hv-grain" aria-hidden="true"></i><i class="hv-light" aria-hidden="true"></i><i class="hv-frame" aria-hidden="true"></i>'+
     '</span>'+
     '<span class="hv-face hv-back">'+
      '<span class="hv-back-head"><span>POST CARD · 旅途寄语</span><span>'+esc(card.date)+'</span></span>'+
      '<p class="hv-back-msg" data-hv-back-msg>'+esc(card.message||'把沿途的风与光，印成一张手边纸卡寄给你。')+'</p>'+
      '<div class="hv-back-media" data-hv-back-media></div>'+
      '<span class="hv-back-foot"><span><b>'+esc(card.place||'沿途一隅')+'</b><small>游心 ROAMIND · 立体珍藏纸卡</small></span><i class="hv-wax">游</i></span>'+
      '<i class="hv-grain" aria-hidden="true"></i><i class="hv-light" aria-hidden="true"></i><i class="hv-frame" aria-hidden="true"></i>'+
     '</span>'+
    '</div>'+
    '<small class="hv-tip">指尖轻划倾斜观察纸张肌理 · 轻点或快划翻转正反面</small>'+
   '</div>'+
   '<div class="hv-controls-row">'+
    '<div class="hv-pills" role="group" aria-label="纸张材质">'+STOCKS.map(([k,l])=>'<button type="button" data-hv-stock="'+k+'" aria-pressed="'+(card.stock===k)+'">'+l+'</button>').join('')+'</div>'+
    '<div class="hv-pills hv-pills-2" role="group" aria-label="版式方向">'+ORIENTS.map(([k,l])=>'<button type="button" data-hv-orient="'+k+'" aria-pressed="'+(card.orientation===k)+'">'+l+'</button>').join('')+'</div>'+
   '</div>'+
   '<div class="hv-toolbar"><button type="button" class="hv-flip-btn" data-hv-flip>翻转看背面 ↻</button></div>'+
   '<label class="hv-note-field"><span>背面寄语</span><input type="text" maxlength="80" data-hv-msg value="'+esc(card.message)+'" placeholder="写一句给远方或未来自己的话…"></label>'+
   '<div class="hv-primary-actions">'+
    '<button type="button" class="hv-btn hv-btn-save" data-hv-save>'+(existing?'更新「珍藏」纸卡':'存入「珍藏」')+'</button>'+
    '<button type="button" class="hv-btn hv-btn-html" data-hv-html>导出离线 3D 纸卡 HTML（可播影音）</button>'+
   '</div>'+
   (existing?'<button type="button" class="hv-btn hv-btn-danger" data-hv-delete>移出「珍藏」</button>':'')+
   '<p class="hv-status" role="status" data-tone="info" aria-live="polite"></p>'+
   extraHtml+
   '</section>',
  h=>{
   const root=h.querySelector('.hv-studio'),stage=root.querySelector('[data-hv-stage]'),cardEl=root.querySelector('[data-hv-card]'),flipBtn=root.querySelector('[data-hv-flip]');
   const frontMedia=root.querySelector('[data-hv-front-media]'),backMedia=root.querySelector('[data-hv-back-media]'),backMsg=root.querySelector('[data-hv-back-msg]');
   const stockTag=root.querySelector('[data-hv-stock-tag]'),status=root.querySelector('.hv-status'),msgInput=root.querySelector('[data-hv-msg]');
   const setStatus=(text,tone='info')=>{status.textContent=text;status.dataset.tone=tone};
   const stopHiddenMedia=isFlipped=>{
    const fVid=frontMedia.querySelector('video'),bVid=backMedia.querySelector('video');
    if(isFlipped&&fVid&&!fVid.paused)fVid.pause();
    if(!isFlipped&&bVid&&!bVid.paused)bVid.pause();
   };
   const stopAllMedia=()=>{root.querySelectorAll('video,audio').forEach(el=>{try{el.pause()}catch{}})};
   bindInteractiveCard(stage,cardEl,flipBtn,stopHiddenMedia);

   for(const ev of ['pointerdown','pointerup','click'])backMedia.addEventListener(ev,e=>e.stopPropagation());

   const sheetHost=root.closest('#ltSheet')||document.getElementById('ltSheet');
   if(sheetHost){
    const obs=new MutationObserver(()=>{if(!root.isConnected){stopAllMedia();obs.disconnect()}});
    obs.observe(sheetHost,{childList:true,subtree:true});
   }

   resolveMedia(card).then(m=>{
    if(!root.isConnected)return;
    if(m.isVideo&&m.videoUrl){
     frontMedia.innerHTML='<video playsinline webkit-playsinline loop preload="metadata"'+(m.imageUrl?' poster="'+esc(m.imageUrl)+'"':'')+' src="'+esc(m.videoUrl)+'"></video><button type="button" class="hv-play-pill" data-hv-media-ctl="video">▶ 播放影像</button>';
     backMedia.innerHTML='<video controls playsinline webkit-playsinline'+(m.imageUrl?' poster="'+esc(m.imageUrl)+'"':'')+' src="'+esc(m.videoUrl)+'" data-hv-media-ctl="native"></video>';
     const v=frontMedia.querySelector('video'),btn=frontMedia.querySelector('[data-hv-media-ctl="video"]');
     const syncV=()=>{btn.textContent=v.paused?'▶ 播放影像':'❚❚ 暂停'};
     btn.addEventListener('pointerdown',e=>e.stopPropagation());
     btn.onclick=e=>{e.stopPropagation();window.RoamindTactile?.haptic?.(8);if(v.paused)v.play().catch(()=>{});else v.pause()};
     v.addEventListener('play',syncV);v.addEventListener('pause',syncV);v.addEventListener('ended',syncV);
    }else if(m.imageUrl){
     frontMedia.innerHTML='<img src="'+esc(m.imageUrl)+'" alt="'+esc(card.title)+'">'+(m.isAudio&&m.audioUrl?'<button type="button" class="hv-play-pill" data-hv-media-ctl="audio">♪ 聆听原声</button>':'');
    }else{
     frontMedia.innerHTML='<div class="hv-text-art"><span>游</span><p>'+esc(card.message||card.title)+'</p></div>';
    }
    if(m.isAudio&&m.audioUrl){
     backMedia.innerHTML+='<audio controls src="'+esc(m.audioUrl)+'" data-hv-media-ctl="native"></audio>';
     const a=backMedia.querySelector('audio'),abtn=frontMedia.querySelector('[data-hv-media-ctl="audio"]');
     if(a&&abtn){
      const syncA=()=>{abtn.textContent=a.paused?'♪ 聆听原声':'❚❚ 暂停原声'};
      abtn.addEventListener('pointerdown',e=>e.stopPropagation());
      abtn.onclick=e=>{e.stopPropagation();window.RoamindTactile?.haptic?.(8);if(a.paused)a.play().catch(()=>{});else a.pause()};
      a.addEventListener('play',syncA);a.addEventListener('pause',syncA);a.addEventListener('ended',syncA);
     }
    }
   }).catch(()=>{if(root.isConnected)frontMedia.innerHTML='<div class="hv-text-art"><span>游</span><p>'+esc(card.title)+'</p></div>'});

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
   root.querySelector('[data-hv-save]').onclick=()=>{
    const saved=saveCard(card);card.id=saved.id;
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
   if(delBtn)delBtn.onclick=()=>{stopAllMedia();removeCard(card.id);closeSheet();toast('已从「珍藏」移出',undefined,'neutral')};
   onExtraBind?.(root,setStatus);
  },{back,kind:'holo-vault'});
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

 function mount(host,ctx={}){
  let filter='all';
  function render(){
   const all=list();
   const shown=all.filter(c=>filter==='all'||(filter==='portrait'?c.orientation==='portrait':filter==='landscape'?c.orientation==='landscape':c.kind===filter));
   host.innerHTML='<section class="hv-vault">'+
    '<header class="hv-vault-head"><div><h1>旅途珍藏</h1><small>'+all.length+' 张 3D 纸卡 · 棉卡 / 铜版纸 / 浅牛皮纸 · 离线可播影音</small></div><button type="button" class="hv-vault-new" data-hv-pick-moment>＋ 制卡</button></header>'+
    '<div class="hv-filter-row" role="group" aria-label="筛选珍藏纸卡">'+
     [['all','全部'],['portrait','竖版'],['landscape','横版'],['moment','片刻'],['book-page','手账页']].map(([k,l])=>'<button type="button" data-hv-filter="'+k+'" aria-pressed="'+(filter===k)+'">'+l+'</button>').join('')+
    '</div>'+
    (shown.length
     ?'<div class="hv-grid">'+shown.map(c=>{
       const st=stockMeta(c.stock||c.foil);
       return '<button type="button" class="hv-tile hv-tile--'+esc(c.orientation||'portrait')+'" data-hv-open="'+esc(c.id)+'" data-stock="'+esc(st[0])+'">'+
        '<span class="hv-tile-card"><span class="hv-tile-art" data-hv-thumb="'+esc(c.id)+'"></span><i class="hv-tile-paper" aria-hidden="true"></i><em class="hv-tile-tag">'+esc(c.kind==='book-page'?'手账页':c.mediaKind==='video'||c.mediaKind==='live'?'影像':c.mediaKind==='audio'?'声音':'片刻')+'</em></span>'+
        '<span class="hv-tile-info"><strong>'+esc(c.title)+'</strong><small>'+esc([c.place,st[1]].filter(Boolean).join(' · '))+'</small></span>'+
       '</button>';
      }).join('')+'</div>'
     :'<div class="hv-empty"><span class="hv-empty-icon">✦</span><h2>珍藏馆还是空的</h2><p>把最心动的旅途片刻，或最喜欢的一页手账做成棉卡、铜版纸或浅色牛皮纸 3D 纸卡，收藏在这里，也能导出离线 HTML 发给朋友把玩。</p><button type="button" class="hv-btn hv-btn-save" data-hv-pick-moment>从片刻挑一条制作 3D 纸卡</button></div>')+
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
    if(!moments.length){toast('先记录一条旅途片刻吧',undefined,'info');return}
    openSheet('选择片刻制作 3D 纸卡','<div class="hv-picker-list">'+moments.map(m=>'<button type="button" data-hv-m="'+esc(m.id)+'"><b>'+esc(m.title||'未命名片刻')+'</b><small>'+esc([m.date,m.place].filter(Boolean).join(' · '))+'</small></button>').join('')+'</div>',sh=>{
     sh.querySelectorAll('[data-hv-m]').forEach(btn=>btn.onclick=()=>{
      const m=findMoment(btn.dataset.hvM);if(m)openForMoment(m);
     });
    });
   });
  }
  const onChange=()=>{if(host.isConnected)render();else window.removeEventListener('roamind:vault-changed',onChange)};
  window.addEventListener('roamind:vault-changed',onChange);
  render();
 }

 return {list,get,saveCard,removeCard,openStudio,openForMoment,openForBookPage,exportOfflineHtml,mount};
})();
