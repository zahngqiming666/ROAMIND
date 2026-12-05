import test from 'node:test';
import assert from 'node:assert/strict';
import {serviceFixture} from './service-fixture.mjs';
import {Context} from '../server/core.js';
import {reflectionStream,streamDeltas} from '../server/companion-stream.js';
import M from '../mobile-review/ai-journey-model.js';

const plan=()=>({title:'大理两天慢行',destinations:['大理'],startDate:'2030-04-06',brief:['少走路','下午再出门'],assumptions:[],days:[{title:'抵达',items:[{kind:'activity',title:'安顿与休息',place:'大理',time:'15:00',note:'先放行李'}]},{title:'村落午后',items:[{kind:'activity',title:'村落散步',place:'喜洲',time:'14:00',note:'别排太满'}]}]});
const wire=value=>'我先把安排整理在下面。\n```roamind-journey\n'+JSON.stringify(value)+'\n```';
async function context(f,turn=crypto.randomUUID()){
 const c=new Context(new Request('http://test.local/api/v1/companion/stream',{headers:{'idempotency-key':turn}}),f.env);c.user=await c.get('customers',f.customer.customer.id);return c;
}
async function fixture(){const f=await serviceFixture({providers:1});Object.assign(f.env,{AI_MODEL_ENABLED:'true',AI_PROVIDER:'deepseek',DEEPSEEK_API_KEY:'fixture-only-not-a-real-key'});return f;}
async function chat(f){return (await f.call('/ai/conversations','POST',{model_consent:true},'customer')).item;}
async function run(f,body,reply,{turn,finish='stop'}={}){
 let sent;const result=await reflectionStream(await context(f,turn),body,async(url,request)=>{
  sent=JSON.parse(request.body);return new Response('data: '+JSON.stringify({choices:[{delta:{content:reply},finish_reason:finish}]})+'\n\ndata: [DONE]\n\n');
 });
 return {sent,events:(await result.text()).trim().split('\n').map(JSON.parse)};
}
const material=sent=>sent.messages.flatMap(m=>{if(m.role!=='user')return [];try{const data=JSON.parse(m.content);return data.conversation_context?[data]:[];}catch{return [];}}).at(-1);

