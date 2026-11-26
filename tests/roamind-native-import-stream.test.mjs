import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createHash} from 'node:crypto';
import {SQLiteD1} from '../server/sqlite.js';
import {handleApi} from '../server/api.js';

const utils=new URL('../miniprogram/utils/',import.meta.url);
function loader(wx,app){
 const cache=new Map();
 function load(name){
  if(cache.has(name))return cache.get(name);
  const module={exports:{}};
  runInNewContext(readFileSync(new URL(name+'.js',utils),'utf8'),{module,wx,getApp:()=>app,require:n=>load(n.replace('./','')),Uint8Array,ArrayBuffer,console,Intl,Date});
  cache.set(name,module.exports);return module.exports;
 }
 return load;
}
test('consented guest transfer resumes after file failure, preserves private audio and original bytes, rejects a switched owner and never duplicates rows',async()=>{
 const db=new SQLiteD1();
 try{
  db.migrate(new URL('../drizzle/',import.meta.url));
  const objects=new Map();
  const env={DB:db,AUTH_MODE:'standalone',LOCAL_ACCOUNT_ENABLED:'true',BUCKET:{
    put:async(k,v)=>objects.set(k,new Uint8Array(v)),get:async k=>objects.has(k)?{body:objects.get(k)}:null,delete:async k=>objects.delete(k)
  }};
  const base='http://127.0.0.1:4317',app={globalData:{apiBase:base,token:'',customer:null}};
  const call=async(path,method='GET',body,auth,retry,key)=>{
   const headers={'content-type':'application/json','idempotency-key':key||crypto.randomUUID()};
   if(app.globalData.token)headers.authorization='Bearer '+app.globalData.token;
   const r=await handleApi(new Request(base+'/api/v1'+path,{method,headers,...(body?{body:JSON.stringify(body)}:{})}),env);
   const json=await r.json();if(!r.ok)throw Object.assign(Error(json.error.message),{status:r.status});return json;
  };
  const api={request:call,key:()=>crypto.randomUUID()},storage=new Map(),files=new Map();
  let writesFail=true;
  const fs={readFile:o=>{const data=files.get(o.filePath);if(data)o.success({data});else o.fail({});},
   writeFile:o=>{if(writesFail){o.fail({});return;}files.set(o.filePath,o.data);o.success({});},unlink:o=>{files.delete(o.filePath);o.success({});}};
  const wx={getStorageSync:k=>structuredClone(storage.get(k)),setStorageSync:(k,v)=>storage.set(k,structuredClone(v)),
   env:{USER_DATA_PATH:'/files'},getFileSystemManager:()=>fs,arrayBufferToBase64:b=>Buffer.from(b).toString('base64')};
  const a=await call('/auth/register','POST',{username:'迁入人',password:crypto.randomUUID()}),b=await call('/auth/register','POST',{username:'其他账号',password:crypto.randomUUID()});
  const load=loader(wx,app),g=load('connection').DEVICE_OWNER,transfer=load('guest-transfer');
  const guest=load('journey-offline')({api,getOwner:()=>g,media:()=>null});
  const jid=guest.enqueue('journey',{title:'工作日散步',timezone:'UTC'}),wave=Buffer.alloc(8044);
  wave.write('RIFF');wave.writeUInt32LE(8036,4);wave.write('WAVEfmt ',8);wave.writeUInt32LE(16,16);wave.writeUInt16LE(1,20);wave.writeUInt16LE(1,22);wave.writeUInt32LE(8000,24);wave.writeUInt32LE(8000,28);wave.writeUInt16LE(1,32);wave.writeUInt16LE(8,34);wave.write('data',36);wave.writeUInt32LE(8000,40);wave.fill(128,44);
  const data=Uint8Array.from(wave).buffer;
  const prefix=createHash('sha256').update(g).digest('hex').slice(0,16),path='/files/journey-'+prefix+'-test.wav';
  files.set(path,data);
  wx.setStorageSync('youxin:journey-media:v1:'+g,[{localId:'test',owner:g,path,name:'雨声.wav',mime:'audio/wav',size:data.byteLength,sha256:createHash('sha256').update(Buffer.from(data)).digest('hex')}]);
  guest.enqueue('moment',{text:'雨后的路',time_precision:'day',timezone:'UTC',local_date:'2025-10-21',visibility:'private',media_ids:[]},{journeyRef:jid,mediaLocalIds:['test']});guest.dispose();
  const login=auth=>Object.assign(app.globalData,{token:auth.token,customer:auth.customer});login(a);
  const args={owner:a.customer.id,token:a.token,base,api};
  await assert.rejects(transfer.transfer(args),/附件/);login(b);assert.equal(transfer.summary(b.customer.id,base).moments,0);await assert.rejects(transfer.transfer(args),/账号/);
  login(a);writesFail=false;
  const result=await transfer.transfer(args);
  const moments=(await call('/moments?limit=30')).items;
  assert.equal(result.pending,0,JSON.stringify(wx.getStorageSync('youxin:journey-offline:v1:'+a.customer.id)?.jobs));assert.equal(moments.length,1);assert.equal(moments[0].text,'雨后的路');
  assert.equal(moments[0].media_ids.length,1);assert.equal(moments[0].visibility,'private');assert.equal(moments[0].local_date,'2025-10-21');
  assert(files.has(path));assert.equal(transfer.summary(a.customer.id,base).moments,0);await transfer.transfer(args);assert.equal((await call('/moments?limit=30')).items.length,1);
 }finally{db.close();}
});

