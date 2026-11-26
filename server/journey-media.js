import {Context,AppError,fail,now,uid,str,num,parse,sha,json} from './core.js';
import {journeyAccess,guardJourneyAccess,pageParams,cursorWhere,paged,version,fields,sharedMomentSql} from './journey-core.js';
import {inspectMedia} from './journey-media-format.js';

const CHUNK=32768,DAY=86400000;
const TYPES=['image/jpeg','image/png','image/webp','video/mp4','video/webm','audio/mpeg','audio/mp4','audio/wav','audio/ogg','audio/webm','audio/aac'];
const terminal=new Set(['failed','expired','cancelled','deleted']);
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(n=>n.toString(16).padStart(2,'0')).join('');
const kindOf=mime=>mime.split('/')[0];
function limits(env){
 const config=(name,fallback)=>{if(env[name]===undefined||env[name]==='')return fallback;const value=Number(env[name]);if(!Number.isSafeInteger(value)||value<1)fail(503,'MEDIA_CONFIG','媒体额度配置无效');return value;};
 return {limit_bytes:config('JOURNEY_MEDIA_QUOTA_BYTES',256*1024*1024),chunk_size:CHUNK,max_file_bytes:{image:config('JOURNEY_IMAGE_MAX_BYTES',20*1024*1024),video:config('JOURNEY_VIDEO_MAX_BYTES',32*1024*1024),audio:config('JOURNEY_AUDIO_MAX_BYTES',20*1024*1024)},allowed_mimes:TYPES};
}
function mediaView(row){return {...Object.fromEntries(['id','name','mime','size','sha256','status','version','created_at','updated_at','deleted_at'].map(key=>[key,row[key]??null])),kind:kindOf(row.mime),content_url:row.status==='ready'&&!row.deleted_at?'/api/v1/journey-media/'+row.id+'/content':null,metadata:parse(row.metadata)};}
function versionView(row){return {...Object.fromEntries(['id','kind','mime','size','sha256','status','created_at'].map(key=>[key,row[key]])),content_url:'/api/v1/journey-media/'+row.media_id+'/content'};}
async function owned(c,id,{deleted=false}={}){const m=await c.one('SELECT * FROM journey_media WHERE id=? AND customer_id=?'+(deleted?'':' AND deleted_at IS NULL'),id,c.user.id);if(!m)fail(404,'NOT_FOUND','媒体不存在');return m;}
async function readable(c,id){
 const m=await c.one('SELECT * FROM journey_media WHERE id=? AND deleted_at IS NULL',id);if(!m)fail(404,'NOT_FOUND','媒体不存在');if(m.customer_id===c.user.id)return m;
 if(m.status!=='ready')fail(404,'NOT_FOUND','媒体不存在');
 const grant=await c.one(`SELECT m.id FROM moments m JOIN journeys j ON j.id=m.journey_id JOIN json_each(m.media_ids) ref ON ref.value=? WHERE m.author_id=? AND ${sharedMomentSql('m')} AND m.deleted_at IS NULL AND j.deleted_at IS NULL AND (j.customer_id=? OR EXISTS(SELECT 1 FROM journey_members member WHERE member.journey_id=j.id AND member.customer_id=? AND member.status='active' AND member.deleted_at IS NULL)) LIMIT 1`,id,m.customer_id,c.user.id,c.user.id);
 if(!grant)fail(404,'NOT_FOUND','媒体不存在');return m;
}
async function uploadContext(c,m){if(m.journey_id){const access=await journeyAccess(c,m.journey_id,{write:true});guardJourneyAccess(c,access);} }
async function session(c,m){const upload=await c.one('SELECT * FROM journey_media_uploads WHERE media_id=?',m.id);if(!upload)fail(404,'MEDIA_UPLOAD_NOT_FOUND','上传会话不存在');return upload;}
function requireUploading(c,m,upload){if(m.status!=='uploading'||upload.expires_at<=now())fail(409,'MEDIA_UPLOAD_TERMINAL','上传会话已结束；重新上传请使用新的客户端标识');c.guard("SELECT version=? AND status='uploading' AND deleted_at IS NULL FROM journey_media WHERE id=?",m.version,m.id);c.guard('SELECT expires_at>? FROM journey_media_uploads WHERE media_id=?',now(),m.id);}
async function uploadView(c,m,deduplicated=false,uploadOverride=null){
 const u=uploadOverride||await session(c,m),parts=await c.all('SELECT chunk_index,size FROM journey_media_chunks WHERE media_id=? ORDER BY chunk_index',m.id);
 return {item:mediaView(m),upload:{id:m.id,status:m.status,expires_at:u.expires_at,received_indices:parts.map(x=>x.chunk_index),received_bytes:parts.reduce((n,x)=>n+x.size,0)},chunk_size:u.chunk_size,deduplicated};
}
async function quota(c){const config=limits(c.env),row=await c.one("SELECT COALESCE(sum(CASE WHEN status='ready' THEN size ELSE 0 END),0) used_bytes,COALESCE(sum(CASE WHEN status='uploading' THEN size ELSE 0 END),0) reserved_bytes FROM journey_media WHERE customer_id=? AND deleted_at IS NULL",c.user.id),pending=await c.one("SELECT count(*) n FROM journey_media_objects WHERE customer_id=? AND status='retired'",c.user.id);return {limit_bytes:config.limit_bytes,...row,available_bytes:Math.max(0,config.limit_bytes-row.used_bytes-row.reserved_bytes),cleanup_pending:pending.n};}
function retire(c,m,kind=null){c.add("UPDATE journey_media_objects SET status='retired',retired_at=COALESCE(retired_at,?),next_attempt_at=?,updated_at=?,version=version+1 WHERE media_id=? AND status<>'deleted'"+(kind?' AND kind=?':''),now(),now(),now(),m.id,...(kind?[kind]:[]));}
async function timeout(operation){let timer;try{return await Promise.race([operation,new Promise((resolve,reject)=>{timer=setTimeout(()=>reject(Error('STORAGE_TIMEOUT')),15000);})]);}finally{clearTimeout(timer);}}
async function store(c,m,key,bytes,kind,hash){
 if(!c.env.BUCKET?.put)fail(503,'MEDIA_STORAGE','私有媒体存储尚未连接');
 const at=now(),lease=new Date(Date.now()+60000).toISOString();
 // Register before object storage: a failed transaction must not orphan bytes.
 await c.stmt("INSERT INTO journey_media_objects(id,created_at,updated_at,version,customer_id,media_id,storage_key,kind,size,sha256,status,lease_until,attempts,next_attempt_at) VALUES(?,?,?,1,?,?,?,?,?,?,'staging',?,0,?)",uid('obj'),at,at,m.customer_id,m.id,key,kind,bytes.length,hash,lease,at).run();
 const operation=Promise.resolve().then(()=>c.env.BUCKET.put(key,bytes,{httpMetadata:{contentType:m.mime}}));
 try{await timeout(operation);}catch{
  // A timed-out adapter may still finish its write. Requeue after settlement even
  // if an earlier cleanup already deleted this unique attempt's object.
  const requeue=()=>c.stmt("UPDATE journey_media_objects SET status='retired',retired_at=COALESCE(retired_at,?),lease_until=?,next_attempt_at=?,updated_at=?,version=version+1 WHERE storage_key=? AND status<>'active'",now(),now(),now(),now(),key).run().catch(()=>{});
  operation.then(requeue,requeue).catch(()=>{});
  fail(503,'MEDIA_STORAGE_WRITE','文件未保存成功，已收到的分片可稍后继续；也可以取消上传');
 }
 c.guard("SELECT status='staging' FROM journey_media_objects WHERE storage_key=?",key);
 c.add("UPDATE journey_media_objects SET status='active',lease_until=?,updated_at=?,version=version+1 WHERE storage_key=? AND status='staging'",now(),now(),key);
}
async function readBytes(c,key){
 if(!c.env.BUCKET?.get)fail(503,'MEDIA_STORAGE','私有媒体存储尚未连接');
 try{const object=await timeout(Promise.resolve().then(()=>c.env.BUCKET.get(key)));if(!object)throw Error('MISSING');if(object.body instanceof Uint8Array)return object.body;if(object.arrayBuffer)return new Uint8Array(await object.arrayBuffer());return new Uint8Array(await new Response(object.body).arrayBuffer());}catch{fail(503,'MEDIA_STORAGE_READ','媒体内容暂时不可读取，请稍后重试');}
}
function decodeChunk(value){str(value,'分片',45000);if(!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value))fail(422,'MEDIA_ENCODING','分片编码无效');let bytes;try{bytes=Uint8Array.from(atob(value),x=>x.charCodeAt(0));}catch{fail(422,'MEDIA_ENCODING','分片编码无效');}if(!bytes.length||bytes.length>CHUNK)fail(422,'MEDIA_CHUNK_SIZE','分片大小无效');return bytes;}
function failedCompletion(c,m,u,error){c.update('journey_media',m,{status:'failed'});c.update('journey_media_uploads',u,{last_error:error.code||'MEDIA_FORMAT'});retire(c,m);c.audit('journey_media.failed','journey_media',m.id,null,'failed',error.code);return json({error:{code:error.code||'MEDIA_FORMAT',message:error.message},status:'failed',cleanup_pending:true,request_id:c.requestId},error.status||422);}
async function originalVersions(c,m){return (await c.all("SELECT * FROM journey_media_versions WHERE media_id=? AND status='ready' AND deleted_at IS NULL",m.id)).map(versionView);}
const replayUpload=async(c,b,p,response)=>{const m=await owned(c,p.id||response.item.id);await uploadContext(c,m);if(terminal.has(m.status))fail(409,'MEDIA_UPLOAD_TERMINAL','上传会话已结束');};

