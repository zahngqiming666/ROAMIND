import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import Model from '../mobile-review/itinerary-model.js';
import State from '../mobile-review/itinerary-state.js';

const clone=value=>JSON.parse(JSON.stringify(value));
const entry=(patch={})=>({id:'walk',dayId:'d1',kind:'activity',refId:'',title:'湖边走走',time:'',place:'翠湖',note:'找一个舒服的步调。',leg:'',...patch});
const book=(patch={})=>({id:'trip-a',title:'昆明慢游',startDate:'2026-12-09',destinations:['昆明'],routes:[{id:'route-a',title:'湖岸线',place:'翠湖',stops:['南门'],segments:[]}],services:[{id:'service-a',title:'讲解',place:'博物馆'}],pages:[{id:'p1',text:'保留原手账',media:'PRIVATE_MEDIA'}],itinerary:{days:[{id:'d1',title:'抵达'},{id:'d2',title:'慢慢走'}],entries:[entry()]},...patch});
const hard=(patch={})=>entry({node_type:'hard_anchor',exact_time:'14:00',time:'14:00',status:'pending',fuzzy_slot:'anytime',updated_at:0,...patch});
const flex=(patch={})=>entry({node_type:'flex_pool',exact_time:null,time:'',status:'pending',fuzzy_slot:'anytime',updated_at:0,...patch});
const withEntries=(entries,patch={})=>{const result=book(patch);result.itinerary.entries=entries;return result;};
const code=expected=>error=>error?.code===expected;
const apply=(value,result)=>({...value,itinerary:result.itinerary});
const now=(day=9,hour=12,minute=0)=>new Date(2026,11,day,hour,minute).getTime();
const wellFormed=value=>!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?:^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(value);

test('the stored legacy schedule contract is unchanged until new fields are supplied',()=>{
 const source=book(),before=clone(source),plain=Model.validate(source.itinerary,source);assert.deepEqual(plain,source.itinerary);assert.deepEqual(Model.read(source),plain);assert.equal('status' in plain.entries[0],false);assert.deepEqual(source,before);
 const partial=Model.validate({days:source.itinerary.days,entries:[entry({status:'done'})]},source);assert.equal(partial.entries[0].status,'done');for(const key of ['trip_id','day_index','node_type','updated_at'])assert.equal(key in partial.entries[0],false);
});

test('conditional extension validation rejects invalid state, times, bounds and paid-service legs',()=>{
 const source=book(),bad=[{node_type:'appointment'},{status:'overdue'},{fuzzy_slot:'night'},{exact_time:'24:00'},{updated_at:-1},{updated_at:1.5},{updated_at:'10'},{updated_at:Infinity},{day_index:-1},{day_index:3661},{postponed_from_day:0},{postponed_from_day:3661},{postponed_from_day:1.1},{location_name:'文'.repeat(1001)},{address:'文'.repeat(1001)},{trip_id:'../other'}];
 for(const patch of bad)assert.throws(()=>Model.validate({days:source.itinerary.days,entries:[entry(patch)]},source),undefined,JSON.stringify(patch));
 assert.throws(()=>Model.validate({days:source.itinerary.days,entries:[entry({kind:'service',refId:'service-a',leg:'departure'})]},source),/付费服务/);
 assert.throws(()=>Model.validate({days:source.itinerary.days,entries:[entry({kind:'route',refId:'missing'})]},source),/不存在/);
});

test('hard anchors require exact time and mirror legacy time; explicit flex cannot carry an alarm',()=>{
 const source=book(),validate=value=>Model.validate({days:source.itinerary.days,entries:[value]},source).entries[0];
 assert.equal(validate(hard({time:''})).time,'14:00');assert.equal(validate(hard()).exact_time,'14:00');
 for(const row of [entry({node_type:'hard_anchor',time:'09:00'}),hard({exact_time:null}),hard({time:'13:00'}),flex({time:'09:00'}),flex({exact_time:'09:00'}),flex({exact_time:''})])assert.throws(()=>validate(row));
 const old=validate(entry({time:'09:00'}));assert.equal(old.time,'09:00');assert.equal('node_type' in old,false);
});