test('native NDJSON renders split UTF-8, handles full-buffer clients and aborts without accepting late chunks',async()=>{
 let handler,request;const wx={request:o=>{request=o;return {onChunkReceived:cb=>handler=cb,abort(){}};}};
 const stream=loader(wx,{globalData:{}})('companion-stream');
 const data=new TextEncoder().encode('{"delta":"溪"}\n{"delta":"水"}\n{"done":true}\n');
 const deltas=[],args={base:'https://gateway.invalid',owner:'one',token:'t',conversationId:'c',key:'k',message:'记录',onDelta:x=>deltas.push(x),valid:()=>true};
 let run=stream.start(args);
 for(const b of data)handler({data:Uint8Array.of(b).buffer});
 request.success({statusCode:200});assert.equal(await run.result,'溪水');assert.deepEqual(deltas,['溪','溪水']);
 run=stream.start(args);request.success({statusCode:200,data:data.buffer});assert.equal(await run.result,'溪水');
 run=stream.start(args);run.stop();handler({data:data.buffer});await assert.rejects(run.result,/停止/);
 run=stream.start(args);handler({data:new TextEncoder().encode('{"error":"授权失效"}\n').buffer});await assert.rejects(run.result,/授权失效/);
 run=stream.start(args);request.success({statusCode:200,data:'{"delta":"未完成"}\n'});await assert.rejects(run.result,/提前结束/);
});
test('native dialogue routes an explicitly opted-in turn to the stream and stop keeps user input available',async()=>{
 const app={globalData:{apiBase:'https://studio.invalid',token:'session',customer:{id:'test'}}},store=new Map(),tasks=[];
 const wx={getStorageSync:k=>store.get(k),setStorageSync:(k,v)=>store.set(k,structuredClone(v)),
  request:o=>{const t={options:o,onChunkReceived:cb=>t.chunk=cb,abort:()=>t.aborted=true};tasks.push(t);return t;}};
 const load=loader(wx,app),page=load('dialogue')({key:()=>crypto.randomUUID(),request:async()=>{throw Error('unexpected route');}});
 page.data=structuredClone(page.data);page.setData=p=>Object.assign(page.data,p);
 page.dialogueIdentity={owner:'test',token:'session'};page.setData({dialogueConsent:true,streamMode:true,chatInput:'想聊山里的雨',conversationId:'c'});
 const advance=async()=>{for(let i=0;i<6;i++)await Promise.resolve();};
 const run=page.sendChat();await advance();
 const first=tasks[0];assert.equal(first.options.url,'https://studio.invalid/api/v1/companion/stream');assert.equal(first.options.header.Authorization,'Bearer session');
 first.chunk({data:new TextEncoder().encode('{"delta":"等待"}\n').buffer});assert.equal(page.data.streamText,'等待');
 page.stopStream();await run;assert(first.aborted);assert.equal(page.data.streamText,'');assert.equal(page.data.chatInput,'想聊山里的雨');
 assert(!page.data.messages.some(x=>x.text==='等待'));
 const retry=page.sendChat();await advance();assert.equal(tasks[1].options.header['Idempotency-Key'],first.options.header['Idempotency-Key']);
 tasks[1].chunk({data:new TextEncoder().encode('{"delta":"可以慢慢说。"}\n{"done":true}\n').buffer});tasks[1].options.success({statusCode:200});await retry;
 assert.deepEqual(page.data.messages.map(m=>m.role),['user','assistant']);assert.equal(page.data.messages[1].text,'可以慢慢说。');assert.equal(page.data.busy,false);
});
