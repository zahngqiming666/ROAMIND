import test from 'node:test';
import assert from 'node:assert/strict';
import {serviceFixture} from './service-fixture.mjs';
import {Context} from '../server/core.js';
import {journeyCatalogue,journeyPreferences,prepareJourneyAdvice,finishJourneyAdvice} from '../server/companion-journey.js';
import {reflectionStream} from '../server/companion-stream.js';

async function context(f){const c=new Context(new Request('http://test.local/api/v1/companion/stream',{headers:{'idempotency-key':crypto.randomUUID()}}),f.env);c.user=await c.get('customers',f.customer.customer.id);return c;}
test('server rereads verified catalogue facts and rejects injected resource IDs, price and status',async()=>{
 const f=await serviceFixture({providers:1});try{
  const c=await context(f),id=f.suppliers[0].sku_id;
  const items=await journeyCatalogue(c,[{kind:'service',id,title:'伪造名称',priceCents:1,available:true},{kind:'service',id:'unknown-id',priceCents:0},{kind:'tour',id:'constructor'}]);
  assert.equal(items.length,1);assert.equal(items[0].id,id);assert.equal(items[0].priceCents,50000);assert.equal(items[0].title,'TEST妆造旅拍包车体验');
  f.db.raw.prepare("UPDATE service_skus SET status='hidden' WHERE id=?").run(id);assert.deepEqual(await journeyCatalogue(c,[{kind:'service',id}]),[]);
 }finally{f.close();}
});
test('authorization gates local/server preference summaries; real recorded place never expands to every planned destination',async()=>{
 const f=await serviceFixture({providers:1});try{
  const j=(await f.call('/journeys','POST',{title:'PRIVATE_TITLE',destination:'大理、丽江、香格里拉'},'customer')).item;
  await f.call('/journeys/'+j.id+'/moments','POST',{text:'PRIVATE_WORDS 手机13800138000，喜欢摄影和手作',place:{name:'喜洲'},local_date:'2025-01-02',time_precision:'day'},'customer');
  const other=(await f.call('/journeys','POST',{title:'OTHER_PRIVATE_TITLE',destination:'其他用户地点'},'outsider')).item;
  await f.call('/journeys/'+other.id+'/moments','POST',{text:'OTHER_PRIVATE_WORDS',place:{name:'他人的足迹'},local_date:'2025-01-02'},'outsider');
  let c=await context(f);assert.equal(await journeyPreferences(c,{visited_places:['未经授权的输入']}),null);
  await f.call('/companion/settings','PUT',{memory_consent:true,provider:'deepseek'},'customer');
  await f.call('/me/preferences','PATCH',{location_consent:false,preferences:{interests:['民俗'],destination:'云南',history_enabled:false}},'customer');c=await context(f);
  const p=await journeyPreferences(c,{location_hint:'未经定位授权的位置'});
  assert.deepEqual(p.visited_places,['喜洲']);assert.deepEqual(p.saved_places,['大理、丽江、香格里拉']);assert.equal(p.interests[0],'民俗');assert.ok(p.interests.includes('摄影'));assert.equal(p.location_hint,'');
  const serialized=JSON.stringify(p);for(const secret of ['PRIVATE_WORDS','PRIVATE_TITLE','13800138000','他人的足迹','其他用户地点',j.id])assert.ok(!serialized.includes(secret));
  await f.call('/me/preferences','PATCH',{location_consent:true},'customer');assert.equal((await journeyPreferences(await context(f),{location_hint:'昆明',latitude:25.04,longitude:102.71})).location_hint,'昆明');
  await f.call('/companion/settings','PUT',{memory_consent:false},'customer');assert.equal(await journeyPreferences(await context(f),{visited_places:['喜洲']}),null);
 }finally{f.close();}
});
test('structured stream returns only verified card facts and remains read-only until the user saves',async()=>{
 const f=await serviceFixture({providers:1});try{
  Object.assign(f.env,{AI_MODEL_ENABLED:'true',AI_PROVIDER:'deepseek',DEEPSEEK_API_KEY:'test-only-never-live'});
  const chat=(await f.call('/ai/conversations','POST',{model_consent:true},'customer')).item,id=f.suppliers[0].sku_id;
  const model={version:1,cards:[{kind:'service',id,priceCents:1},{kind:'service',id:'fake-id'}],journey:{title:'大理的下一程',destinations:['大理'],days:[{title:'到达与留白',items:[{kind:'activity',title:'安顿行李',place:'大理'},{kind:'service',id,title:'FAKE',priceCents:1}]}]}};
  const reply='可以先留一段空闲。\n```roamind-journey\n'+JSON.stringify(model)+'\n```';
  let sent;const before=f.db.raw.prepare('SELECT count(*) n FROM journeys').get().n;
  const result=await reflectionStream(await context(f),{conversation_id:chat.id,message:'帮我做两天大理行程 DIY',journey_mode:true,journey_catalog:[{kind:'service',id,title:'INJECTED'}],authorized_preferences:{visited_places:['NO_CONSENT']}},async(url,request)=>{
   sent=JSON.parse(request.body);return new Response('data: '+JSON.stringify({choices:[{delta:{content:reply},finish_reason:'stop'}]})+'\n\ndata: [DONE]\n\n');
  });
  const events=(await result.text()).trim().split('\n').map(JSON.parse),done=events.at(-1);
  assert.equal(done.done,true);assert.equal(done.journey.omitted,1);assert.equal(done.journey.cards.length,1);assert.equal(done.journey.catalogue[0].priceCents,50000);assert.equal(done.journey.journey.days[0].items[1].title,'TEST妆造旅拍包车体验');assert.equal(done.used_journey_context,false);
  assert.equal(sent.max_tokens,6000);assert.ok(JSON.stringify(sent.messages).includes(id));assert.ok(!JSON.stringify(sent.messages).includes('INJECTED'));assert.ok(!JSON.stringify(sent.messages).includes('NO_CONSENT'));
  assert.equal(f.db.raw.prepare('SELECT count(*) n FROM journeys').get().n,before);assert.equal(f.db.raw.prepare('SELECT count(*) n FROM service_demands').get().n,0);
 }finally{f.close();}
});
test('unfinished structured replies retain readable text but provide no fabricated complete journey',async()=>{
 const f=await serviceFixture({providers:1});try{
  const prepared=await prepareJourneyAdvice(await context(f),{journey_mode:true,journey_catalog:[{kind:'service',id:f.suppliers[0].sku_id}]},'需要一个手作体验');
  const finished=finishJourneyAdvice('先确定你的出发地。\n```roamind-journey\n{"version":1',prepared);
  assert.equal(finished.text,'先确定你的出发地。');assert.equal(finished.journey,null);assert.deepEqual(finished.cards,[]);assert.equal(finished.invalid,true);
 }finally{f.close();}
});
