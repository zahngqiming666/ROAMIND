import test from 'node:test';
import assert from 'node:assert/strict';
import M from '../mobile-review/ai-journey-model.js';
import {Context,sha} from '../server/core.js';
import {prepareJourneyAdvice} from '../server/companion-journey.js';
import {reflectionStream} from '../server/companion-stream.js';
import {serviceFixture} from './service-fixture.mjs';

// These are protocol/storage regressions with an isolated SQLite database and
// synthetic provider streams. They never contact a real model or create a trip
// in a live account.
const plan=()=>({
 title:'大理两天慢行',destinations:['大理'],startDate:'2030-04-06',
 brief:['少走路'],assumptions:[],days:[
  {title:'抵达与休息',items:[{kind:'activity',title:'放下行李休息',place:'大理',time:'15:00',note:'先留出休息时间'}]},
  {title:'村落午后',items:[{kind:'activity',title:'村落散步',place:'喜洲',time:'14:00',note:'其他安排保持不变'}]}
 ]
});
const wire=value=>'先保留已确认的安排。\n```roamind-journey\n'+JSON.stringify(value)+'\n```';
const service=(id,category)=>({kind:'service',id,title:category+'体验 '+id,destination:'大理',category,tags:[category],available:true});
async function fixture(providers=0){
 const f=await serviceFixture({providers});
 Object.assign(f.env,{AI_MODEL_ENABLED:'true',AI_PROVIDER:'deepseek',DEEPSEEK_API_KEY:'fixture-only-not-a-real-key'});
 return f;
}
async function context(f,turn=crypto.randomUUID()){
 const c=new Context(new Request('http://test.local/api/v1/companion/stream',{headers:{'idempotency-key':turn}}),f.env);
 c.user=await c.get('customers',f.customer.customer.id);return c;
}
async function chat(f){return (await f.call('/ai/conversations','POST',{model_consent:true},'customer')).item;}
function sse(reply,finish='stop'){
 const events=[{choices:[{delta:{content:reply}}]}];
 if(finish!==null)events.push({choices:[{delta:{},finish_reason:finish}]});
 return new Response(events.map(event=>'data: '+JSON.stringify(event)+'\n\n').join('')+'data: [DONE]\n\n');
}
async function run(f,body,{turn=crypto.randomUUID(),reply='这段安排可以先留松一些。',finish='stop',onFetch}={}){
 const response=await reflectionStream(await context(f,turn),body,async(_url,request)=>{
  onFetch?.(JSON.parse(request.body));return sse(reply,finish);
 });
 return (await response.text()).trim().split('\n').map(JSON.parse);
}
const count=(f,table,conversation)=>f.db.raw.prepare('SELECT count(*) n FROM '+table+' WHERE conversation_id=?').get(conversation).n;

