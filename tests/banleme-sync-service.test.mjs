import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import vm from 'node:vm';
import Service from '../mobile-review/banleme-sync-service.js';

const NOW=Date.parse('2030-05-01T00:00:00Z');
const clone=value=>JSON.parse(JSON.stringify(value));
const entry=(patch={})=>({id:'walk',dayId:'d1',kind:'activity',refId:'',title:'古城慢慢走',time:'',place:'大理古城',note:'按自己的步调',leg:'',node_type:'flex_pool',exact_time:null,status:'pending',...patch});
const hard=(patch={})=>entry({id:'appointment',title:'湖边集合',node_type:'hard_anchor',time:'14:00',exact_time:'14:00',...patch});
const book=(patch={})=>({id:'trip-a',kind:'plan',title:'大理慢游',startDate:'2030-05-10',routes:[],services:[{id:'photo',title:'摄影预约'}],itinerary:{days:[{id:'d1',title:'湖边走走'},{id:'d2',title:'古城一日'}],entries:[hard(),entry(),hard({id:'paid',kind:'service',refId:'photo',title:'约拍',time:'16:00',exact_time:'16:00'}),entry({id:'day-two',dayId:'d2',title:'街巷慢逛'})]},...patch});
const preview=(source=book(),options={})=>Service.build(source,{now:NOW,...options});
const code=value=>error=>error?.code===value;
const chosen=value=>Service.payload(value,undefined,{now:NOW});
function inZone(zone,source,options){
 const script="const service=require(process.argv[1]);process.stdout.write(JSON.stringify(service.build(JSON.parse(process.argv[2]),JSON.parse(process.argv[3]))));";
 const result=spawnSync(process.execPath,['-e',script,fileURLToPath(new URL('../mobile-review/banleme-sync-service.js',import.meta.url)),JSON.stringify(source),JSON.stringify(options)],{env:{...process.env,TZ:zone},encoding:'utf8',timeout:10000});
 assert.equal(result.status,0,result.stderr);return JSON.parse(result.stdout);
}

test('three tiers are projected from actual pending nodes, including paid hard appointments',()=>{
 const value=preview();assert.equal(value.tasks.filter(t=>t.tier==='preflight').length,1);assert.equal(value.tasks.filter(t=>t.tier==='morning_brief').length,2);assert.equal(value.tasks.filter(t=>t.tier==='hard_anchor').length,2);
 assert.ok(value.tasks.some(t=>t.title==='【硬预约】约拍'));assert.match(value.tasks.find(t=>t.tier==='morning_brief').title,/2个硬预约 \+ 1个随缘点/);
 const alarm=value.tasks.find(t=>t.title==='【硬预约】湖边集合');assert.match(alarm.trigger_time_iso,/T14:00:00[+-]/);assert.equal(alarm.remind_before_minutes,45);assert.ok(value.tasks.filter(t=>t.tier!=='hard_anchor').every(t=>t.remind_before_minutes===0));
});

test('flex, done, skipped and unassigned nodes never become standalone alarms',()=>{
 const source=book();source.itinerary.entries=[entry(),hard({id:'done',status:'done'}),hard({id:'skipped',status:'skipped'}),hard({id:'unassigned',dayId:''})];const value=preview(source);
 assert.equal(value.tasks.filter(t=>t.tier==='hard_anchor').length,0);assert.equal(value.tasks.filter(t=>t.tier==='morning_brief').length,2);assert.match(value.tasks.find(t=>t.tier==='morning_brief').title,/0个硬预约 \+ 1个随缘点/);assert.ok(value.notices.some(n=>n.code==='UNASSIGNED_ITEMS'));
 source.itinerary.entries.forEach(row=>row.status='done');const finished=preview(source,{preparationText:''});assert.equal(finished.tasks.length,2);assert.ok(finished.tasks.every(task=>task.tier==='morning_brief'&&task.title.includes('0个硬预约 + 0个随缘点')&&task.notes==='今日无硬安排，随缘慢逛。'));
});

