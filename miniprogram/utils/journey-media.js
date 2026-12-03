const sha256=require('./sha256');
const {jpegCandidates}=require('./photo-exif');
const {range:motionRange}=require('./motion-photo');
let motionSequence=0;
const activeMotionFiles=new Set();
const mimeByExt={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',mp4:'video/mp4',webm:'video/webm',mp3:'audio/mpeg',m4a:'audio/mp4',wav:'audio/wav',ogg:'audio/ogg',aac:'audio/aac'};
const labels={local:'已保存在此设备',uploading:'正在上传',paused:'已暂停，可继续',failed:'上传未完成',ready:'已上传，等待保存片刻',linked:'已关联片刻'};
const clone=value=>JSON.parse(JSON.stringify(value));
function detectMime(bytes){const word=(offset,length)=>String.fromCharCode(...bytes.slice(offset,offset+length));if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg';if(bytes[0]===137&&word(1,3)==='PNG')return 'image/png';if(word(0,4)==='RIFF'&&word(8,4)==='WEBP')return 'image/webp';if(word(0,4)==='RIFF'&&word(8,4)==='WAVE')return 'audio/wav';if(word(0,3)==='ID3')return 'audio/mpeg';if(word(4,4)==='ftyp'&&!/hei[cfx]|mif1|avif/.test(word(8,24)))return 'video/mp4';if(bytes[0]===26&&bytes[1]===69&&bytes[2]===223&&bytes[3]===163)return 'video/webm';return null}
const call=(target,name,args={})=>new Promise((resolve,reject)=>target[name]({...args,success:resolve,fail:e=>reject(Error(e.errMsg||e.message||'设备操作失败'))}));
module.exports=function createMedia({api,getOwner,allowLocal=()=>false,onChange=()=>{}}){
 const owner=getOwner(),key='youxin:journey-media:v1:'+owner,active=new Map(),downloads=new Set(),cache=new Map();
 let entries=(wx.getStorageSync(key)||[]).filter(x=>x.owner===owner).map(x=>({...x,status:x.status==='uploading'?'paused':x.status})),dead=false,recorder=null,recording=false,cancelRecording=false,recordResolve=null,recordReject=null,audio=null,audioPlaying=false,audioRequested=false,audioWaiting=false,audioSeeking=false,audioPath='',playingId='';
 const isOwner=()=>!dead&&owner&&!wx.getStorageSync('youxin:account-blocked:v1:'+owner)&&owner===getOwner()&&(!getApp().globalData.customer?.id||getApp().globalData.customer.id===owner);
 function guard(){if(!isOwner())throw Error('账号已变化，请重新打开自己的媒体草稿')}
 function emit(){if(isOwner())onChange(items(),{recording})}
 function persist(){guard();wx.setStorageSync(key,entries);emit()}
 function items(){return isOwner()?entries.map(x=>({...x,statusLabel:labels[x.status]||x.status,kind:x.mime.split('/')[0],progress:Math.min(100,Math.floor((x.receivedBytes||0)/x.size*100))})):[]}
 function find(id){guard();const d=entries.find(x=>x.localId===id);if(!d)throw Error('本地媒体不存在');return d}
 async function request(path,method='GET',body,op){
  guard();
  try{const result=await api.request(path,method,body,true,false,op,{owner});guard();return result}
  catch(error){if([401,403,404].includes(error.status)&&motionPaths.size){releaseMotion();if(isOwner())onChange(items(),{motionRevoked:true})}throw error}
 }
 async function verify(){const me=await request('/me');if(me.customer?.id!==owner)throw Error('账号已变化，请重新打开自己的媒体草稿');return owner}
 const remoteCoverKey='youxin:journey-covers:v1:'+owner;
 const coverJobs=new Map();
 let coverQueue=Promise.resolve();
 const ownerHash=sha256(Uint8Array.from(Array.from(owner||'').map(c=>c.charCodeAt(0)&255))).slice(0,16);
 const remotePrefix=(wx.env?.USER_DATA_PATH||'')+'/journey-'+ownerHash+'-remote-';
 const motionPrefix=(wx.env?.USER_DATA_PATH||'')+'/journey-'+ownerHash+'-motion-';
 const motionPaths=new Set();
 let motionEpoch=0;
 // A hard process exit may skip onHide. Never sweep another live page's file.
 const files=wx.getFileSystemManager?.(),root=wx.env?.USER_DATA_PATH;
 if(root&&files?.readdir)files.readdir({dirPath:root,success:({files:names})=>{
  for(const name of names||[]){
   const path=root+'/'+name;
   if(path.startsWith(motionPrefix)&&/^[a-z0-9]+-[a-z0-9]+\.mp4$/.test(path.slice(motionPrefix.length))&&!activeMotionFiles.has(path))void dropMotion(path);
  }
 },fail(){}});
 function dropMotion(path){return call(wx.getFileSystemManager(),'unlink',{filePath:path}).catch(()=>{})}
 function releaseMotion(){
  motionEpoch++;
  for(const path of motionPaths){activeMotionFiles.delete(path);void dropMotion(path)}
  motionPaths.clear();
 }
 async function embeddedMotion(id,expectedLength){
  guard();
  releaseMotion();
  const epoch=motionEpoch;
  const check=()=>{guard();if(epoch!==motionEpoch)throw Error('动态照片播放已取消')};
  // Only this owner's offline originals or the authorized download path can be opened.
  const local=allowLocal()?entries.find(entry=>entry.owner===owner&&(entry.localId===id||entry.mediaId===id)&&entry.mime==='image/jpeg'):null;
  const source=local?local.path:await download(id);check();
  const fs=wx.getFileSystemManager(),file=await call(fs,'readFile',{filePath:source});check();
  const data=new Uint8Array(file.data),part=motionRange(data,expectedLength);
  if(!part)throw Error('未能读取动态片段，已保留原照片');
  const path=motionPrefix+Date.now().toString(36)+'-'+(++motionSequence).toString(36)+'.mp4';
  motionPaths.add(path);activeMotionFiles.add(path);
  try {
   await call(fs,'writeFile',{filePath:path,data:data.slice(part.offset).buffer});check();
   return path;
  }catch(error){motionPaths.delete(path);activeMotionFiles.delete(path);await dropMotion(path);throw error}
 }
 async function saveCover(source,target,bytes){
  const png=await require('./video-cover').firstFrame(source,guard,bytes);guard();
  if(!png)return '';
  await call(wx.getFileSystemManager(),'writeFile',{filePath:target,data:png});
  if(!isOwner()){await call(wx.getFileSystemManager(),'unlink',{filePath:target}).catch(()=>{});guard()}
  return target;
 }
 async function recoverOldCovers(){
  for(const file of entries.filter(d=>d.mime?.startsWith('video/')&&!d.posterPath)){
   if(!isOwner())return;
   try{const target=await saveCover(file.path,file.path+'.cover.png');if(!target)continue;
    if(!entries.includes(file)){await call(wx.getFileSystemManager(),'unlink',{filePath:target}).catch(()=>{});continue}
    file.posterPath=target;persist();if(isOwner())onChange(items(),{recording,posterReady:file.localId});
   }catch{}
  }
 }
 async function fetchPoster(id){
  guard();const registry=wx.getStorageSync(remoteCoverKey)||[],fs=wx.getFileSystemManager();
  const path=remotePrefix+sha256(Uint8Array.from(Array.from(id).map(c=>c.charCodeAt(0)&255)))+'.png';
  if(registry.includes(path)){try{fs.accessSync(path);return path}catch{}}
  const source=await download(id);guard();const poster=await saveCover(source,path);if(!poster)return '';
  try{const next=[path,...registry.filter(p=>p!==path&&p.startsWith(remotePrefix))];wx.setStorageSync(remoteCoverKey,next.slice(0,48));
   for(const expired of next.slice(48))await call(fs,'unlink',{filePath:expired}).catch(()=>{});
  }catch{await call(fs,'unlink',{filePath:path}).catch(()=>{});return ''}
  return path;
 }
 function posterFor(id){
  guard();const local=entries.find(row=>row.mediaId===id&&row.posterPath);if(local)return Promise.resolve(local.posterPath);
  if(!coverJobs.has(id)){const job=coverQueue.then(()=>fetchPoster(id));coverQueue=job.catch(()=>{});coverJobs.set(id,job);job.finally(()=>coverJobs.delete(id)).catch(()=>{});}
  return coverJobs.get(id);
 }
 async function addFile(file){
  guard();const name=file.name||file.path.split('/').pop(),ext=name.split('.').pop().toLowerCase();
  const fs=wx.getFileSystemManager(),read=await call(fs,'readFile',{filePath:file.path});guard();const bytes=new Uint8Array(read.data),size=bytes.byteLength;
  const mime=file.mime||mimeByExt[ext]||detectMime(bytes);
  if(!mime||!Object.values(mimeByExt).includes(mime))throw Error('暂不支持这个媒体格式；HEIC 请先转换为真实 JPEG 图片');
  if(!size||size>32*1024*1024)throw Error('文件为空或超过 32 MB，请选择更短的片段');
  const localId=api.key(),safeOwner=sha256(Uint8Array.from(Array.from(owner).map(c=>c.charCodeAt(0)&255))).slice(0,16),safeId=localId.replace(/[^a-zA-Z0-9_-]/g,'');
  const path=wx.env.USER_DATA_PATH+'/journey-'+safeOwner+'-'+safeId+'.'+(Object.keys(mimeByExt).find(k=>mimeByExt[k]===mime)||'bin');
  if(file.path.startsWith(wx.env.USER_DATA_PATH+'/')&&typeof fs.copyFile==='function')await call(fs,'copyFile',{srcPath:file.path,destPath:path});
  else await call(fs,'saveFile',{tempFilePath:file.path,filePath:path});
  if(!isOwner()){await call(fs,'unlink',{filePath:path}).catch(()=>{});guard()}
  let posterPath='';
  if(mime.startsWith('video/')){try{posterPath=await saveCover(path,path+'.cover.png',bytes)}catch{if(posterPath)await call(fs,'unlink',{filePath:posterPath}).catch(()=>{});posterPath=''}
   if(!isOwner()){for(const filePath of [posterPath,path].filter(Boolean))await call(fs,'unlink',{filePath}).catch(()=>{});guard()}
  }
  const photoCandidate=mime==='image/jpeg'?jpegCandidates(bytes):null;
  const motion=mime==='image/jpeg'?motionRange(bytes):null;
  const d={owner,localId,...(motion?{metadata:{motion_photo:true,motion_bytes:motion.length}}:{}),...(posterPath?{posterPath}:{}),...(photoCandidate?{photoCandidate}:{}),clientId:api.key(),operationId:api.key(),path,name,mime,size,recorded_here:!!file.recorded_here,sha256:sha256(bytes),duration:file.duration||null,status:'local',mediaId:null,receivedBytes:0,error:''};
  entries.push(d);try{persist()}catch(e){entries=entries.filter(x=>x!==d);if(posterPath)await call(fs,'unlink',{filePath:posterPath}).catch(()=>{});await call(fs,'unlink',{filePath:path}).catch(()=>{});throw Error('本地媒体描述无法保存，请清理设备空间后重新选择')};return clone(d);
 }
 async function choose(kind,source='album'){
  if(allowLocal())guard();else await verify();if(!['image','video','mixed'].includes(kind))throw Error('请选择照片或短视频');
  const result=await call(wx,'chooseMedia',{count:kind==='video'?1:6,mediaType:kind==='mixed'?['image','video']:[kind],sourceType:[source],maxDuration:60,sizeType:['original'],camera:'back'});guard();
  const added=[];for(const file of result.tempFiles||[]){guard();const path=file.tempFilePath;added.push(await addFile({path,name:path.split('/').pop(),duration:file.duration?file.duration*1000:null}))}return added;
 }
 async function chooseAudioFile(){
  if(allowLocal())guard();else await verify();if(typeof wx.chooseMessageFile!=='function')throw Error('此微信环境不支持选择声音文件，可录音或在Web导入');
  const result=await call(wx,'chooseMessageFile',{count:1,type:'file',extension:['mp3','m4a','wav','ogg','aac','webm']});guard();const added=[];for(const file of result.tempFiles||[]){const name=file.name||file.path.split('/').pop(),ext=name.split('.').pop().toLowerCase(),mime=mimeByExt[ext];if(!mime||!mime.startsWith('audio/'))throw Error('请选择MP3、M4A、WAV、OGG或AAC声音文件');added.push(await addFile({path:file.path,name,mime}));}return added;
 }
 async function upload(id){
  const d=find(id);if(active.has(id))return active.get(id).promise;if(['ready','linked'].includes(d.status))return clone(d);
  const token={cancelled:false,promise:null};active.set(id,token);
  const run=async()=>{try{
   await verify();if(token.cancelled)return;
   d.status='uploading';d.error='';persist();
   const q=await request('/journey-media/quota');if(!q.limits?.allowed_mimes?.includes(d.mime))throw Error('服务器暂不支持这个媒体格式');
   if(d.size>q.limits.max_file_bytes[d.mime.split('/')[0]])throw Error('文件超过媒体大小限制');
   const data=await call(wx.getFileSystemManager(),'readFile',{filePath:d.path});guard();const bytes=new Uint8Array(data.data);
   if(bytes.length!==d.size||sha256(bytes)!==d.sha256)throw Error('本地文件已变化或丢失，请重新选择');
   let r=null;if(d.mediaId){try{r=await request('/journey-media/uploads/'+encodeURIComponent(d.mediaId))}catch(e){if(![404,410].includes(e.status))throw e}}
   if(d.mediaId&&(!r||['expired','cancelled','failed'].includes(r.upload?.status)||['expired','cancelled','failed'].includes(r.item?.status))){d.mediaId=null;d.clientId=api.key();d.operationId=api.key();d.receivedBytes=0;persist();r=null}
   if(token.cancelled)return;
   if(!r)r=await request('/journey-media/uploads','POST',{name:d.name,mime:d.mime,size:d.size,sha256:d.sha256,client_id:d.clientId},d.operationId);
   d.mediaId=r.item.id;persist();
   if(r.item.status==='ready'){d.status='ready';d.receivedBytes=d.size;persist();return clone(d)}
   if(r.upload?.status==='expired'||r.upload?.status==='cancelled')throw Error('上传会话已失效，请移除后重新选择文件');
   const size=r.chunk_size||q.limits.chunk_size,received=new Set(r.upload?.received_indices||[]);
   for(let index=0;index<Math.ceil(bytes.length/size);index++){
    guard();if(token.cancelled)return;if(received.has(index))continue;
    const part=bytes.slice(index*size,Math.min(bytes.length,(index+1)*size));
    await request('/journey-media/uploads/'+encodeURIComponent(d.mediaId)+'/chunks/'+index,'PUT',{base64:wx.arrayBufferToBase64(part.buffer)},d.operationId+'-'+index);
    received.add(index);d.receivedBytes=Array.from(received).reduce((sum,n)=>sum+Math.min(size,Math.max(0,bytes.length-n*size)),0);persist();
   }
   guard();if(token.cancelled)return;
   r=await request('/journey-media/uploads/'+encodeURIComponent(d.mediaId)+'/complete','POST',{},d.operationId+'-complete');
   if(r.item?.status!=='ready')throw Error('服务器尚未确认媒体完成，请稍后重试');
   if(token.cancelled)return;d.status='ready';d.receivedBytes=d.size;d.error='';persist();return clone(d);
  }catch(e){if(isOwner()&&!token.cancelled){d.status='failed';d.error=e.message;try{persist()}catch{emit()}}throw e}finally{active.delete(id)}};
  token.promise=run();return token.promise;
 }
 function pause(id){const d=find(id);const token=active.get(id);if(token)token.cancelled=true;if(!['ready','linked'].includes(d.status)){d.status='paused';persist()}}
 async function remove(id){const d=find(id),running=active.get(id)?.promise;pause(id);if(running)await running.catch(()=>{});guard();if(d.mediaId&&!['ready','linked'].includes(d.status)){await verify();await request('/journey-media/uploads/'+encodeURIComponent(d.mediaId),'DELETE',{},api.key())}entries=entries.filter(x=>x.localId!==id);persist();for(const filePath of [d.path,d.posterPath===d.path+'.cover.png'?d.posterPath:null].filter(Boolean))await call(wx.getFileSystemManager(),'unlink',{filePath}).catch(()=>{})}
 function markLinked(ids){for(const d of entries)if(ids.includes(d.mediaId))d.status='linked';persist()}
 async function download(id){
  let result;try{await verify();result=await request('/journey-media/'+encodeURIComponent(id));if(result.item?.status!=='ready')throw Error('媒体尚不可查看')}catch(e){const path=cache.get(id);cache.delete(id);if(path)await call(wx.getFileSystemManager(),'unlink',{filePath:path}).catch(()=>{});throw e}if(cache.has(id))return cache.get(id);
  const app=getApp(),url=app.globalData.apiBase.replace(/\/$/,'')+'/api/v1/journey-media/'+encodeURIComponent(id)+'/content',token=app.globalData.token;
  if(!token)throw Error('登录已过期，请重新连接');
  const response=await new Promise((resolve,reject)=>{let task;task=wx.downloadFile({url,header:{Authorization:'Bearer '+token,'X-Journey-Owner':owner},success:resolve,fail:e=>reject(Error(e.errMsg||'私有媒体下载失败')),complete:()=>downloads.delete(task)});downloads.add(task)});
  if(!isOwner()||response.statusCode!==200){if(response.tempFilePath)await call(wx.getFileSystemManager(),'unlink',{filePath:response.tempFilePath}).catch(()=>{});guard();throw Error(response.statusCode===401?'登录已过期，请重新连接':'无法读取私有媒体')}
  cache.set(id,response.tempFilePath);return response.tempFilePath;
 }
 const seconds=value=>Number.isFinite(Number(value))&&Number(value)>0?Number(value):0;
 function playbackState(){if(isOwner())onChange(items(),{recording,playing:audioPlaying,requested:audioRequested,waiting:audioWaiting,seeking:audioSeeking,playingId,currentTime:seconds(audio?.currentTime),duration:seconds(audio?.duration)})}
 function detachAudio(){const previous=audio;audio=null;audioPlaying=false;audioRequested=false;audioWaiting=false;audioSeeking=false;previous?.stop();previous?.destroy()}
 function play(path,id=''){
  guard();detachAudio();audio=wx.createInnerAudioContext();const player=audio;audioPath=path;playingId=id;audio.src=path;
  const current=()=>{if(audio!==player)return false;if(!isOwner()){detachAudio();return false}return true};
  audio.onPlay?.(()=>{if(current()&&audioRequested){audioPlaying=true;audioWaiting=false;playbackState()}});
  const paused=()=>{if(current()){audioPlaying=false;audioRequested=false;audioWaiting=false;audioSeeking=false;playbackState()}};
  audio.onPause?.(paused);audio.onStop?.(paused);audio.onEnded?.(paused);
  audio.onError?.(e=>{if(current()){audioPlaying=false;audioRequested=false;audioWaiting=false;audioSeeking=false;onChange(items(),{recording,playing:false,requested:false,waiting:false,seeking:false,playingId,error:e.errMsg||'音频无法播放'})}});
  audio.onWaiting?.(()=>{if(current()){audioWaiting=true;playbackState()}});
  audio.onSeeking?.(()=>{if(current()){audioSeeking=true;playbackState()}});
  audio.onSeeked?.(()=>{if(current()){audioSeeking=false;playbackState()}});
  audio.onTimeUpdate?.(()=>{if(current()){audioWaiting=false;playbackState()}});
  audio.onCanplay?.(()=>{if(current())playbackState()});
  audioRequested=true;audioPlaying=typeof audio.onPlay!=='function';audio.play();playbackState();
 }
 function togglePlayback(path,id=''){guard();if(audio&&audioPath===path&&playingId===id){if(audioRequested){audioRequested=false;audioPlaying=false;audio.pause()}else{audioRequested=true;audioPlaying=typeof audio.onPlay!=='function';audio.play()}playbackState();return}play(path,id)}
 function seekPlayback(value,id=''){guard();const duration=seconds(audio?.duration),target=Number(value);if(!audio||playingId!==id||!duration||!Number.isFinite(target))return false;audio.seek(Math.max(0,Math.min(duration,target)));playbackState();return true}
 function stopPlayback(){audioRequested=false;audioPlaying=false;audioWaiting=false;audioSeeking=false;audio?.stop();playbackState()}
 function initRecorder(){if(recorder)return;recorder=wx.getRecorderManager();recorder.onStart(()=>{recording=true;emit()});recorder.onStop(async result=>{recording=false;emit();try{if(cancelRecording||!isOwner()){recordResolve?.(null);return}const d=await addFile({path:result.tempFilePath,name:'录音-'+Date.now()+'.mp3',mime:'audio/mpeg',duration:result.duration,recorded_here:true});recordResolve?.(d);if(isOwner())onChange(items(),{recording,recorded:d})}catch(e){recordReject?.(e);if(isOwner())onChange(items(),{recording,error:e.message})}finally{recordResolve=null;recordReject=null}});recorder.onError(e=>{recording=false;recordReject?.(Error(e.errMsg||'录音失败'));recordResolve=null;recordReject=null;if(isOwner())onChange(items(),{recording,error:e.errMsg||'请检查麦克风权限后重试'})});recorder.onInterruptionBegin?.(()=>stopRecording(false).catch(()=>{}))}
 async function startRecording(){if(allowLocal())guard();else await verify();initRecorder();if(recording)return;cancelRecording=false;recorder.start({duration:60000,sampleRate:44100,numberOfChannels:1,encodeBitRate:96000,format:'mp3'})}
 function stopRecording(cancel=false){if(!recorder||!recording)return Promise.resolve(null);cancelRecording=cancel;return new Promise((resolve,reject)=>{recordResolve=resolve;recordReject=reject;recorder.stop()})}
 function suspend(){releaseMotion();for(const id of active.keys())pause(id);stopRecording(false).catch(()=>{});stopPlayback()}
 function dispose(){releaseMotion();for(const token of active.values())token.cancelled=true;cancelRecording=true;dead=true;if(recording)recorder?.stop();for(const task of downloads)task?.abort?.();audio?.stop();audio?.destroy();for(const path of cache.values())call(wx.getFileSystemManager(),'unlink',{filePath:path}).catch(()=>{});cache.clear()}
 return {items,addFile,posterFor,recoverOldCovers,choose,chooseAudioFile,upload,pause,remove,markLinked,download,embeddedMotion,releaseMotion,play,togglePlayback,seekPlayback,stopPlayback,startRecording,stopRecording,suspend,dispose};
};