test('malformed or oversized revisions are rejected as a whole instead of silently trimming user content',()=>{
 const variants=[
  ['note tail',p=>{p.days[0].items[0].note='前'.repeat(500)+'最后的约束必须保留';}],
  ['plan title',p=>{p.title='名'.repeat(61);}],
  ['activity title',p=>{p.days[0].items[0].title='项'.repeat(121);}],
  ['activity place',p=>{p.days[0].items[0].place='地'.repeat(101);}],
  ['day title',p=>{p.days[1].title='天'.repeat(81);}],
  ['unknown kind',p=>{p.days[1].items[0].kind='unknown-activity';}],
  ['missing day items',p=>{delete p.days[1].items;}],
  ['wrong note type',p=>{p.days[1].items[0].note={text:'不能被清空的附注'};}],
  ['invalid time',p=>{p.days[1].items[0].time='25:70';}],
  ['too many items',p=>{p.days[1].items=Array.from({length:11},()=>structuredClone(p.days[0].items[0]));}],
  ['too many days',p=>{p.days=Array.from({length:15},()=>structuredClone(p.days[0]));}],
  ['too many destinations',p=>{p.destinations=Array.from({length:9},(_,i)=>'地点'+i);}],
  ['too many confirmed constraints',p=>{p.brief=Array.from({length:5},(_,i)=>'已确认约束'+i);}],
  ['oversized assumption',p=>{p.assumptions=['前'.repeat(121)];}],
  ['oversized complete structure',p=>{p.days=Array.from({length:4},(_,i)=>({title:'第'+i+'天',items:Array.from({length:10},(_,j)=>({kind:'activity',title:'活动'+j,place:'大理',time:'',note:'约'.repeat(500)}))}));}]
 ];
 for(const [label,mutate]of variants){
  const journey=plan();mutate(journey);const before=structuredClone(journey);
  const checked=M.validate({version:1,intent:'revise',journey},[]);
  assert.equal(checked.journey,null,label+' must not offer a partially rewritten plan');
  assert.equal(checked.invalid,true,label+' must be explicit');
  assert.ok(checked.warnings.length,label+' must explain why saving is unavailable');
  assert.deepEqual(journey,before,label+' must not mutate source data');
 }
 const raw=wire({version:1,intent:'revise',journey:{...plan(),days:[{title:'完整原文',items:[{kind:'activity',title:'休息',note:'前'.repeat(500)+'不能丢的结尾'}]}]}});
 const parsed=M.parse(raw,[]);assert.equal(parsed.text,'先保留已确认的安排。');assert.equal(parsed.journey,null);assert.equal(parsed.invalid,true);
});

test('exact supported bounds preserve all plan fields and an invalid date is disclosed rather than silently accepted',()=>{
 const journey=plan();
 journey.title='名'.repeat(60);journey.destinations=Array.from({length:8},(_,i)=>'地'.repeat(63)+String.fromCharCode(65+i));
 journey.brief=Array.from({length:4},(_,i)=>'约'.repeat(79)+i);journey.assumptions=Array.from({length:3},(_,i)=>'前'.repeat(119)+i);
 Object.assign(journey.days[0],{title:'天'.repeat(80)});
 Object.assign(journey.days[0].items[0],{title:'项'.repeat(120),place:'地'.repeat(100),note:'文'.repeat(500),time:'23:59'});
 const checked=M.validate({version:1,intent:'revise',journey},[]);
 assert.equal(checked.invalid,false);assert.equal(checked.omitted,0);assert.deepEqual(checked.warnings,[]);assert.deepEqual(checked.journey,journey);
 const badDate={...journey,startDate:'2030-02-30'},dated=M.validate({version:1,intent:'plan',journey:badDate},[]);
 assert.equal(dated.journey.startDate,'');assert.ok(dated.warnings.some(message=>message.includes('日期')));
 assert.deepEqual(dated.journey.days,journey.days);assert.equal(badDate.startDate,'2030-02-30');
});

test('current compound exclusions remove unwanted recommendations despite older positive preferences',()=>{
 const items=[...Array.from({length:12},(_,i)=>service('photo-'+i,'摄影')),...Array.from({length:12},(_,i)=>service('hike-'+i,'徒步')),service('walk','散步'),service('craft','手作')];
 const old={interests:['摄影','徒步'],avoidances:['散步'],visited_places:[],visited_refs:[]};
 for(const query of ['不要摄影和徒步，想轻松散步','不喜欢摄影，也不想徒步，想手作']){
  const selected=M.shortlist(items,query,old);
  assert.ok(selected.some(item=>['walk','craft'].includes(item.id)),query+' must expose an alternative');
  assert.ok(selected.every(item=>!['摄影','徒步'].includes(item.category)),query+' must override historical likes');
 }
});

test('an explicit new preference wins over a historical avoidance without losing the requested candidate',()=>{
 const items=[...Array.from({length:12},(_,i)=>service('walk-'+i,'散步')),service('photo-new','摄影')];
 const old={interests:['散步'],avoidances:['摄影'],visited_places:[],visited_refs:[]};
 for(const query of ['这次想体验摄影','不是不喜欢摄影，这次想试试摄影']){
  assert.equal(M.shortlist(items,query,old)[0]?.id,'photo-new',query);
 }
});