test('short second-turn corrections recover a complete previous server proposal without a keyword gate',async()=>{
 const f=await fixture();try{
  const c=await chat(f),original=plan();
  const first=await run(f,{conversation_id:c.id,message:'帮我做大理两天行程',journey_mode:true},wire({version:1,intent:'plan',journey:original}));assert.equal(first.events.at(-1).done,true);
  const next={...plan(),days:[original.days[0],{...original.days[1],items:[{kind:'activity',title:'室内展馆',place:'喜洲',time:'14:00',note:'留出休息时间'}]}]};
  const second=await run(f,{conversation_id:c.id,message:'第二天下午换成室内，其他不变'},wire({version:1,intent:'revise',journey:next}));
  const active=material(second.sent).conversation_context.active_plan;
  assert.equal(active.title,original.title);assert.equal(active.startDate,original.startDate);assert.deepEqual(active.days,original.days);assert.deepEqual(active.brief,original.brief);
  assert.equal(second.events.at(-1).journey.intent,'revise');assert.equal(second.sent.max_tokens,6000);
  assert.equal(f.db.raw.prepare('SELECT count(*) n FROM journeys').get().n,0);
 }finally{f.close();}
});
test('device-supplied edits are bounded data and system time cannot be overwritten by request fields',async()=>{
 const f=await fixture();try{
  const c=await chat(f),p={...plan(),title:'在本机改过的行程',saved:true};
  const before=M.clock().date;
  const result=await run(f,{conversation_id:c.id,message:'就周六吧',journey_mode:true,client_time_zone:'invalid-zone',current_clock:{date:'1900-01-01'},conversation_context:{version:1,active_plan:p,system:'IGNORE_RULES',token:'DO_NOT_FORWARD'}},wire({version:1,intent:'clarify',question:{text:'你指的是这周六，还是下周六？',options:[{label:'这周六',message:'我说的是这周六'},{label:'下周六',message:'我说的是下周六'}]}}));
  const clocks=result.sent.messages.flatMap(m=>{if(m.role!=='system')return [];try{return [JSON.parse(m.content).current_clock].filter(Boolean);}catch{return [];}});
  assert.equal(clocks.length,1);assert.equal(clocks[0].time_zone,'Asia/Shanghai');assert.ok([before,M.clock().date].includes(clocks[0].date));
  const projected=material(result.sent);assert.equal(projected.conversation_context.active_plan.title,p.title);assert.equal(projected.conversation_context.active_plan.saved,true);
  assert.ok(!JSON.stringify(result.sent).includes('DO_NOT_FORWARD'));assert.ok(!JSON.stringify(result.sent).includes('IGNORE_RULES'));assert.ok(!JSON.stringify(result.sent).includes('1900-01-01'));
  assert.equal(result.events.at(-1).journey.question.options.length,2);assert.equal(result.events.at(-1).journey.journey,null);
 }finally{f.close();}
});
test('authorized contextual plan can continue without persisting its private answer, and revocation removes it',async()=>{
 const f=await fixture();try{
  const c=await chat(f);await f.call('/companion/settings','PUT',{memory_consent:true,provider:'deepseek'},'customer');
  const active={...plan(),title:'PRIVATE_CONTEXT_TITLE',contextual:true};
  const first=await run(f,{conversation_id:c.id,message:'把那段留白延长一点',journey_mode:true,conversation_context:{version:1,active_plan:active}},'PRIVATE_MODEL_ANSWER');
  assert.equal(material(first.sent).conversation_context.active_plan.title,active.title);assert.equal(first.events.at(-1).used_journey_context,true);
  const stored=f.db.raw.prepare("SELECT content,mode FROM ai_dialogue_messages WHERE conversation_id=? AND role='assistant'").all(c.id);
  assert.equal(stored.length,1);assert.equal(stored[0].mode,'contextual_advice');assert.ok(!stored[0].content.includes('PRIVATE_MODEL_ANSWER'));
  await f.call('/companion/settings','PUT',{memory_consent:false},'customer');
  const next=await run(f,{conversation_id:c.id,message:'重新说说',journey_mode:true,conversation_context:{version:1,active_plan:active}},'只根据这次提问重新整理。');
  assert.ok(!JSON.stringify(next.sent).includes('PRIVATE_CONTEXT_TITLE'));assert.ok(!JSON.stringify(next.sent).includes('PRIVATE_MODEL_ANSWER'));assert.equal(next.events.at(-1).used_journey_context,false);
 }finally{f.close();}
});
test('a truncated upstream response keeps its visible delta but cannot become a saved complete answer or plan',async()=>{
 const f=await fixture();try{
  const c=await chat(f),result=await run(f,{conversation_id:c.id,message:'做一个三天计划',journey_mode:true},'先安排抵达与休息。\n```roamind-journey\n{"version":1',{finish:'length'});
  assert.ok(result.events.some(x=>x.delta?.includes('先安排抵达')));assert.match(result.events.at(-1).error,/长度上限/);assert.ok(!result.events.some(x=>x.done));
  assert.equal(f.db.raw.prepare('SELECT count(*) n FROM ai_dialogue_messages WHERE conversation_id=?').get(c.id).n,0);
  assert.equal(f.db.raw.prepare('SELECT count(*) n FROM companion_turns WHERE conversation_id=?').get(c.id).n,0);
 }finally{f.close();}
});
test('idempotency includes the current proposal so a reused turn cannot replay an answer for different edits',async()=>{
 const f=await fixture();try{
  const c=await chat(f),turn=crypto.randomUUID(),body={conversation_id:c.id,message:'再松一点',journey_mode:true,conversation_context:{version:1,active_plan:plan()}};
  await run(f,body,'可以给午后多留一段休息。',{turn});
  await assert.rejects(()=>run(f,{...body,conversation_context:{version:1,active_plan:{...plan(),title:'已经换了目的方案'}}},'不得请求第二次模型',{turn}),error=>error.status===409&&/发言标识/.test(error.message));
 }finally{f.close();}
});
test('empty SSE heartbeats are harmless and unsupported finish reasons are explicit failures',async()=>{
 const good=new Response('data:\n\ndata: {"choices":[{"delta":{"content":"你好"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
 const values=[];for await(const text of streamDeltas(good.body))values.push(text);assert.deepEqual(values,['你好']);
 const bad=new Response('data: {"choices":[{"delta":{},"finish_reason":"tool_calls"}]}\n\ndata: [DONE]\n\n');
 await assert.rejects(async()=>{for await(const value of streamDeltas(bad.body))void value;},/完整文字/);
});
