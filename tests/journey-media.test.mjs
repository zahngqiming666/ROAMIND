import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {SQLiteD1} from '../server/sqlite.js';
import {handleApi} from '../server/api.js';
import {runMaintenance} from '../server/jobs.js';
import {Context,uid} from '../server/core.js';

const PNG=new Uint8Array(readFileSync(new URL('../miniprogram/assets/ui-icons/route.png',import.meta.url)));
const hash=async bytes=>Buffer.from(await crypto.subtle.digest('SHA-256',bytes)).toString('hex');
function wav(seconds=10,variant=0){const count=8000*seconds,b=Buffer.alloc(44+count);b.write('RIFF',0);b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(8000,24);b.writeUInt32LE(8000,28);b.writeUInt16LE(1,32);b.writeUInt16LE(8,34);b.write('data',36);b.writeUInt32LE(count,40);b.fill(128+variant,44);return new Uint8Array(b);}
function fixture(extra={}){
 const db=new SQLiteD1();db.migrate(new URL('../drizzle/',import.meta.url));const objects=new Map(),faults={put:false,get:false,delete:false};
 const bucket={async put(key,bytes){if(faults.put)throw Error('TEST storage write unavailable');objects.set(key,new Uint8Array(bytes));},async get(key){if(faults.get)throw Error('TEST storage read unavailable');return objects.has(key)?{body:objects.get(key)}:null;},async delete(key){if(faults.delete)throw Error('TEST storage deletion unavailable');objects.delete(key);}};
 const env={DB:db,BUCKET:bucket,AUTH_MODE:'standalone',LOCAL_DEV:'true',...extra};
 const raw=(route,{method='GET',body,persona='traveler',key=uid(),headers={}}={})=>handleApi(new Request('http://test.local/api/v1'+route,{method,headers:{'Content-Type':'application/json','x-local-persona':persona,'Idempotency-Key':key,...headers},body:method==='GET'?undefined:JSON.stringify(body||{})}),env);
 const call=async(route,method='GET',body={},persona='traveler',status=200,key=uid())=>{const response=await raw(route,{method,body,persona,key});const data=await response.json();assert.equal(response.status,status,`${method} ${route}: ${JSON.stringify(data)}`);return data;};
 return {db,env,objects,faults,raw,call,close:()=>db.close()};
}
async function begin(f,bytes=PNG,mime='image/png',persona='traveler',body={},status=200,key=uid()){
 return f.call('/journey-media/uploads','POST',{name:'TEST-private-file',mime,size:bytes.length,sha256:await hash(bytes),client_id:uid('client'),...body},persona,status,key);
}
async function chunks(f,start,bytes,persona='traveler'){
 for(let index=0;index<Math.ceil(bytes.length/start.chunk_size);index++)await f.call('/journey-media/uploads/'+start.item.id+'/chunks/'+index,'PUT',{base64:Buffer.from(bytes.subarray(index*start.chunk_size,(index+1)*start.chunk_size)).toString('base64')},persona);
}
async function upload(f,bytes=PNG,mime='image/png',persona='traveler',body={}){
 const start=await begin(f,bytes,mime,persona,body);if(start.item.status==='ready')return start.item;await chunks(f,start,bytes,persona);return (await f.call('/journey-media/uploads/'+start.item.id+'/complete','POST',{},persona)).item;
}
async function join(f,journey,persona='other'){
 const user=(await f.call('/me','GET',{},persona)).customer,c=new Context(new Request('http://test.local'),f.env);c.user={id:journey.customer_id};const member=c.insert('journey_members',{journey_id:journey.id,customer_id:user.id,role:'editor',status:'active'});await c.commit();return member;
}

test('media quota declares actual format/size limits and starts without stored media',async()=>{
 const f=fixture();try{const q=await f.call('/journey-media/quota');assert.equal(q.quota.used_bytes,0);assert.equal(q.quota.reserved_bytes,0);assert.equal(q.quota.available_bytes,q.quota.limit_bytes);assert.equal(q.limits.chunk_size,32768);assert.ok(q.limits.allowed_mimes.includes('audio/mpeg'));assert.ok(q.limits.allowed_mimes.includes('audio/aac'));assert.deepEqual((await f.call('/journey-media')).items,[]);}finally{f.close();}
});