test('a current change of mind overrides an earlier negative clause in the same message',()=>{
 const items=[...Array.from({length:12},(_,i)=>service('walk-'+i,'散步')),service('photo-new','摄影')];
 const selected=M.shortlist(items,'以前不喜欢摄影，这次想试试摄影',{interests:['散步'],avoidances:['摄影']});
 assert.equal(selected[0]?.id,'photo-new','the latest explicit request must not be filtered by the earlier preference');
});

test('sixteen retained plan references leave room for twelve ranked replacement candidates',()=>{
 const old=Array.from({length:16},(_,i)=>service('old-'+i,'摄影'));
 const fresh=[...Array.from({length:12},(_,i)=>service('new-'+i,'文化')),service('requested-handwork','手作')];
 const active={...plan(),days:[{title:'前半',items:old.slice(0,8)},{title:'后半',items:old.slice(8)}]};
 const selected=M.shortlist([...old,...fresh],'第一项换成室内手作，其他保留',null,{version:1,active_plan:active});
 const ids=new Set(selected.map(item=>item.id));
 for(const item of old)assert.ok(ids.has(item.id),'editing still needs the original fact '+item.id);
 assert.ok(ids.has('requested-handwork'),'new candidate must not be crowded out by retained facts');
 assert.equal(selected.length,28);assert.equal(ids.size,28);
});

test('server projection also retains all sixteen old references and verifies new candidate facts beyond them',async()=>{
 const f=await fixture(1);try{
  const c=await context(f),supplier=f.suppliers[0],old=[],fresh=[];
  for(let i=0;i<29;i++){
   const candidate=i===28,category=i<16?'摄影':candidate?'手作':'文化';
   const row=c.insert('service_skus',{supplier_id:supplier.id,title:candidate?'TEST新的室内手作':'TEST项目'+i,destination:'大理',category,description:'仅隔离回归，不是真实服务',duration_minutes:90,capacity:10,min_price_cents:candidate?34500:50000,status:'bookable',verified_at:new Date().toISOString(),verification_expires_at:f.until,details:JSON.stringify({service_type:'experience',tags:[category]})});
   const item={kind:'service',id:row.id,title:row.title,place:'大理',time:'',note:''};
   (i<16?old:fresh).push(item);
  }
  await c.commit();
  const active={...plan(),days:[{title:'前半',items:old.slice(0,8)},{title:'后半',items:old.slice(8)}]};
  const prepared=await prepareJourneyAdvice(await context(f),{journey_mode:true,conversation_context:{version:1,active_plan:active},journey_catalog:[...old,...fresh].map(item=>({...item,title:'CLIENT_FAKE_TITLE',priceCents:1,available:true}))},'第一项换成室内手作，其他保留');
  const projection=prepared.input.catalogue,ids=new Set(projection.map(item=>item.id)),requested=fresh.at(-1);
  assert.equal(prepared.dialogue.active_plan.days.flatMap(day=>day.items).length,16);
  for(const item of old)assert.ok(ids.has(item.id));
  assert.ok(ids.has(requested.id),'the server must not truncate replacements after sixteen old refs');
  assert.equal(projection.length,28);assert.equal(ids.size,28);
  const fact=projection.find(item=>item.id===requested.id);
  assert.equal(fact.title,'TEST新的室内手作');assert.equal(fact.reference_price.cents,34500);
  assert.ok(!JSON.stringify(projection).includes('CLIENT_FAKE_TITLE'));
  assert.equal(f.db.raw.prepare('SELECT count(*) n FROM journeys').get().n,0);
 }finally{f.close();}
});

