import {jpegCandidates,EXIF_READ_LIMIT,candidateClock} from './photo-exif.js';
import {momentMediaMetadata} from './journey-media-metadata.js';
const uuid=()=>globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random().toString(36).slice(2)}`;
const mimeOf=blob=>(blob.type||'').split(';')[0].trim().toLowerCase();
const supported=['image/jpeg','image/png','image/webp','video/mp4','video/webm','audio/mpeg','audio/mp4','audio/wav','audio/ogg','audio/webm','audio/aac'];
const keyFor=(owner,id)=>encodeURIComponent(owner)+':'+encodeURIComponent(id);
const encode=bytes=>{let text='';for(const byte of bytes)text+=String.fromCharCode(byte);return btoa(text);};
const hashBlob=async blob=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()))].map(n=>n.toString(16).padStart(2,'0')).join('');

// Decoding uses the video track's initial presentation time, never a later keyframe or a stock image.
export async function firstVideoFrame(blob){
 if(typeof document==='undefined'||!globalThis.URL?.createObjectURL)return null;
 const video=document.createElement('video');
 if(!video.addEventListener||!video.load)return null;
 const src=URL.createObjectURL(blob);
 try{
  await new Promise((resolve,reject)=>{
   const finish=fn=>()=>{clearTimeout(timer);video.removeEventListener('loadeddata',loaded);video.removeEventListener('error',failed);fn();};
   const loaded=finish(resolve),failed=finish(()=>reject(Error('不能解码视频首帧')));
   const timer=setTimeout(failed,5500);
   video.addEventListener('loadeddata',loaded);video.addEventListener('error',failed);
   video.muted=true;video.playsInline=true;video.preload='auto';video.src=src;video.load();
  });
  if(!video.videoWidth||!video.videoHeight)return null;
  const scale=Math.min(1,720/Math.max(video.videoWidth,video.videoHeight)),canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(video.videoWidth*scale));canvas.height=Math.max(1,Math.round(video.videoHeight*scale));
  canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);
  return await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.84));
 }catch{return null;}finally{video.removeAttribute('src');video.load();URL.revokeObjectURL(src);}
}

// Blob bytes and upload descriptors share a transaction. A page reload can never
// leave a persisted descriptor claiming that a volatile attachment is durable.
export function createMediaDraftStore(indexedDB=globalThis.indexedDB) {
 let opening;
 const db=()=>opening||(opening=new Promise((resolve,reject)=>{
  if(!indexedDB){reject(new Error('此浏览器无法保留附件草稿，仍可保存文字记录'));return;}
  const request=indexedDB.open('youxin-private-media-v1',1);
  request.onupgradeneeded=()=>{const table=request.result.createObjectStore('uploads',{keyPath:'key'});table.createIndex('owner_draft',['owner','draft_id']);};
  request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(new Error('设备附件存储不可用，请释放空间后重试'));
 }));
 async function run(mode,action){const connection=await db();return new Promise((resolve,reject)=>{const tx=connection.transaction('uploads',mode),request=action(tx.objectStore('uploads'));let value;request.onsuccess=()=>{value=request.result;};tx.oncomplete=()=>resolve(value);tx.onerror=tx.onabort=()=>reject(new Error('附件未能保存在设备，请释放空间后重试'));});}
 return {
  async poster(owner,id,poster){const connection=await db();return new Promise((resolve,reject)=>{
   const tx=connection.transaction('uploads','readwrite'),table=tx.objectStore('uploads'),get=table.get(keyFor(owner,id));
   get.onsuccess=()=>{if(get.result?.owner===owner)table.put({...get.result,poster});};
   tx.oncomplete=resolve;tx.onabort=tx.onerror=()=>reject(Error('无法保留视频封面'));
  });},
  async retainOwnVideo(owner,row){
   const connection=await db();return new Promise((resolve,reject)=>{
    const tx=connection.transaction('uploads','readwrite'),table=tx.objectStore('uploads'),request=table.get(keyFor(owner,row.id));
    request.onsuccess=()=>{const source=request.result;if(!source||source.owner!==owner)return;
     const id='saved-video:'+source.asset_id;
     table.put({owner,id,key:keyFor(owner,id),draft_id:id,mime:source.mime,blob:source.blob,poster:source.poster||null});
     table.delete(source.key);
    };tx.oncomplete=resolve;tx.onabort=tx.onerror=()=>reject(Error('无法保留本机视频'));
   });
  },
  async put(row){
   if(!row.owner||!row.id||!(row.blob instanceof Blob))throw new Error('附件草稿不完整');
   const value={...row,key:keyFor(row.owner,row.id)};
   if(!row.mime?.startsWith('video/')||row.poster){await run('readwrite',table=>table.put(value));return;}
   const connection=await db();await new Promise((resolve,reject)=>{
    const tx=connection.transaction('uploads','readwrite'),table=tx.objectStore('uploads'),request=table.get(value.key);
    request.onsuccess=()=>table.put({...value,poster:request.result?.poster||null});
    tx.oncomplete=resolve;tx.onabort=tx.onerror=()=>reject(Error('附件未能保存在设备'));
   });
  },
  async get(owner,id){const row=await run('readonly',table=>table.get(keyFor(owner,id)));return row?.owner===owner?row:null;},
  async list(owner,draft){if(!owner)return [];return (await run('readonly',table=>table.index('owner_draft').getAll([owner,draft]))).filter(row=>row.owner===owner);},
  async remove(owner,id){await run('readwrite',table=>table.delete(keyFor(owner,id)));}
 };
}

export function createMediaTransport(api){return {
 initialize:body=>api('/journey-media/uploads','POST',body),
 inspect:id=>api('/journey-media/uploads/'+encodeURIComponent(id),'GET'),
 chunk:(id,index,base64)=>api('/journey-media/uploads/'+encodeURIComponent(id)+'/chunks/'+index,'PUT',{base64}),
 complete:id=>api('/journey-media/uploads/'+encodeURIComponent(id)+'/complete','POST',{}),
 cancel:id=>api('/journey-media/uploads/'+encodeURIComponent(id),'DELETE',{})
};}

const posterJobs=new Map(),unreadablePosters=new Set();
async function ensureDraftPoster(store,owner,row,retry=false){
 if(row.poster||!store.poster||!row.mime?.startsWith('video/'))return row.poster||null;
 const key=keyFor(owner,row.id);
 if(retry)unreadablePosters.delete(key);
 if(unreadablePosters.has(key))return null;
 if(posterJobs.has(key))return posterJobs.get(key);
 const job=(async()=>{
  const poster=await firstVideoFrame(row.blob);
  if(poster)await store.poster(owner,row.id,poster);
  else unreadablePosters.add(key);
  return poster;
 })();
 posterJobs.set(key,job);try{return await job;}finally{posterJobs.delete(key);}
}

export function createUploadQueue({owner,store,transport,isCurrent=()=>true,notify=()=>{},hash=hashBlob}){
 const active=new Map(),cancelled=new Set();
 const check=id=>{if(!owner||!isCurrent())throw new Error('账号已变化，附件保留在原账号草稿中');if(id&&cancelled.has(id))throw new Error('上传已取消');};
 const write=async row=>{check(row.id);await store.put(row);check(row.id);notify(row);};
 async function list(draft){check();const rows=await store.list(owner,draft);check();return rows;}
 async function upload(id){
  check(id);if(active.has(id))return active.get(id);
  const task=(async()=>{
   let row=await store.get(owner,id);check(id);if(!row)throw new Error('附件草稿不存在');if(row.status==='ready')return row;
   try{
    row={...row,status:'hashing',error:null};await write(row);
    if(!row.sha256){row.sha256=await hash(row.blob);await write(row);}check(id);
    let response;
    if(row.upload_id){try{response=await transport.inspect(row.upload_id);check(id);}catch(error){check(id);if(![404,410].includes(error.status))throw error;row.upload_id=null;row.generation=(row.generation||0)+1;await write(row);}}
    if(response&&['expired','cancelled','failed'].includes(response.upload?.status||response.item?.status)){row.upload_id=null;row.generation=(row.generation||0)+1;response=null;await write(row);}
    if(!response){const initialize=()=>transport.initialize({name:row.name,mime:row.mime,size:row.blob.size,sha256:row.sha256,client_id:row.client_id+(row.generation?':'+row.generation:'')});
     try{response=await initialize();}catch(error){check(id);if(error.code!=='MEDIA_UPLOAD_TERMINAL')throw error;row.generation=(row.generation||0)+1;await write(row);response=await initialize();}
     // Persist a late response under its original owner before applying scope or
     // cancellation guards, so server reservations remain discoverable.
     row.upload_id=response.upload?.id||response.item.id;if(response.item.status==='ready'){row.status='ready';row.asset_id=response.item.id;}
     await store.put(row);check(id);
    }
    row.upload_id=response.upload?.id||response.item.id;row.chunk_size=response.chunk_size||32768;
    if(response.item.status!=='ready'){
     const received=new Set(response.upload?.received_indices||[]),total=Math.ceil(row.blob.size/row.chunk_size);
     row.status='uploading';row.received_bytes=[...received].reduce((sum,index)=>sum+Math.min(row.chunk_size,row.blob.size-index*row.chunk_size),0);await write(row);
     for(let index=0;index<total;index++){
      check(id);if(received.has(index))continue;
      const bytes=new Uint8Array(await row.blob.slice(index*row.chunk_size,(index+1)*row.chunk_size).arrayBuffer());check(id);
      await transport.chunk(row.upload_id,index,encode(bytes));check(id);row.received_bytes+=bytes.length;await write(row);
     }
     row.status='verifying';await write(row);response=await transport.complete(row.upload_id);check(id);
    }
    if(response.item.status!=='ready')throw new Error('附件尚未完成服务端验证，请重试');
    row={...row,status:'ready',asset_id:response.item.id,received_bytes:row.blob.size,error:null};await write(row);return row;
   }catch(error){if(isCurrent()&&!cancelled.has(id)){row={...row,status:'failed',error:error.message};await store.put(row);notify(row);}throw error;}
  })();active.set(id,task);try{return await task;}finally{active.delete(id);}
 }
 return {
  async add(draft,blob,name,{recordedHere=false}={}){check();if(!(blob instanceof Blob)||!blob.size)throw new Error('请选择非空的照片、视频或音频');const mime=mimeOf(blob);if(!supported.includes(mime))throw new Error('暂不支持这个格式，请选择 JPEG、PNG、WebP、MP4、WebM 或常见音频');const photoCandidate=mime==='image/jpeg'?jpegCandidates(await blob.slice(0,EXIF_READ_LIMIT).arrayBuffer()):null;check();const row={id:uuid(),client_id:'media:'+uuid(),owner,...(photoCandidate?{photoCandidate}:{}),draft_id:draft,name:String(name||'我的附件').slice(0,150),mime,blob,recorded_here:!!recordedHere,status:'pending',received_bytes:0,created_at:new Date().toISOString()};await write(row);
   if(mime.startsWith('video/')&&store.poster){const poster=await ensureDraftPoster(store,owner,row);check();if(poster){row.poster=poster;notify(row);}}
   return row;},
  list,upload,isActive:id=>active.has(id),
  async readyIds(draft){const rows=await list(draft);if(rows.some(row=>row.status!=='ready'))throw new Error('附件仍未上传完成，请重试或移除附件后保存文字');return [...new Set(rows.map(row=>row.asset_id))];},
  async completeDraft(draft){for(const row of await list(draft))await upload(row.id);return this.readyIds(draft);},
  async cancel(id){check();cancelled.add(id);try{await active.get(id)?.catch(()=>{});check();const row=await store.get(owner,id);if(!row)return;if(row.upload_id&&row.status!=='ready')await transport.cancel(row.upload_id);check();await store.remove(owner,id);notify({...row,status:'cancelled'});}catch(error){cancelled.delete(id);throw error;}},
  async forgetDraft(draft){for(const row of await list(draft)){if(row.status==='ready'&&row.asset_id&&row.mime.startsWith('video/')&&store.retainOwnVideo)await store.retainOwnVideo(owner,row);else await store.remove(owner,row.id);}}
 };
}

export function createMediaUrlPool(urls=globalThis.URL){const values=new Map();let owner;return {
 scope(value){if(value!==owner){this.clear();owner=value;}},get:key=>values.get(key)||null,
 create(key,blob){if(values.has(key))urls.revokeObjectURL(values.get(key));const value=urls.createObjectURL(blob);values.set(key,value);return value;},
 remove(key){if(values.has(key))urls.revokeObjectURL(values.get(key));values.delete(key);},
 clear(){for(const value of values.values())urls.revokeObjectURL(value);values.clear();}
};}

let C,owner=null,storage,queue,composer=null,recording=null,recordingRequest=null,recorded=null,pageRoot=null,observer=null,mountId=0,fetches=[];
const mediaUrls=createMediaUrlPool(),draftUrls=createMediaUrlPool(),mediaRatios=new Map(),mediaTypes=new Map();
const me=()=>C?.state.me?.customer?.id||null;
const q=(selector,root=globalThis.document)=>root?.querySelector?.(selector);
const esc=value=>C.esc(value??'');
const mediaButton=(label,action,extra='')=>`<button type="button" class="jx-button" data-action="jx-media-${action}" ${extra}>${label}</button>`;
const sizeLabel=bytes=>bytes<1048576?Math.ceil(bytes/1024)+' KB':(bytes/1048576).toFixed(1)+' MB';
function checkOwner(expected){if(!expected||expected!==me())throw new Error('账号已变化，请重新打开当前账号的记录');}
async function api(path,method='GET',body,expected=owner){checkOwner(expected);const response=await C.api(path,method,body);checkOwner(expected);return response;}
function scope(){const next=me();if(next!==owner){stopRecording(true);owner=next;composer=null;queue=null;mediaRatios.clear();mediaTypes.clear();unmountMedia();draftUrls.scope(next);mediaUrls.scope(next);}return owner;}
function getQueue(){scope();if(!queue){const expected=owner;queue=createUploadQueue({owner:expected,store:storage,transport:createMediaTransport((path,method,body)=>{checkOwner(expected);return C.api(path,method,body);}),isCurrent:()=>expected===me(),notify:()=>{void renderUploads();}});}return queue;}
export function initJourneyMedia(context){C=context;owner=null;storage=createMediaDraftStore();scope();}
function metadataAttrs(item){if(!item.id)return '';const metadata=momentMediaMetadata(item);return `data-media-place="${esc(metadata.place)}" data-media-time="${esc(metadata.time)}" data-media-people="${esc(metadata.people)}"`;}
function metadataMarkup(node,video=false){const {mediaPlace,mediaTime}=node.dataset;if(!mediaPlace&&!mediaTime)return '';return `<div class="jx-media-stamp${video?' jx-media-stamp-video':''}"><span class="jx-media-stamp-place" title="${esc(mediaPlace)}">${esc(mediaPlace)}</span><span class="jx-media-stamp-time">${esc(mediaTime)}</span></div>`;}
export function mediaMarkup(item,detail=false){const ids=item.media_ids||[];if(!ids.length)return '';return `<div class="jx-media-gallery ${detail?'jx-media-detail':'jx-media-card'}">${(detail?ids:ids.slice(0,1)).map(id=>`<div class="jx-private-media" data-media-id="${esc(id)}" data-media-detail="${detail}" ${metadataAttrs(item)} ${!detail&&mediaRatios.has(id)?`style="--gx-media-ratio:${mediaRatios.get(id)}"`:''} aria-busy="true"><span>读取私密附件…</span></div>`).join('')}${!detail&&ids.length>1?`<span class="jx-media-count">${ids.length} 个附件</span>`:''}</div>`;}
const capturePaths={camera:'M8 5h8l2 3h3v12H3V8h3l2-3Z M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',image:'M3 3h18v18H3z M3 17l6-6 4 4 3-3 5 5 M15 7h.01',video:'M3 6h12v12H3z M15 10l6-4v12l-6-4',upload:'M4 16v5h16v-5 M12 3v13 M7 8l5-5 5 5',mic:'M9 3h6v12H9z M5 10v3a7 7 0 0 0 14 0v-3 M12 20v3'};
const captureIcon=kind=>'<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+capturePaths[kind]+'"/></svg>';
const captureFile=(id,label,icon,accept,camera=false)=>'<label class="gx-capture-choice jx-file-picker">'+captureIcon(icon)+'<span>'+label+'</span><span class="gx-capture-chevron" aria-hidden="true">›</span><input id="'+id+'" type="file" accept="'+accept+'"'+(camera?' capture="environment"':' multiple')+'></label>';
export function mediaComposerMarkup({compact=false,capture=false}={}){const controls=capture?'<div class="gx-capture-choices">'+captureFile('jx-camera-photo','拍照','camera','image/*',true)+captureFile('jx-media-files','上传影像','image','image/jpeg,image/png,image/webp,video/mp4,video/webm')+captureFile('jx-camera-video','拍摄视频','video','video/*',true)+'<button type="button" class="gx-capture-choice" data-action="jx-media-record">'+captureIcon('mic')+'<span>录音</span><span class="gx-capture-chevron" aria-hidden="true">›</span></button></div>':'<div class="jx-media-tools"><label class="jx-button jx-file-picker"><span aria-hidden="true">＋</span> '+(compact?'照片 / 视频 / 音频':'添加照片 / 视频 / 音频')+'<input id="jx-media-files" type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,audio/*" multiple></label>'+mediaButton('录声音','record')+'</div>';return '<section class="jx-media-composer '+(compact?'jx-media-compact':'')+'" aria-label="照片、视频与声音">'+controls+'<div class="jx-recording-area"></div><div class="jx-audio-context" hidden></div><div class="jx-upload-list"></div><p class="jx-media-status" role="status" aria-live="polite">'+(compact?'':'附件先留在当前设备，完成上传后再保存到私人记录。')+'</p>'+(compact?'<details class="jx-media-storage"><summary>附件空间</summary>':'')+'<p class="jx-media-quota"></p>'+mediaButton('管理已上传附件','library')+'<div class="jx-media-library"></div>'+(compact?'</details>':'')+'</section>';}
export function hasAudioContext(text,place){if(typeof text==='string'&&text.trim())return true;if(!place||typeof place!=='object'||Array.isArray(place))return false;if(['name','label','address','region','country','province','city'].some(key=>typeof place[key]==='string'&&place[key].trim()))return true;return Number.isFinite(place.latitude)&&Number.isFinite(place.longitude)&&Math.abs(place.latitude)<=90&&Math.abs(place.longitude)<=180;}
function audioHint(target){
 const node=q('.jx-audio-context',target?.form);if(!node)return;
 const needed=!!(target.hasDraftAudio||recording||recorded||target.existing.some(id=>mediaTypes.get(id)==='audio'));node.hidden=!needed;
 if(!needed){if(target.audioFields){for(const {label,parent}of target.audioFields)parent?.append?.(label);target.audioFields=null;delete node.dataset.contextMounted;node.innerHTML='';}return;}if(node.dataset?.contextMounted)return;
 if(target.form.id==='jx-memory-import-form'){node.innerHTML='<p>给这段声音留一句备注，记住当时的地点或发生的事。</p><div>'+mediaButton('填写备注','audio-remark')+'</div>';return;}
 node.innerHTML='<p>为这段声音补充地点或人物（可选）</p><p class="jx-audio-context-help">录音结束后补充，名字由你填写；独自记录可选择“自己”。</p><div class="jx-audio-place-field"></div><div>'+mediaButton('获取当前位置','locate')+'</div><div class="jx-audio-people-field"></div><div class="jx-audio-people-choices">'+mediaButton('自己','audio-person','data-person="自己"')+mediaButton('选择同行人','audio-people')+'</div>';
 if(!node.querySelector)return;
 target.audioFields=[];for(const [name,targetClass]of [['place_name','.jx-audio-place-field'],['companions','.jx-audio-people-field']]){const field=target.form.elements?.namedItem?.(name),label=field?.closest('.jx-field');if(label){target.audioFields.push({label,parent:label.parentNode});node.querySelector(targetClass)?.append(label);const title=label.querySelector('span');if(title)title.textContent=name==='place_name'?'地点（可定位或手动填写）':'人物（用顿号或逗号分隔）';}}
 node.dataset.contextMounted='true';void loadAudioPeople(target);
}
async function loadAudioPeople(target){
 const journeyId=target.form.elements?.namedItem?.('journey_id')?.value;const endpoint=journeyId&&!journeyId.startsWith('local:')?'/journeys/'+encodeURIComponent(journeyId)+'/companions?limit=100':'/journey-companions?direction=created&limit=100';
 try{const result=await api(endpoint,'GET',undefined,target.owner);if(composer!==target)return;const names=[...new Set((result.items||[]).filter(row=>!['revoked','deleted','declined'].includes(row.status)).map(row=>row.name?.trim()).filter(Boolean))];const area=q('.jx-audio-people-choices',target.form);if(area)area.innerHTML=mediaButton('自己','audio-person','data-person="自己"')+names.map(name=>mediaButton(esc(name),'audio-person','data-person="'+esc(name)+'"')).join('');}catch{/* Manual names remain available offline or without a readable companion list. */}
}
export async function mediaDraftHasAudio(form){if(!composer||composer.form!==form)return false;const target=composer;if(recording||recorded)return true;const rows=target.storageUnavailable?[]:await getQueue().list(target.draft);checkOwner(target.owner);if(rows.some(row=>row.mime.startsWith('audio/')))return true;for(const id of target.existing){if(!mediaTypes.has(id)){const {item}=await api('/journey-media/'+encodeURIComponent(id),'GET',undefined,target.owner);if(composer!==target)throw new Error('记录面板已变化，请重新保存');mediaTypes.set(id,item.mime.split('/')[0]);}if(mediaTypes.get(id)==='audio')return true;}return false;}
export function audioDurationLabel(seconds){if(!Number.isFinite(seconds)||seconds<0)return '时长待读取';const total=Math.floor(seconds);return Math.floor(total/60)+':'+String(total%60).padStart(2,'0');}
export async function localMediaKinds(item){if(!item._media_draft||!storage)return [];scope();const expected=owner,rows=await storage.list(expected,item._media_draft);checkOwner(expected);return [...new Set(rows.map(x=>x.mime.split('/')[0]))];}
const playSymbol='<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path class="jx-play-symbol" d="M8 5v14l11-7z"/><path class="jx-pause-symbol" d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>';
function playbackControls(kind){return `<div class="jx-player-controls">${kind==='audio'?`<button type="button" class="jx-audio-play" data-action="jx-media-inline-toggle" aria-label="播放这段声音" aria-pressed="false">${playSymbol}</button>`:''}<div class="jx-player-track"><div class="jx-player-time"><span class="jx-media-elapsed">0:00</span><span class="jx-audio-duration" aria-label="总时长待读取">--:--</span></div><input class="jx-media-seek" type="range" min="0" max="1" step="0.01" value="0" disabled aria-label="${kind==='audio'?'声音':'视频'}播放进度"></div></div>`;}
function audioCard(attrs,detail,node){return `<div class="jx-audio-card jx-tape-player jx-media-player${detail?' is-detail':''}" data-playing="false"><div class="jx-tape-shell"><div class="jx-tape-label"><span>${esc(node?.dataset?.mediaPlace||'地点待补充')}</span><small>${esc(node?.dataset?.mediaPeople||'人物待补充')}</small></div><div class="jx-tape-window" aria-hidden="true"><i class="jx-tape-reel"></i><span class="jx-tape-ribbon"></span><i class="jx-tape-reel"></i></div><div class="jx-tape-bottom" aria-hidden="true"><span>VHS</span><i></i><span>游心</span></div></div><audio ${attrs} hidden preload="metadata"></audio>${playbackControls('audio')}</div>`;}
function videoCard(attrs,metadata=''){return `<div class="jx-video-player jx-media-player"><video ${attrs} controls preload="metadata" playsinline></video>${metadata}${playbackControls('video')}</div>`;}

export function playbackWindow(media){
 const reported=Number(media.duration),resolved=Number(media.dataset?.resolvedDuration),duration=Number.isFinite(reported)&&reported>0?reported:Number.isFinite(resolved)&&resolved>0?resolved:null;
 if(duration!==null)return {start:0,end:duration,duration};
 const ranges=media.seekable;if(ranges?.length){const start=ranges.start(0),end=ranges.end(ranges.length-1);if(Number.isFinite(start)&&Number.isFinite(end)&&end>start)return {start,end,duration:null};}
 return {start:0,end:0,duration:null};
}
export function seekMedia(media,value){const range=playbackWindow(media);if(media.readyState<1||range.end<=range.start||!Number.isFinite(value))return false;try{media.currentTime=Math.max(range.start,Math.min(range.end,value));return true;}catch{return false;}}

const durationProbes=new Set();
// Recorder WebM sometimes lacks a duration header. Inspect the already-private
// Blob using a silent, separate element so discovering its end cannot move playback.
function recoverBlobDuration(media,update){
 if(media.dataset.durationProbe||media.duration!==Infinity||!media.src.startsWith('blob:'))return;
 media.dataset.durationProbe='true';const probe=document.createElement(media.tagName.toLowerCase());let timeout;
 const dispose=()=>{clearTimeout(timeout);probe.removeAttribute('src');probe.load();durationProbes.delete(dispose);};
 const resolve=()=>{if(Number.isFinite(probe.duration)&&probe.duration>0){media.dataset.resolvedDuration=String(probe.duration);dispose();if(media.isConnected)update();}};
 probe.preload='auto';probe.muted=true;probe.addEventListener('loadedmetadata',()=>{resolve();if(probe.duration===Infinity)try{probe.currentTime=1e10;}catch{dispose();}},{once:true});
 probe.addEventListener('durationchange',resolve);probe.addEventListener('seeked',resolve);probe.addEventListener('error',dispose,{once:true});
 durationProbes.add(dispose);timeout=setTimeout(dispose,6000);probe.src=media.src;
}
function bindPlayback(node){for(const media of node.querySelectorAll('.jx-media-player audio,.jx-media-player video')){
 const card=media.closest('.jx-media-player'),button=card.querySelector('[data-action="jx-media-inline-toggle"]'),slider=card.querySelector('.jx-media-seek');let dragging=false,waiting=false;
 const update=()=>{
  const {start,end,duration}=playbackWindow(media),current=Math.max(0,media.currentTime||0),playing=!media.paused&&!media.ended;
  card.dataset.playing=String(playing&&!waiting&&!media.seeking&&media.readyState>=3);card.dataset.waiting=String(waiting);
  if(button){button.setAttribute('aria-pressed',String(playing));button.setAttribute('aria-label',playing?'暂停这段声音':'播放这段声音');}
  card.querySelector('.jx-media-elapsed').textContent=audioDurationLabel(current);
  const total=card.querySelector('.jx-audio-duration');total.textContent=duration===null?'--:--':audioDurationLabel(duration);total.setAttribute('aria-label',duration===null?'总时长待读取':'总时长 '+audioDurationLabel(duration));
  slider.disabled=media.readyState<1||end<=start;slider.min=String(start);slider.max=String(end>start?end:1);
  if(!dragging)slider.value=String(Math.max(start,Math.min(end,current)));
  slider.style.setProperty('--played',((Number(slider.value)-start)/(end-start||1)*100).toFixed(2)+'%');
  slider.setAttribute('aria-valuetext',audioDurationLabel(Number(slider.value))+' / '+(duration===null?'时长待读取':audioDurationLabel(duration)));
 };
 for(const event of ['timeupdate','durationchange','loadedmetadata','progress','seeking','seeked','pause','ended'])media.addEventListener(event,update);
 media.addEventListener('loadedmetadata',()=>recoverBlobDuration(media,update));
 media.addEventListener('play',()=>{for(const other of pageRoot?.querySelectorAll('audio,video')||[])if(other!==media&&!other.paused)other.pause();update();});
 media.addEventListener('waiting',()=>{waiting=true;update();});media.addEventListener('playing',()=>{waiting=false;update();});
 media.addEventListener('error',()=>{waiting=false;card.dataset.playing='false';slider.disabled=true;totalError();});
 const totalError=()=>{const total=card.querySelector('.jx-audio-duration');total.textContent='读取失败';total.setAttribute('aria-label','媒体读取失败');};
 slider.addEventListener('pointerdown',()=>{dragging=true;});slider.addEventListener('input',()=>{seekMedia(media,Number(slider.value));update();});
 for(const event of ['change','pointerup','pointercancel','blur'])slider.addEventListener(event,()=>{dragging=false;update();});
 slider.addEventListener('click',event=>event.stopPropagation());
 update();if(media.readyState>=1)recoverBlobDuration(media,update);
}}
function listPhotoAction(node,img,detail){if(detail||!img)return;const id=node.closest('[data-moment-id]')?.dataset.momentId;if(!id)return;img.dataset.action='jx-open-moment';img.dataset.id=id;img.tabIndex=0;img.setAttribute('role','button');img.setAttribute('aria-label','打开这张照片的记录');img.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();img.click();}});}

export function unmountMedia(){for(const media of pageRoot?.querySelectorAll('audio,video')||[])media.pause();for(const dispose of [...durationProbes])dispose();mountId++;observer?.disconnect();observer=null;for(const controller of fetches)controller.abort();fetches=[];mediaUrls.clear();pageRoot=null;}
async function privateVideo(node,attrs,blob,poster,generation,expected){
 if(!poster)poster=await firstVideoFrame(blob);
 if(generation!==mountId||expected!==me()||!node.isConnected)return;
 const posterAttr=poster?' poster="'+esc(mediaUrls.create('poster:'+uuid(),poster))+'"':'';
 node.innerHTML=videoCard(attrs+posterAttr,metadataMarkup(node,true));bindPlayback(node);
}
async function hydrate(node,generation){
 const expected=owner,id=node.dataset.mediaId;if(node.dataset.mediaLoading)return;node.dataset.mediaLoading='true';
 try{
  const local=await storage.get(expected,'saved-video:'+id).catch(()=>null);
  if(local&&globalThis.navigator?.onLine===false){
   checkOwner(expected);if(generation!==mountId||!node.isConnected)return;
   const attrs='src="'+esc(mediaUrls.create('offline:'+uuid(),local.blob))+'" data-media-loaded="true"';
   node.dataset.mediaKind='video';await privateVideo(node,attrs,local.blob,local.poster,generation,expected);
   node.dataset.mediaLoaded='true';node.setAttribute('aria-busy','false');return;
  }
  const {item}=await api('/journey-media/'+encodeURIComponent(id),'GET',undefined,expected);checkOwner(expected);
  if(generation!==mountId||!node.isConnected)return;
  const controller=new AbortController();fetches.push(controller);const headers={'X-Journey-Owner':expected};let token;try{token=globalThis.sessionStorage?.getItem('yx-token');}catch{/* cookie identity */}if(token)headers.Authorization='Bearer '+token;
  const response=await fetch('/api/v1/journey-media/'+encodeURIComponent(id)+'/content',{headers,credentials:'same-origin',cache:'no-store',signal:controller.signal});
  if(!response.ok)throw new Error(response.status===404?'附件不可访问':'附件读取失败，请重新打开');
  const blob=await response.blob();checkOwner(expected);if(generation!==mountId||!node.isConnected)return;
  const src=mediaUrls.create(id+':'+uuid(),blob),detail=node.dataset.mediaDetail==='true',attrs=`src="${esc(src)}" data-media-id="${esc(id)}" data-media-loaded="true"`;
  node.dataset.mediaKind=item.mime.split('/')[0];mediaTypes.set(id,node.dataset.mediaKind);
  if(item.mime.startsWith('image/')){node.innerHTML=`<div class="jx-visual-frame"><img ${attrs} alt="${esc(item.name||'自己记录的照片')}" loading="lazy">${metadataMarkup(node)}</div>`;const img=node.querySelector('img');listPhotoAction(node,img,detail);const size=()=>{if(!detail&&img.naturalWidth&&img.naturalHeight){const ratio=Math.max(.75,Math.min(1.5,img.naturalWidth/img.naturalHeight));mediaRatios.set(id,ratio);node.style.setProperty('--gx-media-ratio',String(ratio));}};img.addEventListener('load',size,{once:true});if(img.complete)size();}
  else if(item.mime.startsWith('video/')){await privateVideo(node,attrs,blob,local?.poster,generation,expected);}
  else {node.innerHTML=audioCard(attrs,detail,node);bindPlayback(node);}
  node.dataset.mediaLoaded='true';node.setAttribute('aria-busy','false');
 }catch(error){if(error.name==='AbortError'||expected!==me()||generation!==mountId||!node.isConnected)return;if([403,404,410].includes(error.status))await storage.remove(expected,'saved-video:'+id).catch(()=>{});node.innerHTML=`<span class="jx-media-unavailable">${esc(error.message)}</span>${mediaButton('重新读取','load-retry',`data-media-id="${esc(id)}"`)}`;node.setAttribute('aria-busy','false');}
}
export function mountJourneyMedia(){
 scope();const main=q('main[data-journey-screen]');if(main===pageRoot)return;unmountMedia();pageRoot=main;if(!main||!owner)return;const generation=mountId;
 main.querySelectorAll('[data-local-media-draft]').forEach(node=>{void hydrateLocal(node,generation);});
 const nodes=main.querySelectorAll('.jx-private-media[data-media-id]');
 if(globalThis.IntersectionObserver){observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){observer.unobserve(entry.target);void hydrate(entry.target,generation);}},{rootMargin:'200px'});nodes.forEach(node=>observer.observe(node));}
 else nodes.forEach(node=>{void hydrate(node,generation);});
}

export async function captureLocation(form,{automatic=false}={}){
 const target=composer;if(!target||target.form!==form)throw new Error('请先打开当前记录');if(target.locationPromise)return target.locationPromise;
 const field=name=>form.elements?.namedItem?.(name),status=q('.sx-capture-location',form),label=message=>{if(status)status.textContent=message;else setStatus(message);};
 const name=field('place_name')?.value,lat=field('latitude')?.value,lng=field('longitude')?.value;
 const locationFingerprint=()=>JSON.stringify(['place_name','latitude','longitude','country','province','city'].map(name=>field(name)?.value||'')),started=locationFingerprint();
 if(automatic&&hasAudioContext('',{name,province:field('province')?.value,city:field('city')?.value,...(String(lat??'').trim()!==''&&String(lng??'').trim()!==''?{latitude:Number(lat),longitude:Number(lng)}:{})})){label('已保留地点 · '+(name||field('city')?.value||field('province')?.value||'已记录坐标'));return {status:'preserved'};}
 label('正在获取当前位置…');
 const work=(async()=>{try{
  if(!globalThis.navigator?.geolocation)throw new Error('此设备无法定位，可手动填写地点；也可以直接保存声音');
  const position=await new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,error=>reject(new Error(error?.code===1?'未授权定位，仍可保存这条记录':'暂时无法定位，可重试或填写备注')),{enableHighAccuracy:false,timeout:12000,maximumAge:60000}));checkOwner(target.owner);if(composer!==target)return {status:'cancelled'};
  const {latitude,longitude}=position.coords;if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180)throw new Error('位置数据无效，请重试或填写备注');
  // A person may finish a manual place while the permission prompt is open.
  if(locationFingerprint()!==started){label('已保留手动地点');return {status:'preserved'};}
  for(const [name,value]of Object.entries({latitude,longitude,place_source:'device'})){let input=field(name);if(!input){input=document.createElement('input');input.type='hidden';input.name=name;form.append(input);}input.value=String(value);}
  const place=field('place_name');if(place)place.value='当前位置';if(form.dataset)form.dataset.autoPlace=automatic?'true':'false';target.onChange();if(typeof CustomEvent!=='undefined')form.dispatchEvent?.(new CustomEvent('youxin:location',{detail:{status:'located',coords:{latitude,longitude}}}));label('已定位 · '+latitude.toFixed(4)+', '+longitude.toFixed(4));return {status:'located',place:{name:'当前位置',latitude,longitude}};
 }catch(error){if(composer===target&&target.owner===me()){label(error.message);if(typeof CustomEvent!=='undefined')form.dispatchEvent?.(new CustomEvent('youxin:location',{detail:{status:'unavailable'}}));}if(!automatic)throw error;return {status:'unavailable',message:error.message};}})();target.locationPromise=work;const clear=()=>{if(target.locationPromise===work)target.locationPromise=null;};void work.then(clear,clear);return work;
}

export async function openMediaComposer(form,existing=[],onChange=()=>{},draftId=null){
 scope();if(!form||!owner)return;const expected=owner;stopRecording(true);draftUrls.clear();
 composer={form,owner:expected,draft:draftId||(form.dataset.id?'moment:'+form.dataset.id:'new:'+form.dataset.clientId),existing:[...existing],onChange};
 const dialog=form.closest?.('dialog');dialog?.addEventListener('close',()=>{if(composer?.form===form){stopRecording(true);composer=null;draftUrls.clear();}},{once:true});
 if(q('.gx-capture-choices',form))void captureLocation(form,{automatic:true});
 await renderUploads();
 if(C.deviceGuest?.()){const space=q('.jx-media-storage',form);if(space)space.hidden=true;return;}
 for(const id of existing)if(!mediaTypes.has(id))void api('/journey-media/'+encodeURIComponent(id),'GET',undefined,expected).then(({item})=>{if(composer?.form!==form)return;mediaTypes.set(id,item.mime.split('/')[0]);audioHint(composer);}).catch(()=>{});
 try{const info=await api('/journey-media/quota','GET',undefined,expected);if(composer?.form!==form)return;composer.limits=info.limits;const target=q('.jx-media-quota',form);if(target)target.textContent=`媒体空间剩余 ${sizeLabel(info.quota.available_bytes)} · 文字记录不受媒体额度影响`;}
 catch(error){if(composer?.form===form)setStatus(error.message+'；仍可保存文字。');}
}
function setStatus(message){const node=q('.jx-media-status',composer?.form);if(node)node.textContent=message;}
function photoOptions(row){
 const c=row.photoCandidate;if(!c)return '';
 const id='data-upload-id="'+esc(row.id)+'"';
 const date=c.date?'<span>'+esc(c.date+' '+c.clock+' '+(c.offset||'时差未知'))+'</span>'+mediaButton('采用拍摄日期','exif-day',id)+(c.offset?mediaButton('采用拍摄时刻','exif-clock',id):''):'';
 const gps=Number.isFinite(c.latitude)&&Number.isFinite(c.longitude)?'<span>'+esc(c.latitude+', '+c.longitude)+'</span>'+mediaButton('用照片坐标替换地点','exif-gps',id):'';
 return '<div class="jx-exif"><small>照片信息 · 可逐项采用</small>'+date+gps+'</div>';
}
async function applyPhoto(el,kind){
 const active=composer;if(!active)return;const {form,owner}=active;
 const row=(await getQueue().list(active.draft)).find(x=>x.id===el.dataset.uploadId);
 checkOwner(owner);if(composer!==active||!row?.photoCandidate)return;
 const c=row.photoCandidate,field=n=>form.elements.namedItem(n);
 const set=(n,v)=>{const input=field(n);if(input)input.value=v;};
 if(kind==='day'||kind==='clock'){
  if(!c.date)return;
  if(kind==='clock'&&!candidateClock(c,field('timezone')?.value))throw Error('所选时区与照片拍摄时差不符，可核实时区或只采用日期。');
  set('time_precision',kind==='day'?'day':'exact');field('time_precision')?.dispatchEvent(new Event('change',{bubbles:true}));
  set('local_date',c.date);if(kind==='clock'){set('local_time',c.clock);set('utc_offset',c.offset);}
  if(field('confirm_import'))field('confirm_import').checked=false;
 }else if(kind==='gps'&&Number.isFinite(c.latitude)&&Number.isFinite(c.longitude)){
  if(!field('latitude')||!field('longitude'))throw Error('当前记录没有地点输入项。');
  for(const key of ['place_name','province','city','country','province_code','city_code','country_code'])set(key,'');
  set('latitude',String(c.latitude));set('longitude',String(c.longitude));set('place_source','manual');
 }else return;
 active.onChange?.();setStatus('已采用这项照片信息，可在保存前修改。');
}
async function renderUploads(){
 const targetComposer=composer;if(!targetComposer||targetComposer.owner!==me())return;
 try{
  const revision=targetComposer.renderVersion=(targetComposer.renderVersion||0)+1,uploads=getQueue(),rows=await uploads.list(targetComposer.draft);if(composer!==targetComposer||targetComposer.renderVersion!==revision)return;
  targetComposer.hasDraftAudio=rows.some(row=>row.mime.startsWith('audio/'));audioHint(targetComposer);const target=q('.jx-upload-list',targetComposer.form);if(!target)return;
  for(const row of rows)if(row.mime.startsWith('video/')&&!row.poster)row.poster=await ensureDraftPoster(storage,targetComposer.owner,row);
  if(composer!==targetComposer||targetComposer.renderVersion!==revision||targetComposer.owner!==me())return;
  const existing=targetComposer.existing.map(id=>`<div class="jx-upload jx-upload-existing" data-media-id="${esc(id)}"><span>已保存的附件</span>${mediaButton('移除此关联','remove-existing',`data-media-id="${esc(id)}"`)}</div>`).join('');
  const labels={pending:C.deviceGuest?.()?'已保留在此浏览器':'保留在设备，等待上传',paused:'上传已暂停，可以继续',hashing:'正在校验文件',uploading:'正在上传',verifying:'服务端核验中',ready:'附件已上传，等待保存记录',failed:'上传未完成'};
  target.innerHTML=existing+rows.map(row=>{const preview=draftUrls.get(row.id)||draftUrls.create(row.id,row.blob),status=['hashing','uploading','verifying'].includes(row.status)&&!uploads.isActive(row.id)?'paused':row.status;const kind=row.mime.split('/')[0],poster=row.poster&&(draftUrls.get(row.id+':poster')||draftUrls.create(row.id+':poster',row.poster));return `<div class="jx-upload" data-upload-id="${esc(row.id)}" data-status="${status}">${kind==='image'?`<img class="jx-upload-thumb" src="${esc(preview)}" alt="${esc(row.name)}">`:kind==='video'?`<video class="jx-upload-video" style="max-width:138px;width:100%;border-radius:10px" src="${esc(preview)}" ${poster?`poster="${esc(poster)}"`:''} controls preload="metadata" playsinline></video>`:`<span class="jx-upload-kind">声音</span>`}<div class="jx-upload-copy"><strong>${esc(row.name)}</strong><span>${labels[status]||status} · ${sizeLabel(row.blob.size)}</span><progress ${C.deviceGuest?.()?'hidden':''} value="${row.received_bytes||0}" max="${row.blob.size}" aria-label="附件上传进度"></progress>${photoOptions(row)}${kind==='video'&&!poster?mediaButton('重新提取首帧','poster-retry',`data-upload-id="${esc(row.id)}"`):''}${row.error?`<p>${esc(row.error)}</p>`:''}${kind==='audio'&&(status==='ready'||C.deviceGuest?.())?`<audio src="${esc(preview)}" controls preload="metadata"></audio>`:''}</div><div class="jx-upload-actions">${!C.deviceGuest?.()&&['failed','pending','paused'].includes(status)?mediaButton(status==='failed'?'重试':'继续上传','retry',`data-upload-id="${esc(row.id)}"`):''}${mediaButton(status==='ready'?'移除':'取消','cancel',`data-upload-id="${esc(row.id)}"`)}</div></div>`;}).join('');
 }catch(error){if(composer===targetComposer){composer.storageUnavailable=true;setStatus(error.message+'；文字记录仍可保存。');}}
}
async function addFiles(files,options={}){
 const target=composer;if(!target)throw new Error('请先打开记录');const uploads=getQueue();let added=0;
 // Capture the original form's draft identity before IndexedDB yields. Late
 // selection work must never invoke a newly opened composer's draft callback.
 target.onChange();
 for(const file of files){checkOwner(target.owner);const mime=mimeOf(file),kind=mime.split('/')[0],max=target.limits?.max_file_bytes?.[kind];if(max&&file.size>max){if(composer===target)setStatus(`${file.name||'附件'} 超过 ${sizeLabel(max)} 限制，可移除后继续保存文字。`);continue;}const row=await uploads.add(target.draft,file,file.name||'录下的声音.'+(mime==='audio/mp4'?'m4a':mime.split('/')[1]),options);added++;if(composer===target)await renderUploads();if(!C.deviceGuest?.())void uploads.upload(row.id).catch(error=>{if(composer===target)setStatus(error.message+'；可重试或移除附件后保存文字。');});}return added;
}
export async function mediaChange(el){if(!['jx-media-files','jx-camera-photo','jx-camera-video'].includes(el?.id))return false;try{await addFiles([...el.files]);}catch(error){setStatus(error.message);}finally{el.value='';}return true;}
export async function completeMediaComposer(form){
 if(!composer||composer.form!==form)return null;
 if(recording)throw new Error('请先停止录音并试听，或取消录音');if(recorded)throw new Error('请保留这段声音，或放弃后再保存记录');
 const target=composer;if(target.storageUnavailable)return [...target.existing];const ids=await getQueue().completeDraft(target.draft);checkOwner(target.owner);return [...new Set([...target.existing,...ids])];
}
export async function savedMediaComposer(form){if(composer?.form!==form)return;if(!composer.storageUnavailable){try{await getQueue().forgetDraft(composer.draft);}catch{/* The Moment is already committed; local cleanup must not present a failed save. */}}draftUrls.clear();}

function stopRecording(discard=false){if(recording){recording.discard=discard;const active=recording;clearTimeout(active.timer);if(active.recorder.state!=='inactive')active.recorder.stop();active.stream.getTracks().forEach(track=>track.stop());}if(discard){recordingRequest=null;recorded=null;draftUrls.remove('recording-preview');}}
async function beginRecording(){
 if(!globalThis.navigator?.mediaDevices?.getUserMedia||!globalThis.MediaRecorder)throw new Error('此浏览器暂不支持录音，可通过“添加照片 / 视频 / 音频”选择已有声音文件');
 if(recording||recordingRequest)return;const target=composer;if(!target)throw new Error('请先打开记录');const request={target};recordingRequest=request;let stream;
 try{
 stream=await navigator.mediaDevices.getUserMedia({audio:true});
 if(recordingRequest!==request||composer!==target||target.owner!==me())throw new Error('记录面板已关闭，请重新开始录音');
 const choices=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'],mime=choices.find(value=>MediaRecorder.isTypeSupported(value)),recorder=new MediaRecorder(stream,mime?{mimeType:mime}:{}),parts=[];
 const active={recorder,stream,discard:false,started:Date.now()};recording=active;recorded=null;
 recorder.ondataavailable=event=>{if(event.data.size)parts.push(event.data);};
 recorder.onstop=()=>{clearTimeout(active.timer);stream.getTracks().forEach(track=>track.stop());if(recording===active)recording=null;if(active.discard||composer!==target||target.owner!==me())return;recorded=new Blob(parts,{type:recorder.mimeType||mime||'audio/webm'});const src=draftUrls.create('recording-preview',recorded);q('.jx-recording-area',target.form).innerHTML=`<div class="jx-audio-preview-wrap"><span>录音已停止，可以先听听。</span><audio class="jx-audio-preview" controls src="${esc(src)}"></audio><div>${mediaButton('保留这段声音','keep')}${mediaButton('放弃录音','discard')}</div></div>`;audioHint(target);setStatus('录音尚未上传。请补充地点和人物，再保存这盘磁带。');};
 recorder.onerror=()=>{stopRecording(true);setStatus('录音中断，请检查麦克风后重试。');};recorder.start(1000);audioHint(target);
 active.timer=setTimeout(()=>{if(recording===active)stopRecording();},60000);
 q('.jx-recording-area',target.form).innerHTML=`<div class="jx-recording-live"><span role="status">正在录音，最长 60 秒。完成后停止并试听。</span>${mediaButton('停止录音','stop')}${mediaButton('取消录音','discard')}</div>`;
 }catch(error){if(recording&&recording.stream===stream){const active=recording;active.discard=true;clearTimeout(active.timer);if(active.recorder.state!=='inactive')active.recorder.stop();recording=null;}stream?.getTracks().forEach(track=>track.stop());throw error;}
 finally{if(recordingRequest===request)recordingRequest=null;}
}
async function renderLibrary(loadMore=false){
 const target=composer;if(!target)return;
 if(!target.library||loadMore){const cursor=loadMore?target.library?.next_cursor:null;const response=await api('/journey-media?limit=12'+(cursor?'&cursor='+encodeURIComponent(cursor):''));if(composer!==target)return;target.library={items:loadMore?[...target.library.items,...response.items]:response.items,next_cursor:response.next_cursor};}
 const panel=q('.jx-media-library',target.form);if(!panel)return;
 panel.innerHTML=`<p>可重新关联已上传附件。主动删除会让引用它的记录无法再读取附件；文字仍会保留。</p>${target.library.items.length?target.library.items.map(item=>`<div class="jx-library-item" data-library-id="${esc(item.id)}"><div><strong>${esc(item.name)}</strong><span>${sizeLabel(item.size)} · ${item.status==='ready'?'已上传':item.status==='uploading'?'上传中':'尚未完成'}</span></div><div>${item.status==='ready'?mediaButton('加入这一刻','attach',`data-media-id="${esc(item.id)}"`):''}${mediaButton('删除文件','delete',`data-media-id="${esc(item.id)}" data-version="${item.version}"`)}</div></div>`).join(''):'<p>还没有已上传附件。</p>'}${target.library.next_cursor?mediaButton('继续查看附件','library-more'):''}`;
}
export async function mediaAction(el){
 const action=el?.dataset?.action;if(!action?.startsWith('jx-media-'))return false;
 try{
  scope();if(action.startsWith('jx-media-exif-')){await applyPhoto(el,action.slice('jx-media-exif-'.length));return true;}if(action==='jx-media-inline-toggle'){const audio=el.closest('.jx-audio-card')?.querySelector('audio');if(!audio)throw new Error('声音尚未读取，请重试');if(audio.paused){for(const other of globalThis.document?.querySelectorAll('audio')||[])if(other!==audio&&!other.paused)other.pause();try{await audio.play();}catch{throw new Error('声音暂时无法播放，请重新读取后再试');}}else audio.pause();return true;}if(action==='jx-media-load-retry'){const node=el.closest('.jx-private-media');if(node){delete node.dataset.mediaLoading;node.innerHTML='<span>重新读取私密附件…</span>';await hydrate(node,mountId);}return true;}
  if(!composer)throw new Error('请重新打开记录');const uploads=getQueue(),id=el.dataset.uploadId;
  if(action==='jx-media-record')await beginRecording();
  else if(action==='jx-media-audio-people')await loadAudioPeople(composer);
  else if(action==='jx-media-audio-person'){const field=composer.form.elements?.namedItem?.('companions');if(field){const names=field.value.split(/[、,，\n]/).map(name=>name.trim()).filter(Boolean),name=el.dataset.person;if(name&&!names.includes(name))names.push(name);field.value=names.join('、');composer.onChange();}}
  else if(action==='jx-media-audio-remark'){const text=composer.form.elements?.namedItem?.('text');text?.focus();text?.scrollIntoView?.({block:'center',behavior:'smooth'});}
  else if(action==='jx-media-locate'){el.disabled=true;try{await captureLocation(composer.form);}finally{el.disabled=false;}}
  else if(action==='jx-media-stop')stopRecording();
  else if(action==='jx-media-discard'){stopRecording(true);q('.jx-recording-area',composer.form).innerHTML='';setStatus('录音已取消。');audioHint(composer);}
  else if(action==='jx-media-keep'){if(!recorded)throw new Error('没有待保留的录音');const blob=recorded,target=composer;if(!await addFiles([blob],{recordedHere:true}))throw new Error('声音未能加入附件，请检查文件大小限制');if(recorded===blob)recorded=null;if(composer===target){draftUrls.remove('recording-preview');q('.jx-recording-area',target.form).innerHTML='';}}
  else if(action==='jx-media-retry'){el.disabled=true;try{await uploads.upload(id);}finally{el.disabled=false;}}
  else if(action==='jx-media-poster-retry'){
   const expected=scope(),row=await storage.get(expected,id);if(!row)return;
   const poster=await ensureDraftPoster(storage,expected,row,true);checkOwner(expected);
   if(!poster)throw Error('无法读取该视频首帧，可以重试或播放原片');
   await renderUploads();
  }
  else if(action==='jx-media-cancel'){el.disabled=true;try{await uploads.cancel(id);draftUrls.remove(id);draftUrls.remove(id+':poster');await renderUploads();composer?.onChange();}finally{el.disabled=false;}}
  else if(action==='jx-media-remove-existing'){composer.existing=composer.existing.filter(id=>id!==el.dataset.mediaId);composer.onChange();await renderUploads();}
  else if(action==='jx-media-library'||action==='jx-media-library-more'){await renderLibrary(action==='jx-media-library-more');}
  else if(action==='jx-media-attach'){if(!composer.existing.includes(el.dataset.mediaId))composer.existing.push(el.dataset.mediaId);const attached=composer.library?.items.find(item=>item.id===el.dataset.mediaId);if(attached)mediaTypes.set(attached.id,attached.mime.split('/')[0]);composer.onChange();await renderUploads();setStatus('已加入当前草稿，保存记录后建立关联。');}
  else if(action==='jx-media-delete'){const row=el.closest('.jx-library-item');row.insertAdjacentHTML('beforeend',`<div class="jx-media-delete-confirm"><p>删除这个文件会使所有引用它的记录无法再播放或查看。确认删除？</p>${mediaButton('确认删除文件','delete-confirm',`data-media-id="${esc(el.dataset.mediaId)}" data-version="${el.dataset.version}"`)}</div>`);el.disabled=true;}
  else if(action==='jx-media-delete-confirm'){el.disabled=true;try{await api('/journey-media/'+encodeURIComponent(el.dataset.mediaId),'DELETE',{version:Number(el.dataset.version)});await storage.remove(owner,'saved-video:'+el.dataset.mediaId);composer.existing=composer.existing.filter(id=>id!==el.dataset.mediaId);for(const row of await uploads.list(composer.draft))if(row.asset_id===el.dataset.mediaId)await uploads.cancel(row.id);composer.library=null;composer.onChange();unmountMedia();mountJourneyMedia();await renderUploads();await renderLibrary();setStatus('文件访问已撤销、额度已释放；底层清理由系统继续处理。');}finally{el.disabled=false;}}
 }catch(error){setStatus(error.message);C.toast(error.message);}
 return true;
}
export function mediaDraftIds(form){return composer?.form===form?[...composer.existing]:null;}
export async function hasMediaDraft(clientId){const expected=scope();if(!expected||!clientId)return false;try{const rows=await storage.list(expected,'new:'+clientId);return expected===me()&&rows.length>0;}catch{return false;}}
export async function prepareMediaComposer(form){
 if(!composer||composer.form!==form)return null;if(recording)throw new Error('请先停止录音并试听');if(recorded)throw new Error('请保留这段声音，或明确放弃录音');
 const target=composer,rows=target.storageUnavailable?[]:await getQueue().list(target.draft);checkOwner(target.owner);
 return {media_ids:[...new Set([...target.existing,...rows.filter(row=>row.status==='ready').map(row=>row.asset_id)])],mediaDraft:rows.length?target.draft:null,mediaPending:rows.some(row=>row.status!=='ready')};
}
export async function syncDraftMedia(draft,expected){scope();checkOwner(expected);return getQueue().completeDraft(draft);}
export async function dropMomentVideos(item,expected,referenced=new Set()){
 if(!storage||!item)return;
 for(const id of item.media_ids||[])if(!referenced.has(id))await storage.remove(expected,'saved-video:'+id);
 if(item._media_draft)for(const row of await storage.list(expected,item._media_draft))await storage.remove(expected,row.id);
}
export async function clearDraftMedia(draft,expected){scope();checkOwner(expected);return getQueue().forgetDraft(draft);}
export function localMediaMarkup(item,detail=false){if(!item._media_draft)return '';const ratio=mediaRatios.get('draft:'+item._media_draft);return `<div class="jx-media-gallery ${detail?'jx-media-detail':'jx-media-card'}"><div class="jx-private-media" data-local-media-draft="${esc(item._media_draft)}" ${!detail&&ratio?`style="--gx-media-ratio:${ratio}"`:""} ${metadataAttrs(item)} data-media-detail="${detail}" data-media-exclude="${esc(JSON.stringify(item.media_ids||[]))}" aria-busy="true"><span>读取本机附件…</span></div></div>`;}
async function hydrateLocal(node,generation){
 const expected=owner;try{const excluded=globalThis.navigator?.onLine===false?[]:JSON.parse(node.dataset.mediaExclude||'[]'),rows=(await storage.list(expected,node.dataset.localMediaDraft)).filter(row=>!excluded.includes(row.asset_id));checkOwner(expected);if(generation!==mountId||!node.isConnected)return;
  for(const row of rows)if(row.mime.startsWith('video/')&&!row.poster)row.poster=await ensureDraftPoster(storage,expected,row);
  checkOwner(expected);if(generation!==mountId||!node.isConnected)return;
  const detail=node.dataset.mediaDetail==='true';node.innerHTML=(detail?rows:rows.slice(0,1)).map(row=>{const src=mediaUrls.create('local:'+row.id,row.blob),attrs=`src="${esc(src)}" data-local-upload-id="${esc(row.id)}" data-media-loaded="true"`;return row.mime.startsWith('image/')?`<div class="jx-visual-frame"><img ${attrs} alt="${esc(row.name)}">${metadataMarkup(node)}</div>`:row.mime.startsWith('video/')?videoCard(attrs+(row.poster?' poster="'+esc(mediaUrls.create('poster:'+uuid(),row.poster))+'"':''),metadataMarkup(node,true)):audioCard(attrs,detail,node);}).join('');bindPlayback(node);if(!detail){const img=node.querySelector('img');if(img){listPhotoAction(node,img,detail);const size=()=>{if(img.naturalWidth&&img.naturalHeight){const ratio=Math.max(.75,Math.min(1.5,img.naturalWidth/img.naturalHeight));mediaRatios.set('draft:'+node.dataset.localMediaDraft,ratio);node.style.setProperty('--gx-media-ratio',String(ratio));}};img.addEventListener('load',size,{once:true});if(img.complete)size();}}node.dataset.mediaKind=rows[0]?.mime.split('/')[0]||'';node.setAttribute('aria-busy','false');if(!rows.length)node.closest('.jx-media-gallery')?.remove();
 }catch{if(expected===me()&&node.isConnected)node.innerHTML='<span>本机附件暂时无法读取</span>';}
}