test('a real ten-second PCM WAV with its location forms a private Moment and private original version',async()=>{
 const f=fixture();try{const audio=wav(),j=(await f.call('/journeys','POST',{})).item,m=await upload(f,audio,'audio/wav','traveler',{journey_id:j.id});assert.equal(m.kind,'audio');assert.equal(m.status,'ready');
  const meta=await f.call('/journey-media/'+m.id);assert.equal(meta.versions.length,1);assert.equal(meta.versions[0].kind,'original');assert.ok(!JSON.stringify(meta).includes('storage_key'));
  const moment=(await f.call('/journeys/'+j.id+'/moments','POST',{media_ids:[m.id],place:{name:'声音采集地点'}})).item;assert.equal(moment.text,'');assert.deepEqual(moment.media_ids,[m.id]);assert.equal(moment.visibility,'private');
  const response=await f.raw('/journey-media/'+m.id+'/content');assert.equal(response.status,200);assert.equal(response.headers.get('content-type'),'audio/wav');assert.match(response.headers.get('cache-control'),/no-store/);assert.deepEqual(new Uint8Array(await response.arrayBuffer()),audio);
  const q=(await f.call('/journey-media/quota')).quota;assert.equal(q.used_bytes,audio.length);assert.equal(q.reserved_bytes,0);
 }finally{f.close();}
});

test('chunk resume and owner-scoped dedupe do not reserve or store a second original',async()=>{
 const f=fixture();try{const bytes=wav(),client_id='stable-upload',start=await begin(f,bytes,'audio/wav','traveler',{client_id});assert.equal(start.upload.id,start.item.id);
  await f.call('/journey-media/uploads/'+start.item.id+'/chunks/0','PUT',{base64:Buffer.from(bytes.subarray(0,32768)).toString('base64')});
  const resumed=await begin(f,bytes,'audio/wav','traveler',{client_id});assert.equal(resumed.item.id,start.item.id);assert.deepEqual(resumed.upload.received_indices,[0]);assert.equal(resumed.upload.received_bytes,32768);
  await chunks(f,start,bytes);const ready=(await f.call('/journey-media/uploads/'+start.item.id+'/complete','POST')).item;
  const dedup=await begin(f,bytes,'audio/wav');assert.equal(dedup.item.id,ready.id);assert.equal(dedup.deduplicated,true);assert.equal((await f.call('/journey-media/quota')).quota.used_bytes,bytes.length);
  const other=await upload(f,bytes,'audio/wav','other');assert.notEqual(other.id,ready.id);assert.equal(f.db.raw.prepare("SELECT count(*) n FROM journey_media WHERE status='ready'").get().n,2);
 }finally{f.close();}
});

test('invalid type, chunk length, chunk conflicts, missing chunks and false full hashes are rejected',async()=>{
 const f=fixture();try{
  await begin(f,PNG,'text/html','traveler',{},422);await begin(f,PNG,'image/png','traveler',{sha256:'bad'},422);
  const bytes=wav(),start=await begin(f,bytes,'audio/wav');await f.call('/journey-media/uploads/'+start.item.id+'/complete','POST',{},'traveler',409);
  await f.call('/journey-media/uploads/'+start.item.id+'/chunks/0','PUT',{base64:Buffer.from(bytes.subarray(0,100)).toString('base64')},'traveler',422);
  await f.call('/journey-media/uploads/'+start.item.id+'/chunks/0','PUT',{base64:Buffer.from(bytes.subarray(0,32768)).toString('base64')});
  const altered=bytes.slice(0,32768);altered[100]^=1;await f.call('/journey-media/uploads/'+start.item.id+'/chunks/0','PUT',{base64:Buffer.from(altered).toString('base64')},'traveler',409);
  const wrong=await begin(f,PNG,'audio/wav');await chunks(f,wrong,PNG);await f.call('/journey-media/uploads/'+wrong.item.id+'/complete','POST',{},'traveler',422);assert.equal((await f.call('/journey-media/uploads/'+wrong.item.id)).item.status,'failed');
  const bad=await begin(f,PNG,'image/png','traveler',{sha256:'0'.repeat(64)});await chunks(f,bad,PNG);await f.call('/journey-media/uploads/'+bad.item.id+'/complete','POST',{},'traveler',422);assert.equal((await f.call('/journey-media/uploads/'+bad.item.id)).item.status,'failed');
 }finally{f.close();}
});

