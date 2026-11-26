// Call only after the server has confirmed this account is inactive or deletion
// is due. A pending fifteen-day deletion request is not an authorization to run
// this cleanup. Identity/token teardown and in-flight writer cancellation belong
// to the caller; this module never changes another account's partition.

const databases=[
 {name:'youxin-private-records-v1',store:'accounts',result:'records'},
 {name:'youxin-private-media-v1',store:'uploads',result:'media'}
];
function unavailable(name){return new Error(name+' 不可用，无法确认该存储已清理');}
function storageApi(options,name){return Object.hasOwn(options,name)?options[name]:globalThis[name];}

function openExisting(factory,name){
 return new Promise((resolve,reject)=>{
  let request,absent=false,finished=false;
  const done=(error,value)=>{if(finished){value?.close?.();return;}finished=true;if(error)reject(error);else resolve(value);};
  try{request=factory.open(name);}catch(error){done(error);return;}
  request.onupgradeneeded=event=>{
   // Opening an absent database would otherwise create an empty database. Abort
   // the initial creation transaction rather than creating or deleting a DB.
   if(event.oldVersion===0){absent=true;try{request.transaction.abort();}catch(error){done(error);}}
   else {try{request.transaction.abort();}catch{}done(new Error('本机数据库版本发生变化，请稍后重试清理'));}
  };
  request.onsuccess=()=>{if(absent){request.result.close();done(null,null);}else done(null,request.result);};
  request.onerror=()=>done(absent?null:request.error||new Error('本机数据库无法打开'),null);
  request.onblocked=()=>done(new Error('本机数据库被其他页面占用，请关闭相关页面后重试清理'));
 });
}

async function clearDatabase(factory,spec,owner){
 if(!factory?.open)throw unavailable('IndexedDB');
 const db=await openExisting(factory,spec.name);
 if(!db)return {status:'absent',deleted:0};
 try{
  if(!db.objectStoreNames.contains(spec.store))throw new Error('本机数据库缺少 '+spec.store+' 存储区，无法确认清理完成');
  const deleted=await new Promise((resolve,reject)=>{
   let tx,count=0,failure;
   try{
    tx=db.transaction(spec.store,'readwrite');
    tx.oncomplete=()=>resolve(count);
    tx.onabort=tx.onerror=()=>reject(failure||tx.error||new Error('本机数据清理事务未完成'));
    const cursor=tx.objectStore(spec.store).openCursor();
    cursor.onerror=()=>{failure=cursor.error||new Error('本机数据无法读取');};
    cursor.onsuccess=()=>{
     const row=cursor.result;if(!row)return;
     try{
      if(row.value?.owner===owner){const remove=row.delete();remove.onsuccess=()=>{count++;};remove.onerror=()=>{failure=remove.error||new Error('本机数据未能删除');};}
      row.continue();
     }catch(error){failure=error;tx.abort();}
    };
   }catch(error){if(tx){failure=error;try{tx.abort();}catch{reject(error);}}else reject(error);}
  });
  return {status:'cleared',deleted};
 }finally{db.close();}
}

function ownedIntent(raw,owner){
 try{
  const value=JSON.parse(raw),owners=[value?._owner,value?.owner].filter(value=>typeof value==='string'&&value.length>0);
  return owners.length>0&&owners.every(value=>value===owner);
 }catch{return false;}
}
function clearWebStorage(storage,kind,owner){
 if(!storage||!['key','getItem','removeItem'].every(method=>typeof storage[method]==='function'))throw unavailable(kind);
 const exact=kind==='localStorage'?
  new Set(['youxin:city-lookup-consent:v1:'+owner,'youxin:assistant-read:v1:'+owner]):
  new Set(['youxin-dialogue-v2:'+owner]);
 const prefix='youxin-private-v1:'+encodeURIComponent(owner)+':',keys=[];
 // Snapshot keys because removeItem changes the live Storage index order.
 for(let index=0;index<storage.length;index++){const key=storage.key(index);if(typeof key==='string')keys.push(key);}
 let deleted=0,skippedUnscoped=0;
 try{
  for(const key of keys){
   let selected=exact.has(key)||(kind==='localStorage'&&key.startsWith(prefix));
   if(kind==='sessionStorage'&&key==='youxin-service-intent'){
    selected=ownedIntent(storage.getItem(key),owner);if(!selected)skippedUnscoped++;
   }
   if(!selected)continue;
   if(storage.getItem(key)===null)continue;
   storage.removeItem(key);
   if(storage.getItem(key)!==null)throw new Error('本机存储未确认删除，请稍后重试');
   deleted++;
  }
 }catch(error){error.cleanupProgress={deleted,skippedUnscoped};throw error;}
 return {status:'cleared',deleted,skippedUnscoped};
}

/**
 * Return confirmed per-store deletion counts. Failures reject with
 * code=LOCAL_ACCOUNT_CLEANUP_PARTIAL and error.result containing all outcomes;
 * successful stores stay cleared and retrying this function is idempotent.
 * No API call is made here, so the caller must establish server confirmation.
 */
export async function clearLocalAccountData(owner,options={}){
 if(typeof owner!=='string'||!owner.trim())throw new TypeError('清理本机数据需要明确的账号编号');
 const result={owner,complete:false,stores:{}};
 const jobs=[
  ...databases.map(spec=>({name:spec.result,run:()=>clearDatabase(storageApi(options,'indexedDB'),spec,owner)})),
  ...['localStorage','sessionStorage'].map(name=>({name,run:()=>clearWebStorage(storageApi(options,name),name,owner)}))
 ];
 const settled=await Promise.allSettled(jobs.map(job=>Promise.resolve().then(job.run)));
 for(let index=0;index<jobs.length;index++){
  const value=settled[index];
  result.stores[jobs[index].name]=value.status==='fulfilled'?value.value:{status:'failed',deleted:value.reason?.cleanupProgress?.deleted||0,skippedUnscoped:value.reason?.cleanupProgress?.skippedUnscoped||0,message:value.reason?.message||'存储清理失败'};
 }
 result.complete=settled.every(value=>value.status==='fulfilled');
 if(!result.complete){
  const error=new Error('部分本机数据未能清理，请重试或在浏览器中检查该站点存储');
  error.code='LOCAL_ACCOUNT_CLEANUP_PARTIAL';error.result=result;throw error;
 }
 return result;
}
