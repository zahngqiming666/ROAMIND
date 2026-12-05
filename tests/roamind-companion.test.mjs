import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {SQLiteD1} from '../server/sqlite.js';
import {handleApi} from '../server/api.js';
import {Context} from '../server/core.js';
import {reflectionStream} from '../server/companion-stream.js';
test('independent accounts, indexed memories, consent, encryption and model streaming share one database',async()=>{
 const db=new SQLiteD1();try{
 db.migrate(new URL('../drizzle/',import.meta.url));db.migrate(new URL('../drizzle/',import.meta.url));
 const env={DB:db,AUTH_MODE:'standalone',LOCAL_ACCOUNT_ENABLED:'true',ROAMIND_MASTER_KEY:randomBytes(32).toString('base64')};
 const call=async(path,token,method='GET',body,status=200)=>{
  const h={'content-type':'application/json','idempotency-key':crypto.randomUUID()};if(token)h.authorization='Bearer '+token;
  const r=await handleApi(new Request('http://127.0.0.1/api/v1'+path,{method,headers:h,...(body?{body:JSON.stringify(body)}:{})}),env);
  const data=await r.json();assert.equal(r.status,status,JSON.stringify(data));return data;
 };
 const account={username:'独立档案',password:crypto.randomUUID()};
 const a=await call('/auth/register',null,'POST',account),b=await call('/auth/register',null,'POST',{...account,username:'第二本'});
 await call('/auth/register',null,'POST',account,409);await call('/auth/login',null,'POST',{...account,password:crypto.randomUUID()},401);
 const login=await call('/auth/login',null,'POST',account);assert.equal(login.customer.id,a.customer.id);assert.equal((await call('/me',a.token)).customer.id,a.customer.id);
 const j=(await call('/journeys',a.token,'POST',{title:'云南手账'})).item;
 const m=(await call('/journeys/'+j.id+'/moments',a.token,'POST',{text:'小巷的咖啡馆，下了一场雨。',place:{name:'云南'},companions:['妈妈'],time_precision:'day',local_date:'2024-02-18'})).item;
 const search=(q,token)=>call('/companion/search?q='+encodeURIComponent(q),token);
 assert.deepEqual((await search('2024年云南',a.token)).items.map(x=>x.id),[m.id]);
 assert.equal((await search('咖啡馆',b.token)).items.length,0);assert.equal((await search('火星基地',a.token)).items.length,0);
 assert.equal((await search('上次和她去云南',a.token)).ambiguous_person,true);
 await call('/companion/aliases',a.token,'PUT',{alias:'阿姨',canonical:'妈妈'});assert.equal((await search('阿姨',a.token)).items[0].id,m.id);
 const chat=(await call('/ai/conversations',a.token,'POST',{model_consent:false})).item;
 const ask=()=>call('/ai/dialogue',a.token,'POST',{conversation_id:chat.id,message:'帮我找云南的手账'});
 assert.deepEqual((await ask()).sources,[]);
 const key='test-only-'+crypto.randomUUID();await call('/companion/settings',a.token,'PUT',{memory_consent:true,provider:'deepseek',model:'deepseek-flash',api_key:key});
 const stored=db.raw.prepare('SELECT secret FROM companion_settings WHERE customer_id=?').get(a.customer.id).secret;assert.ok(stored&&!stored.includes(key));
 assert.deepEqual((await ask()).sources,[{type:'moment',id:m.id}]);assert.equal((await call('/companion/settings',b.token)).has_key,false);
 await call('/ai/conversations/'+chat.id+'/consent',a.token,'PATCH',{model_consent:true});
 const req=new Request('http://127.0.0.1/api/v1/companion/stream',{headers:{'idempotency-key':crypto.randomUUID()}}),c=new Context(req,env);c.user=await c.get('customers',a.customer.id);
 let sent;const stream=await reflectionStream(c,{conversation_id:chat.id,message:'聊聊散步'},async(url,o)=>{sent=JSON.parse(o.body);assert.equal(o.headers.Authorization,'Bearer '+key);return new Response('data: {"choices":[{"delta":{"content":"慢慢走。"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');});
 assert.match(await stream.text(),/"done":true/);assert.equal(sent.stream,true);assert.ok(!JSON.stringify(sent).includes('咖啡馆'));
 const replay=await reflectionStream(c,{conversation_id:chat.id,message:'聊聊散步'},()=>{throw Error('provider called twice');});assert.match(await replay.text(),/replayed/);
 assert.ok((await call('/ai/conversations/'+chat.id,a.token)).messages.some(x=>x.content==='慢慢走。'));
 await call('/moments/'+m.id,a.token,'DELETE',{version:m.version});assert.equal((await search('咖啡馆',a.token)).items.length,0);
 assert.ok(!(await call('/ai/conversations/'+chat.id,a.token)).messages.flatMap(x=>x.sources).some(ref=>ref.id===m.id));
 assert.equal(db.raw.prepare('SELECT count(*) n FROM _companion_fts').get().n,0);await call('/auth/logout',a.token,'POST',{});await call('/me',a.token,'GET',undefined,401);
 }finally{db.close();}
});
