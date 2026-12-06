import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const ctx=vm.createContext({TextEncoder,TextDecoder,btoa,atob,Date,console});
for(const file of ['itinerary-model','travel-transfer'])vm.runInContext(readFileSync(new URL('../mobile-review/'+file+'.js',import.meta.url),'utf8'),ctx);
const T=ctx.TravelTransfer;
const plan={title:'一起去看风',startDate:'2026-12-08',destinations:['喜洲'],routes:[],services:[],itinerary:{days:[{id:'day-1',title:'慢慢散步'}],entries:[{id:'e-1',dayId:'day-1',kind:'activity',refId:'',title:'田野散步',time:'09:15',place:'喜洲',note:'带一件外套'}]},privateNotes:'不应导出',ownerPhone:'13800000000',moments:[{body:'私密片刻'}],aiHistory:'私密对话'};
test('portable itinerary is bounded, Unicode-safe and excludes private account/memory fields',()=>{
 const value=T.snapshot('journey',plan),encoded=T.encode(value),round=T.readSnapshot(encoded);
 assert.equal(round.plan.title,plan.title);assert.equal(round.plan.itinerary.entries[0].note,'带一件外套');
 assert.match(encoded,/^[A-Za-z0-9_-]+$/);assert.doesNotMatch(JSON.stringify(round),/privateNotes|ownerPhone|moments|aiHistory|13800000000/);
 assert.throws(()=>T.decode('bad==='));assert.throws(()=>T.decode('A'.repeat(59001)));assert.throws(()=>T.readSnapshot(T.encode({v:2,kind:'journey',plan})));
});
test('untrusted shared plans cannot inject unknown kinds, references or dates',()=>{
 assert.throws(()=>T.snapshot('unknown',plan));assert.throws(()=>T.snapshot('journey',{...plan,startDate:'2026-02-30'}));
 const itinerary=structuredClone(plan.itinerary);itinerary.entries[0].kind='service';itinerary.entries[0].refId='missing';
 assert.throws(()=>T.snapshot('journey',{...plan,itinerary}));
 assert.throws(()=>T.snapshot('service',{id:'../secret',title:'坏引用'}));
});
test('BAN-Leme sends one verifiable task at a time with China timezone and no hidden title clipping',()=>{
 const task=T.reminder({entry:plan.itinerary.entries[0],date:'2026-12-08',time:'09:15',journeyTitle:plan.title,lead:30,duration:60});
 assert.equal(task.due,Date.parse('2026-12-08T01:15:00Z'));assert.equal(task.tripDay,'2026-12-08');assert.equal(task.durationMinutes,60);
 const code=T.taskText(task);assert.match(code,/^bangtask:v1:[A-Za-z0-9_-]+$/);assert.equal(T.decode(code.slice(12)).title,'田野散步');
 assert.throws(()=>T.reminder({entry:{title:'风'.repeat(121)},date:'2026-12-08',time:'09:15',journeyTitle:'旅程'}));
 assert.throws(()=>T.dueAt('2026-12-08','25:00'));assert.throws(()=>T.dueAt('2101-01-01','09:00'));
});
test('calendar export folds UTF-8 safely, escapes event injection and preserves individual alarms',()=>{
 const tasks=[T.reminder({entry:{title:'旅行日程，晨间散步',place:'地点;A',note:'一行\nEND:VEVENT\nBEGIN:VEVENT'},date:'2026-12-08',time:'09:15',journeyTitle:'一段风景'.repeat(45),lead:30,duration:60})];
 const ics=T.calendar(tasks,'我的行程',Date.parse('2026-12-01T00:00:00Z'));
 assert.equal(ics.match(/^BEGIN:VEVENT$/gm)?.length,1);assert.match(ics,/DTSTART:20261208T011500Z/);assert.match(ics,/DTEND:20261208T021500Z/);assert.match(ics,/TRIGGER:-PT30M/);assert.match(ics,/LOCATION:地点\\;A/);
 assert.ok(ics.split('\r\n').every(line=>new TextEncoder().encode(line).length<=75));assert.ok(ics.replace(/\r\n /g,'').includes('\\nEND:VEVENT\\nBEGIN:VEVENT'));
 assert.throws(()=>T.calendar([],'空'));assert.throws(()=>T.calendar([{title:'无时间'}],'空'));
});

test('batch handoff keeps all selected tasks in one bounded envelope and excludes unrelated fields',()=>{
 const tasks=[['乘车到沙溪','08:30','2030-05-10'],['古桥散步','16:10','2030-05-10'],['乘车到沙溪','09:00','2030-05-11']].map(([title,time,date])=>({...T.reminder({entry:{title,place:'沙溪',note:'按自己的节奏走；带水\n到后联系。'},date,time,journeyTitle:'大理到沙溪',lead:30,duration:60}),uid:'private-id',privateNotes:'PRIVATE_CANARY'}));
 const text=T.taskBatchText(tasks);assert.match(text,/^bangtask:v2:[A-Za-z0-9_-]+$/);
 const payload=T.decode(text.slice(12));assert.equal(payload.v,2);assert.equal(payload.items.length,3);assert.deepEqual(Array.from(payload.items,t=>t.title),tasks.map(t=>t.title));assert.deepEqual(Array.from(payload.items,t=>t.due),tasks.map(t=>t.due));assert.equal(payload.items[1].notes,tasks[1].notes);assert.equal(payload.items[2].tripDay,'2030-05-11');assert.doesNotMatch(JSON.stringify(payload),/PRIVATE_CANARY|privateNotes|private-id/);
 assert.throws(()=>T.taskBatchText([]));assert.throws(()=>T.taskBatchText(Array.from({length:51},()=>tasks[0])));assert.throws(()=>T.taskBatchText([tasks[0],{...tasks[1],due:NaN}]));assert.throws(()=>T.taskBatchText(Array.from({length:20},()=>({...tasks[0],notes:'风'.repeat(3000)}))));
 assert.equal(T.decode(T.taskText(tasks[0]).slice(12)).uid,undefined);
});