test('private content ranges work, while owners, strangers and operational administrators stay separate',async()=>{
 const f=fixture();try{const bytes=wav(),m=await upload(f,bytes,'audio/wav');
  for(const persona of ['other','admin']){await f.call('/journey-media/'+m.id,'GET',{},persona,404);assert.equal((await f.raw('/journey-media/'+m.id+'/content',{persona,headers:{Range:'bytes=0-4'}})).status,404);await f.call('/journey-media/uploads/'+m.id,'GET',{},persona,404);await f.call('/journey-media/'+m.id,'DELETE',{version:m.version},persona,404);}
  let r=await f.raw('/journey-media/'+m.id+'/content',{headers:{Range:'bytes=0-7'}});assert.equal(r.status,206);assert.equal(r.headers.get('content-range'),'bytes 0-7/'+bytes.length);assert.deepEqual(new Uint8Array(await r.arrayBuffer()),bytes.slice(0,8));
  r=await f.raw('/journey-media/'+m.id+'/content',{headers:{Range:'bytes=-5'}});assert.equal(r.status,206);assert.deepEqual(new Uint8Array(await r.arrayBuffer()),bytes.slice(-5));
  r=await f.raw('/journey-media/'+m.id+'/content',{headers:{Range:'bytes=999999-'}});assert.equal(r.status,416);assert.equal(r.headers.get('content-range'),'bytes */'+bytes.length);
 }finally{f.close();}
});

test('only explicitly member-visible bound Moments authorize media reads; revocation is immediate',async()=>{
 const f=fixture();try{const j=(await f.call('/journeys','POST',{})).item,member=await join(f,j),m=await upload(f),moment=(await f.call('/journeys/'+j.id+'/moments','POST',{media_ids:[m.id]})).item;
  await f.call('/journey-media/'+m.id,'GET',{},'other',404);
  await f.call('/moments/'+moment.id,'PATCH',{version:moment.version,visibility:'members'});assert.equal((await f.raw('/journey-media/'+m.id+'/content',{persona:'other'})).status,200);
  await f.call('/journey-media/'+m.id,'DELETE',{version:m.version},'other',404);
  f.db.raw.prepare("UPDATE journey_members SET status='removed',version=version+1 WHERE id=?").run(member.id);assert.equal((await f.raw('/journey-media/'+m.id+'/content',{persona:'other'})).status,404);
 }finally{f.close();}
});

test('concurrent quota reservation cannot overspend; cancellation releases quota without blocking text',async()=>{
 const f=fixture({JOURNEY_MEDIA_QUOTA_BYTES:'120000'});try{const a=wav(),b=wav(10,1);const calls=await Promise.all([a,b].map(async bytes=>f.raw('/journey-media/uploads',{method:'POST',body:{name:'test',mime:'audio/wav',size:bytes.length,sha256:await hash(bytes),client_id:uid()}})));
  assert.deepEqual(calls.map(r=>r.status).sort(),[200,409]);const winner=await calls.find(r=>r.status===200).json();assert.equal((await f.call('/journey-media/quota')).quota.reserved_bytes,a.length);
  const j=(await f.call('/journeys','POST',{})).item;await f.call('/journeys/'+j.id+'/moments','POST',{text:'额度用尽后依然可以写字'});
  await f.call('/journey-media/uploads/'+winner.item.id,'DELETE');assert.equal((await f.call('/journey-media/quota')).quota.reserved_bytes,0);await begin(f,b,'audio/wav');
 }finally{f.close();}
});