test('each trip day keeps one quiet morning candidate when empty or all done/skipped',()=>{
 const source=book();source.itinerary.days.push({id:'d3',title:'自由休息'});source.itinerary.entries=[hard({status:'done'}),entry({dayId:'d2',status:'skipped'})];const value=preview(source,{preparationText:''});assert.equal(value.tasks.length,3);
 for(const task of value.tasks){assert.equal(task.tier,'morning_brief');assert.match(task.title,/0个硬预约 \+ 0个随缘点/);assert.equal(task.notes,'今日无硬安排，随缘慢逛。');assert.equal(task.remind_before_minutes,0);}
 const later=Date.parse(value.tasks[0].trigger_time_iso)+1,late=Service.build(source,{now:later,preparationText:''});assert.ok(late.disabled.some(row=>row.external_id===value.tasks[0].external_id));assert.throws(()=>Service.payload(late,[value.tasks[0].external_id],{now:later}),code('DISABLED_TASK'));
});

test('legacy exact times migrate through ItineraryState while explicit flex alarms are rejected',()=>{
 const source=book();source.itinerary.entries=[entry({id:'old',node_type:undefined,exact_time:undefined,time:'09:10'})];delete source.itinerary.entries[0].node_type;delete source.itinerary.entries[0].exact_time;
 assert.equal(preview(source).tasks.filter(t=>t.tier==='hard_anchor').length,1);source.itinerary.entries=[entry({time:'09:10'})];assert.throws(()=>preview(source));
});

test('preparation uses only already saved tips; user edits including empty text win',()=>{
 const source=book({aiSummaries:{pre:{title:'已确认',items:['不是准备清单的行程正文'],tips:['带上防晒用品','核对自己已预订的地址']}}});
 assert.match(Service.preparationText(source),/防晒/);assert.ok(!Service.preparationText(source).includes('行程正文'));
 assert.match(preview(source).tasks.find(t=>t.tier==='preflight').notes,/核对自己/);
 assert.equal(preview(source,{preparationText:'我自己的核对项'}).tasks.find(t=>t.tier==='preflight').notes,'我自己的核对项');assert.ok(!preview(source,{preparationText:''}).tasks.some(t=>t.tier==='preflight'));
 assert.match(Service.preparationText(book()),/^通用清单/);assert.match(preview().tasks.find(t=>t.tier==='preflight').notes,/如有已预订/);
});

test('one preflight package prefers two days before, falls back to one, and never shifts to now',()=>{
 const source=book();const options={now:Date.parse('2030-05-07T00:00:00Z')};
 let value=inZone('UTC',source,options),task=value.tasks.find(t=>t.tier==='preflight');assert.equal(task.trigger_time_iso,'2030-05-08T20:00:00+00:00');
 value=inZone('UTC',source,{now:Date.parse('2030-05-09T19:00:00Z')});task=value.tasks.find(t=>t.tier==='preflight');assert.equal(task.trigger_time_iso,'2030-05-09T20:00:00+00:00');assert.ok(!value.disabled.some(r=>r.external_id===task.external_id));
 value=inZone('UTC',source,{now:Date.parse('2030-05-09T21:00:00Z')});task=value.tasks.find(t=>t.tier==='preflight');assert.equal(task.trigger_time_iso,'2030-05-09T20:00:00+00:00');assert.ok(value.disabled.some(r=>r.external_id===task.external_id));
 assert.ok(!inZone('UTC',source,{now:Date.parse('2030-05-10T01:00:00Z')}).tasks.some(t=>t.tier==='preflight'));
});

test('missing date stays empty; date override never edits the saved book',()=>{
 const source=book({startDate:''}),before=clone(source),missing=preview(source);assert.deepEqual(missing.tasks,[]);assert.ok(missing.notices.some(n=>n.code==='MISSING_DATE'));
 assert.ok(preview(source,{startDate:'2030-05-12'}).tasks.length>0);assert.deepEqual(source,before);assert.deepEqual(preview(book(),{startDate:''}).tasks,[]);
 for(const date of ['2030-02-29','2028-02-30','2030-13-10','2030-5-10',null])assert.throws(()=>preview(book(),{startDate:date}),code('INVALID_DATE'));
});

