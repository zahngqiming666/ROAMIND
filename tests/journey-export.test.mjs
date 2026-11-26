import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {SQLiteD1} from '../server/sqlite.js';
import {Context,authenticate} from '../server/core.js';
import {handleApi} from '../server/api.js';
import {installJourneyExportRoutes} from '../server/journey-export.js';

async function fixture(){
 const db=new SQLiteD1();db.migrate(new URL('../drizzle/',import.meta.url));const objects=new Map(),env={DB:db,AUTH_MODE:'standalone',LOCAL_DEV:'true',BUCKET:{get:async key=>objects.has(key)?{body:objects.get(key)}:null}},routes=[];
 installJourneyExportRoutes((method,path,contract,description,handler,options)=>routes.push({method,re:new RegExp('^'+path.replace(/:([a-z_]+)/g,'(?<$1>[^/]+)')+'$'),handler,options}));
 const person=async persona=>{const c=new Context(new Request('http://export.test',{headers:{'X-Local-Persona':persona}}),env);await authenticate(c);return c.user;};
 const owner=await person('traveler'),other=await person('other');
 const api=async(route,method='GET',body={},persona='traveler')=>{const response=await handleApi(new Request('http://export.test/api/v1'+route,{method,headers:{'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID(),'X-Local-Persona':persona},body:method==='GET'?undefined:JSON.stringify(body)}),env),result=await response.json();assert.equal(response.status,200,JSON.stringify(result));return result;};
 const call=async(route,method='GET',body={},persona='traveler',headers={})=>{const c=new Context(new Request('http://export.test/api/v1'+route,{headers:{'X-Local-Persona':persona,...headers}}),env);await authenticate(c);const path=route.split('?')[0],r=routes.find(r=>r.method===method&&r.re.test(path));assert.ok(r,method+' '+route);const result=await r.handler(c,body,r.re.exec(path).groups||{});await c.commit();return result;};
 const journey=(await api('/journeys','POST',{title:'我的真实档案'})).item,own=(await api(`/journeys/${journey.id}/moments`,'POST',{text:'海风，后来补记。',local_date:'2020-02-29',time_precision:'day',timezone:'Pacific/Auckland'})).item;
 const alien=(await api('/journeys','POST',{title:'OTHER_PRIVATE_CANARY'},'other')).item;await api(`/journeys/${alien.id}/moments`,'POST',{text:'OTHER_PRIVATE_CANARY'},'other');
 return {db,env,owner,other,objects,api,call,journey,own,close:()=>db.close()};
}

test('structured export is valid JSON, preserves original dates/revisions and never includes another author or storage capability',async()=>{
 const f=await fixture();try{
  await f.api('/moments/'+f.own.id,'PATCH',{version:f.own.version,text:'补了一句，海风很轻。'});const job=(await f.call('/journey-exports','POST',{format:'json',include_media:false})).item,response=await f.call('/journey-exports/'+job.id+'/download'),data=await response.json();
  assert.equal(response.headers.get('cache-control'),'no-store');assert.equal(data.schema_version,'youxin.archive.v1');assert.equal(data.moments.length,1);assert.equal(data.moments[0].original_text,'海风，后来补记。');assert.equal(data.moments[0].local_date,'2020-02-29');assert.equal(data.moments[0].time_precision,'day');assert.ok(data.revisions.length);assert.ok(!JSON.stringify(data).includes('OTHER_PRIVATE_CANARY'));assert.ok(!JSON.stringify(data).includes('storage_key'));assert.equal(data.scope.ownership,'author_only');
 }finally{f.close();}
});

test('export jobs are author-only, expiring, explicitly revocable and cannot survive account switch or deactivation',async()=>{
 const f=await fixture();try{const j=(await f.call('/journey-exports','POST',{format:'json',include_media:false})).item;
  for(const persona of ['other','admin'])await assert.rejects(f.call('/journey-exports/'+j.id+'/download','GET',{},persona),e=>e.status===404);
  await assert.rejects(f.call('/journey-exports/'+j.id+'/download','GET',{},'traveler',{'X-Journey-Owner':f.other.id}),e=>e.status===401);
  await f.call('/journey-exports/'+j.id,'DELETE',{version:j.version});await assert.rejects(f.call('/journey-exports/'+j.id+'/download'),e=>e.status===410);
  const second=(await f.call('/journey-exports','POST',{format:'json',include_media:false})).item;f.db.raw.prepare('UPDATE journey_exports SET expires_at=? WHERE id=?').run('2000-01-01T00:00:00Z',second.id);await assert.rejects(f.call('/journey-exports/'+second.id+'/download'),e=>e.status===410);
 }finally{f.close();}
});

test('a shared container scope exports only own surviving records, even after leaving or deleting the container',async()=>{
 const f=await fixture();try{f.db.raw.prepare('UPDATE moments SET journey_id=? WHERE id=?').run(f.db.raw.prepare('SELECT id FROM journeys WHERE customer_id=?').get(f.other.id).id,f.own.id);const id=f.db.raw.prepare('SELECT journey_id FROM moments WHERE id=?').get(f.own.id).journey_id;f.db.raw.prepare('UPDATE journeys SET deleted_at=? WHERE id=?').run(new Date().toISOString(),id);const job=(await f.call('/journey-exports','POST',{journey_id:id,format:'json',include_media:false})).item,data=await (await f.call('/journey-exports/'+job.id+'/download')).json();assert.equal(data.journeys.length,0);assert.equal(data.moments.length,1);assert.ok(!JSON.stringify(data).includes('OTHER_PRIVATE_CANARY'));}
 finally{f.close();}
});

test('export reads beyond a page, and account deactivation during a stream prevents subsequent private bytes',async()=>{
 const f=await fixture();try{const at='2020-01-01T00:00:00.000Z',insert=f.db.raw.prepare('INSERT INTO moments(id,created_at,updated_at,journey_id,author_id,original_text,text) VALUES(?,?,?,?,?,?,?)');for(let n=0;n<145;n++)insert.run('bulk_'+String(n).padStart(4,'0'),at,at,f.journey.id,f.owner.id,'原文'+n,'原文'+n);
  const job=(await f.call('/journey-exports','POST',{format:'json',include_media:false})).item,data=await (await f.call('/journey-exports/'+job.id+'/download')).json();assert.equal(data.moments.length,146);assert.equal(new Set(data.moments.map(m=>m.id)).size,146);
  const response=await f.call('/journey-exports/'+job.id+'/download'),reader=response.body.getReader();await reader.read();f.db.raw.prepare("UPDATE customers SET status='inactive' WHERE id=?").run(f.owner.id);await assert.rejects(async()=>{while(!(await reader.read()).done){}},e=>e.status===403);
 }finally{f.close();}
});

test('an actual media ZIP contains matching bytes and fails, rather than succeeding with empty files, on storage errors or late withdrawal',async()=>{
 const f=await fixture();try{const bytes=new TextEncoder().encode('test-media-original-bytes'),hash=createHash('sha256').update(bytes).digest('hex'),at=new Date().toISOString(),id='media_export_test';f.objects.set('private/secret-key',bytes);f.db.raw.prepare("INSERT INTO journey_media(id,created_at,updated_at,customer_id,journey_id,moment_id,name,mime,size,sha256,storage_key,status) VALUES(?,?,?,?,?,?,?,?,?,?,?,'ready')").run(id,at,at,f.owner.id,f.journey.id,f.own.id,'私人原名.wav','audio/wav',bytes.length,hash,'private/secret-key');f.db.raw.prepare('UPDATE moments SET media_ids=? WHERE id=?').run(JSON.stringify([id]),f.own.id);
  const job=(await f.call('/journey-exports','POST',{format:'zip',include_media:true})).item,response=await f.call('/journey-exports/'+job.id+'/download'),zip=Buffer.from(await response.arrayBuffer());assert.equal(zip.readUInt32LE(0),0x04034b50);assert.ok(zip.includes(bytes));assert.ok(zip.includes(Buffer.from('media/media_export_test.wav')));assert.ok(!zip.includes(Buffer.from('private/secret-key')));
  f.env.BUCKET.get=async()=>{await f.call('/journey-exports/'+job.id,'DELETE',{version:job.version});return {body:bytes};};const late=await f.call('/journey-exports/'+job.id+'/download');await assert.rejects(late.arrayBuffer(),e=>e.status===410);
  const missing=(await f.call('/journey-exports','POST',{format:'zip',include_media:true})).item;f.env.BUCKET.get=async()=>null;await assert.rejects((await f.call('/journey-exports/'+missing.id+'/download')).arrayBuffer(),e=>e.status===503);
 }finally{f.close();}
});

test('adding new media to an existing exported Moment requires a fresh task before any HTTP body is emitted',async()=>{
 const f=await fixture();try{const job=(await f.call('/journey-exports','POST',{format:'zip',include_media:true})).item,at=new Date(Date.parse(job.created_at)+1).toISOString(),bytes=new TextEncoder().encode('new-upload-after-job'),hash=createHash('sha256').update(bytes).digest('hex');f.objects.set('private/new-upload',bytes);f.db.raw.prepare("INSERT INTO journey_media(id,created_at,updated_at,customer_id,journey_id,moment_id,name,mime,size,sha256,storage_key,status) VALUES(?,?,?,?,?,?,?,?,?,?,?,'ready')").run('after_job_media',at,at,f.owner.id,f.journey.id,f.own.id,'后来上传.wav','audio/wav',bytes.length,hash,'private/new-upload');await f.api('/moments/'+f.own.id,'PATCH',{version:f.own.version,media_ids:['after_job_media']});
  await assert.rejects(f.call('/journey-exports/'+job.id+'/download'),e=>e.status===409&&e.code==='EXPORT_SOURCE_CHANGED');const response=await handleApi(new Request('http://export.test/api/v1/journey-exports/'+job.id+'/download',{headers:{'X-Local-Persona':'traveler'}}),f.env);assert.equal(response.status,409);assert.equal((await response.json()).error.code,'EXPORT_SOURCE_CHANGED');
  const fresh=(await f.call('/journey-exports','POST',{format:'zip',include_media:true})).item,zip=Buffer.from(await (await f.call('/journey-exports/'+fresh.id+'/download')).arrayBuffer());assert.ok(zip.includes(bytes));assert.ok(zip.includes(Buffer.from('media/after_job_media.wav')));
 }finally{f.close();}
});

test('a new attachment added after export preflight aborts the stream rather than completing an archive with missing media',async()=>{
 const f=await fixture();try{const job=(await f.call('/journey-exports','POST',{format:'json',include_media:false})).item,response=await f.call('/journey-exports/'+job.id+'/download'),reader=response.body.getReader();await reader.read();const at=new Date(Date.parse(job.created_at)+1).toISOString();f.db.raw.prepare("INSERT INTO journey_media(id,created_at,updated_at,customer_id,mime,status) VALUES(?,?,?,?,?,'ready')").run('during_export_media',at,at,f.owner.id,'image/png');await f.api('/moments/'+f.own.id,'PATCH',{version:f.own.version,media_ids:['during_export_media']});await assert.rejects(async()=>{while(!(await reader.read()).done){}},e=>e.status===409&&e.code==='EXPORT_SOURCE_CHANGED');
 }finally{f.close();}
});
