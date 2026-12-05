import test from 'node:test';
import assert from 'node:assert/strict';
import M from '../mobile-review/ai-journey-model.js';

const plan=()=>({title:'带妈妈慢慢走的大理三日',destinations:['大理'],startDate:'2030-04-06',brief:['两位同行','少走路','第二天不早起'],assumptions:['天气允许时才走湖边'],days:[
 {title:'抵达与休息',items:[{kind:'activity',title:'住处附近散步',place:'大理',time:'16:00',note:'先休息，体力允许再出门'}]},
 {title:'喜洲午后',items:[{kind:'activity',title:'村落散步',place:'喜洲',time:'14:00',note:'保留中间休息时间'}]},
 {title:'留白与返程',items:[{kind:'activity',title:'整理行李',place:'住处',time:'10:00',note:'返程交通尚待核实'}]}
]});
const response=p=>'先把抵达那天留松一点。\n```roamind-journey\n'+JSON.stringify({version:1,intent:'plan',journey:p})+'\n```';
const tour=(id,destination,places=[destination])=>({kind:'tour',id,title:destination+'慢行',destination,places,available:true});

test('a brief follow-up retains the full last proposal, constraints and confirmed departure without raw JSON in history',()=>{
 const original=plan(),raw=response(original);
 const result=M.dialogue([{role:'user',text:'带妈妈去大理三天，4月6日出发，少走路。'},{role:'assistant',text:raw},{role:'user',text:'第二天下午换成室内，其他不变。'}]);
 assert.equal(result.context.active_plan.startDate,'2030-04-06');
 assert.deepEqual(result.context.active_plan.days,original.days);
 assert.deepEqual(result.context.active_plan.brief,original.brief);
 assert.equal(result.history.at(-1).text,'第二天下午换成室内，其他不变。');
 assert.equal(result.history[1].text,'先把抵达那天留松一点。');
 assert.ok(!JSON.stringify(result.history).includes('roamind-journey'));
});
test('current persisted plan overrides an old chat proposal and withdrawn context is removed',()=>{
 const old=plan(),current={...plan(),title:'已在行程里修改的名称',saved:true};
 const messages=[{role:'assistant',text:'根据私人记录整理',contextual:true,proposal:M.parse(response(old),[])},{role:'assistant',text:'中途断开的计划',partial:true,proposal:{journey:{...old,title:'不可采用'}}}];
 assert.equal(M.dialogue(messages).context.active_plan,undefined);
 assert.equal(M.dialogue(messages).history.length,0);
 assert.equal(M.dialogue(messages,{allowContextual:true}).context.active_plan.title,old.title);
 const revised=M.dialogue(messages,{activePlan:current}).context.active_plan;
 assert.equal(revised.title,current.title);assert.equal(revised.saved,true);
 const revoked=M.sanitizeDialogue({version:1,active_plan:{...current,contextual:true},active_cards:[{kind:'service',id:'private-service'}],contextual:true},{allowContextual:false});
 assert.deepEqual(revoked,{version:1});
});
test('history has explicit bounds and excludes demonstrations, failed attempts and incomplete replies',()=>{
 const messages=Array.from({length:40},(_,i)=>({role:i%2?'assistant':'user',text:i+' '+('长'.repeat(1800)),status:'complete'}));
 messages.push({role:'assistant',text:'DEMO_ONLY',demo:true},{role:'assistant',text:'PARTIAL_ONLY',partial:true},{role:'assistant',text:'FAILED_ONLY',status:'failed'},{role:'assistant',text:'STOPPED_ONLY',status:'stopped'});
 const {history}=M.dialogue(messages);assert.ok(history.length<=12);assert.ok(history.every(x=>x.text.length<=1600));assert.ok(history.reduce((n,x)=>n+x.text.length,0)<=12000);
 assert.ok(!JSON.stringify(history).includes('_ONLY'));assert.match(history.at(-1).text,/^39 /);
});
test('an oversized or incomplete current plan is never silently shortened into an editable replacement',()=>{
 for(const mutate of [
  p=>p.days[0].items[0].note='长'.repeat(501),
  p=>p.days[0].items[0].time='26:00',
  p=>p.days[0].items=Array.from({length:11},()=>({kind:'activity',title:'一项安排'})),
  p=>p.title='题'.repeat(61),
  p=>p.startDate='2030-02-30',
  p=>p.destinations=Array.from({length:9},(_,i)=>'地点'+i),
  p=>p.days[1].items.push({kind:'unknown',title:'不得静默删除'})
 ]){const p=plan();mutate(p);const result=M.sanitizeDialogue({version:1,active_plan:p});assert.equal(result.active_plan,undefined);assert.equal(result.active_plan_incomplete,true);}
 const p=plan();p.days[0].items[0].note='字'.repeat(500);assert.equal(M.sanitizeDialogue({version:1,active_plan:p}).active_plan.days[0].items[0].note.length,500);
 const repeated=plan();repeated.days[0].items=Array.from({length:10},()=>({kind:'service',id:'same-stay',title:'同一住宿'}));repeated.days[1].items=[...repeated.days[0].items];
 assert.ok(M.sanitizeDialogue({version:1,active_plan:repeated}).active_plan);
});
test('question and recommendation modes cannot manufacture an unwanted complete journey',()=>{
 const catalog=[{kind:'service',id:'guide',title:'在地向导',destination:'大理',available:true}];
 for(const intent of ['talk','clarify','recommend']){
  const checked=M.validate({version:1,intent,journey:plan(),cards:[{kind:'service',id:'guide'}],question:{text:'想先确定哪一项？',options:[{label:'只看向导',message:'这次只想看向导，不安排完整行程'},{label:'只看向导',message:'不应出现重复标签'}]},followups:[{label:'节奏再松一点',message:'把每天安排减少一项'}]},catalog);
  assert.equal(checked.journey,null);assert.equal(checked.question.options.length,1);assert.equal(checked.followups.length,1);assert.equal(checked.cards.length,intent==='talk'?0:1);
 }
});
test('confirmed dates and plan assumptions survive validation; malformed dates are explicitly flagged',()=>{
 const good=M.parse(response(plan()),[]);assert.equal(good.intent,'plan');assert.equal(good.journey.startDate,'2030-04-06');assert.equal(good.journey.assumptions.length,1);
 const bad=M.parse(response({...plan(),startDate:'2030-02-30'}),[]);assert.equal(bad.journey.startDate,'');assert.match(bad.warnings.join(' '),/日期/);
 const huge=plan();huge.days[0].items=Array.from({length:11},()=>({kind:'activity',title:'超额安排'}));const invalid=M.parse(response(huge),[]);assert.equal(invalid.journey,null);assert.equal(invalid.invalid,true);
});
test('clock uses a valid zone and real calendar dates across day and week boundaries',()=>{
 const now=Date.parse('2026-12-05T23:30:00Z');
 assert.deepEqual(M.clock({now,timeZone:'Asia/Shanghai'}),{date:'2026-12-06',time:'07:30',weekday:7,time_zone:'Asia/Shanghai'});
 assert.equal(M.clock({now,timeZone:'America/Los_Angeles'}).date,'2026-12-05');
 assert.equal(M.clock({now,timeZone:'invalid-zone'}).time_zone,'Asia/Shanghai');
 assert.equal(M.validDate('2028-02-29'),true);assert.equal(M.validDate('2026-02-29'),false);
});
test('recorded subjects and explicit dislikes are not mislabeled as personal interests',()=>{
 const value=M.profile({allowed:true,today:'2026-12-06',preferences:['美食'],books:[{id:'mine',summary:'不喜欢摄影，喜欢安静。'}],moments:[{id:'m',bookId:'mine',date:'2026-11-01',place:'喜洲',body:'看到了徒步队和摄影展。PRIVATE_SENTENCE'}]});
 assert.ok(!value.interests.includes('摄影'));assert.ok(!value.interests.includes('徒步'));
 assert.ok(value.interests.includes('安静'));assert.ok(value.interests.includes('美食'));
 assert.ok(value.recorded_topics.includes('摄影'));assert.ok(value.avoidances.includes('摄影'));assert.ok(!JSON.stringify(value).includes('PRIVATE_SENTENCE'));
});
test('visiting a city does not hide its useful services; negated revisits never reopen old routes',()=>{
 const catalog=[tour('erhai','洱海'),tour('shaxi','沙溪'),{kind:'service',id:'car',title:'大理接送',destination:'大理',available:true}],profile={visited_places:['洱海','沙溪','大理'],visited_refs:['service:car'],interests:[]};
 for(const query of ['不想再去洱海，推荐新地方','不想重游沙溪','不想重游之前的路线'])assert.deepEqual(M.shortlist(catalog,query,profile).map(x=>x.id),['car']);
 assert.deepEqual(M.shortlist(catalog,'想再去沙溪，避开洱海',profile).map(x=>x.id),['shaxi','car']);
 assert.equal(M.overlap(tour('lijiang','丽江',['丽江古城']),{visited_places:['古城']}),false);
});
test('short follow-ups retain existing available product facts without treating them as automatic new recommendations',()=>{
 const items=Array.from({length:20},(_,i)=>({kind:'service',id:'item-'+i,title:'项目'+i,destination:i===19?'大理':'别处',available:true}));
 const active=plan();active.days[0].items.push({kind:'service',id:'item-19',title:'项目19',place:'大理'});
 const selected=M.shortlist(items,'第二天轻松一点',null,{version:1,active_plan:active});assert.equal(selected[0].id,'item-19');assert.ok(selected.length<=16);
 items[19].available=false;assert.ok(!M.shortlist(items,'第二天轻松一点',null,{version:1,active_plan:active}).some(x=>x.id==='item-19'));
});
test('budget facts remain a verified reference projection and never come from model-generated card fields',()=>{
 const catalog=[{kind:'service',id:'s',title:'核验后的服务',priceCents:12800,priceUnit:'人',checkedAt:'2026-12-06',available:true}];
 const request=M.prompt(catalog,null);assert.deepEqual(request.catalogue[0].reference_price,{cents:12800,unit:'人',checked_at:'2026-12-06'});
 const parsed=M.validate({version:1,intent:'recommend',cards:[{kind:'service',id:'s',title:'伪造名称',priceCents:1,reason:'符合本次需要'}]},catalog);assert.deepEqual(parsed.cards,[{kind:'service',id:'s',reason:'符合本次需要'}]);
});