test('real leap days and the following day have distinct correct calendar dates',()=>{
 const source=book({startDate:'2028-02-29'}),value=inZone('UTC',source,{now:Date.parse('2028-02-01T00:00Z')});assert.deepEqual(value.tasks.filter(t=>t.tier==='morning_brief').map(t=>t.trigger_time_iso.slice(0,10)),['2028-02-29','2028-03-01']);
});

test('hard reminder lead crossing midnight is checked against the actual reminder instant',()=>{
 const source=book();source.itinerary.entries=[hard({time:'00:10',exact_time:'00:10'})];let value=inZone('UTC',source,{now:Date.parse('2030-05-09T23:30:00Z'),leadMinutes:45});const task=value.tasks.find(t=>t.tier==='hard_anchor');assert.equal(task.trigger_time_iso,'2030-05-10T00:10:00+00:00');assert.ok(value.disabled.some(row=>row.external_id===task.external_id));
 assert.throws(()=>Service.payload(value,[task.external_id],{now:Date.parse('2030-05-09T23:30Z')}),code('DISABLED_TASK'));
 value=inZone('UTC',source,{now:Date.parse('2030-05-09T23:30:00Z'),leadMinutes:0});assert.ok(!value.disabled.some(row=>row.external_id===task.external_id));
});

test('payload rechecks a preview that became due while it was open',()=>{
 const value=preview(),task=value.tasks.find(t=>t.tier==='hard_anchor'),due=Date.parse(task.trigger_time_iso)-task.remind_before_minutes*60000;assert.throws(()=>Service.payload(value,[task.external_id],{now:due}),code('PAST_DUE'));assert.equal(Service.payload(value,[task.external_id],{now:due-1}).tasks.length,1);
});

test('target-date timezone offset is used across DST instead of the current offset or UTC',()=>{
 const source=book({startDate:'2024-03-09'}),value=inZone('America/New_York',source,{now:Date.parse('2024-03-01T00:00Z')});assert.deepEqual(value.tasks.filter(t=>t.tier==='morning_brief').map(t=>t.trigger_time_iso),['2024-03-09T08:30:00-05:00','2024-03-10T08:30:00-04:00']);
 const kathmandu=inZone('Asia/Kathmandu',book(),{now:NOW});assert.ok(kathmandu.tasks.every(t=>t.trigger_time_iso.endsWith('+05:45')));
});

test('nonexistent DST wall time is disclosed without inventing a shifted appointment',()=>{
 const source=book({startDate:'2024-03-10'});source.itinerary.entries=[hard({time:'02:30',exact_time:'02:30'})];const value=inZone('America/New_York',source,{now:Date.parse('2024-03-01T00:00Z')});assert.ok(!value.tasks.some(t=>t.tier==='hard_anchor'));assert.ok(value.notices.some(n=>n.code==='NONEXISTENT_LOCAL_TIME'&&n.message.includes('02:30')));
});

test('ambiguous repeated DST wall time is visible but cannot be selected',()=>{
 const source=book({startDate:'2024-11-03'});source.itinerary.entries=[hard({time:'01:30',exact_time:'01:30'})];const now=Date.parse('2024-10-01T00:00Z'),value=inZone('America/New_York',source,{now}),task=value.tasks.find(t=>t.tier==='hard_anchor');assert.ok(value.disabled.some(row=>row.external_id===task.external_id&&row.code==='AMBIGUOUS_LOCAL_TIME'));assert.throws(()=>Service.payload(value,[task.external_id],{now}),code('DISABLED_TASK'));
});

test('non-hour DST transitions also refuse nonexistent local times',()=>{
 const source=book({startDate:'2024-10-06'});source.itinerary.entries=[hard({time:'02:15',exact_time:'02:15'})];const value=inZone('Australia/Lord_Howe',source,{now:Date.parse('2024-10-01T00:00Z')});assert.ok(value.notices.some(n=>n.code==='NONEXISTENT_LOCAL_TIME'));assert.ok(!value.tasks.some(t=>t.tier==='hard_anchor'));assert.match(value.tasks.find(t=>t.tier==='morning_brief').trigger_time_iso,/\+11:00$/);
});

