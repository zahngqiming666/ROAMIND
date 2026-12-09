/* A complete, read-only edition. The export never queries the private moment store. */
window.FolioStandalone=(()=>{
 const MAX_HTML=128*1024*1024;
 const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const json=value=>JSON.stringify(value).replaceAll('<','\\u003c');
 // The document is complete before any script runs. Embedded-file previews may
 // disable JavaScript; their readers must still receive every selected page.
 function contents(snapshot,brand){
  const title=escape(snapshot.plan.title),places=escape((snapshot.plan.destinations||[]).join(' · '));
  const leaves=snapshot.pages.map((page,index)=>'<article class="folio-static-page" id="folio-page-'+(index+1)+'"><header><small>'+String(index+1).padStart(2,'0')+' / '+snapshot.pages.length+'</small><h2>'+escape(page.title||'旅行手账')+'</h2></header><img loading="lazy" src="'+escape(page.image)+'" alt="'+escape(page.title||'手账第 '+(index+1)+' 页')+'">'+
   (page.text?'<p class="folio-full-text">'+escape(page.text)+'</p>':'')+
   (page.motion?'<figure><figcaption>本页'+(page.motion.kind==='live'?'动态照片':'视频')+'</figcaption><video controls playsinline preload="none" poster="'+escape(page.image)+'" src="'+escape(page.motion.src)+'"></video></figure>':'')+
   (page.audio?'<figure><figcaption>'+escape(page.audioTitle||'本页现场声音')+'</figcaption><audio controls preload="none" src="'+escape(page.audio)+'"></audio></figure>':'')+
   (page.credit?'<small class="folio-credit">素材：'+escape(page.credit)+'</small>':'')+'</article>').join('');
  return '<main id="folioDocument"><header class="folio-envelope"><img class="folio-brand" src="'+escape(brand)+'" alt="游心 ROAMIND"><div class="folio-envelope-art"><img src="'+escape(snapshot.cover)+'" alt="'+title+'封面"><span class="folio-envelope-fold" aria-hidden="true"></span><span class="folio-seal" aria-hidden="true">游</span></div><small>一封来自旅途的信</small><h1>'+title+'</h1><p>'+places+(places?' · ':'')+snapshot.pages.length+' 页手账</p><nav class="folio-open-actions"><button type="button" id="folioOpen" hidden>拆开 · 翻页阅读</button><a href="#folioContents">完整页面浏览 ↓</a></nav><p id="folioNotice" role="status">照片、文字和影音已随文件保存，可离线阅读。</p></header><section id="folioContents" aria-label="完整手账内容">'+leaves+'</section><section class="folio-static-plan jsv"><h2>行程安排</h2>'+JourneyShare.listMarkup(snapshot.plan)+'</section><footer class="folio-end">愿每一程都值得被记得。<br>游心 ROAMIND</footer></main>';
 }
 const documentCSS=`
 *{box-sizing:border-box}html,body{margin:0;min-height:100%;background:#10211b;color:#f6efe2;font-family:system-ui,"PingFang SC","Microsoft YaHei",sans-serif;--serif:"Noto Serif CJK SC","Songti SC",Georgia,serif}
 #folioDocument{width:min(100%,760px);margin:auto;padding:32px max(16px,env(safe-area-inset-right)) calc(40px + env(safe-area-inset-bottom));overflow-wrap:anywhere}
 .folio-envelope{text-align:center;padding:8px 8px 30px}.folio-brand{width:128px;height:auto;max-height:52px;object-fit:contain;margin-bottom:32px}
 .folio-envelope-art{width:min(82vw,340px);height:250px;position:relative;margin:30px auto 26px;isolation:isolate}
 .folio-envelope-art>img{position:absolute;top:-14px;left:15%;width:70%;height:230px;object-fit:cover;object-position:top;border:7px solid #fbf4e7;border-radius:7px;transform:rotate(-4deg);box-shadow:0 12px 20px #0005}
 .folio-envelope-fold{position:absolute;inset:86px 0 0;border:1px solid #c4aa7d;border-radius:8px;background:linear-gradient(150deg,#f4e6ca 48%,#dfc7a3 49%,#ecd7b4 52%);box-shadow:0 14px 32px #0004}.folio-envelope-fold:after{content:"";position:absolute;inset:0;background:linear-gradient(30deg,#f3e1c0 49%,transparent 50%);border-radius:inherit}
 .folio-seal{position:absolute;left:calc(50% - 23px);top:138px;width:46px;height:46px;display:grid;place-items:center;border-radius:50%;background:#a64b38;color:#fbe7c7;border:3px double #cb8060;box-shadow:0 3px 6px #0003;font:700 23px var(--serif)}
 .folio-envelope>small{color:#d3bb93;letter-spacing:.16em}.folio-envelope h1{font:600 clamp(24px,6vw,38px)/1.4 var(--serif);margin:10px 0}.folio-envelope p{font-size:14px;line-height:1.7;color:#c4cec5}
 .folio-open-actions{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin:24px 0 16px}.folio-open-actions button,.folio-open-actions a{font:600 14px/1.4 system-ui;min-height:46px;padding:13px 18px;border-radius:12px;cursor:pointer;text-decoration:none;border:1px solid #829080;color:#f5e9d4;background:transparent}.folio-open-actions button{background:#efd4ae;color:#20382c;border-color:#efd4ae}.folio-open-actions [hidden]{display:none}
 #folioNotice{font-size:12px;max-width:360px;margin:auto}.folio-static-page{margin:22px 0;padding:18px;background:#f8f1e3;color:#223a2c;border-radius:6px;border:1px solid #d8c8ab;box-shadow:0 8px 24px #0002;break-inside:avoid}.folio-static-page header{margin-bottom:14px}.folio-static-page header small{color:#816c4d;font:600 11px system-ui;letter-spacing:.12em}.folio-static-page h2{font:600 20px/1.5 var(--serif);margin:7px 0 0}.folio-static-page>img{width:100%;height:auto;display:block;border-radius:2px}.folio-static-page figure{margin:18px 0 0}.folio-static-page figcaption{font-size:13px;margin-bottom:8px}.folio-static-page video,.folio-static-page audio{display:block;width:100%;max-height:480px}.folio-full-text{white-space:pre-wrap;line-height:1.85;font-size:15px;overflow-wrap:anywhere}.folio-credit{display:block;color:#726c59;margin-top:16px;font-size:11px}.folio-static-plan{padding:22px 18px;border:1px solid #50634f;border-radius:8px;margin:28px 0}.folio-static-plan h2{font:600 23px var(--serif)}.folio-end{text-align:center;color:#becabd;font-size:13px;line-height:1.8;padding:24px 0}#folioDocument[hidden]{display:none}
 @media(max-width:360px){#folioDocument{padding-left:12px;padding-right:12px}.folio-static-page{padding:12px}.folio-envelope-art{height:235px}.folio-open-actions{flex-direction:column}}
 @media print{html,body{background:white;color:#20382c}#folioDocument{display:block!important;max-width:none}.folio-open-actions,#wxfReader{display:none!important}.folio-static-page{box-shadow:none}}
 `;
 function check(signal){if(signal?.aborted)throw new DOMException('已取消导出','AbortError')}
 async function data(source,kind,signal){
  check(signal);if(typeof source!=='string'||!source)throw Error('手账中有原文件尚未读取，请重试。');
  if(source.startsWith('data:')){if(!source.startsWith('data:'+kind+'/'))throw Error('附件格式与手账记录不符。');return source}
  const response=await fetch(source,{signal});if(!response.ok)throw Error('暂时无法读取附件，请重试。');
  const blob=await response.blob();check(signal);
  if(!blob.size||!blob.type.startsWith(kind+'/'))throw Error('暂时无法读取附件，请重试。');
  return new Promise((resolve,reject)=>{
   const reader=new FileReader(),abort=()=>{reader.abort();reject(new DOMException('已取消导出','AbortError'))};
   signal?.addEventListener('abort',abort,{once:true});
   reader.onload=()=>{signal?.removeEventListener('abort',abort);resolve(reader.result)};
   reader.onerror=()=>{signal?.removeEventListener('abort',abort);reject(Error('读取附件失败，请重试。'))};
   reader.onabort=()=>signal?.removeEventListener('abort',abort);reader.readAsDataURL(blob);
  });
 }
 async function html(edition,{signal,report=()=>{},brand,fontURL,paperWeights=[]}={}){
  check(signal);const assets=window.RoamindFolioAssets;
  if(assets?.version!==1||!assets.readerJS||!assets.pageTurnJS)throw Error('离线阅读组件尚未准备好，请重新打开应用。');
  if(edition?.version!==1||!Array.isArray(edition.pages)||!edition.plan?.title)throw Error('请先整理这本手账，再导出完整文件。');
  const snapshot={version:1,plan:JourneyShare.planOf(edition.plan),cover:await data(edition.cover,'image',signal),pages:[]};
  for(const [index,page] of edition.pages.entries()){
   check(signal);report('正在打包第 '+(index+1)+' / '+edition.pages.length+' 页');
   const item={title:typeof page.title==='string'?page.title:'',text:typeof page.text==='string'?page.text:'',image:await data(page.image,'image',signal)};
   if(['classic','heavy','crisp'].includes(paperWeights[index]))item.paperWeight=paperWeights[index];
   if(page.credit)item.credit=String(page.credit);
   if(page.audio){
    item.audio=await data(page.audio,'audio',signal);item.audioTitle=String(page.audioTitle||'').slice(0,240);
    item.recorderStyle=RoamindRecorderFace.style(page.recorderStyle)||'deck';
   }
   if(page.motion){
    const motion=page.motion,frame=motion.frame;
    if(!frame||![frame.cx,frame.cy,frame.width,frame.height,frame.angle].every(Number.isFinite)||frame.width<=0||frame.height<=0)throw Error('有一页影音的位置资料不完整，请重新整理后导出。');
    item.motion={kind:motion.kind==='live'?'live':'video',src:await data(motion.src,'video',signal),overlay:await data(motion.overlay,'image',signal),frame:{cx:frame.cx,cy:frame.cy,width:frame.width,height:frame.height,angle:frame.angle,fit:frame.fit==='contain'?'contain':'cover'}};
   }
   snapshot.pages.push(item);
  }
  check(signal);report('正在生成手账文件…');
  const brandData=await data(brand||(typeof mediaArt!=='undefined'?mediaArt.brand:''),'image',signal);
  let font='';
  if(fontURL)font='@font-face{font-family:RoamindOffline;src:url("'+await data(fontURL,'font',signal)+'")}body{--serif:RoamindOffline,system-ui,sans-serif}';
  const payload=json(snapshot),identity=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(payload));
  const id='offline-'+Array.from(new Uint8Array(identity),v=>v.toString(16).padStart(2,'0')).join('').slice(0,24);
  const bootstrap='const clean='+escape.toString()+';const mediaArt={brand:'+json(brandData)+'};\n';
  const runtime=bootstrap+assets.pageTurnJS+'\n'+assets.readerJS+'\n'+
   'const folioDocument=document.getElementById("folioDocument"),folioOpen=document.getElementById("folioOpen");'+
   'function stopFolioMedia(){document.querySelectorAll("audio,video").forEach(media=>media.pause())}'+
   'function closeFolio(){stopFolioMedia();FolioReceiver.close();folioDocument.hidden=false;folioOpen.focus({preventScroll:true})}'+
   'folioOpen.hidden=false;folioOpen.onclick=()=>{try{stopFolioMedia();FolioReceiver.reader('+json(id)+','+payload+',0,"book",{readOnly:true,onClose:closeFolio,creditsText:'+json(assets.creditsText||'')+'});folioDocument.hidden=true}catch(error){FolioReceiver.close();folioDocument.hidden=false;document.getElementById("folioNotice").textContent="翻页暂不可用，下面仍可完整阅读全部书页和影音。"}};'+
   'document.addEventListener("play",event=>document.querySelectorAll("audio,video").forEach(media=>{if(media!==event.target)media.pause()}),true);'+
   'window.addEventListener("pagehide",stopFolioMedia);document.addEventListener("visibilitychange",()=>{if(document.hidden)stopFolioMedia()});';
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(runtime));
  const hash=btoa(String.fromCharCode(...new Uint8Array(digest)));
  check(signal);
  const css=assets.pageTurnCSS+'\n'+assets.readerCSS+font+documentCSS+' .wxf-head,.wxf-slide,.wxf-shell h1,.wxf-shell p{min-width:0;overflow-wrap:anywhere}';
  const previewTitle=escape(snapshot.plan.title);
  const ogDesc=escape((snapshot.plan.destinations||[]).join(' · ')||'打开这份来自游心的离线旅行手账');
  const result='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; media-src data:; font-src data:; style-src \'unsafe-inline\'; script-src \'sha256-'+hash+'\'; base-uri \'none\'; form-action \'none\'"><title>'+previewTitle+' · 游心手账</title><meta property="og:title" content="'+previewTitle+' · 游心手账"><meta property="og:description" content="'+ogDesc+'"><meta property="og:image" content="'+escape(snapshot.cover)+'"><style>'+css+'</style></head><body data-folio-offline="true">'+contents(snapshot,brandData)+'<script>'+runtime+'<\/script></body></html>';
  if(new Blob([result]).size>MAX_HTML)throw Error('手账文件超过 128 MiB，请压缩图片或影音后重试。');
  check(signal);return result;
 }
 async function blob(edition,options){return new Blob([await html(edition,options)],{type:'text/html;charset=utf-8'})}
 return {html,blob};
})();
