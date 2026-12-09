// Android capture adapter for the shared Journey offline engine. Original clips
// stay in the capture database; this outbox stores durable references and consent.
const copy=value=>structuredClone(value);
const identifier=()=>globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random().toString(36).slice(2)}`;
const text=value=>typeof value==='string'?value:'';
const contextKey=identity=>JSON.stringify([identity.base||'',identity.signed&&identity.owner?identity.owner:identity.demo&&identity.demoSigned?'demo-local':'device-local',!!identity.demo,!!identity.demoSigned,!!identity.preview]);
const failure=(message,code,status)=>Object.assign(new Error(message),{code,status});
const metadata=state=>state.client_moment_sync||(state.client_moment_sync={version:1,preferences:{cloud:false,ai:false},jobs:[]});

function sourceRecord(record){
 if(!record||typeof record.id!=='string'||!record.id||record.id.length>240)throw new Error('片刻标识缺失，原记录仍保存在本机');
 const keys=['id','body','place','city','location','createdAt','capturedAt','timezone','bookId','trip','visibility','transcript'];
 const source=Object.fromEntries(keys.filter(key=>record[key]!==undefined).map(key=>[key,copy(record[key])]));
 source.body=text(record.body);source.visibility=record.visibility==='members'?'members':'private';
 const attachments=Array.isArray(record.attachments)?record.attachments:[];
 const seen=new Set();source.attachments=[];
 for(const attachment of [...attachments,...(record.file?[{file:record.file,mime:record.mime,kind:record.type,transcript:record.transcript}]:[])]){
  if(!attachment||typeof attachment.file!=='string'||!attachment.file||seen.has(attachment.file))continue;
  seen.add(attachment.file);
  const fields=['file','mime','name','kind','capturedAt','location','transcript','captureStartedAt','durationMs','sourceModifiedAt'];
  source.attachments.push(Object.fromEntries(fields.filter(key=>attachment[key]!==undefined).map(key=>[key,copy(attachment[key])])));
 }
 return source;
}

function payloadFor(source){
 const place={};
 for(const key of ['name','label','address','country','country_code','region','province','province_code','city','city_code','source']){
  if(typeof source.location?.[key]==='string')place[key]=source.location[key].slice(0,300);
 }
 if(!place.name&&source.place)place.name=text(source.place).slice(0,300);
 if(!place.city&&source.city)place.city=text(source.city).slice(0,300);
 if(Number.isFinite(source.location?.latitude)&&Number.isFinite(source.location?.longitude)){
  place.latitude=source.location.latitude;place.longitude=source.location.longitude;
 }
 let timezone=source.timezone||Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';
 try{new Intl.DateTimeFormat('en',{timeZone:timezone}).format(0)}catch{timezone='UTC'}
 const date=source.createdAt??source.capturedAt,instant=typeof date==='number'?new Date(date):typeof date==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(date)?new Date(date):null;
 const timing=instant&&Number.isFinite(instant.getTime())?{occurred_at:instant.toISOString(),time_precision:'exact'}:{occurred_at:null,local_date:null,time_precision:'unknown'};
 return {text:source.body,visibility:source.visibility,place:Object.keys(place).length?place:null,timezone,...timing};
}

function digestInput(source){
 const prose=[source.body,text(source.transcript),...source.attachments.map(a=>text(a.transcript))].filter(Boolean);
 // Only an excerpt of actual prose/transcripts leaves the device. No filename,
 // generated title, raw media, coordinates or inferred weather goes to the model.
 return {id:'cluster-0',text:[...new Set(prose)].join('\n').slice(0,220),place:text(source.place||source.location?.name).slice(0,60),weather:''};
}

export function createMomentSync({core,store,getIdentity,api,upload,readBlob,digest,linkedJourney=()=>'',isOnline=()=>globalThis.navigator?.onLine!==false,onChange=()=>{}}){
 const identity=copy(getIdentity()),scope=contextKey(identity),owner=identity.signed&&identity.owner?identity.owner:identity.demo&&identity.demoSigned?'demo-local':'device-local';
 let preferences={cloud:false,ai:false},running=null,disposed=false,lastError='';
 const active=()=>!disposed&&contextKey(getIdentity())===scope;
 const check=()=>{if(!active())throw failure('账号已变化，请在当前账号重新打开片刻','ACCOUNT_CHANGED',401)};
 const service=()=>!!(identity.signed&&identity.owner&&identity.base&&!identity.preview);
 const aiService=()=>service()||!!(identity.demo&&identity.demoSigned&&!identity.preview);
 const canSend=lane=>active()&&(lane==='ai'?aiService():service())&&preferences[lane]&&isOnline();
 const scoped={
  load:async requested=>{check();if(requested!==owner)throw failure('账号不匹配','ACCOUNT_CHANGED',401);const result=await store.load(scope);check();return result},
  mutate:async(requested,change)=>{check();if(requested!==owner)throw failure('账号不匹配','ACCOUNT_CHANGED',401);const result=await store.mutate(scope,state=>{check();return change(state)});check();return result}
 };
 const announce=()=>{if(active())onChange()};
 async function edit(change){const value=await scoped.mutate(owner,state=>change(metadata(state)));announce();return value}
 async function meta(){const state=await scoped.load(owner);return copy(state?metadata(state):{version:1,preferences:{cloud:false,ai:false},jobs:[]})}
 function gate(lane){check();if(!(lane==='ai'?aiService():service()))throw failure('尚未连接账号服务，片刻只保存在本机','NOT_CONFIGURED');if(!preferences[lane])throw failure(lane==='cloud'?'云端备份已暂停':'文字整理已暂停','CONSENT_PAUSED');if(!isOnline())throw failure('当前离线，联网后可继续','OFFLINE')}
 async function request(path,method='GET',body,key){
  gate('cloud');
  if(path==='/journeys/sync'&&body.action.startsWith('moment.')){
   const state=await scoped.load(owner),row=state.entities.find(row=>row.client_id===body.payload.client_id||row.server_id===body.entity_id);
   const job=metadata(state).jobs.find(job=>job.entityId===row?.id||job.clientId===row?.client_id);
   if(!job?.cloudConsent||job.blocked)throw failure(job?.blocked||'这条片刻尚未授权备份','CONSENT_PAUSED');
   if(body.payload.visibility==='members'&&(job.source.visibility!=='members'||!job.source.bookId||linkedJourney(job.source.bookId)!==job.journeyId))throw failure('同行可见范围已变化，请重新核对片刻所属手账','SHARING_CHANGED');
  }
  gate('cloud');try{const result=await api(path,method,body,key);check();return result}catch(error){if(active())lastError=error.message;throw error}
 }
 async function completeMedia(jobId){
  gate('cloud');let job=(await meta()).jobs.find(job=>job.id===jobId);
  if(!job?.cloudConsent)throw failure('这条片刻尚未授权备份','CONSENT_PAUSED');
  const ids=[];
  for(const attachment of job.source.attachments){
   gate('cloud');job=(await meta()).jobs.find(row=>row.id===jobId);
   const saved=job.media.find(row=>row.file===attachment.file);
   if(saved?.cloudId){ids.push(saved.cloudId);continue}
   const blob=await readBlob(attachment.file);gate('cloud');
   if(!blob||typeof blob.arrayBuffer!=='function'||!blob.size)throw new Error('原附件在本机缺失，请从备份恢复后重试；文字仍已保留');
   const descriptor=saved||{file:attachment.file,clientId:'capture-'+identifier()};
   if(!saved)await edit(data=>{data.jobs.find(row=>row.id===jobId).media.push(descriptor)});
   gate('cloud');const cloudId=await upload(blob,{clientId:descriptor.clientId});check();
   if(typeof cloudId!=='string'||!cloudId)throw new Error('服务器未返回旅途媒体编号，附件仍待备份');
   await edit(data=>{data.jobs.find(row=>row.id===jobId).media.find(row=>row.file===attachment.file).cloudId=cloudId});
   ids.push(cloudId);
  }
  return ids;
 }
 const engine=core.createOfflineEngine({store:scoped,getOwner:()=>active()?owner:null,api:request,isOnline:()=>canSend('cloud'),media:{complete:completeMedia,clear:async()=>{}},onChange:announce});
 const ready=edit(data=>{preferences=copy(data.preferences);for(const job of data.jobs)if(job.aiStatus==='sending')job.aiStatus='queued'});

 async function accept(record,{cloud=false,ai=false,capture=true}={}){
  await ready;check();const source=sourceRecord(record),signature=JSON.stringify(source);
  return edit(data=>{
   let job=data.jobs.find(row=>row.id===source.id);
   if(!job){job={id:source.id,clientId:'android-moment-'+identifier(),source,signature,revision:1,preparedRevision:0,cloudConsent:false,aiConsent:false,aiStatus:'local',media:[],createdAt:new Date().toISOString()};data.jobs.push(job)}
   else if(job.signature!==signature){job.source=source;job.signature=signature;job.revision++;job.blocked='';if(job.aiConsent)job.aiStatus='queued'}
   job.cloudConsent=job.cloudConsent||(capture&&preferences.cloud)||cloud===true;
   job.aiConsent=job.aiConsent||(capture&&preferences.ai)||ai===true;
   if(job.aiConsent&&job.aiStatus==='local')job.aiStatus='queued';
   return copy(job);
  });
 }
 async function setPreferences(next){
  await ready;const value=await edit(data=>{for(const lane of ['cloud','ai'])if(typeof next[lane]==='boolean')data.preferences[lane]=next[lane];return copy(data.preferences)});
  preferences=value;announce();return value;
 }
 async function privateInbox(){
  const data=await meta();if(data.inbox){try{return (await engine.get('journey',data.inbox)).id}catch(error){if(error.status!==404)throw error}}
  const item=await engine.save({kind:'journey',payload:{title:'我的片刻',color:'moss',timezone:Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC',client_id:'android-private-moment-inbox'}});
  await edit(data=>{data.inbox=item.id});return item.id;
 }
 async function prepare(job){
  if(!job.cloudConsent||job.preparedRevision===job.revision)return;
  gate('cloud');let journeyId=job.source.bookId?linkedJourney(job.source.bookId):'';
  if(job.source.visibility==='members'&&!journeyId)throw new Error('尚未关联同行旅程；这条片刻留在本机，关联后再备份');
  const target=journeyId||(await meta()).inbox||'';
  if(job.journeyId&&target&&job.journeyId!==target)throw new Error('所属旅程已变化，请在原旅程核对备份后再处理');
  if(journeyId){
   const response=await request('/journeys/'+encodeURIComponent(journeyId));
   if(response.item?.id!==journeyId)throw new Error('未能确认所选旅程');
   const role=response.role||response.item.role||(response.item.customer_id===owner?'owner':'viewer');
   if(!['owner','editor'].includes(role))throw new Error('你在这段旅程只有查看权限，片刻仍保存在本机');
   await engine.authorizeJourney(response.item,role);
  }else journeyId=await privateInbox();
  const prior=job.entityId?await engine.get('moment',job.entityId):null;
  const mediaChanged=job.mediaPreparedSignature!==JSON.stringify(job.source.attachments.map(a=>a.file));
  const item=await engine.save({kind:'moment',...(job.entityId?{id:job.entityId}:{}),journeyId,payload:{...payloadFor(job.source),client_id:job.clientId,...(prior?.version?{version:prior.version}:{})},mediaDraft:job.id,mediaPending:job.source.attachments.length>0&&mediaChanged});
  await edit(data=>{const current=data.jobs.find(row=>row.id===job.id);current.entityId=item.id;current.journeyId=journeyId;current.preparedRevision=job.revision;current.mediaPreparedSignature=JSON.stringify(job.source.attachments.map(a=>a.file));current.blocked=''});
 }
 async function digestJobs(){
  if(!canSend('ai'))return;
  const jobs=(await meta()).jobs.filter(job=>job.aiConsent&&job.aiStatus==='queued');if(!jobs.length)return;
  // Verify the current account immediately before sending any model text.
  if(service()){const account=await api('/me','GET');gate('ai');if(account?.customer?.id!==owner)throw failure('请重新登录原账号后整理','ACCOUNT_CHANGED',401)}
  for(const job of jobs){
   gate('ai');const input=digestInput(job.source);
   if(!input.text.trim()){await edit(data=>{const current=data.jobs.find(row=>row.id===job.id);current.aiStatus='needs-text';current.aiError='尚无正文或转写文字；原录音不会自动发送给模型'});continue}
   await edit(data=>{const current=data.jobs.find(row=>row.id===job.id);current.aiStatus='sending';current.aiError=''});
   try{
    gate('ai');if(typeof digest!=='function')throw new Error('文字整理服务暂不可用，请稍后重试');
    const result=await digest([input]);check();const summary=result?.find(row=>row.cluster_id===input.id);
    if(!summary)throw new Error('未收到可用整理结果，原文保持不变');
    const originals=[input.text,input.place,input.weather].join('\n'),clean={};
    for(const field of ['caption','place','weather','emotion']){
     const value=summary[field]??'';if(typeof value!=='string'||value&&!originals.includes(value))throw new Error('整理结果超出原记录，已保留原文，请重试');clean[field]=value;
    }
    await edit(data=>{const current=data.jobs.find(row=>row.id===job.id);if(current.revision!==job.revision)return;current.aiSummary=clean;current.summaryRevision=job.revision;current.aiStatus='ready';current.aiError=''});
   }catch(error){check();await edit(data=>{const current=data.jobs.find(row=>row.id===job.id);current.aiStatus=error.code==='CONSENT_PAUSED'?'queued':/API\s*Key|密钥|模型.*配置/i.test(error.message)?'needs-model':'failed';current.aiError=error.message});if(error.code==='CONSENT_PAUSED')return}
  }
 }
 async function flush({retry=false}={}){
  await ready;check();if(running)return running;
  running=(async()=>{
   lastError='';announce();
   try{
    if(retry)await edit(data=>{for(const job of data.jobs)if(['failed','needs-model'].includes(job.aiStatus))job.aiStatus='queued'});
    if(canSend('cloud')){
     for(const job of (await meta()).jobs){
      if(!canSend('cloud'))break;
      try{await prepare(job)}catch(error){check();await edit(data=>{const current=data.jobs.find(row=>row.id===job.id);current.blocked=error.message})}
     }
     await engine.flush();
    }
    await digestJobs();
   }catch(error){if(active())lastError=error.message}
   finally{running=null;announce()}
  })();return running;
 }
 async function status(){
  await ready;const data=await meta(),jobs=[];
  for(const job of data.jobs){
   let row=null;if(job.entityId)try{row=await engine.get('moment',job.entityId)}catch(error){if(error.status!==404)throw error}
   let cloudStatus=!job.cloudConsent?'local':job.blocked?'blocked':row?._local_status==='synced'?'synced':!service()?'unconfigured':!preferences.cloud?'paused':row?._local_status||'pending';
   if(cloudStatus==='synced'&&row?._media_pending)cloudStatus='attachments';
   jobs.push({id:job.id,cloudStatus,cloudId:row?._cloud_id||null,error:job.blocked||row?._local_error||'',aiStatus:!job.aiConsent?'local':!aiService()?'unconfigured':!preferences.ai&&job.aiStatus!=='ready'?'paused':job.aiStatus,aiError:job.aiError||'',aiSummary:job.summaryRevision===job.revision?job.aiSummary:null,cloudConsent:job.cloudConsent,aiConsent:job.aiConsent,visibility:job.source.visibility});
  }
  return {preferences:copy(preferences),serviceReady:service(),aiReady:aiService(),online:isOnline(),busy:!!running,error:lastError,jobs,queue:await engine.status()};
 }
 async function resolve(id,choice){
  await ready;const job=(await meta()).jobs.find(row=>row.id===id);if(!job?.entityId)throw new Error('没有待处理的云端版本');
  const item=await engine.resolveConflict('moment',job.entityId,choice);
  if(choice==='copy')await edit(data=>{const current=data.jobs.find(row=>row.id===id);current.entityId=item.id;current.clientId=item.client_id;current.source.visibility='private';current.blocked=''});
  announce();return item;
 }
 return {ready,accept,setPreferences,flush,status,resolve,dispose(){disposed=true},scope};
}