test('trip and day identities derive from the actual book without inventing an AI draft target',()=>{
 const source=book(),row=flex({trip_id:'old-copy-id',day_index:999}),normalized=Model.validate({days:source.itinerary.days,entries:[row]},source).entries[0];assert.equal(normalized.trip_id,'trip-a');assert.equal(normalized.day_index,1);
 const draftPlan={routes:[],services:[]},draft=Model.validate({days:source.itinerary.days,entries:[flex({day_index:999})]},draftPlan).entries[0];assert.equal('trip_id' in draft,false);assert.equal(draft.day_index,1);
 assert.equal(Model.validate({days:source.itinerary.days,entries:[flex({trip_id:''})]},draftPlan).entries[0].trip_id,'');
 const loose=State.read(withEntries([flex({dayId:'',trip_id:'wrong',day_index:2})])).entries[0];assert.equal(loose.day_index,0);assert.equal(loose.trip_id,'trip-a');
});

test('read provides complete stable defaults and migrates only legacy timed nodes to hard anchors',()=>{
 const source=withEntries([entry({id:'old-time',time:'09:30'}),entry({id:'old-flex'}),flex({id:'new-flex',fuzzy_slot:'afternoon'}),entry({id:'unassigned',dayId:''})]),before=clone(source),first=State.read(source),second=State.read(source);
 assert.deepEqual(first,second);assert.deepEqual(source,before);assert.equal(first.entries[0].node_type,'hard_anchor');assert.equal(first.entries[0].exact_time,'09:30');assert.equal(first.entries[1].node_type,'flex_pool');assert.equal(first.entries[1].exact_time,null);assert.equal(first.entries[2].fuzzy_slot,'afternoon');assert.equal(first.entries[3].day_index,0);
 for(const row of first.entries){assert.equal(row.updated_at,0);assert.equal(row.status,'pending');assert.equal(row.postponed_from_day,null);assert.equal(row.trip_id,'trip-a');assert.equal(row.location_name,'翠湖');assert.equal(row.address,'');}
 first.entries[0].title='修改读出的对象';assert.equal(source.itinerary.entries[0].title,'湖边走走');
});

test('done, skipped and restore are pure explicit transitions with monotonic timestamps',()=>{
 let source=withEntries([hard({kind:'route',refId:'route-a',leg:'departure'})]);const before=clone(source);
 for(const [action,stamp] of [['done',10],['skipped',11],['pending',12]]){const result=State.change(source,'walk',action,{now:stamp});assert.equal(result.changed,true);assert.equal(result.itinerary.entries[0].status,action);assert.equal(result.itinerary.entries[0].updated_at,stamp);assert.equal(result.itinerary.entries[0].refId,'route-a');assert.equal(result.itinerary.entries[0].leg,'departure');source=apply(source,result);}
 const repeated=State.change(source,'walk','pending',{now:99});assert.equal(repeated.changed,false);assert.equal(repeated.itinerary.entries[0].updated_at,12);assert.deepEqual(before.itinerary.entries[0],hard({kind:'route',refId:'route-a',leg:'departure'}));
 const backwards=State.change(source,'walk','done',{now:1});assert.equal(backwards.itinerary.entries[0].updated_at,13);assert.deepEqual(source.pages,before.pages);assert.deepEqual(source.routes,before.routes);assert.deepEqual(source.services,before.services);
 assert.throws(()=>State.change(source,'missing','done'),code('MISSING_ITEM'));assert.throws(()=>State.change(source,'walk','overdue'),code('INVALID_ACTION'));assert.throws(()=>State.change(source,'walk','done',{now:NaN}),code('INVALID_TIME'));
});

