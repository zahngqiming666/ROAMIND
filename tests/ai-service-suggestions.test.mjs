import test from 'node:test';
import assert from 'node:assert/strict';
import S from '../mobile-review/ai-service-suggestions.js';

const live=(id,destination,category='guide',title='古镇建筑导览')=>({kind:'service',id,destination,places:[destination],category,title,available:true,checkedAt:'2031-05-01T00:00:00Z',tags:[]});
const guide=live('guide','沙溪'),photo=live('photo','沙溪','photo','街巷人像拍摄'),stay=live('stay','沙溪','stay','东门小院客房');
const plan={title:'周末两天',destinations:['喜洲','沙溪'],startDate:'2031-05-10',days:[{title:'第一天',items:[{kind:'activity',title:'稻田慢走',place:'喜洲'}]},{title:'第二天',items:[{kind:'activity',title:'古镇街巷与木窗',place:'沙溪'}]}]};
const begin=(tracker,values={})=>tracker.begin({owner:'owner',session:'chat',turnId:'t1',message:'周末想去沙溪',...values});
const pick=(tracker,context,items=[guide],proposal=null)=>tracker.choose(context,{items,proposal});

test('destination and actual itinerary day produce a short factual guide reason',()=>{
 const tracker=S.createTracker(),context=begin(tracker,{plan}),result=pick(tracker,context,[live('other','杭州'),guide]);
 assert.equal(result.items.length,1);assert.equal(result.items[0].id,'guide');assert.equal(result.items[0].day,2);assert.match(result.items[0].reason,/第 2 天.*沙溪.*向导.*讲解/);assert.doesNotMatch(result.items[0].reason,/已预订|有档期|最佳|完美/);
});

test('a deliberate photograph request outranks generic supply and remains tied to its destination',()=>{
 const tracker=S.createTracker(),context=begin(tracker,{message:'周末去沙溪，想拍照，帮我找旅拍',plan});
 const result=pick(tracker,context,[guide,photo,live('wrong-city','杭州','photo','人像拍摄')]);
 assert.equal(result.items[0].id,'photo');assert.match(result.items[0].reason,/拍照|旅拍/);assert.ok(result.items.length<=2);assert.ok(result.items.every(x=>x.id!=='wrong-city'));
});

test('unverified, withdrawn and ordinary places cannot become available service cards',()=>{
 const tracker=S.createTracker(),context=begin(tracker),items=[{...guide,checkedAt:''},{...photo,available:false},{...stay,kind:'activity'},{...guide,id:'generic',destination:'这里',places:['古镇']}];
 assert.equal(pick(tracker,context,items),null);
});

test('local examples remain explicitly sample and never need invented checked dates',()=>{
 const tracker=S.createTracker(),context=begin(tracker),result=pick(tracker,context,[{...guide,sample:true,checkedAt:''}]);
 assert.equal(result.sample,true);assert.equal(result.items[0].id,'guide');
});

test('past visits, unrelated chat and a weather-only question do not trigger service offers',()=>{
 for(const message of ['去年去过沙溪','沙溪好美','沙溪今天多少度','我只是心情不好']){
  const tracker=S.createTracker();assert.equal(pick(tracker,begin(tracker,{message})),null,message);
 }
});

test('excluded places and service interests outrank an older plan',()=>{
 let tracker=S.createTracker();assert.equal(pick(tracker,begin(tracker,{plan,message:'这次不去沙溪了，改去杭州'})),null);
 tracker=S.createTracker();const result=pick(tracker,begin(tracker,{plan,message:'去沙溪，不要摄影，想找向导'}),[photo,guide]);assert.deepEqual(result.items.map(x=>x.id),['guide']);
});

test('already selected similar services and already booked lodging are not repeated',()=>{
 const tracker=S.createTracker(),context=begin(tracker,{plan,selectedServices:[{id:'another-guide',title:'本地向导讲解'}]});
 assert.equal(pick(tracker,context,[guide]),null);
 const second=S.createTracker();assert.equal(pick(second,begin(second,{plan,message:'去沙溪两天，酒店已经订好了'}),[stay]),null);
});

test('an inline suggestion matches the actual day being read',()=>{
 const tracker=S.createTracker();assert.equal(pick(tracker,begin(tracker,{plan,currentDay:0})),null);
 const result=pick(tracker,begin(tracker,{plan,currentDay:1,turnId:'t2'}));assert.equal(result.items[0].day,2);
});

test('a previous destination question allows a short answer without requiring repeated details',()=>{
 const tracker=S.createTracker(),result=pick(tracker,begin(tracker,{message:'沙溪',question:'这一程想去哪里？'}));assert.equal(result.items[0].id,'guide');
});

