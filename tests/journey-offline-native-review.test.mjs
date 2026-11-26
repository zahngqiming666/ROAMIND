import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {SQLiteD1} from '../server/sqlite.js';
import {handleApi} from '../server/api.js';
import {uid} from '../server/core.js';

const copy=x=>JSON.parse(JSON.stringify(x));
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
async function fixture(){
 const db=new SQLiteD1();db.migrate(new URL('../drizzle/',import.meta.url));const env={DB:db,AUTH_MODE:'standalone',LOCAL_DEV:'true'},storage=new Map(),hooks={};
 const raw=(route,method='GET',body={},key=uid())=>handleApi(new Request('http://review.local/api/v1'+route,{method,headers:{'Content-Type':'application/json','x-local-persona':'traveler','Idempotency-Key':key},body:method==='GET'?undefined:JSON.stringify(body)}),env);
 const call=async(route,method='GET',body={},key=uid())=>{const response=await raw(route,method,body,key),data=await response.json();if(!response.ok)throw Object.assign(Error(data.error?.message),{status:response.status,code:data.error?.code});return data;};
 const owner=(await call('/me')).customer.id,app={globalData:{customer:{id:owner}}};
 const api={key:()=>uid('native'),request:async(route,method='GET',body,auth,retry,key)=>{const result=await call(route,method,body,key);await hooks.response?.(route,body,result);return result;}};
 const wx={getStorageSync:key=>storage.get(key),setStorageSync:(key,value)=>storage.set(key,copy(value))},modules=new Map();
 function load(name){if(modules.has(name))return modules.get(name);const box={exports:{}};vm.runInNewContext(readFileSync(new URL('../miniprogram/utils/'+name+'.js',import.meta.url),'utf8'),{module:box,require:value=>load(value.replace('./','')),wx,getApp:()=>app,console,Date,Intl});modules.set(name,box.exports);return box.exports;}
 const mount=()=>load('journey-offline')({api,getOwner:()=>owner,media:()=>({items:()=>[]})});
 return {db,storage,hooks,raw,call,mount,close:()=>db.close()};
}
function hold(f,action){const entered=deferred(),release=deferred();let response;f.hooks.response=async(route,body,result)=>{if(route==='/journeys/sync'&&body.action===action&&!response){response=result;entered.resolve();await release.promise;}};return {entered:entered.promise,release:()=>release.resolve(),response:()=>response};}

test('native review: a newer local edit survives the delayed acknowledgement of its predecessor',async()=>{
 const f=await fixture();try{const j=(await f.call('/journeys','POST',{})).item,q=f.mount(),wait=hold(f,'moment.create');q.enqueue('moment',{text:'第一次文字'},{localId:'local-race',journeyRef:j.id});const syncing=q.sync();await wait.entered;
  q.enqueue('moment',{text:'等待响应时继续写的新文字'},{localId:'local-race',journeyRef:j.id});wait.release();await syncing;
  assert.equal(q.items('moment')[0].text,'等待响应时继续写的新文字');assert.equal(f.mount().items('moment')[0].text,'等待响应时继续写的新文字');
 }finally{f.close();}
});

test('native review: deleting during an in-flight create eventually deletes the actual cloud record',async()=>{
 const f=await fixture();try{const j=(await f.call('/journeys','POST',{})).item,q=f.mount(),wait=hold(f,'moment.create');q.enqueue('moment',{text:'创建期间撤回'},{localId:'local-delete',journeyRef:j.id});const syncing=q.sync();await wait.entered;
  q.remove('moment',q.items('moment')[0]);wait.release();await syncing;await q.sync();const cloud=await f.raw('/moments/'+wait.response().item.id);
  assert.equal(cloud.status,404,'a local tombstone must not leave the acknowledged remote create alive');assert.equal(q.status().pending,0);assert.equal(q.items('moment').length,0);
 }finally{f.close();}
});

test('native review: edits queued behind this devices own write use its acknowledged version without a false conflict',async()=>{
 const f=await fixture();try{const j=(await f.call('/journeys','POST',{})).item,m=(await f.call('/journeys/'+j.id+'/moments','POST',{text:'最初'})).item,q=f.mount(),wait=hold(f,'moment.update');q.remember('moment',[m]);
  q.enqueue('moment',{text:'本机第一次编辑',version:m.version},{localId:m.id,serverId:m.id,journeyRef:j.id});const syncing=q.sync();await wait.entered;
  q.enqueue('moment',{text:'本机后继编辑',version:m.version},{localId:m.id,serverId:m.id,journeyRef:j.id});wait.release();await syncing;await q.sync();
  assert.equal((await f.call('/moments/'+m.id)).item.text,'本机后继编辑');assert.equal(q.status().pending,0);
 }finally{f.close();}
});

test('native review: delayed older reads cannot roll a cache back behind a newer server version',async()=>{
 const f=await fixture();try{const q=f.mount();q.remember('moment',[{id:'remote',version:3,text:'较新版本'}]);q.remember('moment',[{id:'remote',version:2,text:'迟到的旧响应'}]);assert.equal(q.items('moment')[0].version,3);assert.equal(q.items('moment')[0].text,'较新版本');}finally{f.close();}
});