test('transient object-storage failure never reports saved and retains resumable reservation',async()=>{
 const f=fixture();try{const start=await begin(f);f.faults.put=true;await f.call('/journey-media/uploads/'+start.item.id+'/chunks/0','PUT',{base64:Buffer.from(PNG).toString('base64')},'traveler',503);
  let state=await f.call('/journey-media/uploads/'+start.item.id);assert.equal(state.item.status,'uploading');assert.deepEqual(state.upload.received_indices,[]);assert.equal((await f.call('/journey-media/quota')).quota.reserved_bytes,PNG.length);
  f.faults.put=false;await chunks(f,start,PNG);f.faults.put=true;await f.call('/journey-media/uploads/'+start.item.id+'/complete','POST',{},'traveler',503);
  state=await f.call('/journey-media/uploads/'+start.item.id);assert.equal(state.item.status,'uploading');assert.equal(f.db.raw.prepare('SELECT count(*) n FROM journey_media_versions').get().n,0);
  f.faults.put=false;assert.equal((await f.call('/journey-media/uploads/'+start.item.id+'/complete','POST')).item.status,'ready');
 }finally{f.close();}
});

test('expiry affects only incomplete uploads; terminal client ids do not resurrect old sessions',async()=>{
 const f=fixture();try{const ready=await upload(f),pending=await begin(f,wav(),'audio/wav','traveler',{client_id:'expired-test'});
  f.db.raw.prepare("UPDATE journey_media_uploads SET expires_at='2000-01-01T00:00:00Z'").run();await runMaintenance(f.env);
  assert.equal((await f.call('/journey-media/'+ready.id)).item.status,'ready');assert.equal((await f.raw('/journey-media/'+ready.id+'/content')).status,200);
  assert.equal((await f.call('/journey-media/uploads/'+pending.item.id)).item.status,'expired');assert.equal((await f.call('/journey-media/quota')).quota.reserved_bytes,0);
  await begin(f,wav(),'audio/wav','traveler',{client_id:'expired-test'},409);assert.notEqual((await begin(f,wav(),'audio/wav')).item.id,pending.item.id);
 }finally{f.close();}
});

test('deletion revokes access and releases logical quota while failed physical cleanup remains retryable',async()=>{
 const f=fixture();try{const m=await upload(f);await runMaintenance(f.env);assert.ok(f.objects.size>0);f.faults.delete=true;
  const removed=await f.call('/journey-media/'+m.id,'DELETE',{version:m.version});assert.equal(removed.deleted,true);assert.equal(removed.cleanup_pending,true);
  await f.call('/journey-media/'+m.id,'GET',{},'traveler',404);assert.equal((await f.raw('/journey-media/'+m.id+'/content')).status,404);await runMaintenance(f.env);assert.ok(f.objects.size>0);
  const quota=(await f.call('/journey-media/quota')).quota;assert.equal(quota.used_bytes,0);assert.equal(quota.reserved_bytes,0);
  f.faults.delete=false;f.db.raw.prepare("UPDATE journey_media_objects SET next_attempt_at='2000-01-01T00:00:00Z',lease_until='2000-01-01T00:00:00Z' WHERE status='retired'").run();await runMaintenance(f.env);assert.equal(f.objects.size,0);
 }finally{f.close();}
});

test('cancel after complete never deletes deduplicated media already referenced by a Moment',async()=>{
 const f=fixture();try{const j=(await f.call('/journeys','POST',{})).item,m=await upload(f);await f.call('/journeys/'+j.id+'/moments','POST',{media_ids:[m.id]});
  const again=await begin(f);assert.equal(again.item.id,m.id);const cancelled=await f.call('/journey-media/uploads/'+m.id,'DELETE');assert.equal(cancelled.cancelled,false);assert.equal(cancelled.status,'ready');assert.equal((await f.raw('/journey-media/'+m.id+'/content')).status,200);
 }finally{f.close();}
});

test('upload replay and further chunks are denied after shared Journey membership is removed',async()=>{
 const f=fixture();try{const j=(await f.call('/journeys','POST',{})).item,member=await join(f,j),body={name:'test',mime:'image/png',size:PNG.length,sha256:await hash(PNG),client_id:uid(),journey_id:j.id},key=uid();
  const start=await f.call('/journey-media/uploads','POST',body,'other',200,key);f.db.raw.prepare("UPDATE journey_members SET status='removed',version=version+1 WHERE id=?").run(member.id);
  await f.call('/journey-media/uploads','POST',body,'other',404,key);await f.call('/journey-media/uploads/'+start.item.id+'/chunks/0','PUT',{base64:Buffer.from(PNG).toString('base64')},'other',404);
  await f.call('/journey-media/uploads/'+start.item.id,'DELETE',{},'other');
 }finally{f.close();}
});

