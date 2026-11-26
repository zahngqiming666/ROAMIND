import test from 'node:test';
import assert from 'node:assert/strict';
import {SQLiteD1} from '../server/sqlite.js';
import {handleApi} from '../server/api.js';
import {runJourneyMediaMaintenance} from '../server/journey-media.js';
import {Context,uid} from '../server/core.js';

const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve}};
function wav(){const b=Buffer.alloc(60);b.write('RIFF');b.writeUInt32LE(52,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(8000,24);b.writeUInt32LE(16000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(16,40);return b;}
function fixture(){const db=new SQLiteD1();db.migrate(new URL('../drizzle/',import.meta.url));const objects=new Map(),hooks={};const bucket={async put(key,bytes){await hooks.put?.(key,bytes);objects.set(key,new Uint8Array(bytes))},async get(key){await hooks.get?.(key);return objects.has(key)?{body:objects.get(key)}:null},async delete(key){await hooks.delete?.(key);objects.delete(key)}};
 const env={DB:db,BUCKET:bucket,AUTH_MODE:'standalone',LOCAL_DEV:'true'};
 const raw=(route,method='GET',body={},persona='traveler')=>handleApi(new Request('http://test.local/api/v1'+route,{method,headers:{'Content-Type':'application/json','x-local-persona':persona,'Idempotency-Key':uid()},body:method==='GET'?undefined:JSON.stringify(body)}),env);
 const call=async(route,method='GET',body={},persona='traveler',status=200)=>{const response=await raw(route,method,body,persona),data=await response.json();assert.equal(response.status,status,`${method} ${route}: ${JSON.stringify(data)}`);return data};
 const begin=async()=>{const bytes=wav(),sha256=Buffer.from(await crypto.subtle.digest('SHA-256',bytes)).toString('hex');return call('/journey-media/uploads','POST',{name:'review.wav',mime:'audio/wav',size:bytes.length,sha256,client_id:uid()})};
 const chunk=(id,status=200)=>call('/journey-media/uploads/'+id+'/chunks/0','PUT',{base64:wav().toString('base64')},'traveler',status);
 return {db,env,objects,hooks,raw,call,begin,chunk,close:()=>db.close()};}

test('review: delayed garbage deletion cannot erase a successfully retried chunk',async()=>{
 const f=fixture();try{
  const start=await f.begin(),id=start.item.id;
  f.hooks.put=()=>{throw Error('temporary storage failure')};await f.chunk(id,503);delete f.hooks.put;
  f.db.raw.prepare("UPDATE journey_media_objects SET created_at='2000-01-01T00:00:00Z',lease_until='2000-01-01T00:00:00Z',next_attempt_at='2000-01-01T00:00:00Z'").run();
  const selected=deferred(),release=deferred();f.hooks.delete=async()=>{selected.resolve();await release.promise};
  const cleanup=runJourneyMediaMaintenance(f.env);await selected.promise;
  await f.chunk(id);release.resolve();await cleanup;delete f.hooks.delete;
  const done=await f.call('/journey-media/uploads/'+id+'/complete','POST');assert.equal(done.item.status,'ready');
 }finally{f.close()}
});

test('review: cancellation during object put rejects late chunk commit and GC eventually clears it',async()=>{
 const f=fixture();try{const start=await f.begin(),id=start.item.id,entered=deferred(),release=deferred();f.hooks.put=async()=>{entered.resolve();await release.promise};
  const writing=f.chunk(id,409);await entered.promise;await f.call('/journey-media/uploads/'+id,'DELETE');release.resolve();await writing;delete f.hooks.put;
  const state=await f.call('/journey-media/uploads/'+id);assert.equal(state.item.status,'cancelled');assert.deepEqual(state.upload.received_indices,[]);assert.equal((await f.call('/journey-media/quota')).quota.reserved_bytes,0);
  f.db.raw.prepare("UPDATE journey_media_objects SET lease_until='2000-01-01T00:00:00Z',next_attempt_at='2000-01-01T00:00:00Z'").run();await runJourneyMediaMaintenance(f.env);assert.equal(f.objects.size,0);
 }finally{f.close()}
});

test('review: shared media authorization is rechecked after a slow object read',async()=>{
 const f=fixture();try{const start=await f.begin(),id=start.item.id;await f.chunk(id);const media=(await f.call('/journey-media/uploads/'+id+'/complete','POST')).item;
  const journey=(await f.call('/journeys','POST',{})).item,other=(await f.call('/me','GET',{},'other')).customer,c=new Context(new Request('http://review.local'),f.env);c.user={id:journey.customer_id};c.insert('journey_members',{journey_id:journey.id,customer_id:other.id,role:'viewer',status:'active'});await c.commit();
  const moment=(await f.call('/journeys/'+journey.id+'/moments','POST',{media_ids:[media.id],text:'现场声音',visibility:'members'})).item;
  const entered=deferred(),release=deferred();f.hooks.get=async key=>{if(key.includes('/original/')){entered.resolve();await release.promise}};
  const reading=f.raw('/journey-media/'+id+'/content','GET',{},'other');await entered.promise;await f.call('/moments/'+moment.id,'PATCH',{version:moment.version,visibility:'private'});release.resolve();assert.equal((await reading).status,404);
 }finally{f.close()}
});

test('review: concurrent completion keeps one readable original after losing writes are collected',async()=>{
 const f=fixture();try{const start=await f.begin(),id=start.item.id;await f.chunk(id);
  const responses=await Promise.all([f.raw('/journey-media/uploads/'+id+'/complete','POST'),f.raw('/journey-media/uploads/'+id+'/complete','POST')]);
  assert(responses.some(r=>r.status===200));assert(responses.every(r=>[200,409].includes(r.status)));assert.equal(f.db.raw.prepare("SELECT count(*) n FROM journey_media_versions WHERE media_id=? AND status='ready'").get(id).n,1);
  f.db.raw.prepare("UPDATE journey_media_objects SET created_at='2000-01-01T00:00:00Z',lease_until='2000-01-01T00:00:00Z',next_attempt_at='2000-01-01T00:00:00Z' WHERE status<>'active'").run();await runJourneyMediaMaintenance(f.env);
  const content=await f.raw('/journey-media/'+id+'/content');assert.equal(content.status,200);assert.deepEqual(Buffer.from(await content.arrayBuffer()),wav());assert.equal(f.objects.size,1);
 }finally{f.close()}
});
