import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {handleApi} from '../server/api.js';
import {SQLiteD1} from '../server/sqlite.js';

function fixture(){
 const db=new SQLiteD1();db.migrate(new URL('../drizzle/',import.meta.url));
 const objects=new Map();
 const env={
  DB:db,AUTH_MODE:'standalone',LOCAL_DEV:'false',LOCAL_ACCOUNT_ENABLED:'true',
  BUCKET:{
   put:async(key,bytes)=>objects.set(key,new Uint8Array(bytes)),
   get:async key=>objects.has(key)?{body:objects.get(key)}:null,
   delete:async key=>objects.delete(key)
  }
 };
 async function call(u,method,path,data,code=200){
  const res=await handleApi(new Request('http://127.0.0.1/api/v1'+path,{
   method,headers:{'Content-Type':'application/json','Idempotency-Key':randomUUID(),...(u?{Authorization:'Bearer '+u.token}:{})},
   body:method==='GET'?undefined:JSON.stringify(data||{})
  }),env);
  const body=await res.json();
  assert.equal(res.status,code,method+' '+path+' '+(body.error?.message||''));return body;
 }
 const account=name=>call(null,'POST','/auth/register',{username:name,password:randomUUID()});
 async function attach(user){
  const original=readFileSync(new URL('../miniprogram/assets/ui-icons/route.png',import.meta.url));
  assert.equal(original.subarray(1,4).toString(),'PNG');
  const sha256=createHash('sha256').update(original).digest('hex');
  const upload=await call(user,'POST','/journey-media/uploads',{client_id:randomUUID(),name:'route.png',mime:'image/png',size:original.length,sha256});
  for(let i=0;i<Math.ceil(original.length/upload.chunk_size);i++){
   const slice=original.subarray(i*upload.chunk_size,(i+1)*upload.chunk_size);
   await call(user,'PUT','/journey-media/uploads/'+upload.item.id+'/chunks/'+i,{base64:slice.toString('base64')});
  }
  const media=(await call(user,'POST','/journey-media/uploads/'+upload.item.id+'/complete',{})).item;
  const j=(await call(user,'POST','/journeys',{title:'媒体检索专项'})).item;
  const m=(await call(user,'POST','/journeys/'+j.id+'/moments',{text:'私密随记，保留原文',media_ids:[media.id]})).item;
  return {data:{moment_id:m.id,media_id:media.id},m,bytes:original};
 }
 return {db,env,call,account,attach};
}

test('真实 PNG 上传、本人可见、手工确认与改正可检索，解绑和删除源片刻清除说明',async()=>{
 const f=fixture();
 try{
  const owner=await f.account('媒体主人'),other=await f.account('其他旅客');
  const {data,m}=await f.attach(owner);
  const list=u=>f.call(u,'GET','/companion/media'),write=(u,description,code=200)=>f.call(u,'PUT','/companion/media/description',{...data,description},code);
  const query=(u,word)=>f.call(u,'GET','/companion/search?q='+encodeURIComponent(word));
  const rows=(await list(owner)).items;
  assert.equal(rows.length,1);assert.equal(rows[0].media_id,data.media_id);
  assert.equal(rows[0].description,null);assert.ok(!JSON.stringify(rows).includes('storage_key'));
  assert.deepEqual((await list(other)).items,[]);
  await write(other,'越权替换',404);
  await write(owner,'檐角风铃');assert.equal((await query(owner,'风铃')).items[0].id,m.id);
  assert.deepEqual((await query(other,'风铃')).items,[]);
  await write(owner,'岸边芦苇');assert.deepEqual((await query(owner,'风铃')).items,[]);
  assert.equal((await query(owner,'芦苇')).items[0].id,m.id);
  assert.equal((await list(owner)).items[0].description,'岸边芦苇');
  assert.equal(f.db.raw.prepare('SELECT provenance FROM companion_media_notes').get().provenance,'user_confirmed');
  await write(owner,'');assert.deepEqual((await query(owner,'芦苇')).items,[]);
  await write(owner,'岸边芦苇');
  const detached=(await f.call(owner,'PATCH','/moments/'+m.id,{version:m.version,media_ids:[]})).item;
  assert.deepEqual((await list(owner)).items,[]);assert.equal(f.db.raw.prepare('SELECT COUNT(*) n FROM companion_media_notes').get().n,0);
  await write(owner,'已解绑',404);
  const relinked=(await f.call(owner,'PATCH','/moments/'+m.id,{version:detached.version,media_ids:[data.media_id]})).item;
  await write(owner,'木雕窗格');await f.call(owner,'DELETE','/moments/'+m.id,{version:relinked.version});
  assert.equal(f.db.raw.prepare('SELECT COUNT(*) n FROM companion_media_notes').get().n,0);
  assert.deepEqual((await query(owner,'木雕')).items,[]);
 }finally{f.db.close()}
});

test('单项同意、供应商故障、隔离的 Qwen 协议替身、草稿不入库',async()=>{
 const f=fixture();let calls=0,request,sentUrl,disposition='ok';
 const before=globalThis.fetch;
 globalThis.fetch=async(url,options)=>{
  calls++;sentUrl=String(url);request=options;
  if(disposition==='reject')return new Response('test-provider-rejected',{status:503});
  return new Response('data: '+JSON.stringify({choices:[{delta:{content:'标注草稿'},...(disposition==='incomplete'?{}:{finish_reason:'stop'})}]})+'\n\ndata: [DONE]\n\n',{headers:{'Content-Type':'text/event-stream'}});
 };
 try{
  const owner=await f.account('图像主人'),other=await f.account('另一个账号');
  const {data,bytes}=await f.attach(owner), path='/companion/media/suggest';
  const suggest=(u,allow,status=200)=>f.call(u,'POST',path,{...data,confirm_original_to_qwen:allow},status);
  await suggest(owner,false,422);await suggest(other,true,404);await suggest(owner,true,503);assert.equal(calls,0);
  Object.assign(f.env,{AI_MODEL_ENABLED:'true',AI_PROVIDER:'qwen',QWEN_MODEL:'qwen-plus',DASHSCOPE_API_KEY:'TEST-ONLY-MEDIA-KEY',QWEN_MEDIA_MODEL:'test-omni'});
  await suggest(owner,false,422);assert.equal(calls,0);
  const draft=await suggest(owner,true);assert.equal(calls,1);assert.deepEqual(draft,{draft:'标注草稿',provenance:'unconfirmed_model_draft',stored:false});
  assert.ok(sentUrl.endsWith('/chat/completions'));assert.equal(request.headers.Authorization,'Bearer TEST-ONLY-MEDIA-KEY');
  const payload=JSON.parse(request.body);
  assert.equal(payload.stream,true);assert.equal(payload.model,'test-omni');assert.equal(payload.messages.length,2);
  assert.equal(payload.messages[1].content[0].image_url.url,'data:image/png;base64,'+bytes.toString('base64'));
  assert.ok(!request.body.includes('私密随记'));assert.ok(!request.body.includes(data.moment_id));assert.ok(!request.body.includes(data.media_id));
  assert.equal(f.db.raw.prepare('SELECT COUNT(*) n FROM companion_media_notes').get().n,0);
  disposition='reject';await suggest(owner,true,502);assert.equal(calls,2);
  assert.equal(f.db.raw.prepare('SELECT COUNT(*) n FROM companion_media_notes').get().n,0);
  disposition='incomplete';await suggest(owner,true,502);assert.equal(calls,3);
  assert.equal(f.db.raw.prepare('SELECT COUNT(*) n FROM companion_media_notes').get().n,0);
 }finally{globalThis.fetch=before;f.db.close()}
});