export function installJourneyMediaRoutes(add){
 add('GET','/journey-media/quota','','本人媒体逻辑用量、上传预留、实际配置与待物理清理状态；不限制文字记录。',async c=>{await runJourneyMediaMaintenance(c.env,{customerId:c.user.id});const config=limits(c.env);return {quota:await quota(c),limits:{chunk_size:CHUNK,max_file_bytes:config.max_file_bytes,allowed_mimes:TYPES},storage_configured:!!c.env.BUCKET};});
 add('GET','/journey-media','','本人媒体管理列表，含未绑定原件与上传状态；cursor/limit分页，无存储地址。',async c=>{await runJourneyMediaMaintenance(c.env,{customerId:c.user.id});const {limit,cursor}=pageParams(c),next=cursorWhere(cursor);return paged(await c.all('SELECT * FROM journey_media WHERE customer_id=? AND deleted_at IS NULL'+next.sql+' ORDER BY created_at DESC,id DESC LIMIT ?',c.user.id,...next.args,limit+1),limit,mediaView);});
 add('POST','/journey-media/uploads','name!:string mime!:string size!:integer sha256!:string client_id!:string journey_id:string','创建私有可续传上传会话，按用户哈希去重并原子预留额度。',async(c,b)=>{
  fields(b,'name mime size sha256 client_id journey_id');if(!c.env.BUCKET?.put||!c.env.BUCKET?.get)fail(503,'MEDIA_STORAGE','私有媒体存储尚未连接');await runJourneyMediaMaintenance(c.env,{customerId:c.user.id});
  const mime=str(b.mime,'文件类型',150).split(';')[0].trim().toLowerCase();if(!TYPES.includes(mime))fail(422,'MEDIA_TYPE','支持 JPEG、PNG、WebP、MP4、WebM 与所列音频格式；HEIC 需要先实际转换');
  const config=limits(c.env),size=num(b.size,'文件大小',1,config.max_file_bytes[kindOf(mime)]),name=str(b.name,'文件名',150),client_id=str(b.client_id,'本地上传标识',150);
  if(typeof b.sha256!=='string'||!/^[a-f0-9]{64}$/.test(b.sha256))fail(422,'MEDIA_HASH','需要完整文件的 SHA256');
  const journey_id=b.journey_id==null?null:str(b.journey_id,'旅程编号',100);if(journey_id){const a=await journeyAccess(c,journey_id,{write:true});guardJourneyAccess(c,a);}
  const request_hash=await sha(JSON.stringify({name,mime,size,sha256:b.sha256,journey_id}));
  const prior=await c.one('SELECT * FROM journey_media_clients WHERE customer_id=? AND client_id=?',c.user.id,client_id);
  if(prior){if(prior.request_hash!==request_hash)fail(409,'CLIENT_ID_CONFLICT','同一本地上传标识不能用于不同文件');const m=await owned(c,prior.media_id,{deleted:true});if(m.deleted_at||terminal.has(m.status))fail(409,'MEDIA_UPLOAD_TERMINAL','旧上传已结束，重新上传请使用新的客户端标识');await uploadContext(c,m);return uploadView(c,m,m.status==='ready');}
  const same=await c.one("SELECT * FROM journey_media WHERE customer_id=? AND sha256=? AND size=? AND mime=? AND status IN ('uploading','ready') AND deleted_at IS NULL",c.user.id,b.sha256,size,mime);
  if(same){if(same.status==='uploading')await uploadContext(c,same);c.insert('journey_media_clients',{customer_id:c.user.id,client_id,media_id:same.id,request_hash});return uploadView(c,same,same.status==='ready');}
  const used=await quota(c);if(used.available_bytes<size)fail(409,'MEDIA_QUOTA','媒体额度不足；仍可保存文字、情绪和地点，也可以先管理已有媒体');
  c.guard("SELECT COALESCE(sum(size),0)+?<=? FROM journey_media WHERE customer_id=? AND deleted_at IS NULL AND status IN ('uploading','ready')",size,config.limit_bytes,c.user.id);
  const m=c.insert('journey_media',{customer_id:c.user.id,journey_id,name,mime,size,sha256:b.sha256,status:'uploading',metadata:'{}',client_id,deleted_at:null});
  const u=c.insert('journey_media_uploads',{media_id:m.id,customer_id:c.user.id,chunk_size:CHUNK,expires_at:new Date(Date.now()+DAY).toISOString()});c.insert('journey_media_clients',{customer_id:c.user.id,client_id,media_id:m.id,request_hash});c.audit('journey_media.upload_started','journey_media',m.id);return uploadView(c,m,false,u);
 },{reauthorizeReplay:replayUpload});
 add('GET','/journey-media/uploads/:id','','本人会话状态与已接收分片，用于重启后续传；过期不影响已保存原件。',async(c,b,p)=>{await runJourneyMediaMaintenance(c.env,{customerId:c.user.id});const m=await owned(c,p.id);if(m.status==='uploading')await uploadContext(c,m);return uploadView(c,m);});
 add('PUT','/journey-media/uploads/:id/chunks/:index','base64!:string','固定32KiB分片，校验长度和重复分片hash；内容寻址存储，权限与状态在提交时再次检查。',async(c,b,p)=>{
  fields(b,'base64');const m=await owned(c,p.id),u=await session(c,m);await uploadContext(c,m);requireUploading(c,m,u);
  const index=num(Number(p.index),'分片序号',0,Math.ceil(m.size/CHUNK)-1),bytes=decodeChunk(b.base64),expected=Math.min(CHUNK,m.size-index*CHUNK);if(bytes.length!==expected)fail(422,'MEDIA_CHUNK_SIZE','分片长度与声明文件不匹配');const hash=await digest(bytes);
  const prior=await c.one('SELECT * FROM journey_media_chunks WHERE media_id=? AND chunk_index=?',m.id,index),sum=await c.one('SELECT COALESCE(sum(size),0) size FROM journey_media_chunks WHERE media_id=?',m.id);
  if(prior){if(prior.sha256!==hash)fail(409,'MEDIA_CHUNK_CONFLICT','同一分片包含不同内容，请核对本地文件');return {received:true,index,received_bytes:sum.size};}
  const key=`journey-media/${m.customer_id}/${m.id}/chunks/${index}/${hash}/${uid('attempt')}`;await store(c,m,key,bytes,'chunk',hash);c.insert('journey_media_chunks',{media_id:m.id,chunk_index:index,size:bytes.length,sha256:hash,storage_key:key});return {received:true,index,received_bytes:sum.size+bytes.length};
 },{reauthorizeReplay:replayUpload});
 add('POST','/journey-media/uploads/:id/complete','','验证全部分片、整体hash和真实容器结构后保存唯一原件版本；不伪称完成转码。',async(c,b,p)=>{
  fields(b,'');const m=await owned(c,p.id);await uploadContext(c,m);if(m.status==='ready')return {item:mediaView(m),versions:await originalVersions(c,m)};const u=await session(c,m);requireUploading(c,m,u);
  const parts=await c.all('SELECT * FROM journey_media_chunks WHERE media_id=? ORDER BY chunk_index',m.id);if(parts.length!==Math.ceil(m.size/CHUNK)||parts.some((x,i)=>x.chunk_index!==i))fail(409,'MEDIA_INCOMPLETE','分片尚未完整接收');
  const bytes=new Uint8Array(m.size);let offset=0;
  for(const part of parts){const value=await readBytes(c,part.storage_key);if(value.length!==part.size||await digest(value)!==part.sha256)return failedCompletion(c,m,u,new AppError(422,'MEDIA_CORRUPT','已上传分片校验失败，请重新上传'));bytes.set(value,offset);offset+=value.length;}
  if(offset!==m.size||await digest(bytes)!==m.sha256)return failedCompletion(c,m,u,new AppError(422,'MEDIA_HASH','完整文件与声明的 SHA256 不一致，请重新上传'));
  let info;try{info=inspectMedia(bytes,m.mime);}catch(error){if(error instanceof AppError)return failedCompletion(c,m,u,error);throw error;}
  const key=`journey-media/${m.customer_id}/${m.id}/original/${m.sha256}/${uid('attempt')}`;await store(c,m,key,bytes,'original',m.sha256);
  const row=c.update('journey_media',m,{status:'ready',storage_key:key,metadata:JSON.stringify({...info.metadata,validation:'container_structure',transcoding:'not_performed',exif:'not_extracted'})});
  const original=c.insert('journey_media_versions',{media_id:m.id,kind:'original',mime:m.mime,size:m.size,storage_key:key,sha256:m.sha256,status:'ready',metadata:JSON.stringify(info.metadata||{})});retire(c,m,'chunk');c.audit('journey_media.saved','journey_media',m.id,'uploading','ready');return {item:mediaView(row),versions:[versionView(original)]};
 },{reauthorizeReplay:replayUpload});
 add('DELETE','/journey-media/uploads/:id','','取消未完成上传并释放预留，物理对象进入可重试清理；已经ready时不会删除去重成品。',async(c,b,p)=>{
  fields(b,'');const m=await owned(c,p.id);if(m.status==='ready')return {cancelled:false,status:'ready',item:mediaView(m)};
  if(m.status==='cancelled')return {cancelled:true,status:'cancelled',cleanup_pending:!!(await c.one("SELECT id FROM journey_media_objects WHERE media_id=? AND status='retired' LIMIT 1",m.id))};
  c.update('journey_media',m,{status:'cancelled'});retire(c,m);c.audit('journey_media.cancelled','journey_media',m.id,m.status,'cancelled');return {cancelled:true,status:'cancelled',cleanup_pending:true};
 },{reauthorizeReplay:async(c,b,p)=>{await owned(c,p.id);}});
 add('GET','/journey-media/:id','','当前作者/显式可见Moment授权下的安全媒体元数据，不提供永久公开原片地址。',async(c,b,p)=>{const m=await readable(c,p.id);return {item:mediaView(m),versions:await originalVersions(c,m)};});
 add('GET','/journey-media/:id/content','','认证读取真实原件，支持单段HTTP Range，所有内容禁止共享缓存；管理员不获得私人媒体权限。',async(c,b,p)=>{
  const m=await readable(c,p.id);if(m.status!=='ready'||!m.storage_key)fail(409,'MEDIA_NOT_READY','文件尚未保存完成');let start=0,end=m.size-1;const range=c.request.headers.get('range'),headers={'Content-Type':m.mime,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Accept-Ranges':'bytes'};
  if(range){const match=/^bytes=(\d*)-(\d*)$/.exec(range);if(!match||!match[1]&&!match[2])return new Response(null,{status:416,headers:{...headers,'Content-Range':'bytes */'+m.size}});if(!match[1])start=Math.max(0,m.size-Number(match[2]));else{start=Number(match[1]);if(match[2])end=Math.min(end,Number(match[2]));}if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>end||start>=m.size)return new Response(null,{status:416,headers:{...headers,'Content-Range':'bytes */'+m.size}});}
  const bytes=await readBytes(c,m.storage_key);if(bytes.length!==m.size||await digest(bytes)!==m.sha256)fail(503,'MEDIA_CORRUPT','原件完整性校验未通过，请稍后联系支持');
  // Revalidate after asynchronous storage reads, so a revoked binding cannot win a slow read.
  await readable(c,p.id);const output=bytes.slice(start,end+1);return new Response(output,{status:range?206:200,headers:{...headers,'Content-Length':String(output.length),...(range?{'Content-Range':`bytes ${start}-${end}/${m.size}`}:{})}});
 });
 add('DELETE','/journey-media/:id','version!:integer','作者明确删除媒体，撤销所有引用读取并释放逻辑额度；实际对象清理有独立可重试状态。',async(c,b,p)=>{
  fields(b,'version');const m=await owned(c,p.id);version(m,b);c.update('journey_media',m,{status:'deleted',deleted_at:now()});c.add("UPDATE journey_media_versions SET status='deleted',deleted_at=?,updated_at=?,version=version+1 WHERE media_id=?",now(),now(),m.id);retire(c,m);c.audit('journey_media.deleted','journey_media',m.id,m.status,'deleted');return {deleted:true,id:m.id,released_bytes:['ready','uploading'].includes(m.status)?m.size:0,cleanup_pending:true};
 },{reauthorizeReplay:async(c,b,p)=>{await owned(c,p.id,{deleted:true});}});
}