test('DONE without a stop reason cannot persist even a syntactically complete plan, and the turn can be retried',async()=>{
 const f=await fixture();try{
  const conversation=await chat(f),turn=crypto.randomUUID(),body={conversation_id:conversation.id,message:'帮我做大理两天行程',journey_mode:true},reply=wire({version:1,intent:'plan',journey:plan()});
  const incomplete=await run(f,body,{turn,reply,finish:null});
  assert.ok(incomplete.some(event=>event.delta===reply));assert.ok(incomplete.at(-1).error);assert.ok(!incomplete.some(event=>event.done));
  assert.equal(count(f,'ai_dialogue_messages',conversation.id),0);assert.equal(count(f,'companion_turns',conversation.id),0);
  const retry=await run(f,body,{turn,reply});
  assert.equal(retry.at(-1).done,true);assert.ok(retry.at(-1).journey.journey);
  assert.equal(count(f,'ai_dialogue_messages',conversation.id),2);assert.equal(count(f,'companion_turns',conversation.id),1);
  assert.equal(f.db.raw.prepare('SELECT count(*) n FROM journeys').get().n,0,'a complete answer still does not auto-create a trip');
 }finally{f.close();}
});

test('a legacy completed hash replays only an unchanged legacy request and never accepts newly supplied context or timezone',async()=>{
 const f=await fixture();try{
  const conversation=await chat(f),turn=crypto.randomUUID(),body={conversation_id:conversation.id,message:'再松一点',journey_mode:true,journey_catalog:[],authorized_preferences:null};
  let calls=0;const onFetch=()=>{calls++;};await run(f,body,{turn,onFetch});
  const legacy={journey_mode:true,catalogue:[],preferences:null};
  f.db.raw.prepare('UPDATE companion_turns SET input_hash=? WHERE customer_id=? AND turn_key=?').run(await sha(JSON.stringify([conversation.id,body.message,legacy])),f.customer.customer.id,turn);
  const replay=await run(f,body,{turn,onFetch});assert.equal(replay.at(-1).replayed,true);
  for(const changed of [
   {...body,conversation_context:{version:1}},
   {...body,conversation_context:null},
   {...body,client_time_zone:'Asia/Shanghai'},
   {...body,client_time_zone:''},
   {...body,message:'改成另外一趟'},
   {...body,authorized_preferences:{interests:['摄影']}}
  ])await assert.rejects(()=>run(f,changed,{turn,onFetch}),error=>error.status===409&&error.code==='TURN_CHANGED');
  assert.equal(calls,1,'replay and conflict checks must never call the model again');
  assert.equal(count(f,'ai_dialogue_messages',conversation.id),2);assert.equal(count(f,'companion_turns',conversation.id),1);
 }finally{f.close();}
});

test('modern fingerprints replay identical context but reject changed plans, timezones and later catalogue candidates',async()=>{
 const f=await fixture();try{
  const conversation=await chat(f),turn=crypto.randomUUID(),body={conversation_id:conversation.id,message:'再松一点',journey_mode:true,conversation_context:{version:1,active_plan:plan()},client_time_zone:'Asia/Shanghai',journey_catalog:Array.from({length:17},(_,i)=>({kind:'service',id:'reference-'+i}))};
  let calls=0;const onFetch=()=>{calls++;};await run(f,body,{turn,onFetch});
  assert.equal((await run(f,structuredClone(body),{turn,onFetch})).at(-1).replayed,true);
  const changedPlan=structuredClone(body);changedPlan.conversation_context.active_plan.days[1].items[0].note='现在必须在室内';
  const changedCatalogue=structuredClone(body);changedCatalogue.journey_catalog[16].id='replacement-reference';
  for(const changed of [changedPlan,{...body,client_time_zone:'Pacific/Honolulu'},changedCatalogue]){
   await assert.rejects(()=>run(f,changed,{turn,onFetch}),error=>error.status===409&&error.code==='TURN_CHANGED');
  }
  assert.equal(calls,1);assert.equal(count(f,'ai_dialogue_messages',conversation.id),2);
 }finally{f.close();}
});