test('the same session deduplicates references, has a pause between unsolicited offers and caps them',()=>{
 const tracker=S.createTracker(),items=[guide,photo,stay];
 assert.equal(pick(tracker,begin(tracker),items).items[0].id,'guide');
 for(let i=2;i<4;i++)assert.equal(pick(tracker,begin(tracker,{turnId:'t'+i}),items),null);
 const second=pick(tracker,begin(tracker,{turnId:'t4'}),items);assert.equal(second.items.length,1);assert.notEqual(second.items[0].id,'guide');
 for(let i=5;i<12;i++)assert.equal(pick(tracker,begin(tracker,{turnId:'t'+i}),items),null);
});

test('button refusal suppresses later conversation and the same itinerary entry',()=>{
 const tracker=S.createTracker(),context=begin(tracker,{plan,bookId:'book-1'}),first=pick(tracker,context,[guide]);tracker.dismiss(first);
 assert.equal(first.status,'dismissed');assert.equal(pick(tracker,begin(tracker,{plan,bookId:'book-1',turnId:'t4'}),[photo]),null);
 assert.equal(pick(tracker,begin(tracker,{session:'itinerary:book-1',plan,bookId:'book-1'}),[photo]),null);
});

test('chat refusal survives saving the same proposal to a book, including an edited title/date',()=>{
 const tracker=S.createTracker(),context=begin(tracker),first=pick(tracker,context,[guide],{journey:plan,cards:[]});tracker.dismiss(first);
 const saved={...plan,title:'已改名称',startDate:'2031-05-11'};
 tracker.linkPlan({context:first.context,plan,bookId:'saved-42',bookPlan:saved});
 const inline=begin(tracker,{session:'itinerary:saved-42',plan:saved,bookId:'saved-42',message:''});
 assert.equal(pick(tracker,inline,[guide,photo,stay]),null);
});

test('shown references survive saving even without a refusal and cannot immediately appear again',()=>{
 const tracker=S.createTracker(),context=begin(tracker),first=pick(tracker,context,[guide],{journey:plan,cards:[]});
 tracker.linkPlan({context:first.context,plan,bookId:'saved-43',bookPlan:plan});
 const inline=begin(tracker,{session:'itinerary:saved-43',plan,bookId:'saved-43',message:''});assert.equal(pick(tracker,inline,[guide]),null);
});

test('plain language refusal is remembered, while a later explicit service request can be answered once',()=>{
 for(const text of ['暂不安排','不需要','我自己安排','不用再推荐服务','我不需要服务'])assert.equal(S.declined(text),true,text);
 assert.equal(S.declined('我自己安排交通，帮我找沙溪向导'),false);
 const tracker=S.createTracker();pick(tracker,begin(tracker,{message:'暂不安排'}));
 assert.equal(pick(tracker,begin(tracker,{message:'周末去沙溪',turnId:'t2'}),[guide,photo]),null);
 const explicit=pick(tracker,begin(tracker,{message:'现在想找沙溪的旅拍服务',turnId:'t3'}),[photo]);assert.equal(explicit.items[0].id,'photo');
 assert.equal(pick(tracker,begin(tracker,{message:'还有什么',turnId:'t4'}),[guide]),null);
});

test('filtering keeps references required for faithful plan editing but removes unsolicited repeated supply',()=>{
 const tracker=S.createTracker(),context=begin(tracker,{plan,bookId:'original'}),first=pick(tracker,context,[guide]);tracker.dismiss(first);
 const next=begin(tracker,{plan,bookId:'original',turnId:'t2',message:'第二天晚一点开始'});
 assert.deepEqual(tracker.filter(next,[guide,photo,{kind:'tour',id:'route'}],[{kind:'service',id:'guide'}]).map(x=>x.id),['guide','route']);
});

test('account boundaries isolate the same book id and suggestions do not mutate itinerary/catalogue',()=>{
 const tracker=S.createTracker(),before=JSON.stringify({plan,guide}),context=begin(tracker,{plan,bookId:'b'}),first=pick(tracker,context);tracker.dismiss(first);
 assert.ok(pick(tracker,begin(tracker,{owner:'another-account',plan,bookId:'b'})));assert.equal(JSON.stringify({plan,guide}),before);
});

test('past itinerary memories stay quiet while a current/future/undated trip can receive an inline suggestion',()=>{
 for(const [startDate,today,expected] of [['2031-05-10','2031-05-12',false],['2031-05-10','2031-05-11',true],['2031-05-20','2031-05-11',true],['','2031-05-11',true]]){
  const tracker=S.createTracker(),context=begin(tracker,{plan:{...plan,startDate},today,message:''});assert.equal(!!pick(tracker,context),expected,startDate+' / '+today);
 }
 const tracker=S.createTracker(),context=begin(tracker,{plan,today:'2031-05-20',message:'我又想找沙溪的向导服务'});assert.ok(pick(tracker,context));
});

test('the calendar gate uses the supplied China-local day and inclusive last travel day',()=>{
 assert.equal(S.ended({...plan,startDate:'2031-12-31'},'2032-01-01'),false);
 assert.equal(S.ended({...plan,startDate:'2031-12-31'},'2032-01-02'),true);
 assert.equal(S.ended({...plan,startDate:'2031-02-30'},'2031-03-04'),false);
});
