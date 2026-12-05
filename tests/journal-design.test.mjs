import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {randomBytes} from 'node:crypto';
import {SQLiteD1} from '../server/sqlite.js';
import {handleApi} from '../server/api.js';

const source=readFileSync(new URL('../miniprogram/utils/journal-design.js',import.meta.url),'utf8');
function design(intl){const box={module:{exports:{}},Intl:intl};runInNewContext(source,box);return box.module.exports}

test('车票分站限字；中文、组合表情和国旗不截断',()=>{
 for(const intl of [Intl,{}]){
  const d=design(intl),station='北👩🏽‍🚀京🇨🇳南宁车站';
  assert.equal(d.chars(station).length,8);
  const ticket=d.widget('ticket',{from:station+'额',to:'昆明南'});
  assert.equal(ticket.fields.from,station);assert.equal(ticket.fields.to,'昆明南');
  for(const [type,spec] of Object.entries(d.widgets)){
   const [key,,max]=spec.fields[0];assert.equal(d.chars(d.widget(type,{[key]:'界'.repeat(36)}).fields[key]).length,max);
  }
 }
});

test('行程安排、待定项目、本人编辑的组件和媒体在重新排版后仍然可用',()=>{
 const d=design(Intl),plan={itinerary:{days:[{id:'first',title:'沙溪傍晚'}],entries:[{dayId:'first',title:'走过玉津桥',place:'沙溪'},{title:'去集市'}]}};
 const pages=d.planPages(plan);assert.equal(pages.length,2);assert.match(pages[0].text,/玉津桥/);assert.match(pages[1].text,/集市/);
 const manual={...d.widget('ticket',{from:'昆明南',to:'剑川'}),designed:false};
 const material={...pages[0],audio:'private-audio',clip:'private-clip',text:'私人的日记',stickers:[manual]};
 const brief=d.brief(['昆明','剑川'],[material]);
 assert.deepEqual(JSON.parse(JSON.stringify(brief)),{places:['昆明','剑川'],pages:['video']});
 const leaves=d.decorate([material,...pages],brief.places,d.local(brief));
 assert.equal(leaves[0].audio,material.audio);assert.equal(leaves[0].clip,material.clip);assert.equal(leaves[0].text,material.text);
 assert.equal(leaves[0].stickers[0],manual);assert.equal(manual.fields.from,'昆明南');
 assert.throws(()=>d.validate({theme:'rail',opening:'ticket',rhythm:['html']}));
 assert.equal(d.asksForJournal('帮我把这段行程做成手账'),true);assert.equal(d.asksForJournal('去剑川怎么换车'),false);
});

test('签入账号的手账排版接口遵守授权，两个供应商协议均可验证，空响应与非法排版不能作为成功',async t=>{
 const db=new SQLiteD1();
 try{
  db.migrate(new URL('../drizzle/',import.meta.url));
  const env={DB:db,AUTH_MODE:'standalone',LOCAL_ACCOUNT_ENABLED:'true',ROAMIND_MASTER_KEY:randomBytes(32).toString('base64')};
  let token='',responseDesign={theme:'town',opening:'ticket',rhythm:['post','verse']},captured;
  const request=async(path,method,body)=>{const res=await handleApi(new Request('http://localhost/api/v1'+path,{method,headers:{'content-type':'application/json',authorization:'Bearer '+token,'idempotency-key':crypto.randomUUID()},...(body?{body:JSON.stringify(body)}:{})}),env);return {status:res.status,json:await res.json()}};
  token=(await request('/auth/register','POST',{username:'手账工坊测试',password:crypto.randomUUID()})).json.token;
  t.mock.method(globalThis,'fetch',async(url,init)=>{captured={url,body:JSON.parse(init.body)};return Response.json({choices:[{finish_reason:'stop',message:responseDesign?{content:JSON.stringify(responseDesign)}:{}}]})});
  const layout={places:['喜洲','沙溪'],pages:['photo','text'],consent:true};
  assert.equal((await request('/companion/journal-layout','POST',{...layout,consent:false})).status,403);
  assert.equal((await request('/companion/journal-layout','POST',{...layout,pages:['private photo bytes']})).status,422);
  assert.equal(captured,undefined);
  for(const provider of ['deepseek','qwen']){
   const settings=await request('/companion/settings','PUT',{provider,api_key:'test-only-journal-key'});assert.equal(settings.status,200);
   const result=await request('/companion/journal-layout','POST',layout);assert.equal(result.status,200,JSON.stringify(result));assert.deepEqual(result.json.design,responseDesign);assert.equal(result.json.provider,provider);
   assert.match(captured.url,provider==='qwen'?/dashscope/:/deepseek/);
   assert.deepEqual(JSON.parse(captured.body.messages[1].content).input,{places:layout.places,pages:layout.pages});
  }
  assert.ok((await request('/companion/settings','PUT',{provider:'deepseek'})).status>=400);
  assert.equal((await request('/companion/settings','GET')).json.provider,'qwen');
  responseDesign={theme:'rail',opening:'fake',rhythm:['post']};assert.equal((await request('/companion/journal-layout','POST',layout)).status,502);
  Object.assign(env,{AI_MODEL_ENABLED:'true',AI_PROVIDER:'qwen',DASHSCOPE_API_KEY:'test-only-config'});
  assert.equal((await request('/config','GET')).json.integrations.ai_model,'configured_unverified');
  env.AI_MODEL_ENABLED='false';assert.equal((await request('/config','GET')).json.integrations.ai_model,'not_connected');
  responseDesign=null;assert.equal((await request('/companion/connection','POST',{})).status,502);
 }finally{db.close()}
});
