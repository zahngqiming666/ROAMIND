import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {serviceFixture} from './service-fixture.mjs';
import {handleApi} from '../server/api.js';
import {uid} from '../server/core.js';
import {journeyOwnerHeaders} from '../web/journey-bootstrap.js';

test('avatar upload persists privately, rejects foreign and PDF files, and preserves independent preferences',async()=>{
 const f=await serviceFixture({providers:0}),objects=new Map();f.env.BUCKET={async put(key,value){objects.set(key,value)},async get(key){return objects.has(key)?{body:objects.get(key)}:null},async delete(key){objects.delete(key)}};
 const read=async(id,persona='customer',owner)=>handleApi(new Request('http://test.local/api/v1/me/avatar?file_id='+id,{headers:{'oai-authenticated-user-id':persona,...(owner?{'X-Journey-Owner':owner}:{})}}),f.env);
 try{
  const png=readFileSync(new URL('../miniprogram/assets/avatar-frog.png',import.meta.url)),file=await f.call('/files','POST',{name:'avatar.png',mime:'image/png',base64:png.toString('base64')},'customer');
  const key=uid(),before=(await f.call('/me','GET',{},'customer')).customer;
  const saved=await f.call('/me/profile','PATCH',{avatar_file_id:file.id},'customer',200,key);assert.equal(saved.customer.preferences.avatar_file_id,file.id);assert.equal(saved.customer.name,before.name);
  assert.equal((await f.call('/me','GET',{},'customer')).customer.preferences.avatar_file_id,file.id);
  const response=await read(file.id);assert.equal(response.status,200);assert.match(response.headers.get('cache-control'),/no-store/);assert.equal(response.headers.get('content-type'),'image/png');assert.deepEqual(Buffer.from(await response.arrayBuffer()),png);
  assert.equal((await read(file.id,'outsider')).status,404);assert.equal((await read(file.id,'outsider',before.id)).status,401);
  await f.call('/me/profile','PATCH',{avatar_file_id:file.id},'outsider',404);
  const pdf=await f.call('/files','POST',{name:'note.pdf',mime:'application/pdf',base64:Buffer.from('%PDF-1.4\nnot-an-avatar').toString('base64')},'customer');await f.call('/me/profile','PATCH',{avatar_file_id:pdf.id},'customer',422);
  await f.call('/me/preferences','PATCH',{preferences:{interests:['山川'],destination:'云南',history_enabled:false}},'customer');assert.equal((await f.call('/me','GET',{},'customer')).customer.preferences.avatar_file_id,file.id);
  const reset=await f.call('/me/profile','PATCH',{avatar_file_id:null},'customer');assert.equal(reset.customer.preferences.avatar_file_id,undefined);assert.deepEqual(reset.customer.preferences.interests,['山川']);assert.equal((await read(file.id)).status,404);
  const replay=await f.call('/me/profile','PATCH',{avatar_file_id:file.id},'customer',200,key);assert.equal(replay.customer.preferences.avatar_file_id,undefined);
  await f.call('/files','POST',{name:'bad.png',mime:'image/png',base64:Buffer.from('<svg/>').toString('base64')},'customer',422);
  const tooLarge=Buffer.alloc(1024*1024+1);tooLarge.set([137,80,78,71]);await f.call('/files','POST',{name:'large.png',mime:'image/png',base64:tooLarge.toString('base64')},'customer',422);
  assert.deepEqual(journeyOwnerHeaders('/files',before.id),{'X-Journey-Owner':before.id});assert.deepEqual(journeyOwnerHeaders('/me/avatar?file_id=x',before.id),{'X-Journey-Owner':before.id});
  const stale=await handleApi(new Request('http://test.local/api/v1/files',{method:'POST',headers:{'Content-Type':'application/json','oai-authenticated-user-id':'outsider','X-Journey-Owner':before.id,'Idempotency-Key':uid()},body:JSON.stringify({name:'stale.png',mime:'image/png',base64:png.toString('base64')})}),f.env);assert.equal(stale.status,401);
 }finally{f.close()}
});