test('stable external ids survive regeneration, day moves and changes of exact time',()=>{
 const source=book(),first=preview(source),again=preview(source);assert.deepEqual(first,again);const before=first.tasks.find(t=>t.title==='【硬预约】湖边集合');source.itinerary.entries[0].dayId='d2';source.itinerary.entries[0].time=source.itinerary.entries[0].exact_time='17:30';const after=preview(source).tasks.find(t=>t.title===before.title);assert.equal(after.external_id,before.external_id);assert.notEqual(after.trigger_time_iso,before.trigger_time_iso);
 const brief=first.tasks.find(t=>t.tier==='morning_brief'&&t.title.includes('Day1'));source.itinerary.days.reverse();const reordered=preview(source).tasks.find(t=>t.external_id===brief.external_id);assert.ok(reordered);assert.match(reordered.title,/Day2/);
});

test('length-framed ids cannot collide when real IDs contain separator-like text',()=>{
 const a=book({id:'a_item_b'}),b=book({id:'a'});a.itinerary.entries=[hard({id:'c'})];b.itinerary.entries=[hard({id:'b_item_c'})];assert.notEqual(preview(a).tasks.find(t=>t.tier==='hard_anchor').external_id,preview(b).tasks.find(t=>t.tier==='hard_anchor').external_id);
});

test('UTF-8 URL-safe Base64 round-trips Chinese, emoji and literal markup without padding',()=>{
 const source=book();source.itinerary.entries=[hard({title:'洱海 🦦 <script>字面文本</script>',note:'换行\n双引号" / + = & 雨☔'})];const value=chosen(preview(source)),url=Service.uri(value,{now:NOW});assert.match(url,/^banleme:\/\/import_tasks\?source=roamind&version=1&payload=[A-Za-z0-9_-]+$/);const encoded=url.split('payload=')[1];assert.ok(!encoded.includes('='));assert.deepEqual(JSON.parse(Buffer.from(encoded,'base64url').toString('utf8')),value);assert.equal(Service.serialize(value,{now:NOW}),JSON.stringify(value));
 const plain=Service.plainText(value,{now:NOW});assert.match(plain,/🦦/);assert.match(plain,/提前 45 分钟/);assert.ok(plain.includes('<script>字面文本</script>'));
});

test('wire contracts reject unknown keys, pollution, duplicate ids and invalid task fields',()=>{
 const value=chosen(preview()),one=()=>({source:value.source,trip_id:value.trip_id,tasks:[clone(value.tasks.find(t=>t.tier==='hard_anchor'))]});
 assert.throws(()=>Service.validate({...one(),uri:'https://evil.invalid'},{now:NOW}),code('INVALID_PAYLOAD'));assert.throws(()=>Service.validate(Object.assign(Object.create({hidden:true}),one()),{now:NOW}),code('INVALID_PAYLOAD'));
 for(const patch of [{external_id:'other_source'},{external_id:'roamind_bad.id'},{tier:'flex_pool'},{trigger_time_iso:'2030-02-30T12:00:00+00:00'},{trigger_time_iso:'2030-05-10T14:00:00'},{trigger_time_iso:'2030-05-10T14:00:00+14:30'},{remind_before_minutes:1.5},{remind_before_minutes:1441},{title:'x'.repeat(201)},{notes:'x'.repeat(2001)}]){const invalid=one();Object.assign(invalid.tasks[0],patch);assert.throws(()=>Service.validate(invalid,{now:NOW}));}
 const duplicate=one();duplicate.tasks.push(clone(duplicate.tasks[0]));assert.throws(()=>Service.validate(duplicate,{now:NOW}),code('DUPLICATE_ID'));
});

test('wire contracts enforce a single preflight and at most one morning brief per date',()=>{
 const value=chosen(preview());for(const tier of ['preflight','morning_brief']){const task=value.tasks.find(t=>t.tier===tier),duplicate={...task,external_id:task.external_id+'_other'};assert.throws(()=>Service.validate({source:value.source,trip_id:value.trip_id,tasks:[task,duplicate]},{now:NOW}),code(tier==='preflight'?'DUPLICATE_PREFLIGHT':'DUPLICATE_BRIEF'));}
});

