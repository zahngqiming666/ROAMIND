import {hasMomentContent} from './journey-model.js';
import {hasAdministrativePlace} from './journey-location-model.js';
import {syncDraftMedia,clearDraftMedia,dropMomentVideos,localMediaKinds} from './journey-media.js';

const clone=value=>structuredClone(value);
const uuid=()=>globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random().toString(36).slice(2)}`;
const emptyState=()=>({entities:[],operations:[],cache:{},auth_required:false});
const routeFor=(kind,id)=>'/'+(kind==='journey'?'journeys':'moments')+'/'+encodeURIComponent(id);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const mutable={journey:['title','destination','start_date','end_date','timezone','color'],moment:['text','emotion','place','location_pending','companions','occurred_at','local_date','timezone','time_precision','intentional_blank','visibility','media_ids']};
const payloadOf=(kind,item)=>Object.fromEntries(mutable[kind].filter(key=>item[key]!==undefined).map(key=>[key,clone(item[key])]));
const meaningful=body=>!!body.media_ids?.length||hasMomentContent(body);
const storeLocks=new WeakMap();
const staleRead=()=>Object.assign(new Error('读取期间权限已变化，请重新读取当前内容'),{status:409,code:'STALE_READ'});

export function createOfflineStore(indexedDB=globalThis.indexedDB){
 let opening;
 async function database(){return opening||(opening=new Promise((resolve,reject)=>{if(!indexedDB){reject(new Error('此浏览器无法持久保存本机记录'));return;}const req=indexedDB.open('youxin-private-records-v1',1);req.onupgradeneeded=()=>req.result.createObjectStore('accounts',{keyPath:'owner'});req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(new Error('本机记录存储不可用，请释放空间后重试'));}));}
 async function run(mode,action){const db=await database();return new Promise((resolve,reject)=>{const tx=db.transaction('accounts',mode),req=action(tx.objectStore('accounts'));let result;req.onsuccess=()=>{result=req.result;};tx.oncomplete=()=>resolve(result);tx.onerror=tx.onabort=()=>reject(new Error('未能保存到本机，请释放设备空间后重试'));});}
 return {load:async owner=>(await run('readonly',store=>store.get(owner)))?.state||null,commit:async(owner,state)=>{await run('readwrite',store=>store.put({owner,state}));},
  async mutate(owner,change){const db=await database();return new Promise((resolve,reject)=>{const tx=db.transaction('accounts','readwrite'),table=tx.objectStore('accounts'),req=table.get(owner);let result;req.onsuccess=()=>{try{const state=clone(req.result?.state||emptyState());result=change(state);table.put({owner,state});}catch(error){tx.abort();reject(error);}};tx.oncomplete=()=>resolve(result);tx.onerror=tx.onabort=()=>reject(new Error('未能保存到本机，请释放设备空间后重试'));});}
 };
}

export function createOfflineEngine({store,api,getOwner,isOnline=()=>globalThis.navigator?.onLine!==false,ensureIdentity,media,onChange=()=>{}}){
 if(!storeLocks.has(store))storeLocks.set(store,new Map());const locks=storeLocks.get(store);let flushing=null;
 const check=owner=>{if(!owner||getOwner()!==owner)throw Object.assign(new Error('账号已变化，请打开当前账号的本机记录'),{status:401});};
 async function read(owner=getOwner()){check(owner);const state=await store.load(owner)||emptyState();check(owner);return state;}
 async function readEpoch(){return (await read()).read_epoch||0;}
 function edit(owner,change){const prior=locks.get(owner)||Promise.resolve();const result=prior.catch(()=>{}).then(async()=>{const apply=state=>{check(owner);const value=change(state);for(const op of state.operations)if(['applied','invalid','discarded'].includes(op.status)){delete op.payload;delete op.request;}return value;};let value;if(store.mutate){value=await store.mutate(owner,apply);}else{const state=clone(await read(owner));value=apply(state);check(owner);await store.commit(owner,state);}check(owner);onChange(owner);return value;});locks.set(owner,result);return result;}
 function entity(state,kind,id){return state.entities.find(row=>row.kind===kind&&(row.id===id||row.server_id===id));}
 function roleOf(row,owner){return row?.cloud?.customer_id===owner||!row?.server_id?'owner':row.role||row.cloud?.role||'viewer';}
 function ownWrite(row,owner){if(row?.server_id&&row.kind==='moment'&&row.cloud?.author_id&&row.cloud.author_id!==owner)throw new Error('只有作者可以修改或删除这条记录');if(row?.server_id&&row.kind==='journey'&&row.cloud?.customer_id&&row.cloud.customer_id!==owner)throw new Error('只有创建者可以管理旅程容器');}
 function revokedParent(state,item,owner){return item.author_id&&item.author_id!==owner&&state.entities.some(row=>row.kind==='journey'&&(row.status==='invalid'||row.deleted)&&[row.id,row.server_id].includes(item.journey_id));}
 function projected(row,owner){if(row.status==='invalid')return {id:row.id,_local_id:row.id,_cloud_id:row.server_id||null,_local_status:'invalid',_local_error:row.error||'云端已删除或权限已失效',_unsent_archive:row.owned&&row.unsent_archive?clone(row.unsent_archive):null,customer_id:owner,author_id:owner};const cloud=row.cloud||{};return {...clone(cloud),...clone(row.body),id:row.id,customer_id:cloud.customer_id||owner,author_id:cloud.author_id||owner,journey_id:row.journey_id||cloud.journey_id||null,client_id:row.client_id,original_text:row.original_text??cloud.original_text??'',version:cloud.version||row.base_version||0,created_at:cloud.created_at||row.created_at,recorded_at:cloud.recorded_at||cloud.created_at||row.created_at,_cloud_id:row.server_id||null,_cloud_location_pending:cloud.location_pending===true,_local_deleted:!!row.deleted,_local_status:row.status,_journey_role:row.kind==='journey'?roleOf(row,owner):undefined,_local_id:row.id,_local_error:row.error||null,_media_draft:row.media_draft||null,_media_pending:!!row.media_pending,_conflict:row.conflict?clone(row.conflict):null};}
 function append(state,row,action,body){const previous=state.operations.filter(op=>op.entity===row.id&&!['applied','discarded','invalid'].includes(op.status)).at(-1);const payload=clone(body);delete payload.client_id;delete payload.version;if(action.endsWith('.create'))payload.client_id=row.client_id;state.operations.push({id:uuid(),entity:row.id,action,payload,base_version:body.version??row.cloud?.version??row.base_version??null,after:previous?.id||null,status:'pending',created_at:new Date().toISOString()});row.status='pending';}
 function pruneCache(state,id){for(const [key,value] of Object.entries(state.cache)){if(key.includes(encodeURIComponent(id))||value.data.item?.id===id)delete state.cache[key];else if(value.data.items)value.data.items=value.data.items.filter(item=>item.id!==id);if(value.data.last_location?.moment_id===id||value.data.last_location?.journey_id===id)value.data.last_location=null;if(value.data.pending){const before=value.data.pending.length;value.data.pending=value.data.pending.filter(item=>item.id!==id&&item.journey_id!==id);value.data.pending_count=Math.max(0,(value.data.pending_count||0)-(before-value.data.pending.length));}}}
 function revoke(state,row,owner){
  const owned=row.owned||row.kind==='moment'&&row.cloud?.author_id===owner||row.kind==='journey'&&row.cloud?.customer_id===owner||!row.server_id;
  const pending=state.operations.some(op=>op.entity===row.id&&['pending','syncing','conflict'].includes(op.status));
  if(owned&&pending&&!row.unsent_archive){const changes=Object.fromEntries(Object.entries(row.body||{}).filter(([key,value])=>mutable[row.kind].includes(key)&&!same(value,row.cloud?.[key])));if(Object.keys(changes).length||row.media_pending)row.unsent_archive={changes,media_draft:row.media_pending?row.media_draft:null,saved_at:new Date().toISOString()};}
  row.owned=!!owned;row.status='invalid';row.cloud=null;row.body={};row.conflict_archive=null;row.original_text='';row.conflict=null;row.media_pending=false;for(const op of state.operations)if(op.entity===row.id&&op.status!=='applied')op.status='invalid';pruneCache(state,row.server_id||row.id);
 }
 async function save({kind,id,payload,journeyId,mediaDraft,mediaPending=false}){
  const owner=getOwner();return edit(owner,state=>{
   let row=id?entity(state,kind,id):payload.client_id?state.entities.find(item=>item.kind===kind&&item.client_id===payload.client_id):null;
   if(id&&!row)throw new Error('本机没有这条记录，请先联网读取');if(row?.status==='invalid'||row?.deleted)throw new Error('记录已删除或权限失效，不能重新创建');if(row?.status==='conflict')throw new Error('请先处理这条记录的版本冲突');
   ownWrite(row,owner);if(kind==='moment'&&!row&&journeyId){const journey=entity(state,'journey',journeyId);if(journey?.status==='invalid'||journey?.deleted)throw new Error('所属旅程已失效，请保存到自己的旅程');if(journey&&roleOf(journey,owner)==='viewer')throw new Error('你在这段旅程中只有查看权限');}
   if(!row){const local='local_'+uuid();row={id:local,kind,client_id:payload.client_id||local,server_id:null,cloud:null,body:{},status:'pending',journey_id:journeyId||null,original_text:kind==='moment'?payload.text||'':undefined,created_at:new Date().toISOString()};state.entities.push(row);}
   const next={...row.body,...payloadOf(kind,payload)};const changed=!same(row.body,next);row.body=next;if(journeyId)row.journey_id=journeyId;
   if(mediaDraft){row.media_draft=mediaDraft;if(!mediaPending)row.cleanup_media=mediaDraft;}row.media_pending=mediaPending||row.media_pending;row.error=null;
   const hasCreate=state.operations.some(op=>op.entity===row.id&&op.action.endsWith('.create')&&op.status!=='discarded');
   if(kind==='journey'||meaningful(row.body)){
    if(!row.server_id&&!hasCreate)append(state,row,kind+'.create',row.body);
    else if(changed)append(state,row,kind+'.update',{...row.body,version:payload.version});
   }else if(row.media_pending)row.status='attachments';else throw new Error('请留下文字、附件、心情或明确选择留白');
   return projected(row,owner);
  });
 }
 async function remember(kind,item,extra={}){const owner=getOwner();return edit(owner,state=>{if(extra.read_epoch!==undefined&&extra.read_epoch!==(state.read_epoch||0))throw staleRead();let row=entity(state,kind,item.id);if(kind==='moment'&&revokedParent(state,item,owner)){if(!row){row={id:item.id,server_id:item.id,kind,journey_id:item.journey_id,body:{},cloud:null,status:'invalid',owned:false};state.entities.push(row);}else revoke(state,row,owner);return projected(row,owner);}if(row&&(row.status==='invalid'||row.deleted||Number(row.cloud?.version)>Number(item.version)))return projected(row,owner);if(!row){row={id:item.id,kind,client_id:item.client_id||item.id,server_id:item.id,body:payloadOf(kind,item),status:'synced',created_at:item.created_at||new Date().toISOString(),journey_id:item.journey_id||null};state.entities.push(row);}row.cloud=clone(item);row.server_id=item.id;if(kind==='moment'&&Object.hasOwn(item,'journey_id'))row.journey_id=item.journey_id;row.original_text=item.original_text??row.original_text;if(!state.operations.some(op=>op.entity===row.id&&['pending','syncing','conflict'].includes(op.status))&&!row.media_pending){row.body=payloadOf(kind,item);row.status='synced';}const {read_epoch,...metadata}=extra;Object.assign(row,metadata);return projected(row,owner);});}
 async function move(id,journeyId,version){
  const owner=getOwner();check(owner);if(!isOnline())throw new Error('移入旅程需要联网，请联网并同步后重试');
  const state=await read(owner),row=entity(state,'moment',id),target=entity(state,'journey',journeyId);
  if(!row||!target)throw new Error('请先联网读取片刻和目标旅程');ownWrite(row,owner);
  const clean=item=>item.server_id&&!item.deleted&&item.status==='synced'&&!item.media_pending&&!state.operations.some(op=>op.entity===item.id&&['pending','syncing','conflict'].includes(op.status));
  if(!clean(row)||!clean(target))throw new Error('请先同步片刻和目标旅程，并处理版本冲突，再移入旅程');
  if(!['owner','editor'].includes(roleOf(target,owner)))throw new Error('目标旅程只有查看权限，请选择自己的或可编辑旅程');
  if(!Number.isInteger(version)||version!==row.cloud.version)throw Object.assign(new Error('片刻版本已变化，请重新读取后再移入'),{status:409,code:'VERSION_CONFLICT'});
  const response=await api('/moments/'+encodeURIComponent(row.server_id)+'/move','POST',{version,journey_id:target.server_id},'move:'+row.server_id+':'+version+':'+target.server_id);check(owner);
  if(response.item?.id!==row.server_id||response.item.journey_id!==target.server_id||response.item.visibility!=='private'||response.item.version<=version)throw new Error('服务器尚未确认片刻移入结果，请重新读取');
  const item=await edit(owner,next=>{const current=entity(next,'moment',id);if(!current||current.status==='invalid'||current.deleted||Number(current.cloud?.version)>response.item.version)throw staleRead();current.cloud=clone(response.item);current.journey_id=response.item.journey_id;current.original_text=response.item.original_text??current.original_text;const pending=next.operations.some(op=>op.entity===current.id&&['pending','syncing','conflict'].includes(op.status));if(!pending&&!current.media_pending){current.body=payloadOf('moment',response.item);current.status='synced';current.error=null;}next.read_epoch=(next.read_epoch||0)+1;next.cache={};return projected(current,owner);});
  return {...response,item};
 }
 async function get(kind,id){const owner=getOwner(),state=await read(owner),row=entity(state,kind,id);if(!row||row.deleted)throw Object.assign(new Error('本机没有这条记录'),{status:404});return projected(row,owner);}
 async function list(kind,{owned=false,activeJourney=false}={}){const owner=getOwner(),state=await read(owner);return state.entities.filter(row=>row.kind===kind&&!row.deleted&&row.status!=='invalid'&&(!activeJourney||!state.entities.some(parent=>parent.kind==='journey'&&(parent.deleted||parent.status==='invalid')&&[parent.id,parent.server_id].includes(row.journey_id||row.cloud?.journey_id)))&&(!owned||!row.server_id||row.cloud?.author_id===owner)).map(row=>projected(row,owner));}
 async function remove(kind,id,version){const owner=getOwner();return edit(owner,state=>{const row=entity(state,kind,id);if(!row)throw new Error('本机没有这条记录');if(row.status==='invalid')throw new Error('记录已失效');ownWrite(row,owner);const operations=state.operations.filter(op=>op.entity===row.id),hasChildren=kind==='journey'&&state.entities.some(child=>child.kind==='moment'&&child.journey_id===row.id&&!child.deleted);if(!row.server_id&&!hasChildren&&operations.every(op=>!op.request)){for(const op of operations)op.status='discarded';row.status='deleted';row.media_pending=false;}else append(state,row,kind+'.delete',{version});row.deleted=true;pruneCache(state,row.server_id||row.id);return {deleted:true,id:row.id,local_saved:true,personal_moments_preserved:kind==='journey'};});}
 async function prepare(owner,id){return edit(owner,state=>{const op=state.operations.find(item=>item.id===id),row=state.entities.find(item=>item.id===op.entity);if(op.request)return clone(op.request);const request={op_id:op.id,action:op.action,payload:clone(op.payload)};
   if(op.action.endsWith('.create')){if(row.kind==='moment'){const journey=entity(state,'journey',row.journey_id);request.journey_id=journey?.server_id||(!String(row.journey_id).startsWith('local_')?row.journey_id:null);if(!request.journey_id)throw new Error('所属旅程尚未同步');}}
   else{if(!row.server_id)throw new Error('记录尚未建立云端编号');request.entity_id=row.server_id;request.payload.version=op.after?(state.operations.find(previous=>previous.id===op.after)?.applied_version||row.cloud?.version):op.base_version??row.cloud?.version;if(!request.payload.version)throw new Error('缺少云端版本，请先重新读取');}
   op.request=request;op.status='syncing';return clone(request);
  });}
 async function recordFailure(owner,op,error){if(error.code==='ACCOUNT_CHANGED')error.status=401;let latest=null;if(error.status===409){const state=await read(owner),row=state.entities.find(row=>row.id===op.entity);if(row?.server_id){try{latest=(await api(routeFor(row.kind,row.server_id))).item;check(owner);}catch(next){if([401,403,404].includes(next.status))error=next;}}}
  await edit(owner,state=>{const stored=state.operations.find(item=>item.id===op.id),row=state.entities.find(item=>item.id===op.entity);row.error=error.message;
   if(error.status===401){state.auth_required=true;stored.status='pending';row.status='pending';}
   else if([403,404].includes(error.status)){revoke(state,row,owner);}
   else if(error.status===409){stored.status='conflict';row.status='conflict';row.conflict={local:clone(row.body),cloud:latest?clone(latest):null,message:error.message};}
   else{stored.status='pending';row.status=row.media_pending?'attachments':'pending';}
  });return error;
 }
 async function sendPending(owner){
  for(;;){check(owner);const state=await read(owner),op=state.operations.find(op=>['pending','syncing'].includes(op.status)&&!['conflict','invalid'].includes(state.entities.find(row=>row.id===op.entity)?.status));if(!op)return;
   try{const request=await prepare(owner,op.id);check(owner);const response=await api('/journeys/sync','POST',request,op.id);check(owner);if(response.status!=='applied')throw new Error('服务器未确认同步结果');
    await edit(owner,next=>{const current=next.operations.find(item=>item.id===op.id),row=next.entities.find(item=>item.id===op.entity);if(current.status==='applied')return;current.status='applied';current.applied_version=response.item?.version||null;row.error=null;
     if(response.item){if(!row.cloud||Number(response.item.version)>=Number(row.cloud.version))row.cloud=clone(response.item);row.server_id=response.item.id;row.original_text=response.item.original_text??row.original_text;}
     const pending=next.operations.some(item=>item.entity===row.id&&['pending','syncing'].includes(item.status));row.status=pending?'pending':row.media_pending?'attachments':'synced';if(!pending&&response.item)row.body=payloadOf(row.kind,row.cloud);
     if(response.deleted)row.deleted=true;
    });
   }catch(error){if(getOwner()!==owner)return;const result=await recordFailure(owner,op,error);if(![403,404,409].includes(result.status))return;}
  }
 }
 async function syncMedia(owner){if(!media)return;const state=await read(owner);for(const candidate of state.entities.filter(row=>row.kind==='moment'&&row.media_pending&&!row.deleted&&!['invalid','conflict'].includes(row.status))){check(owner);
   try{const ids=await media.complete(candidate.media_draft,owner);check(owner);await edit(owner,next=>{const row=next.entities.find(item=>item.id===candidate.id);if(row.deleted||['conflict','invalid'].includes(row.status))return;row.body.media_ids=[...new Set([...(row.body.media_ids||[]),...ids])];row.media_pending=false;row.cleanup_media=row.media_draft;append(next,row,(row.server_id||next.operations.some(op=>op.entity===row.id&&op.action==='moment.create'&&!['discarded','invalid'].includes(op.status)))?'moment.update':'moment.create',{...row.body,version:row.cloud?.version});});}
   catch(error){if(getOwner()!==owner)return;await edit(owner,next=>{const row=next.entities.find(item=>item.id===candidate.id);row.status='attachments';row.error=error.message;if(error.status===401||error.code==='ACCOUNT_CHANGED')next.auth_required=true;});if(error.status===401||error.code==='ACCOUNT_CHANGED')return;}
  }
 }
 async function recheckAccess(owner){const state=await read(owner),shared=state.entities.filter(row=>row.kind==='journey'&&row.cloud?.customer_id&&row.cloud.customer_id!==owner&&!row.deleted&&row.status!=='invalid');for(const row of shared){try{const result=await api(routeFor('journey',row.server_id));check(owner);await remember('journey',result.item,{role:result.role});}catch(error){if(error.status===401)throw error;if([403,404].includes(error.status))await invalidate('journey',row.id);}}if(shared.length)await edit(owner,state=>{state.access_checks=(state.access_checks||0)+1;});}
 async function flush(){if(flushing)return flushing;const owner=getOwner();if(!owner||!isOnline())return;
  flushing=(async()=>{try{const identity=ensureIdentity?await ensureIdentity():await api('/me');check(owner);if(identity?.customer?.id!==owner)throw Object.assign(new Error('请重新登录原账号后同步'),{status:401});await edit(owner,state=>{state.auth_required=false;});await recheckAccess(owner);await sendPending(owner);if((await read(owner)).auth_required)return;await syncMedia(owner);if((await read(owner)).auth_required)return;await sendPending(owner);
    if(media){const state=await read(owner);for(const row of state.entities.filter(row=>row.cleanup_media&&row.status==='synced')){try{await media.clear(row.cleanup_media,owner);check(owner);await edit(owner,next=>{const target=next.entities.find(item=>item.id===row.id);target.cleanup_media=null;target.media_draft=null;});}catch{/* retain durable cleanup reference */}}}
   }catch(error){if(getOwner()===owner&&error.status===401)await edit(owner,state=>{state.auth_required=true;});}finally{flushing=null;}})();return flushing;
 }
 async function resolveConflict(kind,id,choice){const owner=getOwner();let copySpec;const result=await edit(owner,state=>{const row=entity(state,kind,id);if(row?.status!=='conflict'||!row.conflict)throw new Error('当前记录没有可处理的版本冲突');if(!['cloud','copy'].includes(choice))throw new Error('请选择使用云端或另存');if(!row.conflict.cloud)throw new Error('尚未取得可访问的云端版本，请联网重新读取');
   if(choice==='copy')copySpec={kind,payload:{...clone(row.conflict.local),...(kind==='moment'?{visibility:'private'}:{}),client_id:'copy_'+uuid()},journeyId:row.journey_id,mediaDraft:row.media_draft,mediaPending:row.media_pending};
   row.conflict_archive=clone(row.conflict.local);row.cloud=clone(row.conflict.cloud);row.body=payloadOf(kind,row.cloud);row.status='synced';row.error=null;row.conflict=null;row.media_pending=false;for(const op of state.operations)if(op.entity===row.id&&op.status!=='applied')op.status='discarded';return projected(row,owner);
  });return copySpec?save(copySpec):result;}
 async function status(){const state=await read();return {access_epoch:state.read_epoch||0,access_checks:state.access_checks||0,pending:state.operations.filter(op=>['pending','syncing'].includes(op.status)).length,attachments:state.entities.filter(row=>row.media_pending&&!row.deleted).length,conflicts:state.entities.filter(row=>row.status==='conflict').length,invalid:state.entities.filter(row=>row.status==='invalid').length,recoveries:state.entities.filter(row=>row.status==='invalid'&&row.owned&&row.unsent_archive).map(row=>({id:row.id,kind:row.kind})),auth_required:state.auth_required,errors:state.entities.filter(row=>row.error&&!row.deleted).map(row=>({id:row.id,message:row.error}))};}
 async function cache(path,data){const owner=getOwner();return edit(owner,state=>{if(data._read_epoch!==undefined&&data._read_epoch!==(state.read_epoch||0))throw staleRead();const clean=clone(data),safe=item=>{if(revokedParent(state,item,owner))return null;const row=state.entities.find(row=>row.id===item.id||row.server_id===item.id);if(row?.status==='invalid'||row?.deleted)return null;return row?.cloud&&Number(row.cloud.version)>Number(item.version)?clone(row.cloud):item;};if(clean.item){clean.item=safe(clean.item);if(!clean.item){delete state.cache[path];return;}}if(clean.items)clean.items=clean.items.map(safe).filter(Boolean);if(clean.pending){const before=clean.pending.length;clean.pending=clean.pending.map(safe).filter(Boolean);clean.pending_count=Math.max(0,(clean.pending_count||0)-before+clean.pending.length);}if(clean.last_location&&state.entities.some(row=>(row.deleted||row.status==='invalid')&&[clean.last_location.moment_id,clean.last_location.journey_id].some(id=>id&&[row.id,row.server_id].includes(id))))clean.last_location=null;state.cache[path]={data:clean,at:Date.now()};const entries=Object.entries(state.cache).sort((a,b)=>b[1].at-a[1].at);for(const [key] of entries.slice(80))delete state.cache[key];});}
 async function cached(path,{withEpoch=false}={}){const state=await read();return state.cache[path]?{...clone(state.cache[path].data),...(withEpoch?{_read_epoch:state.read_epoch||0}:{})}:null;}
 async function invalidate(kind,id){const owner=getOwner();return edit(owner,state=>{state.read_epoch=(state.read_epoch||0)+1;const row=entity(state,kind,id);if(row){revoke(state,row,owner);}if(kind==='journey'){const ids=[id,row?.id,row?.server_id];for(const child of state.entities)if(child.kind==='moment'&&ids.includes(child.journey_id)&&child.cloud?.author_id!==owner&&child.server_id)revoke(state,child,owner);}pruneCache(state,id);});}
 async function authorizeJourney(item,role){const owner=getOwner();await edit(owner,state=>{state.read_epoch=(state.read_epoch||0)+1;const parent=entity(state,'journey',item.id),ids=[item.id,parent?.id,parent?.server_id];state.entities=state.entities.filter(row=>!(row.status==='invalid'&&!row.owned&&!row.unsent_archive&&(row===parent||row.kind==='moment'&&row.cloud?.author_id!==owner&&ids.includes(row.journey_id))));});return remember('journey',item,{role});}
 return {save,remember,move,get,list,remove,flush,status,resolveConflict,cache,cached,invalidate,authorizeJourney,readEpoch};
}

let context,engine,activeOwner=null,eventsInstalled=false,notifyTimer,syncTimer,lastStatus='';
const subscribers=new Set();let snapshot={pending:0,attachments:0,conflicts:0,invalid:0,auth_required:false,errors:[]};
const currentOwner=()=>context?.state.me?.customer?.id||null;
function checkContext(owner){if(!owner||owner!==currentOwner())throw Object.assign(new Error('账号已变化，请重新读取'),{status:401});}
function announce(owner){clearTimeout(notifyTimer);notifyTimer=setTimeout(async()=>{if(owner!==currentOwner()||!engine)return;try{const next=await engine.status();if(owner!==currentOwner())return;const serialized=JSON.stringify(next);snapshot=next;if(serialized!==lastStatus){lastStatus=serialized;for(const fn of subscribers)fn(next);}}catch{/* storage error is shown by the originating operation */}},30);}
function scheduleSync(){clearTimeout(syncTimer);syncTimer=setTimeout(()=>{void syncJourneyOffline();},100);}
export function initJourneyOffline(C,{onChange}={}){
 context=C;activeOwner=null;subscribers.clear();if(onChange)subscribers.add(onChange);lastStatus='';snapshot={pending:0,attachments:0,conflicts:0,invalid:0,auth_required:false,errors:[]};
 if(C.offline===false){engine=null;return;}
 engine=createOfflineEngine({store:C.offlineStore||createOfflineStore(),getOwner:currentOwner,api:(...args)=>context.api(...args),ensureIdentity:C.ensureIdentity?()=>context.ensureIdentity():undefined,media:{complete:syncDraftMedia,clear:clearDraftMedia},onChange:announce});
 if(!eventsInstalled&&globalThis.addEventListener){eventsInstalled=true;globalThis.addEventListener('online',scheduleSync);globalThis.addEventListener('focus',()=>{if(globalThis.navigator?.onLine!==false)scheduleSync();});globalThis.document?.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')scheduleSync();});}
}
export function offlineOwnerChanged(){const next=currentOwner();if(next!==activeOwner){activeOwner=next;lastStatus='';snapshot={pending:0,attachments:0,conflicts:0,invalid:0,auth_required:false,errors:[]};if(next&&engine){announce(next);scheduleSync();}}}
export async function invalidateOfflineJourney(id){if(engine)await engine.invalidate('journey',id);}
export async function reauthorizeOfflineJourney(id){const owner=currentOwner();checkContext(owner);const result=await context.api('/journeys/'+encodeURIComponent(id));checkContext(owner);if(engine)await engine.authorizeJourney(result.item,result.role);return result;}
export function offlineStatus(){return {...snapshot,online:globalThis.navigator?.onLine!==false};}
export function subscribeOffline(fn){subscribers.add(fn);return()=>subscribers.delete(fn);}
export async function syncJourneyOffline(){if(!engine||!currentOwner()||context.deviceGuest?.())return;await engine.flush();announce(currentOwner());}
export async function resolveOfflineConflict(kind,id,choice){if(!engine)throw new Error('本机记录不可用');const item=await engine.resolveConflict(kind,id,choice);scheduleSync();return item;}

async function rawRead(path,owner){checkContext(owner);const epoch=engine?await engine.readEpoch():0,value=await context.api(path);checkContext(owner);if(engine&&epoch!==await engine.readEpoch())throw staleRead();return {...value,_read_epoch:epoch};}
async function source(path,owner){
 if(!context.deviceGuest?.()&&globalThis.navigator?.onLine!==false){try{const result=await rawRead(path,owner);return {data:result,offline:false};}catch(error){if(error.status&&error.status<500)throw error;}}
 const cached=await engine.cached(path,{withEpoch:true});return {data:cached,offline:true};
}
export async function offlineRequest(path,method='GET',body){
 if(!engine)return context.api(path,method,body);const owner=currentOwner();checkContext(owner);const parsed=new URL(path,'https://local.invalid'),parts=parsed.pathname.split('/').filter(Boolean).map(decodeURIComponent),kind=parts[0]==='journeys'?'journey':parts[0]==='moments'?'moment':null;
 if(parsed.pathname==='/journey-capture-context'&&method==='GET'){
  const result=await source(path,owner);let data=result.data;
  if(data){for(const item of data.pending||[])await engine.remember('moment',item,{read_epoch:data._read_epoch});await engine.cache(path,data);data=await engine.cached(path,{withEpoch:true});}
  const local=await engine.list('moment',{owned:true,activeJourney:true}),byId=new Map(local.map(item=>[item._cloud_id||item.id,item])),pending=new Map();let count=Number(data?.pending_count)||0;
  for(const item of data?.pending||[]){const current=byId.get(item.id);if(current?.location_pending)pending.set(item.id,current);else count=Math.max(0,count-1);}
  for(const item of local){const id=item._cloud_id||item.id;if(item.location_pending&&!pending.has(id)){pending.set(id,item);if(!data||!item._cloud_location_pending)count++;}}
  for(const item of local)if(!item.location_pending&&item._cloud_location_pending&&!(data?.pending||[]).some(row=>row.id===(item._cloud_id||item.id)))count=Math.max(0,count-1);
  let baseline=data?.last_location||null;if(baseline){try{const parent=await engine.get('journey',baseline.journey_id);if(parent._local_status==='invalid')baseline=null;}catch(error){if(error.status!==404)throw error;}};const cachedBaseline=baseline&&byId.get(baseline.moment_id);if(cachedBaseline){baseline=cachedBaseline.location_pending?null:{place:cachedBaseline.place,journey_id:cachedBaseline.journey_id,moment_id:cachedBaseline.id,recorded_at:cachedBaseline.recorded_at};}
  for(const item of local){if(item.location_pending||!hasAdministrativePlace(item.place))continue;const stamp=item.recorded_at||item.created_at;if(!baseline||stamp>baseline.recorded_at)baseline={place:item.place,journey_id:item.journey_id,moment_id:item.id,recorded_at:stamp};}
  checkContext(owner);return {last_location:baseline,pending_count:Math.max(count,pending.size),pending:[...pending.values()].sort((a,b)=>String(b.recorded_at).localeCompare(String(a.recorded_at))).slice(0,24),_offline:result.offline,_unavailable:!data&&!baseline};
 }
 if(!kind)return context.api(path,method,body);
 if(method!=='GET'){
  if(method==='POST'&&kind==='moment'&&parts.length===3&&parts[2]==='move'){
   if(globalThis.navigator?.onLine===false)throw new Error('移入旅程需要联网，请联网并同步后重试');
   for(const [entityKind,id] of [['moment',parts[1]],['journey',body?.journey_id]]){if(typeof id!=='string'||!id)throw new Error('请选择有效的目标旅程');try{await engine.get(entityKind,id);}catch(error){if(error.status!==404)throw error;if(id.startsWith('local_'))throw new Error('本机记录尚未同步，请先同步');const result=await rawRead(routeFor(entityKind,id),owner);await engine.remember(entityKind,result.item,{role:result.role});}}
   return engine.move(parts[1],body.journey_id,body.version);
  }
  let targetKind=kind,id=parts.length===2?parts[1]:null,journeyId=null;if(parts[0]==='journeys'&&parts[2]==='moments'){targetKind='moment';id=null;journeyId=parts[1];}
  if(parts[2]&&parts[2]!=='moments')return context.api(path,method,body);
  if(id){try{await engine.get(targetKind,id);}catch(error){if(error.status!==404)throw error;const item=(await rawRead(routeFor(targetKind,id),owner)).item;await engine.remember(targetKind,item);}}
  if(method==='DELETE'){
   const prior=targetKind==='moment'?await engine.get(targetKind,id):null,result=await engine.remove(targetKind,id,body?.version);
   if(prior){const remaining=await engine.list('moment');await dropMomentVideos(prior,owner,new Set(remaining.flatMap(item=>item.media_ids||[])));}
   scheduleSync();return result;
  }
  const payload={...body},attachments=payload._offline_media||{};delete payload._offline_media;
  const item=await engine.save({kind:targetKind,id,payload,journeyId,...attachments});scheduleSync();return {item,local_saved:true};
 }
 if(parts.length===2){
  const id=parts[1];let local;try{local=await engine.get(kind,id);}catch(error){if(error.status!==404)throw error;}
  if(local?._local_status==='invalid')return {item:local,role:'owner',_offline:true};
  if(id.startsWith('local_')&&local&&!local._cloud_id)return {item:local,role:'owner',_offline:true};
  const remoteId=local?._cloud_id||id,remotePath=routeFor(kind,remoteId);
  try{const read=await source(remotePath,owner);if(read.data?.item){let item=read.data.item;try{item=await engine.remember(kind,item,{role:read.data.role,read_epoch:read.data._read_epoch});await engine.cache(remotePath,read.data);}catch(error){if(error.status===401||error.code==='STALE_READ')throw error;/* online reads may work when device caching is unavailable */}return {...read.data,item,_offline:read.offline};}if(local)return {item:local,role:local._journey_role||'viewer',_offline:true};throw new Error('这条记录尚未保留在当前设备，请联网读取');}
  catch(error){if([403,404].includes(error.status)){await engine.invalidate(kind,remoteId);throw error;}throw error;}
 }
 if(parts.length===1||parts[2]==='moments'||parts[2]==='days'){
  let remotePath=path,parent=null;if(parts.length>2){try{parent=await engine.get('journey',parts[1]);if(parent._local_status==='invalid')throw Object.assign(new Error('旅程已删除或权限失效'),{status:404});if(parent._cloud_id)remotePath=path.replace(encodeURIComponent(parts[1]),encodeURIComponent(parent._cloud_id));}catch(error){if(error.status!==404)throw error;}}
  const actualKind=parts[2]==='moments'?'moment':kind;let data,offline=false;
  try{if(parts[1]?.startsWith('local_')&&!parent?._cloud_id){data={items:[],next_cursor:null};offline=true;}else{const result=await source(remotePath,owner);data=result.data;offline=result.offline;}}
  catch(error){if([403,404].includes(error.status)&&parts[1])await engine.invalidate('journey',parent?._cloud_id||parts[1]);throw error;}
  if(parts[2]==='days'){if(data){try{await engine.cache(remotePath,data);}catch(error){if(error.code==='STALE_READ')throw error;/* show the valid response */}}return {...(data||{items:[],next_cursor:null}),_offline:offline};}
  const remoteItems=[];for(const item of data?.items||[]){try{const stored=await engine.remember(actualKind,item,{read_epoch:data?._read_epoch});if(stored._local_status!=='invalid'&&!stored._local_deleted)remoteItems.push(item);}catch(error){if(error.status===401||error.code==='STALE_READ')throw error;remoteItems.push(item);}}
  if(data){try{await engine.cache(remotePath,data);}catch(error){if(error.code==='STALE_READ')throw error;/* show the valid response */}}
  let local=[];try{local=await engine.list(actualKind,{owned:parts.length===1&&actualKind==='moment'});}catch(error){if(!data)throw error;}
  if(parts[2]==='moments')local=local.filter(item=>[parts[1],parent?._cloud_id].includes(item.journey_id));
  const day=parsed.searchParams.get('day');if(day)local=local.filter(item=>item.local_date===day);
  const byCloud=new Map(local.map(item=>[item._cloud_id||item.id,item]));let items=remoteItems.map(item=>byCloud.get(item.id)||item);
  const seen=new Set(items.map(item=>item._cloud_id||item.id));const extras=local.filter(item=>!seen.has(item._cloud_id||item.id)&&(offline||item._local_status!=='synced'||!item._cloud_id));
  const filter=parsed.searchParams.get('kind');
  if(actualKind==='moment'&&filter&&filter!=='all'){
   const matches=async item=>{
    const kinds=await localMediaKinds(item);
    for(const mediaId of item.media_ids||[]){const path='/journey-media/'+encodeURIComponent(mediaId);let metadata=(await engine.cached(path))?.item;if(!metadata&&globalThis.navigator?.onLine!==false){try{metadata=(await context.api(path)).item;checkContext(owner);await engine.cache(path,{item:metadata});}catch(error){if(error.status===401)throw error;}}
     if(metadata?.mime)kinds.push(metadata.mime.split('/')[0]);
    }
    return filter==='text'?!item.media_ids?.length&&!kinds.length&&!item._media_pending&&!!item.text?.trim():kinds.includes(filter);
   };
   const flags=await Promise.all(extras.map(matches));extras.splice(0,extras.length,...extras.filter((_,i)=>flags[i]));
   const valid=await Promise.all(items.map(item=>item._local_status&&item._local_status!=='synced'?matches(item):true));items=items.filter((_,i)=>valid[i]);
  }
  if(!parsed.searchParams.has('cursor'))items=[...extras,...items];
  if(actualKind==='journey'&&parts.length===1&&items.length){
   const notes=await engine.list('moment',{activeJourney:true});
   items=await Promise.all(items.map(async book=>{
    const ids=[book.id,book._cloud_id].filter(Boolean),known=notes.filter(note=>ids.includes(note.journey_id));
    const count=book._cloud_id?Math.max(known.length,Number(book.visible_moment_count||0)):known.length;
    let localCover=null;
    if(!book.cover_media?.length){
     for(const note of known){if(note._media_draft&&(await localMediaKinds(note)).includes('image')){localCover=note;break;}}
    }
    return {...book,visible_moment_count:count,_cover_draft:localCover};
   }));
  }
  if(actualKind==='moment'&&parsed.searchParams.get('location_pending')==='1')items=items.filter(item=>item.location_pending===true);
  items.sort(parts[2]==='moments'?(a,b)=>(a.local_date||'9999').localeCompare(b.local_date||'9999')||String(a.created_at||'').localeCompare(b.created_at||''):(a,b)=>String(b.created_at||'').localeCompare(a.created_at||''));
  return {...(data||{}),items,next_cursor:offline?null:data?.next_cursor||null,_offline:offline};
 }
 return context.api(path,method,body);
}