test('display ordering is a stable hard/flex/skipped partition and does not mutate saved order',()=>{
 const rows=[flex({id:'flex-1'}),hard({id:'hard-1',time:'18:00',exact_time:'18:00'}),flex({id:'skip-1',status:'skipped'}),hard({id:'hard-done',status:'done'}),flex({id:'flex-2'}),hard({id:'skip-2',status:'skipped'})],before=rows.map(r=>r.id);
 assert.deepEqual(State.sortEntries(rows).map(r=>r.id),['hard-1','hard-done','flex-1','flex-2','skip-1','skip-2']);assert.deepEqual(rows.map(r=>r.id),before);
});

test('postpone moves only the chosen entry to tomorrow flex and preserves links and neighboring order',()=>{
 const source=withEntries([entry({id:'before'}),hard({id:'target',kind:'route',refId:'route-a',leg:'return',status:'skipped'}),entry({id:'after'}),flex({id:'tomorrow',dayId:'d2'})]),original=clone(source),result=State.change(source,'target','postpone',{now:50}),moved=result.itinerary.entries.find(r=>r.id==='target');
 assert.equal(result.itinerary.days.length,2);assert.deepEqual(result.itinerary.entries.map(r=>r.id),['before','after','tomorrow','target']);assert.equal(moved.dayId,'d2');assert.equal(moved.day_index,2);assert.equal(moved.node_type,'flex_pool');assert.equal(moved.exact_time,null);assert.equal(moved.time,'');assert.equal(moved.status,'pending');assert.equal(moved.postponed_from_day,1);assert.equal(moved.refId,'route-a');assert.equal(moved.leg,'return');assert.equal(moved.updated_at,50);assert.deepEqual(source,original);assert.equal(result.undo.before_prev,'before');assert.equal(result.undo.before_next,'after');
});

test('postponing the last day creates one stable new day and undo restores the complete original node',()=>{
 const source=withEntries([hard({id:'target',dayId:'d2',address:'完整地址',location_name:'真实集合点'})]),result=State.change(source,'target','postpone',{now:100}),moved=result.itinerary.entries[0];
 assert.equal(result.itinerary.days.length,3);assert.equal(moved.day_index,3);assert.equal(moved.postponed_from_day,2);assert.equal(moved.dayId,result.itinerary.days[2].id);assert.ok(result.undo.added_day.id);assert.equal(result.itinerary.days[2].title,'');
 const restored=State.undo(apply(source,result),clone(result.undo),{now:101});assert.equal(restored.days.length,2);assert.equal(restored.entries[0].dayId,'d2');assert.equal(restored.entries[0].node_type,'hard_anchor');assert.equal(restored.entries[0].time,'14:00');assert.equal(restored.entries[0].exact_time,'14:00');assert.equal(restored.entries[0].address,'完整地址');assert.equal(restored.entries[0].postponed_from_day,null);assert.equal(restored.entries[0].updated_at,101);
});

test('undo merges the original node back while preserving other entry edits and new entries',()=>{
 const source=withEntries([entry({id:'first'}),hard({id:'target'}),entry({id:'last'}),flex({id:'other',dayId:'d2'})]),result=State.change(source,'target','postpone',{now:100}),latest=apply(source,result);
 latest.itinerary.entries.find(r=>r.id==='other').title='之后修改的其他节点';latest.itinerary.entries.push(flex({id:'later-new',dayId:'d2',title:'之后新增的节点'}));latest.itinerary.days[0].title='之后改过的当天主题';
 const restored=State.undo(latest,result.undo,{now:200});assert.deepEqual(restored.entries.filter(r=>r.dayId==='d1').map(r=>r.id),['first','target','last']);assert.equal(restored.entries.find(r=>r.id==='other').title,'之后修改的其他节点');assert.ok(restored.entries.some(r=>r.id==='later-new'));assert.equal(restored.days[0].title,'之后改过的当天主题');
});