export async function runJourneyMediaMaintenance(env,{customerId=null,cleanup=customerId===null}={}){
 const c=new Context(new Request('http://journey-media-jobs.local'),env);c.user={id:'system:journey-media'};
 const filter=customerId?' AND m.customer_id=?':'',args=customerId?[customerId]:[];
 const expired=await c.all("SELECT m.* FROM journey_media m JOIN journey_media_uploads u ON u.media_id=m.id WHERE m.status='uploading' AND m.deleted_at IS NULL AND u.expires_at<=?"+filter+' LIMIT 100',now(),...args);let expiredCount=0;
 for(const m of expired){const x=new Context(c.request,env);x.user=c.user;try{x.update('journey_media',m,{status:'expired'});retire(x,m);x.audit('journey_media.expired','journey_media',m.id,'uploading','expired');await x.commit();expiredCount++;}catch(error){if(!/constraint/i.test(String(error)))throw error;}}
 // Covers cancelled writes and failed DB commits, including objects registered before put.
 await c.stmt("UPDATE journey_media_objects SET status='retired',retired_at=COALESCE(retired_at,?),next_attempt_at=?,updated_at=?,version=version+1 WHERE status='staging' AND (created_at<? OR media_id IN (SELECT id FROM journey_media WHERE status<>'uploading' OR deleted_at IS NOT NULL))"+(customerId?' AND customer_id=?':''),now(),now(),now(),new Date(Date.now()-10*60000).toISOString(),...args).run();
 // User reads perform logical expiry only; a remote deletion cannot delay them.
 if(!cleanup)return {expired:expiredCount,cleaned:0,cleanup_failed:0};
 const garbage=await c.all("SELECT * FROM journey_media_objects WHERE status='retired' AND next_attempt_at<=? AND lease_until<=?"+(customerId?' AND customer_id=?':'')+' ORDER BY next_attempt_at LIMIT 200',now(),now(),...args);let cleaned=0,failed=0,nextIndex=0;
 const deadline=Date.now()+5000;
 const worker=async()=>{while(nextIndex<garbage.length&&Date.now()<deadline){const object=garbage[nextIndex++];try{if(!env.BUCKET?.delete)throw Error('DELETE_NOT_CONFIGURED');await timeout(Promise.resolve().then(()=>env.BUCKET.delete(object.storage_key)));await c.stmt("UPDATE journey_media_objects SET status='deleted',last_error=NULL,updated_at=?,version=version+1 WHERE id=? AND status='retired' AND version=?",now(),object.id,object.version).run();cleaned++;}catch{failed++;const next=new Date(Date.now()+Math.min(3600000,30000*2**Math.min(object.attempts,7))).toISOString();await c.stmt("UPDATE journey_media_objects SET attempts=attempts+1,last_error='STORAGE_DELETE_FAILED',next_attempt_at=?,updated_at=?,version=version+1 WHERE id=? AND status='retired' AND version=?",next,now(),object.id,object.version).run();}}};
 await Promise.all(Array.from({length:Math.min(4,garbage.length)},worker));
 return {expired:expiredCount,cleaned,cleanup_failed:failed};
}
