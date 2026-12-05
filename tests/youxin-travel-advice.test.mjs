import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {SQLiteD1} from '../server/sqlite.js';
import {handleApi} from '../server/api.js';
import {Context} from '../server/core.js';
import {reflectionStream} from '../server/companion-stream.js';

test('personal keys, travel-only context and two provider protocols work through one authenticated gateway',async()=>{
 const db=new SQLiteD1();
 try{
  db.migrate(new URL('../drizzle/',import.meta.url));
  const env={DB:db,AUTH_MODE:'standalone',LOCAL_ACCOUNT_ENABLED:'true',ROAMIND_MASTER_KEY:randomBytes(32).toString('base64')};
  async function api(path,token,method='GET',body){
   const res=await handleApi(new Request('http://localhost/api/v1'+path,{method,headers:{'content-type':'application/json',authorization:token?'Bearer '+token:'','idempotency-key':crypto.randomUUID()},...(body?{body:JSON.stringify(body)}:{})}),env);
   const result=await res.json();assert.equal(res.status,200,JSON.stringify(result));return result;
  }
  const signup=name=>api('/auth/register','','POST',{username:name,password:crypto.randomUUID()});
  const user=await signup('行程推荐测试'),other=await signup('另一位旅客');
  const journey=(await api('/journeys',user.token,'POST',{title:'私人旅伴密语',destination:'剑川',end_date:'2025-01-18'})).item;
  await api('/journeys/'+journey.id+'/moments',user.token,'POST',{text:'家人的私人原文不会发给模型',local_date:'2025-01-18',time_precision:'day'});
  await api('/journeys',other.token,'POST',{title:'另一人的行程',destination:'外部私密地点'});
  const chat=(await api('/ai/conversations',user.token,'POST',{model_consent:true})).item;
  async function sample(provider,memory,message){
   const configured=await api('/companion/settings',user.token,'PUT',{provider,memory_consent:memory,api_key:'test-only-protocol-key'});
   assert.equal(configured.has_key,true);assert.ok(!JSON.stringify(configured).includes('test-only'));
   const c=new Context(new Request('http://localhost/api/v1/companion/stream',{headers:{'idempotency-key':crypto.randomUUID()}}),env);
   c.user=await c.get('customers',user.customer.id);
   let captured,url;
   const response=await reflectionStream(c,{message,conversation_id:chat.id},async(endpoint,request)=>{
    url=endpoint;captured=JSON.parse(request.body);
    assert.equal(request.headers.Authorization,'Bearer test-only-protocol-key');
    return new Response('data: {"choices":[{"delta":{"content":"给换乘留些余量。"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
   });
   const events=(await response.text()).trim().split('\n').map(JSON.parse);assert.equal(events.at(-1).done,true);assert.equal(events.at(-1).provider,provider);
   assert.equal(captured.model,provider==='deepseek'?'deepseek-flash':'qwen-plus');
   assert.ok(url.startsWith(provider==='deepseek'?'https://api.deepseek.com/':'https://dashscope.aliyuncs.com/'));
   const projected=captured.messages.find(m=>m.content.includes('authorized_journey_summaries'))?.content||'';
   assert.ok(!projected.includes('另一位'));assert.ok(!projected.includes('外部私密地点'));assert.ok(!projected.includes('私人'));assert.ok(!projected.includes(journey.id));
   return {projected,events};
  }
  assert.match((await sample('deepseek',true,'我想知道下一程怎么安排')).projected,/剑川/);
  assert.equal((await sample('qwen',true,'你好')).projected,'');
  assert.equal((await sample('qwen',false,'推荐下一程')).projected,'');
  await api('/companion/settings',user.token,'PUT',{memory_consent:true});
  await api('/journeys/'+journey.id,user.token,'DELETE',{version:journey.version});
  assert.equal((await sample('qwen',true,'推荐下一程')).projected,'');
  assert.equal((await api('/companion/settings',other.token)).has_key,false);
 }finally{db.close();}
});