test('undo does not remove a newly edited, populated, or no-longer-last created day',()=>{
 for(const kind of ['renamed','populated','extra-day']){
  const source=withEntries([hard({dayId:'d2'})]),result=State.change(source,'walk','postpone',{now:10}),latest=apply(source,result),added=latest.itinerary.days.at(-1);
  if(kind==='renamed')added.title='别人后来改的主题';if(kind==='populated')latest.itinerary.entries.push(flex({id:'new-stop',dayId:added.id}));if(kind==='extra-day')latest.itinerary.days.push({id:'d4',title:'后来添加的一天'});
  const restored=State.undo(latest,result.undo,{now:20});assert.ok(restored.days.some(day=>day.id===added.id),kind);if(kind==='populated')assert.ok(restored.entries.some(row=>row.id==='new-stop'));if(kind==='extra-day')assert.equal(restored.days.at(-1).id,'d4');
 }
});

test('undo refuses changed/deleted targets and missing original days without altering current state',()=>{
 const source=withEntries([hard()]),result=State.change(source,'walk','postpone',{now:10});
 for(const patch of [{title:'之后修改了标题'},{status:'done'},{updated_at:11},{note:'新的备注'}]){const latest=apply(source,clone(result));Object.assign(latest.itinerary.entries.find(r=>r.id==='walk'),patch);const before=clone(latest);assert.throws(()=>State.undo(latest,result.undo,{now:20}),code('UNDO_CONFLICT'));assert.deepEqual(latest,before);}
 const removed=apply(source,clone(result));removed.itinerary.entries=[];assert.throws(()=>State.undo(removed,result.undo),code('MISSING_ITEM'));
 const missing=apply(source,clone(result));missing.itinerary.days=missing.itinerary.days.filter(day=>day.id!=='d1');assert.throws(()=>State.undo(missing,result.undo),code('UNDO_SOURCE_MISSING'));
 assert.throws(()=>State.undo({...apply(source,result),id:'another-trip'},result.undo),code('INVALID_UNDO'));assert.throws(()=>State.undo(apply(source,result),{...result.undo,item_id:'missing'}),code('INVALID_UNDO'));
});

test('unassigned nodes and the day limit fail explicitly rather than guessing a tomorrow',()=>{
 assert.throws(()=>State.change(withEntries([flex({dayId:''})]),'walk','postpone'),code('UNASSIGNED_ITEM'));
 const source=book();source.itinerary.days=Array.from({length:3660},(_,i)=>({id:'d'+i,title:''}));source.itinerary.entries=[flex({dayId:'d3659'})];assert.throws(()=>State.change(source,'walk','postpone'),code('DAY_LIMIT'));
});

test('today snapshot uses an actual calendar day and never labels a past/future/undated trip as today',()=>{
 const source=withEntries([hard(),flex({id:'day2',dayId:'d2'}),flex({id:'unassigned',dayId:''})]);
 const day1=State.snapshot(source,{now:now(),today:'2026-12-09'});assert.equal(day1.day_index,1);assert.deepEqual(day1.items.map(r=>r.id),['walk']);assert.equal(day1.city,'昆明');assert.equal(day1.date,'2026-12-09');
 assert.deepEqual(State.snapshot(source,{now:now(10),today:'2026-12-10'}).items.map(r=>r.id),['day2']);
 for(const value of [State.snapshot(source,{now:now(8),today:'2026-12-08'}),State.snapshot(source,{now:now(11),today:'2026-12-11'}),State.snapshot({...source,startDate:''},{now:now()})]){assert.equal(value.day_index,0);assert.deepEqual(value.items,[]);assert.equal(value.next_hard_anchor,null);assert.equal(value.wayfinder_next,null);assert.equal(value.total_items,0);}
 assert.throws(()=>State.snapshot(source,{today:'2026-02-30',now:now()}),code('INVALID_TODAY'));
});

