import {createOfflineStore,createOfflineEngine,routeFor,staleRead} from './journey-offline-engine.js';
export {createOfflineStore,createOfflineEngine} from './journey-offline-engine.js';
import {hasAdministrativePlace} from './journey-location-model.js';
import {syncDraftMedia,clearDraftMedia,dropMomentVideos,localMediaKinds} from './journey-media.js';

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
