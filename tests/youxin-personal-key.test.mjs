import {miniReplyRequire} from './miniprogram-reply-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../miniprogram/pages/companion/personal-model.js',import.meta.url),'utf8');

test('personal demo direct streams use official URLs, separate chunks, and keep a key out of storage and responses',async()=>{
 const customer={id:'a'},requests=[];let simulate='stream';const wx={
  setStorageSync(){throw Error('no credential may enter device cache');},
  request(options){
   requests.push(options);let receive;
   const task={onChunkReceived(cb){receive=cb;},abort(){options.fail({errMsg:'abort'});}};
   queueMicrotask(()=>{
    if(simulate==='denied'){options.fail({errMsg:'url not in domain list'});return;}
    if(simulate==='key-rejected'){options.success({statusCode:401});return;}
    if(simulate==='test'){options.success({statusCode:200,data:{choices:[{message:{content:'OK'}}]}});return;}
    const bytes=new TextEncoder().encode('data: {"choices":[{"delta":{"content":"出发"}}]}\n\ndata: [DONE]\n\n');
    for(let off=0;off<bytes.length;off+=2)receive({data:bytes.slice(off,off+2).buffer});
    options.success({statusCode:200,data:null});
   });
   return task;
  }};
 const module={exports:{}};runInNewContext(source,{module,wx,getApp:()=>({globalData:{customer}}),Uint8Array,require:miniReplyRequire});
 const m=module.exports;
 for(const name of ['deepseek','qwen']){
  const result=m.save(name,'test-key-private-123','',true);
  assert.ok(!JSON.stringify(result).includes('test-key'));
  simulate='stream';const reply=await m.call({message:'交通衔接',destinations:['沙溪'],append(){}}).result;
  assert.equal(reply.text,'出发');assert.equal(reply.used,true);const request=requests.at(-1);
  assert.equal(request.url,name==='qwen'?'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions':'https://api.deepseek.com/chat/completions');
  assert.match(request.header.Authorization,/^Bearer test-key/);assert.ok(!JSON.stringify(request.data).includes('test-key'));
  simulate='test';assert.match((await m.call({test:true}).result).text,/连接成功/);
 }
 simulate='denied';await assert.rejects(m.call({test:true}).result,/合法域名/);
 simulate='key-rejected';await assert.rejects(m.call({test:true}).result,/401/);
 customer.id='b';assert.equal(m.settings().hasKey,false);assert.throws(()=>m.call({test:true}),/配置/);
 m.save('deepseek','demo-only-key','',false);m.forget();assert.equal(m.settings().hasKey,false);
});