test('next hard and wayfinder ignore done/skipped/past appointments and fall back only to pending flex',()=>{
 const source=withEntries([hard({id:'past',time:'11:00',exact_time:'11:00'}),hard({id:'later',time:'18:00',exact_time:'18:00'}),hard({id:'soon',time:'13:00',exact_time:'13:00'}),hard({id:'done',time:'12:10',exact_time:'12:10',status:'done'}),hard({id:'skip',time:'12:20',exact_time:'12:20',status:'skipped'}),flex({id:'flex'}),flex({id:'flex-done',status:'done'})]);
 const midday=State.snapshot(source,{now:now()});assert.equal(midday.next_hard_anchor.id,'soon');assert.equal(midday.wayfinder_next.id,'soon');assert.equal(State.snapshot(source,{now:now(9,13)}).next_hard_anchor.id,'soon');
 const evening=State.snapshot(source,{now:now(9,20)});assert.equal(evening.next_hard_anchor,null);assert.equal(evening.wayfinder_next.id,'flex');assert.equal(evening.items.at(-1).id,'skip');
 source.itinerary.entries.find(r=>r.id==='flex').status='done';assert.equal(State.snapshot(source,{now:now(9,20)}).wayfinder_next,null);
});

test('snapshot is a bounded known-field projection, including safe emoji clipping',()=>{
 const source=withEntries([hard({title:'A'+'🦦'.repeat(80),location_name:'B'+'🦦'.repeat(80),address:'C'+'🦦'.repeat(120),note:'PRIVATE_NOTES',extra:'PRIVATE_EXTRA'})]);source.apiKey='PRIVATE_KEY';const before=clone(source),snapshot=State.snapshot(source,{now:now()});
 const keys=['id','trip_id','day_index','title','location_name','address','node_type','exact_time','fuzzy_slot','status','postponed_from_day','updated_at'];assert.deepEqual(Object.keys(snapshot.items[0]),keys);assert.deepEqual(Object.keys(snapshot.next_hard_anchor),keys);assert.equal(snapshot.truncated,true);assert.equal(snapshot.total_items,1);assert.equal(snapshot.items.length,1);
 for(const row of [snapshot.items[0],snapshot.next_hard_anchor,snapshot.wayfinder_next])for(const key of ['title','location_name','address'])assert.ok(wellFormed(row[key]),key);
 for(const value of ['PRIVATE_NOTES','PRIVATE_EXTRA','PRIVATE_KEY','PRIVATE_MEDIA'])assert.ok(!JSON.stringify(snapshot).includes(value));assert.deepEqual(source,before);
});

test('snapshot count and total-JSON limits disclose truncation and reserve space for native wrapping',()=>{
 const countBook=withEntries(Array.from({length:520},(_,i)=>flex({id:'entry-'+i}))),count=State.snapshot(countBook,{now:now()});assert.equal(count.items.length,512);assert.equal(count.total_items,520);assert.equal(count.truncated,true);
 const huge=withEntries(Array.from({length:512},(_,i)=>flex({id:('e'+i+'-').padEnd(160,'x'),title:'文'.repeat(160),location_name:'地'.repeat(160),address:'址'.repeat(240)})),{id:'t'.repeat(160),title:'旅程',destinations:['云南']});const original=clone(huge),bounded=State.snapshot(huge,{now:now()});assert.ok(bounded.items.length<512);assert.equal(bounded.total_items,512);assert.equal(bounded.truncated,true);assert.ok(JSON.stringify(bounded).length<=State.LIMITS.jsonLength);
 const wrapped={version:1,owner:'"'.repeat(1024),generated_at:now(),...bounded};assert.ok(JSON.stringify(wrapped).length<=307200);assert.deepEqual(huge,original);
});

test('browser and CommonJS expose the same dependency-only state API',()=>{
 const runtime={console,Date,Math};vm.createContext(runtime);vm.runInContext(readFileSync(new URL('../mobile-review/itinerary-model.js',import.meta.url),'utf8'),runtime);vm.runInContext(readFileSync(new URL('../mobile-review/itinerary-state.js',import.meta.url),'utf8'),runtime);
 for(const method of ['read','sortEntries','change','undo','snapshot'])assert.equal(typeof runtime.ItineraryState[method],'function');assert.deepEqual(clone(runtime.ItineraryState.read(book())),State.read(book()));assert.ok(Object.isFrozen(State));
});
