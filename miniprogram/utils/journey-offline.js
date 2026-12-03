const {hasMomentContent}=require('./journey-model');
const {hasAdministrativePlace}=require('./journey-location-model');
const clone=value=>JSON.parse(JSON.stringify(value));
const locks=new Set(),waiters=new Map();
const active=job=>!['done','gone'].includes(job.status);
module.exports=function createOffline({api,getOwner,media,onChange=()=>{}}){
 const owner=getOwner(),storageKey='youxin:journey-offline:v1:'+owner;let stopped=false,disposed=false,state;
 const valid=()=>!disposed&&owner&&!wx.getStorageSync('youxin:account-blocked:v1:'+owner)&&getOwner()===owner&&(!getApp().globalData.customer?.id||getApp().globalData.customer.id===owner);
 function guard(){if(!valid())throw Error('账号已变化，已停止上一账号的同步')}
 function reload(){state=clone(wx.getStorageSync(storageKey)||{owner,records:{journey:[],moment:[]},jobs:[],mapping:{},tombstones:[],authPaused:false});if(state.owner!==owner)throw Error('本机记录账号不匹配');state.versions||={};state.receipts||=[];state.revokedJourneys||=[];state.revokedMoments||=[];state.readEpoch||=0}
 function save(){guard();try{wx.setStorageSync(storageKey,state)}catch{throw Error('本机保存失败，请保留编辑器并清理设备空间后重试')}onChange(status())}
 function change(fn){guard();reload();fn();save()}
 function record(kind,id){return state.records[kind].find(x=>x.local_id===id||x.id===id)}
 function setRecord(kind,item){const key=item.local_id||item.id,index=state.records[kind].findIndex(x=>(x.local_id||x.id)===key||x.id===item.id);if(index<0)state.records[kind].unshift(item);else state.records[kind][index]=item}
 function tombstone(kind,id){state.tombstones=[...new Set([...state.tombstones,kind+':'+id])];state.records[kind]=state.records[kind].filter(x=>x.id!==id&&x.local_id!==id)}
 function items(kind){if(!valid())return [];reload();return clone(state.records[kind].filter(x=>!state.tombstones.includes(kind+':'+x.id)&&!state.tombstones.includes(kind+':'+x.local_id)))}
 function status(){if(!valid())return {pending:0,jobs:[],authPaused:false};reload();return {pending:state.jobs.filter(active).length,jobs:clone(state.jobs.filter(x=>x.status!=='done')),authPaused:state.authPaused,error:state.error||'',syncing:locks.has(owner)}}
 function remember(kind,list){change(()=>{for(const item of list){if(state.tombstones.includes(kind+':'+item.id)||kind==='moment'&&state.revokedMoments.includes(item.id)||state.revokedJourneys.includes(kind==='journey'?item.id:item.journey_id)&&(kind==='journey'||item.author_id!==owner))continue;const prior=record(kind,item.id);if(prior?.version>item.version)continue;if(prior&&state.jobs.some(x=>active(x)&&x.kind===kind&&x.localId===prior.local_id))continue;setRecord(kind,{...clone(item),server_id:item.id,server_location_pending:!!item.location_pending,local_id:prior?.local_id||item.client_id||item.id,local_media_ids:prior?.local_media_ids||[],sync_status:'synced'})}const pending=new Set(state.jobs.filter(x=>active(x)||x.status==='gone'&&x.action!=='delete').map(x=>x.localId));let cached=0;state.records[kind]=state.records[kind].filter(x=>pending.has(x.local_id)||++cached<=200)})}
 function enqueue(kind,payload,options={}){
  const localId=options.localId||api.key(),opId=options.opId||api.key();change(()=>{if(state.receipts.includes(opId)||state.jobs.some(x=>x.opId===opId))return;
   if(state.tombstones.includes(kind+':'+localId)||options.serverId&&state.tombstones.includes(kind+':'+options.serverId))throw Error('此记录已失效，不能自动恢复');
   const prior=record(kind,localId),serverId=options.serverId||state.mapping[localId]||prior?.server_id||null;
   const pendingPrior=state.jobs.filter(x=>x.kind===kind&&x.localId===localId&&!x.attempted&&active(x)).at(-1);
   state.jobs=state.jobs.filter(x=>!(x.kind===kind&&x.localId===localId&&!x.attempted));
   const body=clone({...pendingPrior?.payload,...payload});if(!serverId)delete body.version;
   const job={kind,localId,opId,attachOpId:api.key(),serverId,journeyRef:options.journeyRef||prior?.journey_id||null,payload:body,mediaLocalIds:[...new Set(options.mediaLocalIds||[])],status:'queued',attempted:false};
   state.jobs.push(job);setRecord(kind,{...prior,...body,id:serverId||localId,local_id:localId,server_id:serverId,journey_id:job.journeyRef,local_media_ids:job.mediaLocalIds,customer_id:owner,author_id:owner,sync_status:'queued',created_at:prior?.created_at||new Date().toISOString()});state.error='';
  });return localId;
 }
 function remove(kind,item){change(()=>{const localId=item.local_id||item.id,serverId=item.server_id||state.mapping[localId]||(!item.sync_status?item.id:null),jobs=state.jobs.filter(x=>x.localId===localId&&x.kind===kind);state.jobs=state.jobs.filter(x=>!(x.localId===localId&&x.kind===kind&&!x.attempted));tombstone(kind,localId);if(serverId)tombstone(kind,serverId);if(serverId||jobs.some(x=>x.attempted))state.jobs.push({kind,localId,serverId,opId:api.key(),payload:{version:item.version},action:'delete',status:'queued',attempted:false,mediaLocalIds:[]})})}
 async function request(path,method='GET',body,key){guard();const result=await api.request(path,method,body,true,false,key,{owner});guard();return result}
 function updateJob(id,fn){change(()=>{const job=state.jobs.find(x=>x.opId===id);if(job)fn(job)})}
 function markGone(job,message){change(()=>{const current=state.jobs.find(x=>x.opId===job.opId);if(current){current.status='gone';current.error=message}tombstone(job.kind,job.localId);if(job.serverId)tombstone(job.kind,job.serverId)})}
 async function handleFailure(job,error){
  if(!valid())return;
  if(error.status===401){change(()=>{state.authPaused=true;state.error='登录已过期，同步暂停；本机记录仍保留'});return}
  if([403,404].includes(error.status)){markGone(job,'云端记录已删除或不可访问，本机不会自动复活');return}
  if(error.status===409){let cloud=null;const id=job.serverId||state.mapping[job.localId];if(id){try{cloud=(await request('/'+(job.kind==='journey'?'journeys':'moments')+'/'+encodeURIComponent(id))).item}catch(e){if([403,404].includes(e.status)){markGone(job,'云端记录已失效');return}if(e.status===401){await handleFailure(job,e);return}}}updateJob(job.opId,current=>{current.status='conflict';current.error='云端版本已变化，请选择使用云端或将本机内容另存';current.cloud=cloud;const local=record(job.kind,job.localId);if(local)local.sync_status='conflict'});return}
  updateJob(job.opId,current=>{current.status=current.applied?'media_pending':'failed';current.error=error.message;state.error=error.message;const local=record(job.kind,job.localId);if(local)local.sync_status=current.status});
 }
 async function uploadMedia(job){const ids=[];for(const id of job.mediaLocalIds||[]){guard();if(stopped)return null;let file=media().items().find(x=>x.localId===id);if(!file)throw Error('本机媒体文件不存在，请保留文字或重新选择附件');if(!['ready','linked'].includes(file.status))file=await media().upload(id);guard();if(stopped)return null;if(!file||!['ready','linked'].includes(file.status)||!file.mediaId)throw Error('媒体尚未上传完成');ids.push(file.mediaId)}return ids}
 async function apply(job,body,opId,attached=false){
  if(stopped)return;const field=attached?'attachBody':'requestBody';updateJob(job.opId,current=>{current[field]||=clone(body);current.attempted=true;current.status='syncing'});reload();const current=state.jobs.find(x=>x.opId===job.opId),response=await request('/journeys/sync','POST',current[field],opId);
  if(response.status!=='applied')throw Error('服务器尚未确认同步完成');
  updateJob(job.opId,current=>{current.applied=true;current.cloud=response.item||null;if(response.item){current.serverId=response.item.id;state.mapping[job.localId]=response.item.id;state.versions[job.localId]=response.item.version;const following=state.jobs.slice(state.jobs.indexOf(current)+1).filter(x=>x.kind===job.kind&&x.localId===job.localId&&!x.attempted);for(const next of following){next.serverId=response.item.id;next.payload.version=response.item.version}const local=record(job.kind,job.localId),latest=following.at(-1);if(!state.tombstones.includes(job.kind+':'+job.localId))setRecord(job.kind,{...local,...response.item,...(latest?.action==='delete'?{}:latest?.payload||{}),local_id:job.localId,server_id:response.item.id,server_location_pending:!!response.item.location_pending,sync_status:latest?'queued':!attached&&current.mediaLocalIds.length?'media_pending':'synced'})}if(response.deleted){tombstone(job.kind,job.localId);tombstone(job.kind,response.id||current.serverId)}current.status=(!attached&&current.mediaLocalIds.length&&job.action!=='delete')?'media_pending':'done';current.error=''});
 }
 async function process(opId){
  reload();let job=clone(state.jobs.find(x=>x.opId===opId));if(!job||['done','gone','conflict'].includes(job.status))return;
  try{
   let mediaIds=null;const serverId=job.serverId||state.mapping[job.localId],journeyId=state.mapping[job.journeyRef]||job.journeyRef;
   if(job.kind==='moment'&&!serverId&&!journeyId)throw Error('请先选择或保存一本旅程');
   if(job.kind==='moment'&&!serverId&&state.jobs.some(x=>x.kind==='journey'&&x.localId===job.journeyRef&&x.status!=='done'))throw Error('所属旅程尚未同步，请先解决旅程的同步状态');
   if(!job.applied){
    const payload=clone(job.payload);if(job.kind==='moment'&&job.mediaLocalIds.length&&!hasMomentContent({...payload,text:payload.text||'',emotion:payload.emotion||''})&&!(payload.media_ids||[]).length){mediaIds=await uploadMedia(job);if(mediaIds===null)return;payload.media_ids=mediaIds}
    const action=job.action|| (serverId?'update':'create');if(action==='create')payload.client_id=job.localId;else if(!payload.version)payload.version=state.versions[job.localId]||record(job.kind,job.localId)?.version||job.cloud?.version;
    await apply(job,{op_id:job.opId,action:job.kind+'.'+action,...(serverId?{entity_id:serverId}:{}),...(job.kind==='moment'&&action==='create'?{journey_id:journeyId}:{}),payload},job.opId,!!mediaIds);if(stopped)return;
   }
   reload();job=clone(state.jobs.find(x=>x.opId===opId));if(job?.status==='media_pending'){
    mediaIds=await uploadMedia(job);if(mediaIds===null)return;const all=[...new Set([...(job.payload.media_ids||[]),...mediaIds])];
    await apply(job,{op_id:job.attachOpId,action:'moment.update',entity_id:job.serverId,payload:{version:job.cloud.version,media_ids:all}},job.attachOpId,true);try{media().markLinked(all)}catch{}
   }
  }catch(error){await handleFailure(job,error)}
 }
 async function sync(onlyLocalIds){if(!valid())return status();stopped=false;if(locks.has(owner))return new Promise(resolve=>{const pending=waiters.get(owner)||[];pending.push(()=>{if(stopped||!valid())resolve(status());else sync(onlyLocalIds).then(resolve,()=>resolve(status()))});waiters.set(owner,pending)});locks.add(owner);try{const me=await request('/me');if(me.customer?.id!==owner)throw Object.assign(Error('账号已变化，请重新连接'),{status:401});change(()=>{state.authPaused=false;state.error=''});reload();const ids=state.jobs.filter(x=>active(x)&&x.status!=='conflict'&&(!onlyLocalIds||onlyLocalIds.has(x.localId))).map(x=>x.opId);for(const id of ids){if(stopped||!valid())break;await process(id);reload();if(state.authPaused)break}}catch(error){if(valid())change(()=>{state.authPaused=error.status===401;state.error=error.status===401?'登录已过期，同步暂停；本机记录仍保留':error.message})}finally{locks.delete(owner);try{if(valid())change(()=>{state.receipts=[...new Set([...state.receipts,...state.jobs.filter(x=>x.status==='done').map(x=>x.opId)])].slice(-1000);state.jobs=state.jobs.filter(x=>x.status!=='done')})}finally{const pending=waiters.get(owner)||[];waiters.delete(owner);for(const resume of pending)resume()}}return status()}
 function resolve(opId,choice){guard();reload();const job=clone(state.jobs.find(x=>x.opId===opId));if(!job||job.status!=='conflict')return;change(()=>{state.jobs=state.jobs.filter(x=>x.opId!==opId);state.records[job.kind]=state.records[job.kind].filter(x=>x.local_id!==job.localId);if(job.cloud)setRecord(job.kind,{...job.cloud,local_id:job.cloud.id,server_id:job.cloud.id,sync_status:'synced'})});if(choice==='copy'&&job.action!=='delete'){const payload=clone(job.payload);delete payload.version;delete payload.client_id;if(job.kind==='moment')payload.visibility='private';enqueue(job.kind,payload,{journeyRef:job.journeyRef,mediaLocalIds:job.mediaLocalIds})}}
 function pause(){stopped=true}
 function invalidate(kind,id){change(()=>{state.readEpoch++;const prior=record(kind,id),localId=prior?.local_id||Object.keys(state.mapping).find(key=>state.mapping[key]===id)||id;tombstone(kind,id);tombstone(kind,localId);for(const job of state.jobs)if(job.kind===kind&&(job.localId===localId||job.serverId===id)){job.status='gone';job.error='云端记录已删除或不可访问'}})}
 function revokeJourney(id){change(()=>{state.readEpoch++;const prior=record('journey',id),ids=new Set([id,prior?.local_id,prior?.server_id].filter(Boolean));state.revokedJourneys=[...new Set([...state.revokedJourneys,...ids])];state.records.journey=state.records.journey.filter(x=>!ids.has(x.id)&&!ids.has(x.local_id));state.records.moment=state.records.moment.filter(x=>!ids.has(x.journey_id)||x.author_id===owner);for(const job of state.jobs)if(job.kind==='moment'&&ids.has(job.journeyRef)&&!job.serverId&&!state.mapping[job.localId]&&active(job)){job.status='gone';job.error='共同旅程权限已失效，原文仍保存在本机，可另存为个人记录';const local=record('moment',job.localId);if(local)local.sync_status='gone'}})}
 function revokeMoment(id){change(()=>{state.readEpoch++;state.revokedMoments=[...new Set([...state.revokedMoments,id])];state.records.moment=state.records.moment.filter(x=>x.id!==id&&x.local_id!==id)})}
 function authorizeMoment(ids){const values=Array.isArray(ids)?ids:[ids];change(()=>{state.revokedMoments=state.revokedMoments.filter(x=>!values.includes(x))})}
 function authorizeJourney(id){change(()=>{state.revokedJourneys=state.revokedJourneys.filter(x=>x!==id)})}
 function recoverGone(opId,journeyRef){guard();reload();const job=clone(state.jobs.find(x=>x.opId===opId));if(!job||job.status!=='gone'||job.kind!=='moment'||job.action==='delete')return;const payload={...job.payload,visibility:'private'};delete payload.version;delete payload.client_id;const id=enqueue('moment',payload,{journeyRef,mediaLocalIds:job.mediaLocalIds});change(()=>{state.jobs=state.jobs.filter(x=>x.opId!==opId);state.records.moment=state.records.moment.filter(x=>x.local_id!==job.localId||x.local_id===id)});return id}
 function readEpoch(){guard();reload();return state.readEpoch}
 function acceptMovedMoment(item){let conflict=false;change(()=>{if(!item||item.author_id!==owner||item.visibility!=='private'||!item.journey_id||!Number.isInteger(item.version))throw Error('整理结果未通过本人记录校验');const prior=record('moment',item.id),localId=prior?.local_id||item.client_id||item.id;if(state.tombstones.includes('moment:'+item.id)||state.tombstones.includes('moment:'+localId))throw Error('本机记录已删除，请刷新核对整理结果');if(prior?.version>item.version)throw Error('本机已有更新版本，请刷新核对整理结果');state.readEpoch++;state.mapping[localId]=item.id;state.versions[localId]=item.version;for(const job of state.jobs){if(active(job)&&job.kind==='moment'&&(job.localId===localId||job.serverId===item.id)){conflict=true;job.status='conflict';job.cloud=clone(item);job.error='原记录已移入另一旅程，请确认如何保留本机修改'}}setRecord('moment',{...clone(item),local_id:localId,server_id:item.id,local_media_ids:prior?.local_media_ids||[],sync_status:conflict?'conflict':'synced'});for(const journey of state.records.journey){delete journey.cover_media;delete journey.cover_images;delete journey.visible_moment_count}});return {conflict}}
 function rememberCaptureContext(value){change(()=>{state.captureContext={last_location:value.last_location||null,pending_count:Number(value.pending_count)||0,pending_ids:[...new Set([...(value.pending||[]).map(x=>x.id),...state.records.moment.filter(x=>x.server_id&&x.server_location_pending===true).map(x=>x.id)])]}})}
 function captureContext(){
  if(!valid())return {last_location:null,pending_count:0,pending:[]};reload();
  const rows=items('moment').filter(x=>x.author_id===owner),pending=rows.filter(x=>x.location_pending),saved=state.captureContext||{},ids=saved.pending_ids||[];
  const hidden=id=>state.tombstones.includes('moment:'+id)||state.revokedMoments.includes(id);
  const validLast=saved.last_location&&!hidden(saved.last_location.moment_id)&&!state.revokedJourneys.includes(saved.last_location.journey_id)&&!state.tombstones.includes('journey:'+saved.last_location.journey_id)?saved.last_location:null;
  const latest=rows.filter(x=>hasAdministrativePlace(x.place)&&!state.revokedJourneys.includes(x.journey_id)&&!state.tombstones.includes('journey:'+x.journey_id)).sort((a,b)=>String(b.created_at||b.recorded_at||'').localeCompare(String(a.created_at||a.recorded_at||'')))[0];
  const candidate=latest?{place:latest.place,journey_id:latest.journey_id,moment_id:latest.id,recorded_at:latest.created_at||latest.recorded_at}:null;
  const last_location=candidate&&(!validLast||String(candidate.recorded_at||'')>=String(validLast.recorded_at||''))?candidate:validLast;
  const resolved=ids.filter(id=>hidden(id)||rows.some(x=>x.id===id&&!x.location_pending)).length+rows.filter(x=>!ids.includes(x.id)&&x.server_location_pending===true&&!x.location_pending).length,extra=pending.filter(x=>!ids.includes(x.id)&&(!x.server_id||x.server_location_pending===false)).length;
  return {last_location,pending_count:Math.max(pending.length,(saved.pending_count||0)-resolved+extra),pending:pending.slice(0,24)};
 }
 function dispose(){pause();disposed=true}
 return {items,status,remember,enqueue,remove,sync,resolve,pause,invalidate,revokeJourney,revokeMoment,authorizeMoment,authorizeJourney,recoverGone,readEpoch,acceptMovedMoment,rememberCaptureContext,captureContext,dispose};
};
