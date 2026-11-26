import test from 'node:test';
import assert from 'node:assert/strict';
import {s3Storage} from '../server/s3-storage.mjs';
import {indexBatch,semanticIds} from '../server/private-embeddings.js';
import {SQLiteD1} from '../server/sqlite.js';
import {Context} from '../server/core.js';
import {handleApi} from '../server/api.js';

test('private object adapter signs fixed path requests and handles absent media',async()=>{
 const objects=new Map(),env={S3_ENDPOINT:'http://127.0.0.1:9000',S3_BUCKET:'roamind-test',S3_REGION:'us-east-1',S3_ACCESS_KEY_ID:'fixture',S3_SECRET_ACCESS_KEY:'fixture-only'};
 const bucket=s3Storage(env,async(url,request)=>{
 assert.ok(url.pathname.startsWith('/roamind-test/'));assert.equal(request.redirect,'error');assert.match(request.headers.authorization,/Signature=[a-f0-9]{64}$/);
 if(request.method==='PUT'){objects.set(url.pathname,request.body);return new Response();}
 if(request.method==='DELETE'){objects.delete(url.pathname);return new Response();}
 return objects.has(url.pathname)?new Response(objects.get(url.pathname)):new Response(null,{status:404});
 });await bucket.put('owner/回忆 图片',new Uint8Array([7]));assert.deepEqual((await bucket.get('owner/回忆 图片')).body,new Uint8Array([7]));await bucket.delete('owner/回忆 图片');assert.equal(await bucket.get('owner/回忆 图片'),null);await assert.rejects(bucket.get('../invalid'));
});
test('a local vector batch respects consent, edits, permissions and revocation',async()=>{
 const db=new SQLiteD1();try{db.migrate(new URL('../drizzle/',import.meta.url));
 const env={DB:db,AUTH_MODE:'standalone',LOCAL_DEV:'true',ROAMIND_EMBED_MODEL:'local-test-model'};
 const call=async(path,method='GET',b)=>{const res=await handleApi(new Request('http://test/api/v1'+path,{method,headers:{'x-local-persona':'traveler','idempotency-key':crypto.randomUUID(),'content-type':'application/json'},...(b?{body:JSON.stringify(b)}:{})}),env);assert.equal(res.status,200);return res.json();};
 const me=(await call('/me')).customer,j=(await call('/journeys','POST',{})).item,m=(await call('/journeys/'+j.id+'/moments','POST',{text:'潮起的时候听到远处的船笛'})).item;
 const context=()=>{const c=new Context(new Request('http://test'),env);c.user=me;return c;};
 const embed=async(url,o)=>{assert.equal(url,'http://127.0.0.1:11434/api/embed');return Response.json({embeddings:JSON.parse(o.body).input.map(()=>[1,0])});};
 await assert.rejects(indexBatch(context(),{},embed),/授权/);await call('/companion/settings','PUT',{memory_consent:true});
 const c=context();assert.equal((await indexBatch(c,{},embed)).indexed,1);await c.commit();assert.deepEqual(await semanticIds(context(),'轮船',null,null,null,embed),[m.id]);assert.deepEqual(await semanticIds(context(),'轮船',null,'2001',null,embed),[]);
 await call('/moments/'+m.id,'PATCH',{version:m.version,text:'新的原文'});assert.equal(db.raw.prepare('SELECT count(*) n FROM companion_vectors').get().n,0);
 const c2=context();await indexBatch(c2,{},embed);await c2.commit();await call('/companion/settings','PUT',{memory_consent:false});assert.deepEqual(await semanticIds(context(),'轮船',null,null,null,embed),[]);
 }finally{db.close();}
});

