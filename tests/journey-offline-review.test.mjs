import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createOfflineEngine} from '../web/journey-offline.js';
import {SQLiteD1} from '../server/sqlite.js';
import {handleApi} from '../server/api.js';
import {uid} from '../server/core.js';

function store(){const values=new Map();return {load:async owner=>structuredClone(values.get(owner)||null),commit:async(owner,state)=>values.set(owner,structuredClone(state))};}
async function fixture(){const db=new SQLiteD1();db.migrate(new URL('../drizzle/',import.meta.url));const objects=new Map(),env={DB:db,AUTH_MODE:'standalone',LOCAL_DEV:'true',BUCKET:{async put(key,bytes){objects.set(key,new Uint8Array(bytes));},async get(key){return objects.has(key)?{body:objects.get(key)}:null;},async delete(key){objects.delete(key);}}},hooks={},calls=[];
 const call=async(route,method='GET',body,key=uid())=>{const response=await handleApi(new Request('http://review.local/api/v1'+route,{method,headers:{'Content-Type':'application/json','x-local-persona':'traveler','Idempotency-Key':key},body:method==='GET'?undefined:JSON.stringify(body||{})}),env),data=await response.json();if(!response.ok)throw Object.assign(Error(data.error?.message),{status:response.status,code:data.error?.code});return data;};
 const owner=(await call('/me')).customer.id,disk=store(),api=async(route,method='GET',body,key)=>{calls.push({route,method,body});const result=await call(route,method,body,key);await hooks.response?.(route,body,result);return result;};
 const engine=options=>createOfflineEngine({store:disk,api,getOwner:()=>owner,isOnline:()=>true,...options});
 const readyMedia=async()=>{const bytes=new Uint8Array(readFileSync(new URL('../miniprogram/assets/ui-icons/route.png',import.meta.url))),sha256=Buffer.from(await crypto.subtle.digest('SHA-256',bytes)).toString('hex');const start=await call('/journey-media/uploads','POST',{name:'review.png',mime:'image/png',size:bytes.length,sha256,client_id:uid()});await call('/journey-media/uploads/'+start.item.id+'/chunks/0','PUT',{base64:Buffer.from(bytes).toString('base64')});return (await call('/journey-media/uploads/'+start.item.id+'/complete','POST',{})).item;};
 return {db,disk,hooks,calls,call,owner,engine,readyMedia,close:()=>db.close()};}
async function visible(engine,id){try{return await engine.get('moment',id);}catch(error){if([403,404].includes(error.status))return null;throw error;}}

test('web review: invalidation removes revoked remote body from projections and cached response data',async()=>{
 const f=await fixture();try{const engine=f.engine(),item={id:'shared-remote',author_id:'another-account',version:1,text:'已撤销读取权限的远端原话'};await engine.remember('moment',item);await engine.cache('/moments/shared-remote',{item});await engine.invalidate('moment',item.id);
  assert.notEqual((await visible(engine,item.id))?.text,item.text);assert.ok((await engine.list('moment')).every(row=>row.text!==item.text));assert.equal(await engine.cached('/moments/shared-remote'),null);
 }finally{f.close();}
});

test('web review: a delayed read cannot revive an entity already invalidated by 404',async()=>{
 const f=await fixture();try{const engine=f.engine(),item={id:'gone-remote',version:1,text:'不能复活的云端缓存'};await engine.remember('moment',item);await engine.invalidate('moment',item.id);await engine.remember('moment',item);await engine.cache('/moments/gone-remote',{item});
  assert.notEqual((await visible(engine,item.id))?._local_status,'synced');assert.notEqual((await visible(engine,item.id))?.text,item.text);assert.equal(await engine.cached('/moments/gone-remote'),null);
 }finally{f.close();}
});

test('web review: old read responses cannot overwrite a newer cached server version',async()=>{
 const f=await fixture();try{const engine=f.engine();await engine.remember('moment',{id:'versioned',version:3,text:'新云端版本'});await engine.remember('moment',{id:'versioned',version:2,text:'迟到的旧版本'});assert.equal((await engine.get('moment','versioned')).version,3);assert.equal((await engine.get('moment','versioned')).text,'新云端版本');}finally{f.close();}
});

test('web review: a lost create acknowledgement plus ready media becomes one create and a versioned attachment update',async()=>{
 const f=await fixture();try{const media=await f.readyMedia(),journey=(await f.call('/journeys','POST',{})).item;let lost=false;f.hooks.response=async(route,body)=>{if(route==='/journeys/sync'&&body.action==='moment.create'&&!lost){lost=true;throw Error('响应在服务器保存成功后丢失');}};
  const engine=f.engine({media:{complete:async()=>[media.id],clear:async()=>{}}}),local=await engine.save({kind:'moment',journeyId:journey.id,payload:{text:'先保存文字'},mediaDraft:'draft',mediaPending:true});await engine.flush();await engine.flush();
  assert.equal((await engine.status()).conflicts,0);assert.equal(f.db.raw.prepare('SELECT count(*) n FROM moments').get().n,1);const saved=await engine.get('moment',local.id);assert.ok(saved._cloud_id);assert.deepEqual((await f.call('/moments/'+saved._cloud_id)).item.media_ids,[media.id]);
  const uniqueCreates=new Set(f.calls.filter(call=>call.body?.action==='moment.create').map(call=>call.body.op_id));assert.equal(uniqueCreates.size,1);
 }finally{f.close();}
});

test('web review: a never-sent local record deleted offline is not uploaded later',async()=>{
 const f=await fixture();try{const journey=(await f.call('/journeys','POST',{})).item,engine=f.engine(),local=await engine.save({kind:'moment',journeyId:journey.id,payload:{text:'联网前已撤回'}});await engine.remove('moment',local.id,local.version);await engine.flush();assert.equal(f.calls.filter(call=>call.route==='/journeys/sync').length,0);assert.equal(f.db.raw.prepare('SELECT count(*) n FROM moments').get().n,0);assert.equal((await engine.status()).pending,0);}finally{f.close();}
});