test('chunk retries use the upload rate bucket and remain bounded by unchanged file integrity',async()=>{
 const f=fixture();try{const start=await begin(f),body={base64:Buffer.from(PNG).toString('base64')};for(let i=0;i<100;i++)await f.call('/journey-media/uploads/'+start.item.id+'/chunks/0','PUT',body);assert.equal((await f.call('/journey-media/uploads/'+start.item.id+'/complete','POST')).item.status,'ready');}finally{f.close();}
});

test('real bundled MP4 is accepted without claiming a fabricated transcode',async()=>{
 const f=fixture();try{const bytes=new Uint8Array(readFileSync(new URL('./fixtures/ui-private-video.mp4',import.meta.url))),m=await upload(f,bytes,'video/mp4');const meta=await f.call('/journey-media/'+m.id);assert.equal(m.kind,'video');assert.equal(meta.versions.length,1);assert.equal(meta.versions[0].kind,'original');assert.equal(meta.item.sha256,await hash(bytes));}finally{f.close();}
});

test('deleted media cannot be revived by cached upload replay or rebound to a Moment',async()=>{
 const f=fixture();try{const key=uid(),body={client_id:uid()},start=await begin(f,PNG,'image/png','traveler',body,200,key);await chunks(f,start,PNG);
  const m=(await f.call('/journey-media/uploads/'+start.item.id+'/complete','POST')).item;await f.call('/journey-media/'+m.id,'DELETE',{version:m.version});
  await begin(f,PNG,'image/png','traveler',body,404,key);const j=(await f.call('/journeys','POST',{})).item;await f.call('/journeys/'+j.id+'/moments','POST',{media_ids:[m.id]},'traveler',404);
  const fresh=await begin(f);assert.notEqual(fresh.item.id,m.id);assert.equal(fresh.item.status,'uploading');
 }finally{f.close();}
});

test('missing storage and oversized media fail before reservations, while a failed read stays resumable',async()=>{
 const absent=fixture({BUCKET:null});try{assert.equal((await absent.call('/journey-media/quota')).storage_configured,false);await begin(absent,PNG,'image/png','traveler',{},503);assert.equal(absent.db.raw.prepare('SELECT count(*) n FROM journey_media').get().n,0);}finally{absent.close();}
 const f=fixture({JOURNEY_IMAGE_MAX_BYTES:PNG.length-1});try{await begin(f,PNG,'image/png','traveler',{},422);assert.equal((await f.call('/journey-media/quota')).quota.reserved_bytes,0);
  const bytes=wav(),start=await begin(f,bytes,'audio/wav');await chunks(f,start,bytes);f.faults.get=true;await f.call('/journey-media/uploads/'+start.item.id+'/complete','POST',{},'traveler',503);
  assert.equal((await f.call('/journey-media/uploads/'+start.item.id)).item.status,'uploading');f.faults.get=false;assert.equal((await f.call('/journey-media/uploads/'+start.item.id+'/complete','POST')).item.status,'ready');
 }finally{f.close();}
});

