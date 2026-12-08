/* A complete, read-only edition. The export never queries the private moment store. */
window.FolioStandalone=(()=>{
 const MAX_HTML=128*1024*1024;
 const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const json=value=>JSON.stringify(value).replaceAll('<','\\u003c');
 function check(signal){if(signal?.aborted)throw new DOMException('已取消导出','AbortError')}
 async function data(source,kind,signal){
  check(signal);if(typeof source!=='string'||!source)throw Error('这份手账有原件尚未读取，未生成不完整的文件。');
  if(source.startsWith('data:')){if(!source.startsWith('data:'+kind+'/'))throw Error('这份手账的原件类型不匹配。');return source}
  const response=await fetch(source,{signal});if(!response.ok)throw Error('原件暂时无法读取，请重试。没有省略任何书页或影音。');
  const blob=await response.blob();check(signal);
  if(!blob.size||!blob.type.startsWith(kind+'/'))throw Error('原件暂时无法读取，请重试。没有省略任何书页或影音。');
  return new Promise((resolve,reject)=>{
   const reader=new FileReader(),abort=()=>{reader.abort();reject(new DOMException('已取消导出','AbortError'))};
   signal?.addEventListener('abort',abort,{once:true});
   reader.onload=()=>{signal?.removeEventListener('abort',abort);resolve(reader.result)};
   reader.onerror=()=>{signal?.removeEventListener('abort',abort);reject(Error('原件读取失败，未生成不完整的文件。'))};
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
   const item={title:typeof page.title==='string'?page.title:'',image:await data(page.image,'image',signal)};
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
  check(signal);report('正在封装离线阅读器…');
  const brandData=await data(brand||(typeof mediaArt!=='undefined'?mediaArt.brand:''),'image',signal);
  let font='';
  if(fontURL)font='@font-face{font-family:RoamindOffline;src:url("'+await data(fontURL,'font',signal)+'")}body{--serif:RoamindOffline,system-ui,sans-serif}';
  const payload=json(snapshot),identity=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(payload));
  const id='offline-'+Array.from(new Uint8Array(identity),v=>v.toString(16).padStart(2,'0')).join('').slice(0,24);
  const bootstrap='const clean='+escape.toString()+';const mediaArt={brand:'+json(brandData)+'};\n';
  const runtime=bootstrap+assets.pageTurnJS+'\n'+assets.readerJS+'\n'+
   'FolioReceiver.reader('+json(id)+','+payload+',0,"book",{readOnly:true,creditsText:'+json(assets.creditsText||'')+'});document.getElementById("folioLoading")?.remove();window.addEventListener("pagehide",()=>document.querySelectorAll("audio,video").forEach(media=>media.pause()));';
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(runtime));
  const hash=btoa(String.fromCharCode(...new Uint8Array(digest)));
  check(signal);
  const css='html,body{margin:0;background:#10211b;color:#f6efe2;font-family:system-ui,"PingFang SC","Microsoft YaHei",sans-serif;--serif:"Noto Serif CJK SC","Songti SC",Georgia,system-ui,serif}#folioLoading{margin:40vh auto 0;text-align:center;color:#c3cfc4;font:15px/1.6 var(--serif);letter-spacing:.08em}'+assets.pageTurnCSS+'\n'+assets.readerCSS+font+' .wxf-head,.wxf-slide,.wxf-shell h1,.wxf-shell p{min-width:0;overflow-wrap:anywhere}';
  const result='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; media-src data:; font-src data:; style-src \'unsafe-inline\'; script-src \'sha256-'+hash+'\'; base-uri \'none\'; form-action \'none\'"><title>'+escape(snapshot.plan.title)+' · 游心手账</title><style>'+css+'</style></head><body data-folio-offline="true"><p id="folioLoading">正在打开手账…</p><noscript>请在允许 JavaScript 的浏览器中打开这份完整手账。阅读无需联网、应用或账号。</noscript><script>'+runtime+'</script></body></html>';
  if(new Blob([result]).size>MAX_HTML)throw Error('这本手账的完整文件超过 128 MiB，请压缩原件后重试。没有省略任何书页或影音。');
  check(signal);return result;
 }
 async function blob(edition,options){return new Blob([await html(edition,options)],{type:'text/html;charset=utf-8'})}
 return {html,blob};
})();
