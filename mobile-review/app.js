const mediaArt=JSON.parse(document.getElementById('liteData').textContent);
const lt=id=>document.getElementById(id);
const clean=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pic=(k,alt='',klass='')=>'<img class="'+klass+'" decoding="async" src="'+mediaArt[k]+'" alt="'+clean(alt)+'">';
const tripNames={all:'全部',dianxi:'滇西',snow:'雪山',shaxi:'沙溪'};
const seed=[
 {id:'lake-film',type:'video',title:'落日停在洱海',body:'沿着西岸走到码头，最后一班船正好靠岸。',place:'洱海西岸',trip:'dianxi',date:'11月27日 17:42',cover:'sunset',clip:'movie',duration:'0:07'},
 {id:'wind',type:'audio',title:'过桥时的风',body:'桥下的水和脚步声，一起收进了录音机。',place:'白水河',trip:'snow',date:'11月27日 16:18',clip:'voice'},
 {id:'shaxi-note',type:'text',title:'走过沙溪的石桥',body:'桥上的马铃刚响，街角的茶摊就亮起了灯。',place:'沙溪古镇',trip:'shaxi',date:'11月26日 18:28'},
 {id:'ref-ridge-live',type:'live',title:'风吹过雪山经幡',body:'站在山口，看风从经幡上一排排走过去。',place:'雪山山口',trip:'snow',date:'11月26日 16:07',cover:'weekend-live',clip:'liveclip',duration:'LIVE'},
 {id:'ref-pier-note',type:'text',title:'等船的人走了，风还在。',body:'岸上的声音渐渐轻了。水光留在石阶上，风从衣领里穿过去。',place:'洱海西岸',trip:'dianxi',date:'11月26日 15:18'},
 {id:'town-live',type:'live',title:'会动的街角',body:'石板路上有人推车经过。',place:'喜洲',trip:'dianxi',date:'11月26日 15:02',cover:'street',clip:'townclip',duration:'LIVE'},
 {id:'ref-shore-audio',type:'audio',title:'洱海的风声',body:'听一听湖岸的浪。',place:'洱海湖岸',trip:'dianxi',date:'11月26日 14:50',clip:'voice'},
 {id:'snow-image',type:'photo',title:'山影落进水里',body:'雪后的蓝月谷。',place:'蓝月谷',trip:'snow',date:'11月25日 11:07',cover:'bluevalley'},
 {id:'shaxi-image',type:'photo',title:'巷口等一场日落',body:'在古镇东门停一停。',place:'沙溪古镇',trip:'shaxi',date:'11月24日 16:32',cover:'shaxi'},
 {id:'ref-erhai-boat',type:'photo',title:'一艘船的留白',body:'远山和水之间，只有一点船影。翻到这页，总想在这里多停一会儿。',place:'洱海',trip:'dianxi',date:'11月27日 17:36',cover:'demo-erhai-boat',credit:'demo-erhai'},
 {id:'ref-erhai-shore',type:'photo',title:'岸边的石头还暖着',body:'走过这片浅滩，才发现云的影子已经挪到了对岸。',place:'洱海湖畔',trip:'dianxi',date:'11月27日 16:40',cover:'demo-erhai-shore',credit:'demo-erhai'}
];
const localKey='roamind.light-review.v2';
let momentRecoveryBlocked=false;
// Restore interrupted multi-document edits before either moments or books are read.
try{
 const key=localKey+'.moment-transaction',pending=JSON.parse(localStorage.getItem(key)||'null');
 if(pending){
  if(pending.version!==1||!Array.isArray(pending.before)||pending.before.some(v=>!v||!(v.key===localKey||v.key.startsWith('roamind.journal-studio.v1.'))||v.value!==null&&typeof v.value!=='string'))throw Error('Invalid moment transaction');
  for(const item of pending.before){if(item.value===null)localStorage.removeItem(item.key);else localStorage.setItem(item.key,item.value)}
  localStorage.removeItem(key);
 }
}catch{momentRecoveryBlocked=true}
const originalDemoMoments=new Map(seed.map(m=>[m.id,{...m}]));
for(const m of seed)Object.assign(m,window.TripDemo?.moments[m.id]||{});
let store={moments:seed.map(m=>({...m}))},storageOK=!momentRecoveryBlocked;
try{const raw=localStorage.getItem(localKey);if(raw){const value=JSON.parse(raw);if(Array.isArray(value.moments))store=value}}catch{storageOK=false}
function save(){if(momentRecoveryBlocked){storageOK=false;return false}try{localStorage.setItem(localKey,JSON.stringify(store));return true}catch{storageOK=false;return false}}
if(window.TripDemo&&!store.tripDemoMediaV3){
 for(const m of store.moments){
  const original=originalDemoMoments.get(m.id),replacement=TripDemo.moments[m.id];
  if(!original||!replacement||m.file||m.poster||m.attachments?.length)continue;
  const previous=[original,...(TripDemo.interim[m.id]||[]).map(fields=>({...original,...fields}))];
  if(previous.some(old=>['title','body','place','trip','type','date','clip','cover'].every(k=>m[k]===old[k])))Object.assign(m,replacement);
 }
 store.tripDemoMediaV3=true;save();
}
// Existing review installs retain their own records and their order; insert only new sample IDs next to the original fixtures.
if(!store.referenceSamples||!store.lakePhotoSamples){
 for(let i=seed.length-1;i>=0;i--){const m=seed[i];if(!m.id.startsWith('ref-')||(store.referenceSamples&&!['ref-erhai-boat','ref-erhai-shore'].includes(m.id))||store.moments.some(v=>v.id===m.id))continue;
  const later=new Set(seed.slice(i+1).map(v=>v.id)),neighbor=store.moments.findIndex(v=>later.has(v.id));
  store.moments.splice(neighbor<0?store.moments.length:neighbor,0,{...m});
 }
 store.referenceSamples=true;store.lakePhotoSamples=true;save();
}
let area='memory',tab='latest',trip='all',openBook=null,bookView='shelf';
let previousFocus=null,toastTimer=null,mediaCache=new Map(),dbPromise;
const positions=new Map();
const tabs={memory:[['latest','最近片刻'],['books','我的手账'],['itinerary','行程安排']],tour:[['browse','找跟团'],['mine','我的报名']],service:[['browse','找服务'],['mine','我的需求']]};
function db(){if(!dbPromise)dbPromise=new Promise((res,rej)=>{const r=indexedDB.open('roamind.light-review.media.v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('clips');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});return dbPromise}
async function writeFile(key,file){const d=await db();await new Promise((res,rej)=>{const tx=d.transaction('clips','readwrite');tx.objectStore('clips').put(file,key);tx.oncomplete=res;tx.onerror=()=>rej(tx.error);tx.onabort=()=>rej(tx.error)})}
async function fileURL(key){if(mediaCache.has(key))return mediaCache.get(key);const d=await db();const blob=await new Promise((res,rej)=>{const r=d.transaction('clips').objectStore('clips').get(key);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});if(!blob)throw Error('missing');const src=URL.createObjectURL(blob);mediaCache.set(key,src);return src}
function toast(msg,action,tone='info'){
 const bar=lt('ltToast');clearTimeout(toastTimer);bar.dataset.tone=['success','progress','pending','warning','error','info','neutral'].includes(tone)?tone:'info';bar.setAttribute('role','status');
 const span=document.createElement('span');span.className='lt-toast-msg';span.textContent=msg;bar.replaceChildren(span);
 bar.onclick=e=>{if(!e.target.closest('button')){clearTimeout(toastTimer);bar.replaceChildren()}};
 if(action){
  const button=document.createElement('button');button.type='button';button.textContent=action.label;
  button.onclick=e=>{e.stopPropagation();clearTimeout(toastTimer);bar.replaceChildren();action.run()};bar.append(button);
 }
 toastTimer=setTimeout(()=>bar.replaceChildren(),action?3000:1550);
}
function titleBlock(title,detail=''){return '<div class="lt-title"><h1>'+clean(title)+'</h1><span>'+clean(detail)+'</span></div>'}
function card(m){
 const id=clean(m.id),caption='<div class="lt-meta">'+clean(m.date)+' · '+clean(m.place||tripNames[m.trip]||'行程')+'</div>',label='<button class="lt-textbtn" data-detail="'+id+'"><h3>'+clean(m.title)+'</h3></button>';
 if(m.type==='text')return '<article class="lt-card"><div class="lt-writing">'+label+'<p>'+clean(m.body)+'</p></div>'+caption+'</article>';
 if(m.type==='audio')return '<article class="lt-card"><button class="lt-audio" data-media="'+id+'" aria-label="播放录音：'+clean(m.title)+'">'+pic('recorder')+'<span class="lt-audio-read"><b>'+clean(m.title)+'</b><small>▶　播放录音</small></span></button>'+caption+label+'</article>';
 const src=m.poster||mediaArt[m.cover]||'',moving=['video','live'].includes(m.type);
 return '<article class="lt-card"><div class="lt-media"><button class="lt-media-open" '+(moving?'data-media':'data-detail')+'="'+id+'" aria-label="'+(moving?'播放':'查看')+'：'+clean(m.title)+'">'+(src?'<img alt="" src="'+clean(src)+'">':'<span>影像</span>')+(moving?'<span class="lt-play" aria-hidden="true">▶</span>':'')+(moving?'<span class="lt-badge">'+clean(m.duration||(m.type==='live'?'LIVE':'视频'))+'</span>':'')+'</button></div>'+caption+label+'</article>';
}
async function playMedia(btn){
 const m=store.moments.find(x=>x.id===btn.dataset.media);if(!m)return;
 if(btn.dataset.busy)return;btn.dataset.busy='1';
 try{
  const host=m.type==='audio'?(btn.closest('.rm-recorder')||btn.parentElement):btn.parentElement;
  if(m.type==='audio'&&host.querySelector('audio')){const a=host.querySelector('audio');if(a.paused)await a.play();else a.pause();return}
  const src=m.file?await fileURL(m.file):mediaArt[m.clip];
  document.querySelectorAll('#ltMain video,#ltMain audio').forEach(v=>{if(!v.paused)v.pause()});
  const el=document.createElement(m.type==='audio'?'audio':'video');el.src=src;el.playsInline=true;el.setAttribute('webkit-playsinline','');
  if(m.type==='audio'){
   const label=btn.querySelector('small');host.appendChild(el);el.onpause=()=>{if(label)label.textContent='继续播放录音'};el.onplay=()=>{if(label)label.textContent='暂停录音'};
   el.onended=()=>{if(label)label.textContent='播放录音';el.remove()};
  }else{
   const live=m.type==='live';
   window.RoamindTactile?.haptic?.(8);
   el.controls=false;el.disablePictureInPicture=true;el.poster=m.poster||mediaArt[m.cover]||'';el.muted=live;el.defaultMuted=live;
   el.dataset.ready='false';el.dataset.kind=live?'live':'video';
   const hud=document.createElement('div');hud.className='rm-video-hud';hud.dataset.kind=live?'live':'video';hud.dataset.state='playing';
   let fill=null,muteBtn=null;
   if(live){
    hud.innerHTML='<span class="rm-live-playing" aria-hidden="true"><i></i>LIVE · 轻触停止</span>';
   }else{
    hud.innerHTML='<span class="rm-video-pause" aria-hidden="true">▶</span><button type="button" class="rm-video-mute" aria-label="静音视频">有声</button><span class="rm-video-rail" aria-hidden="true"><i></i></span>';
    fill=hud.querySelector('.rm-video-rail>i');
    muteBtn=hud.querySelector('.rm-video-mute');
    muteBtn.onclick=e=>{e.stopPropagation();window.RoamindTactile?.haptic?.(7);el.muted=!el.muted;muteBtn.textContent=el.muted?'静音':'有声';muteBtn.setAttribute('aria-label',el.muted?'打开视频声音':'静音视频');};
   }
   let done=false;
   const restore=()=>{if(done)return;done=true;el.onloadeddata=el.onplaying=el.ontimeupdate=el.onpause=el.onended=el.onerror=el.onclick=null;el.pause();el.remove();hud.remove();btn.hidden=false;btn.removeAttribute('data-loading')};
   const reveal=()=>{if(done)return;el.dataset.ready='true';btn.hidden=true;btn.removeAttribute('data-loading')};
   btn.dataset.loading='true';
   host.appendChild(el);host.appendChild(hud);
   el.onloadeddata=reveal;
   el.onplaying=()=>{reveal();hud.dataset.state='playing'};
   el.ontimeupdate=()=>{if(fill&&Number.isFinite(el.duration)&&el.duration>0)fill.style.width=Math.min(100,(el.currentTime/el.duration)*100).toFixed(1)+'%'};
   el.onpause=()=>{if(!done&&!el.ended)hud.dataset.state='paused'};
   const toggleSurface=e=>{
    e.stopPropagation();
    window.RoamindTactile?.haptic?.(8);
    if(live){restore();return}
    if(el.paused)el.play().catch(()=>restore());else el.pause();
   };
   el.onclick=toggleSurface;hud.onclick=toggleSurface;
   el.onended=restore;el.onerror=()=>{restore();toast('这段影像暂时无法播放',undefined,'error')};
  }
  try{
   await el.play();
   if(m.type!=='audio'&&el.readyState>=2){el.dataset.ready='true';btn.hidden=true;btn.removeAttribute('data-loading')}
  }catch{el.remove();host.querySelector('.rm-video-hud')?.remove();btn.hidden=false;btn.removeAttribute('data-loading');toast('媒体暂时无法播放',undefined,'error')}
 }catch{toast('这份媒体在当前浏览器中不可用',undefined,'warning')}finally{delete btn.dataset.busy}
}
lt('ltMain').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.media)playMedia(b);else if(b.dataset.detail)openMoment(b.dataset.detail)};
function mediaPoster(file,kind){
 if(kind==='audio')return Promise.resolve('');
 return new Promise((res,rej)=>{
  const url=URL.createObjectURL(file),el=document.createElement(kind==='video'?'video':'img');
  let ended=false;const finish=(ok,v)=>{if(ended)return;ended=true;clearTimeout(timer);URL.revokeObjectURL(url);el.removeAttribute('src');ok?res(v):rej(Error('无法提取画面'))};
  const timer=setTimeout(()=>finish(false),6000);el.onerror=()=>finish(false);
  function capture(){const w=el.videoWidth||el.naturalWidth,h=el.videoHeight||el.naturalHeight;if(!w||!h)return;const c=document.createElement('canvas');c.width=Math.min(w,640);c.height=Math.max(1,Math.round(h*c.width/w));c.getContext('2d').drawImage(el,0,0,c.width,c.height);finish(true,c.toDataURL('image/jpeg',.76))}
  if(kind==='video'){el.muted=true;el.playsInline=true;el.preload='auto';el.onloadeddata=capture}else el.onload=capture;el.src=url;
 });
}

