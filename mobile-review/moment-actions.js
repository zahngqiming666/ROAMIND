/* Operations always act on one source moment; prepared shares contain no other records. */
window.MomentActions=(()=>{
 const types={text:'文字片刻',photo:'照片',image:'照片',video:'视频',live:'LIVE 视频',audio:'录音'};
 const names={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif','image/heic':'heic','image/heif':'heif','image/avif':'avif','image/bmp':'bmp','image/svg+xml':'svg','image/tiff':'tiff','image/x-icon':'ico','image/vnd.microsoft.icon':'ico','audio/mp4':'m4a','audio/x-m4a':'m4a','audio/mpeg':'mp3','audio/aac':'aac','audio/wav':'wav','audio/x-wav':'wav','audio/vnd.wave':'wav','audio/ogg':'ogg','audio/webm':'webm','audio/flac':'flac','audio/x-flac':'flac','audio/opus':'opus','audio/amr':'amr','audio/amr-wb':'awb','audio/3gpp':'3gp','audio/3gpp2':'3g2','audio/aiff':'aiff','audio/x-aiff':'aiff','video/mp4':'mp4','video/webm':'webm','video/quicktime':'mov','video/3gpp':'3gp','video/3gpp2':'3g2','video/mpeg':'mpeg','video/ogg':'ogv','video/x-matroska':'mkv'};
 const bound=new WeakSet();
 let editing=null;
 const find=id=>store.moments.find(m=>m.id===id);
 const title=m=>m.title||'未命名片刻';
 const setFeedback=(element,text,tone)=>{if(element){element.textContent=text;element.dataset.tone=tone;element.dataset.error=String(tone==='error')}};
 const deliveryTone=(result,mode)=>mode==='share'?(result?.destination==='download'?'warning':'pending'):['gallery','document'].includes(result?.destination)?'success':'pending';
 const displayName=(value,extension)=>String(value||'游心片刻').replace(/[\u0000-\u001f<>:"/\\|?*]/g,' ').trim().slice(0,70)+'.'+extension;
 const summary=m=>[title(m),m.body&&m.body!==m.title?m.body:'',[m.date,m.place].filter(Boolean).join(' · '),'游心 ROAMIND · 愿每一程都值得被记得。'].filter(Boolean).join('\n\n');
 function sheet(name,html,ready,back,options={}){openSheet(name,'<section class="ma-room">'+html+'</section>',h=>ready(h.firstElementChild),{kind:'moment-actions',...(back?{back}:{}),...options})}
 function refresh(id){
  const host=document.getElementById('ltMain'),offset=host?.scrollTop||0;content();
  if(host)host.scrollTop=offset;
  const item=id&&host?.querySelector('[data-rm-id="'+CSS.escape(id)+'"],[data-cine-id="'+CSS.escape(id)+'"]');
  if(item){item.tabIndex=-1;item.focus({preventScroll:true})}
 }
 function failure(host){setFeedback(host.querySelector('[role=status]'),'未能保存，原来的内容仍保留。请检查本机可用空间后再试。','error')}
 function open(id,options={}){
  if(window.RoamindAccount&&!RoamindAccount.authenticated)return requireSignedIn(()=>open(id,options),{v:1,action:'manage-moment',id});
  const m=find(id);if(!m){toast('这条片刻已经不存在',undefined,'warning');return}
  document.querySelectorAll('#ltMain audio,#ltMain video,#ltSheetBody audio,#ltSheetBody video').forEach(v=>v.pause());
  const media=mediaItems(m),kind=media[0]?.kind||m.type,download=media.length>1?'保存原始附件':kind==='audio'?'保存录音文件':['video','live'].includes(kind)?'保存原视频':'保存原照片';
  sheet('管理片刻','<header class="ma-subject"><small>'+clean(types[m.type]||'片刻')+'</small><h2>'+clean(title(m))+'</h2><p>'+clean([m.date,m.place].filter(Boolean).join(' · '))+'</p></header><div class="ma-actions">'+
   '<button type="button" class="ma-primary" data-ma="holo">制成 3D 珍藏纸卡<span>棉卡·铜版纸·浅牛皮纸 · 存入「珍藏」或离线 HTML</span></button>'+
   '<button type="button" data-ma="edit">编辑标题与文字<span>修改这张卡片的标题、附文</span></button>'+
   '<button type="button" data-ma="notes">批注与备注<span>查看或补充自己的备注</span></button>'+
   (window.RoamindRecorder&&(m.type==='audio'||m.soundClip||(m.attachments||[]).some(a=>a.kind==='audio'))?'<button type="button" data-ma="recorder">录音机外观<span>为这个片刻单独选择，或跟随手账与全局</span></button>':'')+
   '<button type="button" data-ma="share">分享原素材 / 文字卡<span>仅导出当前片刻的原文件或图文卡</span></button>'+
   (media.length?'<button type="button" data-ma="download">'+download+'<span>保存可播放、可查看的原文件</span></button>':'')+
   '<button type="button" data-ma="move">移动到其他行程<span>调整片刻的所属行程</span></button>'+
   '<button type="button" class="ma-danger" data-tone="error" data-ma="delete">删除片刻</button></div><small role="status" data-tone="neutral" aria-live="polite"></small>',h=>{
   h.onclick=e=>{const action=e.target.closest('[data-ma]')?.dataset.ma;if(!action)return;
    if(action==='holo'){window.RoamindVault?.openForMoment(m,{back:()=>open(id,options)});return}
    if(action==='edit')edit(id);
    if(action==='recorder')RoamindRecorder.openSettings({scope:'moment',momentId:id,bookId:m.bookId||m.trip||'',back:()=>open(id,options)});
    if(action==='move')move(id);
    if(action==='delete')remove(id);
    if(action==='share')share(id);
    if(action==='download')downloadPicker(id);
    if(action==='notes'){openMoment(id,()=>open(id));const details=document.querySelector('.moment-notes details');if(details){details.open=true;details.scrollIntoView({block:'nearest'})}}
   };
  },options.back);
 }
 function edit(id){
  let original=find(id),refreshPending=false,leave=()=>Promise.resolve(true),cleanup=()=>{};if(!original)return;
  const draftKey='roamind.moment-edit.v1.'+id;
  const flush=()=>{if(refreshPending){refreshPending=false;refresh(id)}};
  sheet('编辑片刻文字','<form class="ma-form"><label>标题<input name="title" maxlength="80" required></label><label>附文<textarea name="body" maxlength="12000" rows="7" placeholder="记下当时的心情，或给这段素材补充说明。"></textarea></label><p class="ma-hint" data-tone="info">原始素材、批注和备注会保留。手账中已单独改写的书页保持原样。</p><small class="ma-save-status" role="status" data-tone="neutral" aria-live="polite"></small><button type="submit" class="ma-primary">保存文字</button></form>',h=>{
   const f=h.querySelector('form'),submit=f.querySelector('[type=submit]'),status=f.querySelector('[role=status]');let busy=false,exitGranted=false,pendingExit=null;
   f.elements.title.value=original.title||'';f.elements.body.value=original.body||'';
   try{const draft=JSON.parse(localStorage.getItem(draftKey));if(typeof draft?.title==='string'&&typeof draft.body==='string'){f.elements.title.value=draft.title;f.elements.body.value=draft.body;setFeedback(status,'已恢复上次未保存的草稿。','warning')}}catch{}
   const unchanged=()=>f.elements.title.value.trim()===(original.title||'').trim()&&f.elements.body.value.trim()===(original.body||'').trim();
   const sync=()=>{submit.disabled=busy||unchanged();submit.dataset.tone=unchanged()?'success':'pending';submit.textContent=unchanged()?'已保存':'保存文字'};
   const writeDraft=()=>{try{localStorage.setItem(draftKey,JSON.stringify({title:f.elements.title.value,body:f.elements.body.value}));return true}catch{return false}};
   const onHide=()=>{if(f.isConnected&&!exitGranted&&!unchanged())writeDraft()};
   cleanup=()=>{window.removeEventListener('pagehide',onHide);if(editing?.form===f)editing=null};window.addEventListener('pagehide',onHide);
   f.oninput=()=>{exitGranted=false;setFeedback(status,'','neutral');sync()};sync();
   function save(){
    if(busy)return false;if(unchanged())return true;
    if(!f.reportValidity()||!f.elements.title.value.trim()){setFeedback(status,'请填写片刻标题。','warning');return false}
    if(find(id)!==original){setFeedback(status,'这条片刻刚有新修改，当前输入仍保留。请存为草稿后重新编辑。','warning');return false}
    busy=true;f.setAttribute('aria-busy','true');sync();
    try{
     if(!JourneyBooks.changeMoment(id,{kind:'edit',title:f.elements.title.value,body:f.elements.body.value})){failure(h);return false}
     original=find(id);refreshPending=true;setFeedback(status,'标题与文字已保存。','success');
     try{localStorage.removeItem(draftKey)}catch{}
     return true;
    }finally{busy=false;f.setAttribute('aria-busy','false');sync()}
   }
   leave=()=>{
    if(exitGranted||!f.isConnected||unchanged())return Promise.resolve(true);
    if(pendingExit)return pendingExit;
    pendingExit=JournalEditor.confirmLeave({title:'片刻文字还没保存',message:'把刚写下的标题和附文收好，再离开。',isCurrent:()=>f.isConnected&&editing?.form===f,
     save:()=>save()||status.textContent,
     draft:()=>writeDraft()||'草稿未能写入，文字仍在表单里。请返回编辑后检查本机空间。',
     discard:()=>{try{localStorage.removeItem(draftKey);return true}catch{return '草稿未能清除，请返回编辑后重试。'}}
    }).then(allowed=>{exitGranted=allowed;return allowed}).finally(()=>{pendingExit=null});return pendingExit;
   };
   editing={form:f,leave,get active(){return !exitGranted&&f.isConnected&&!unchanged()}};
   f.onsubmit=e=>{e.preventDefault();save()};
  },async()=>{if(await leave('back')){cleanup();flush();open(id)}},{beforeClose:reason=>leave(reason),onClose:()=>{cleanup();flush()}});
 }
 function move(id){
  const m=find(id);if(!m)return;
  const books=JourneyBooks.list();let current=m.bookId||m.trip||'all',refreshPending=false,busy=false;
  const flush=()=>{if(refreshPending){refreshPending=false;refresh(id)}};
  sheet('移动片刻','<p class="ma-hint" data-tone="info">移动后在目标行程查看这条片刻。已经独立编排到手账的书页会保留。</p><form class="ma-form"><label>目标行程<select name="trip"><option value="all">暂不归入行程</option>'+books.map(b=>'<option value="'+clean(b.id)+'">'+clean(b.title)+'</option>').join('')+'</select></label><small class="ma-save-status" role="status" data-tone="neutral" aria-live="polite"></small><button type="submit" class="ma-primary">确认移动</button><button type="button" data-view-trip hidden>查看所在行程</button></form>',h=>{
   const f=h.querySelector('form'),submit=f.querySelector('[type=submit]'),view=f.querySelector('[data-view-trip]');
   f.elements.trip.value=current;if(!f.elements.trip.value)f.elements.trip.value='all';
   const sync=()=>{submit.disabled=busy||f.elements.trip.value===current;submit.dataset.tone=f.elements.trip.value===current?'neutral':'pending'};f.elements.trip.onchange=sync;sync();
   f.onsubmit=e=>{e.preventDefault();const target=f.elements.trip.value;if(busy||target===current)return;
    busy=true;sync();
    try{
     if(!JourneyBooks.changeMoment(id,{kind:'move',trip:target})){failure(h);return}
     current=target;refreshPending=true;setFeedback(h.querySelector('[role=status]'),target==='all'?'已移出原行程。':'已移到「'+JourneyBooks.get(target).title+'」。','success');view.hidden=false;
    }finally{busy=false;sync()}
   };
   view.onclick=()=>{RefMemory.showTrip?.(current);switchTo('memory','latest','all');flush();closeSheet()};
  },()=>{flush();open(id)},{onClose:flush});
 }
 function remove(id){
  const m=find(id);if(!m)return;
  const references=JourneyBooks.list().reduce((n,b)=>n+b.pages.filter(p=>p.momentId===id).length,0);
  sheet('删除这条片刻？','<div class="ma-subject"><h2 data-tone="pending">'+clean(title(m))+'</h2></div><p class="ma-hint" data-tone="warning">'+(references?'这条片刻及手账中引用它的 '+references+' 张书页将被删除。':'这条片刻将从本机记录中删除。')+'删除后无法撤销。</p><div class="ma-confirm"><button type="button" data-cancel data-tone="neutral">保留片刻</button><button type="button" data-delete class="ma-danger" data-tone="error">确认删除</button></div><small role="status" data-tone="neutral" aria-live="polite"></small>',h=>{
   h.querySelector('[data-cancel]').onclick=()=>open(id);
   h.querySelector('[data-delete]').onclick=()=>{if(!JourneyBooks.changeMoment(id,{kind:'delete'})){failure(h);return}pruneMedia(m).catch(()=>{});refresh();closeSheet();toast('片刻已删除',undefined,'success')};
  },()=>open(id));
 }
 async function pruneMedia(moment){
  const keys=[...new Set([moment.file,moment.soundFile,...(moment.attachments||[]).map(a=>a.file)].filter(Boolean))];
  const references=JSON.stringify(store)+JSON.stringify(JourneyBooks.list()),unused=keys.filter(key=>!references.includes(JSON.stringify(key)));
  if(!unused.length)return;const connection=await db();
  await new Promise((resolve,reject)=>{const tx=connection.transaction('clips','readwrite');for(const key of unused)tx.objectStore('clips').delete(key);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)});
  for(const key of unused){const url=mediaCache.get(key);if(url)URL.revokeObjectURL(url);mediaCache.delete(key)}
 }
 function mediaItems(m){
  const items=[],seen=new Map();
  function append(item){const key=item.file||item.source;if(!key)return;const existing=seen.get(key);if(existing){if(item.originalName)existing.originalName=item.originalName;return}seen.set(key,item);items.push(item)}
  if(m.type!=='text')append({file:m.file,source:m.file?'':mediaArt[m.type==='photo'||m.type==='image'?m.cover:m.clip],kind:m.type,name:title(m)});
  if(m.soundFile||m.soundClip)append({file:m.soundFile,source:m.soundFile?'':mediaArt[m.soundClip],kind:'audio',name:title(m)+' · 随附录音'});
  for(const [index,a] of (m.attachments||[]).entries())append({file:a.file,source:a.clip?mediaArt[a.clip]:'',kind:a.kind||a.type,name:a.name||title(m)+'-'+(index+1),originalName:a.name});
  return items;
 }
 async function originalFile(item,index=0){
  const source=item.file?await fileURL(item.file):item.source;
  if(!source)throw Error('找不到原始文件，未用缩略图替代。');
  const response=await fetch(source);if(!response.ok)throw Error('原始文件暂时无法读取，请重试。');
  const blob=await response.blob();if(!blob.size)throw Error('这份原文件为空。');
  let mime=blob.type.split(';')[0].toLowerCase();
  const originalExtension=String(item.originalName||item.name||'').match(/\.([a-z0-9]{1,12})$/i)?.[1].toLowerCase();
  if(!mime||mime==='application/octet-stream')mime=Object.keys(names).find(type=>names[type]===originalExtension)||'';
  if(!/^(?:image|audio|video)\/[a-z0-9][a-z0-9.+-]{0,79}$/.test(mime))throw Error('这份原文件的媒体格式暂时无法识别。');
  const extension=names[mime]||originalExtension||mime.split('/')[1].replace(/^x-/,'').replace(/[^a-z0-9]/g,'').slice(0,12)||'media';
  return {blob:new Blob([blob],{type:mime}),filename:displayName(item.name||'游心片刻-'+(index+1),extension)};
 }
 function downloadPicker(id){
  const m=find(id);if(!m)return;const items=mediaItems(m);
  sheet('保存原始素材','<p class="ma-hint" data-tone="info">选择要保存的原文件。</p><div class="ma-actions">'+items.map((item,i)=>'<button type="button" data-save-index="'+i+'">'+clean(item.name)+'<span>'+clean(types[item.kind]||'附件')+'</span></button>').join('')+'</div><small role="status" data-tone="neutral" aria-live="polite"></small>',h=>{
   h.onclick=async e=>{const b=e.target.closest('[data-save-index]');if(!b||b.disabled)return;const status=h.querySelector('[role=status]');b.disabled=true;setFeedback(status,'正在读取原始文件…','progress');
    b.classList.add('ui-busy');h.setAttribute('aria-busy','true');
    try{const file=await originalFile(items[+b.dataset.saveIndex]);if(!h.isConnected)return;const result=await deliver([file],'save',{title:title(m)});setFeedback(status,result?.destination==='gallery'?'已保存到相册。':'已交给系统保存。',deliveryTone(result,'save'))}
    catch(error){setFeedback(status,error.name==='AbortError'?'已取消保存。':error.message,error.name==='AbortError'?'neutral':'error')}finally{b.disabled=false;b.classList.remove('ui-busy');h.setAttribute('aria-busy','false')}
   };
  },()=>open(id));
 }
 function wrap(context,text,width){
  const lines=[];
  for(const paragraph of String(text||'').split('\n')){let line='';for(const char of Array.from(paragraph)){if(line&&context.measureText(line+char).width>width){lines.push(line);line=''}line+=char}lines.push(line)}
  return lines;
 }
 async function textCards(m){
  await document.fonts?.ready;
  const measure=document.createElement('canvas').getContext('2d'),family='"Roamind Source Han",sans-serif';
  measure.font='700 50px '+family;const titles=wrap(measure,title(m),864);
  measure.font='400 38px '+family;const lines=wrap(measure,m.body===m.title?'':m.body||'',864),chunks=[];
  measure.font='400 27px '+family;const metadata=wrap(measure,[m.date,m.place].filter(Boolean).join(' · '),864);
  for(let i=0;i<lines.length;i+=22)chunks.push(lines.slice(i,i+22));
  let logo=null;const logoSrc=mediaArt['brand-mark']||mediaArt.brand;
  if(logoSrc)try{logo=new Image();logo.src=logoSrc;await logo.decode()}catch{logo=null}
  const files=[];
  for(const [index,chunk] of chunks.entries()){
   const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=Math.max(1350,512+titles.length*68+chunk.length*59+metadata.length*38);
   const c=canvas.getContext('2d');c.fillStyle='#F5F2EB';c.fillRect(0,0,1080,canvas.height);
   c.strokeStyle='#d4d4c4';c.lineWidth=2;c.strokeRect(44,44,992,canvas.height-88);
   if(logo)c.drawImage(logo,0,0,logo.naturalWidth,logo.naturalHeight,90,95,65,65);
   c.fillStyle='#A43934';c.font='700 36px '+family;c.fillText('游心 ROAMIND',logo?176:92,140);
   c.fillStyle='#687165';c.font='400 26px '+family;c.fillText('一段值得被记得的片刻',92,198);
   let y=292;c.fillStyle='#233b30';c.font='700 50px '+family;for(const line of titles){c.fillText(line,92,y);y+=68}
   y+=35;c.fillStyle='#5e685e';c.font='400 27px '+family;
   for(const line of metadata){c.fillText(line,92,y);y+=38}
   y+=38;c.fillStyle='#283d31';c.font='400 38px '+family;for(const line of chunk){c.fillText(line,92,y);y+=59}
   const foot=canvas.height-118;c.strokeStyle='#bdc3b7';c.beginPath();c.moveTo(92,foot-44);c.lineTo(988,foot-44);c.stroke();
   c.fillStyle='#657164';c.font='400 25px '+family;c.fillText('愿每一程都值得被记得。',92,foot);
   c.textAlign='right';c.fillText(chunks.length>1?(index+1)+' / '+chunks.length:'私人记录 · 自愿分享',988,foot);c.textAlign='left';
   const blob=await new Promise((resolve,reject)=>canvas.toBlob(v=>v?resolve(v):reject(Error('分享卡生成失败，请重试。')),'image/png'));
   files.push({blob,filename:displayName(title(m)+(chunks.length>1?'_'+(index+1):''),'png')});
  }
  return files;
 }
 async function deliver(files,mode,meta={}){
  if(window.AndroidClient&&typeof Client!=='undefined')return Client.exportMoment(files,{mode,...meta});
  if(mode==='share'){
   const shareFiles=files.map(f=>new File([f.blob],f.filename,{type:f.blob.type}));
   if(navigator.canShare?.({files:shareFiles})&&navigator.share){await navigator.share({files:shareFiles,title:meta.title,text:meta.text});return {destination:'share'}}
  }
  for(const file of files){const url=URL.createObjectURL(file.blob),a=document.createElement('a');a.href=url;a.download=file.filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
  return {destination:'download'};
 }
 async function prepareShare(m){
  const cards=m.type==='text'?await textCards(m):[];
  return cards.concat(await Promise.all(mediaItems(m).map(originalFile)));
 }
 function share(id){
  const m=find(id);if(!m)return;let prepared=null,working=false;
  const isText=m.type==='text',items=mediaItems(m);
  sheet('分享这一条','<div class="ma-subject"><small>'+clean(types[m.type]||'片刻')+'</small><h2>'+clean(title(m))+'</h2><p>'+clean(m.body||'')+'</p></div><p class="ma-hint" data-tone="info">'+(isText?'文字会生成游心分享卡；长文自动分成多张，保留全文。'+(items.length?'同时分享本条随附的原始素材。':''):'分享这条片刻的原始素材及标题、附文。')+'不包含其他片刻、批注和私人备注。</p><div class="ma-share-preview" hidden></div><small role="status" data-tone="neutral" aria-live="polite"></small><button type="button" class="ma-primary" data-prepare>准备'+(isText?(items.length?'分享卡与素材':'分享卡'):'原始素材')+'</button><div class="ma-confirm" data-share-controls hidden><button type="button" data-download>保存'+(isText?(items.length?'分享文件':'分享卡'):'原文件')+'</button><button type="button" class="ma-primary" data-share>选择分享给谁</button></div>',h=>{
   const status=h.querySelector('[role=status]'),prepare=h.querySelector('[data-prepare]'),controls=h.querySelector('[data-share-controls]'),preview=h.querySelector('.ma-share-preview'),urls=[];
   const clear=()=>urls.splice(0).forEach(url=>URL.revokeObjectURL(url));
   const watch=new MutationObserver(()=>{if(!h.isConnected){clear();watch.disconnect()}});watch.observe(document.getElementById('ltSheetBody'),{childList:true});
   prepare.onclick=async()=>{if(working)return;working=true;prepare.disabled=true;prepare.classList.add('ui-busy');h.setAttribute('aria-busy','true');setFeedback(status,isText?'正在生成分享卡…':'正在读取本条素材…','progress');
    try{prepared=await prepareShare(m);if(!prepared.length)throw Error('这条片刻没有可分享的原文件。');if(!h.isConnected)return;
     if(isText){preview.hidden=false;const image=document.createElement('img');image.alt='游心片刻分享卡预览';const url=URL.createObjectURL(prepared[0].blob);urls.push(url);image.src=url;preview.replaceChildren(image)}
     controls.hidden=false;prepare.hidden=true;setFeedback(status,'已准备 '+(isText?(prepared.length-items.length)+' 张分享卡'+(items.length?'与 '+items.length+' 份原素材':''):prepared.length+' 份原文件')+'，仅含当前片刻。','pending');
    }catch(error){setFeedback(status,error.message,'error')}finally{working=false;prepare.disabled=false;prepare.classList.remove('ui-busy');h.setAttribute('aria-busy','false')}
   };
   for(const [selector,mode] of [['[data-share]','share'],['[data-download]','save']])h.querySelector(selector).onclick=async()=>{
    if(!prepared||working)return;working=true;controls.querySelectorAll('button').forEach(b=>b.disabled=true);const action=h.querySelector(selector);action.classList.add('ui-busy');h.setAttribute('aria-busy','true');setFeedback(status,mode==='share'?'正在打开系统分享…':'正在保存文件…','progress');
    try{
     if(mode==='save'&&prepared.length>1){setFeedback(status,'正在保存 '+prepared.length+' 份文件…','progress');let tone='success';for(const file of prepared){const result=await deliver([file],mode,{title:title(m)});if(deliveryTone(result,mode)!=='success')tone='pending'}setFeedback(status,'已交给系统保存。',tone)}
     else{const result=await deliver(prepared,mode,{title:title(m),text:summary(m)});setFeedback(status,mode==='share'?(result?.destination==='download'?'当前浏览器不支持文件分享，已下载，可从文件中转发。':'已打开系统分享。'):result?.destination==='gallery'?'已保存到相册。':'已交给系统保存。',deliveryTone(result,mode))}
    }catch(error){setFeedback(status,error.name==='AbortError'?'已取消。':error.message,error.name==='AbortError'?'neutral':'error')}finally{working=false;controls.querySelectorAll('button').forEach(b=>b.disabled=false);action.classList.remove('ui-busy');h.setAttribute('aria-busy','false')}
   };
  },()=>open(id));
 }
 function bind(host){
  if(!host||bound.has(host))return;bound.add(host);
  let hold=null,timer=0,swallow=false;
  const clear=()=>{clearTimeout(timer);hold=null};
  const item=e=>e.target.closest('[data-cine-id]')?.dataset.cineId||e.target.closest('[data-rm-id]')?.dataset.rmId||e.target.closest('[data-audio-id]')?.dataset.audioId||e.target.closest('[data-detail]')?.dataset.detail;
  function choose(id){clear();if(find(id)){swallow=true;open(id)}}
  document.addEventListener('pointerdown',()=>{swallow=false},{capture:true,passive:true});
  host.addEventListener('pointerdown',e=>{clear();if(e.button!==0||!e.isPrimary||e.target.closest('video,audio,input,textarea,select,.cine-nav'))return;const id=item(e);if(!id)return;hold={id,x:e.clientX,y:e.clientY};timer=setTimeout(()=>choose(id),550)},{passive:true});
  host.addEventListener('pointermove',e=>{if(hold&&Math.hypot(e.clientX-hold.x,e.clientY-hold.y)>9)clear()},{passive:true});
  for(const event of ['pointerup','pointercancel','pointerleave','scroll'])host.addEventListener(event,clear,{passive:true,capture:true});
  host.addEventListener('contextmenu',e=>{const id=item(e);if(id&&!e.target.closest('video,audio,input,textarea')){e.preventDefault();choose(id)}});
  document.addEventListener('click',e=>{if(swallow){swallow=false;e.preventDefault();e.stopImmediatePropagation()}},true);
 }
 bind(document.getElementById('ltMain'));
 const editGuard={get active(){return !!editing?.active},requestLeave:reason=>editing?.leave(reason)||Promise.resolve(true)};
 return {open,bind,mediaItems,originalFile,textCards,prepareShare,editGuard};
})();