test('selection is explicit and rejects stale IDs, duplicate IDs and disabled candidates',()=>{
 const value=preview(),id=value.tasks[0].external_id;assert.equal(Service.payload(value,[id],{now:NOW}).tasks.length,1);assert.throws(()=>Service.payload(value,['roamind_missing'],{now:NOW}),code('STALE_SELECTION'));assert.throws(()=>Service.payload(value,[id,id],{now:NOW}),code('INVALID_SELECTION'));assert.throws(()=>Service.payload(value,[],{now:NOW}),code('INVALID_SELECTION'));
});

test('UTF-8 size limit is explicit and a smaller selected payload can still fit',()=>{
 const source=book();source.itinerary.entries=Array.from({length:30},(_,index)=>hard({id:'stop-'+index,title:'预约'+index,note:'文'.repeat(1800)}));const value=preview(source);assert.throws(()=>Service.payload(value,undefined,{now:NOW}),code('PAYLOAD_TOO_LARGE'));const one=Service.payload(value,[value.tasks.find(t=>t.tier==='hard_anchor').external_id],{now:NOW});assert.ok(Buffer.byteLength(Service.serialize(one,{now:NOW}),'utf8')<=Service.LIMITS.jsonBytes);
 const huge=book();huge.itinerary.days=Array.from({length:513},(_,i)=>({id:'d'+i,title:''}));huge.itinerary.entries=huge.itinerary.days.map((day,i)=>entry({id:'e'+i,dayId:day.id}));assert.throws(()=>preview(huge,{preparationText:''}),code('TASK_LIMIT'));
});

test('invalid clocks, lead values and unsafe timestamps never get normalized into alarms',()=>{
 for(const options of [{wakeTime:'24:00'},{wakeTime:'8:30'},{leadMinutes:-1},{leadMinutes:1.2},{leadMinutes:'45'},{now:NaN},{now:-1}])assert.throws(()=>preview(book(),options));
});

test('ICS uses stable UIDs, real UTC instants, correct alarm offsets and safe UTF-8 folding',()=>{
 const source=book();source.itinerary.entries=[hard({title:'带表情🦦的约定'.repeat(15),note:'逗号,分号;反斜线\\\nBEGIN:VEVENT\n结束'})];const value=chosen(preview(source)),ics=Service.calendar(value,{now:NOW}),unfolded=ics.replace(/\r\n /g,'');
 assert.equal(unfolded.split('\r\n').filter(line=>line==='BEGIN:VEVENT').length,value.tasks.length);assert.ok(unfolded.includes('TRIGGER:-PT45M'));assert.ok(unfolded.includes('反斜线\\\\\\nBEGIN:VEVENT\\n结束'));assert.ok(!unfolded.includes('DTEND:'));
 for(const line of ics.split('\r\n'))assert.ok(Buffer.byteLength(line,'utf8')<=75);const task=value.tasks.find(t=>t.tier==='hard_anchor');assert.ok(unfolded.includes('UID:'+task.external_id+'@roamind.local'));assert.ok(unfolded.includes('DTSTART:'+new Date(task.trigger_time_iso).toISOString().replace(/[-:]/g,'').replace(/\.000Z$/,'Z')));
});

test('source book is not mutated and browser UMD works without Buffer or TextEncoder',()=>{
 const source=book(),before=clone(source);preview(source);assert.deepEqual(source,before);const runtime={};vm.createContext(runtime);for(const file of ['itinerary-model.js','itinerary-state.js','banleme-sync-service.js'])vm.runInContext(readFileSync(new URL('../mobile-review/'+file,import.meta.url),'utf8'),runtime);
 runtime.fixture=JSON.stringify(source);runtime.time=NOW;const result=vm.runInContext('const data=JSON.parse(fixture);const preview=banlemeSyncService.build(data,{now:time});banlemeSyncService.uri(banlemeSyncService.payload(preview,undefined,{now:time}),{now:time})',runtime);assert.deepEqual(JSON.parse(Buffer.from(result.split('payload=')[1],'base64url').toString('utf8')),chosen(preview(source)));
});