test('0010 metadata matches migrated media tables and indexes, with a repeat migration leaving content intact',async()=>{
 const f=fixture();try{const previous=JSON.parse(readFileSync(new URL('../drizzle/meta/0009_snapshot.json',import.meta.url),'utf8')),snapshot=JSON.parse(readFileSync(new URL('../drizzle/meta/0010_snapshot.json',import.meta.url),'utf8')),journal=JSON.parse(readFileSync(new URL('../drizzle/meta/_journal.json',import.meta.url),'utf8'));
  assert.equal(snapshot.prevId,previous.id);assert.equal(journal.entries.find(x=>x.idx===10).tag,'0010_journey_media');const names=Object.keys(snapshot.tables).filter(name=>!previous.tables[name]);assert.equal(names.length,4);
  for(const name of [...names,'journey_media']){const table=snapshot.tables[name],actual=f.db.raw.prepare('PRAGMA table_info("'+name+'")').all();assert.deepEqual(actual.map(x=>x.name),Object.keys(table.columns));
   for(const column of actual){const expected=table.columns[column.name];assert.equal(column.type.toLowerCase(),expected.type.toLowerCase());assert.equal(!!column.notnull,expected.notNull);assert.equal(!!column.pk,expected.primaryKey);}
   const indexes=f.db.raw.prepare('PRAGMA index_list("'+name+'")').all();for(const expected of Object.values(table.indexes)){assert.ok(indexes.some(x=>x.name===expected.name&&!!x.unique===expected.isUnique));assert.deepEqual(f.db.raw.prepare('PRAGMA index_info("'+expected.name+'")').all().map(x=>x.name),expected.columns);if(expected.where)assert.ok(f.db.raw.prepare("SELECT sql FROM sqlite_master WHERE type='index' AND name=?").get(expected.name).sql.includes(expected.where));}
   const sql=f.db.raw.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name=?").get(name).sql;for(const check of Object.values(table.checkConstraints||{}))assert.ok(sql.includes(check.name));assert.equal(f.db.raw.prepare('PRAGMA foreign_key_list("'+name+'")').all().length,Object.values(table.foreignKeys).reduce((n,x)=>n+x.columnsFrom.length,0));
  }
  const media=await upload(f);f.db.migrate(new URL('../drizzle/',import.meta.url));assert.equal((await f.call('/journey-media/'+media.id)).item.sha256,media.sha256);assert.equal(f.db.raw.prepare('SELECT count(*) n FROM _youxin_migrations').get().n,readdirSync(new URL('../drizzle/',import.meta.url)).filter(name=>name.endsWith('.sql')).length);
 }finally{f.close();}
});

test('quota and management reads never wait for remote physical deletion',async()=>{
 const f=fixture();try{const m=await upload(f);await f.call('/journey-media/'+m.id,'DELETE',{version:m.version});let deletionCalls=0;const remove=f.env.BUCKET.delete;f.env.BUCKET.delete=async key=>{deletionCalls++;return remove(key);};
  assert.equal((await f.call('/journey-media/quota')).quota.used_bytes,0);await f.call('/journey-media');assert.equal(deletionCalls,0,'physical storage cleanup belongs to maintenance, not user reads');
  await runMaintenance(f.env);assert.ok(deletionCalls>0);assert.equal(f.objects.size,0);
 }finally{f.close();}
});

test('private Motion Photo uploads preserve the still, validated MP4 tail and owner-only access',async()=>{
 const f=fixture();try{
  const still=readFileSync(new URL('../public/images/v13/shaxi-old-town.jpg',import.meta.url));
  const movie=readFileSync(new URL('./fixtures/journey-media/video.mp4.bin',import.meta.url));
  const xmp=Buffer.from('http://ns.adobe.com/xap/1.0/\0<xmp GCamera:MicroVideoOffset="'+movie.length+'"/>');
  const marker=Buffer.from([255,225,0,0]);marker.writeUInt16BE(xmp.length+2,2);
  const source=Buffer.concat([still.subarray(0,2),marker,xmp,still.subarray(2),movie]);
  const saved=await upload(f,source,'image/jpeg');
  const info=(await f.call('/journey-media/'+saved.id)).item;
  assert.equal(info.metadata.motion_photo,true);assert.equal(info.metadata.motion_bytes,movie.length);
  const path='/journey-media/'+saved.id+'/content';
  const original=await f.raw(path);assert.equal(original.status,200);
  assert.deepEqual(Buffer.from(await original.arrayBuffer()),source);
  const segment=await f.raw(path,{headers:{Range:'bytes=-'+movie.length}});assert.equal(segment.status,206);
  assert.deepEqual(Buffer.from(await segment.arrayBuffer()),movie);
  assert.equal((await f.raw(path,{persona:'other'})).status,404);
 }finally{f.close()}
});
