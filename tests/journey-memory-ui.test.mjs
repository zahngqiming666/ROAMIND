import test from 'node:test';
import assert from 'node:assert/strict';
const memory=await import('../web/journey-memory.js').catch(error=>{if(error.code==='ERR_MODULE_NOT_FOUND')return {};throw error;});

test('media import requires an explicit date decision and never treats file modification time as occurrence',()=>{
 assert.equal(typeof memory.confirmedImportPayload,'function');const values={confirmed:true,timezone:'Asia/Shanghai',time_precision:'unknown',media_ids:['real-media'],text:'原样的说明  ',lastModified:Date.now()};const payload=memory.confirmedImportPayload(values);assert.equal(payload.local_date,null);assert.equal(payload.occurred_at,null);assert.equal(payload.visibility,'private');assert.equal(payload.text,'原样的说明  ');assert.equal(Object.hasOwn(payload,'lastModified'),false);assert.throws(()=>memory.confirmedImportPayload({...values,confirmed:false}),/确认/);assert.throws(()=>memory.confirmedImportPayload({...values,timezone:''}),/时区/);assert.throws(()=>memory.confirmedImportPayload({...values,media_ids:[]}),/附件/);
 const day=memory.confirmedImportPayload({...values,time_precision:'day',local_date:'2024-02-29'});assert.equal(day.local_date,'2024-02-29');assert.equal(day.occurred_at,null);
});

test('reopening a media import preserves editable fields but always requires a fresh date confirmation',()=>{assert.equal(typeof memory.initialImportValues,'function');const value=memory.initialImportValues({text:'尚未保存的说明',confirmed:true,time_precision:'day',local_date:'2024-02-29'},'Asia/Shanghai');assert.equal(value.text,'尚未保存的说明');assert.equal(value.local_date,'2024-02-29');assert.equal(value.confirmed,false);const next=memory.initialImportValues(null,'Asia/Shanghai');assert.equal(next.confirmed,false);assert.equal(next.time_precision,'unknown');assert.equal(next.local_date,undefined);});

test('an export download uses an exact same-origin task path and rechecks revocation before exposing a Blob',async()=>{
 assert.equal(typeof memory.createMemoryExportClient,'function');const calls=[];let reads=0;const item={id:'export-1',status:'ready',version:1,format:'zip',url:'/api/v1/journey-exports/export-1/download'};const client=memory.createMemoryExportClient({getOwner:()=> 'me',api:async(path,method,body)=>{calls.push({path,method,body});reads++;return {item:reads===1?item:{...item,status:'revoked'}};},fetchBlob:async(path,owner)=>{assert.equal(path,item.url);assert.equal(owner,'me');return new Blob(['ZIP']);}});await assert.rejects(()=>client.download('export-1'),/撤销|失效/);assert.equal(reads,2);
});

test('export requests reject JSON media bundles and account switches cannot produce a downloadable file',async()=>{
 assert.equal(typeof memory.createMemoryExportClient,'function');let owner='a',sent=0;const client=memory.createMemoryExportClient({getOwner:()=>owner,api:async()=>{sent++;return {item:{id:'x',status:'ready',format:'json',url:'/api/v1/journey-exports/x/download'}};},fetchBlob:async()=>{owner='b';return new Blob(['{}']);}});await assert.rejects(()=>client.create({format:'json',include_media:true}),/JSON|媒体/);assert.equal(sent,0);await assert.rejects(()=>client.download('x'),/账号/);assert.equal(sent,1);
});

test('export task URLs cannot redirect an authenticated download to another origin or task',async()=>{
 for(const url of ['https://other.invalid/file','/api/v1/journey-exports/other/download','/api/v1/journey-exports/x/download?token=secret']){const client=memory.createMemoryExportClient?.({getOwner:()=> 'me',api:async()=>({item:{id:'x',status:'ready',format:'json',url}}),fetchBlob:async()=>{throw new Error('UNSAFE_FETCH');}});assert.ok(client);await assert.rejects(()=>client.download('x'),/地址/);}
});

test('five-condition search uses literal escaped parameters and does not invent dates for approximate records',()=>{
 assert.equal(typeof memory.memorySearchQuery,'function');const result=new URLSearchParams(memory.memorySearchQuery({text:'100%_原文',place:'海边',emotion:'舍不得',companion:'家人',from:'2024-02-29',to:'2024-03-01',precision:'day'}));assert.equal(result.get('text'),'100%_原文');assert.equal(result.get('companion'),'家人');assert.equal(result.get('from'),'2024-02-29');assert.throws(()=>memory.memorySearchQuery({from:'2023-02-29'}),/日期/);const year=new URLSearchParams(memory.memorySearchQuery({year:'2024',precision:'month'}));assert.equal(year.has('from'),false);assert.equal(year.get('year'),'2024');
});

test('an arrangement shows current sources separately from author notes, while deleted sources never leak old prose',()=>{
 assert.equal(typeof memory.arrangementMarkup,'function');const view={id:'arr',version:2,title:'整理稿',status:'draft',mode:'deterministic_v1',generated_at:'2026-11-05T00:00:00Z',source_state:'deleted',notes:'我的整理备注',entries:[{moment_id:'deleted',note:'自己的补充'},{moment_id:'changed',note:''}],sources:[{moment_id:'deleted',source_version:1,status:'deleted',moment:{text:'PRIVATE_REMOVED_PROSE'}},{moment_id:'changed',source_version:1,status:'changed',moment:{id:'changed',text:'现在的原记录',version:2,media_ids:[]}}]};const html=memory.arrangementMarkup(view);assert.doesNotMatch(html,/PRIVATE_REMOVED_PROSE|jx-memory-accept/);assert.match(html,/现在的原记录/);assert.match(html,/自己的补充/);assert.match(html,/来源已修改|来源有变化/);assert.match(html,/#moment\/changed/);assert.match(html,/确定性整理/);
});

test('annual counts describe recorded evidence instead of mileage, popularity or completed travel',()=>{
 assert.equal(typeof memory.yearSummaryMarkup,'function');const html=memory.yearSummaryMarkup({year:2024,summary:{moment_count:4,recorded_days:2,journey_count:1,place_count:3,media_count:2},definitions:{}});assert.match(html,/有记录的日子/);assert.match(html,/地点标签/);assert.doesNotMatch(html,/公里|最爱|热度|真实走过|undefined|NaN/);
});
test('the current memories open directly while alternate date controls are disclosed on demand',async()=>{
 memory.initJourneyMemory({state:{me:{customer:{id:'me'}}},api:async()=>({date:'2026-11-05',timezone:'Asia/Shanghai',items:[],unknown_year_count:0})});const html=await memory.journeyMemoryPage('memories',['memories']);assert.match(html,/<details class="jx-memory-date-tool"><summary>/);assert.match(html,/查看其他日期/);assert.match(html,/id="jx-memory-today-form"/);assert.doesNotMatch(html,/<details class="jx-memory-date-tool" open/);
});

test('saving Memory settings explicitly sends independent consent and quiet time without old marketing preferences',async()=>{
 const calls=[],values={learning_enabled:{checked:false},notifications_enabled:{checked:true},quiet_enabled:{checked:true},quiet_start:{value:'22:00'},quiet_end:{value:'22:00'},timezone:{value:'Asia/Shanghai'},places:{value:'海边、山里'},interests:{value:'步行'},excluded_places:{value:'机场'}};
 memory.initJourneyMemory({state:{me:{customer:{id:'me'}}},api:async(path,method,body)=>{calls.push({path,method,body});return {item:{version:2}};},toast(){},render:async()=>{}});const form={id:'jx-memory-settings-form',dataset:{owner:'me',version:'1'},elements:{namedItem:name=>values[name]},querySelector:()=>null};assert.equal(await memory.journeyMemorySubmit(form),true);assert.equal(calls[0].path,'/journey-memory/settings');assert.deepEqual(calls[0].body,{version:1,learning_enabled:false,notifications_enabled:true,quiet_enabled:true,quiet_start:'22:00',quiet_end:'22:00',timezone:'Asia/Shanghai',preferences:{places:['海边','山里'],interests:['步行'],excluded_places:['机场']}});assert.doesNotMatch(JSON.stringify(calls),/\/me\/preferences|location_consent|history_enabled/);
});

test('a refreshed independent arrangement cannot fall back to cached source prose after deletion',async()=>{
 let gone=false;memory.initJourneyMemory({state:{me:{customer:{id:'me'}}},api:async()=>{if(gone)throw Object.assign(new Error('not found'),{status:404});return {item:{id:'m',version:1,title:'PRIVATE_TITLE',source_state:'current',status:'draft',entries:[],sources:[]}};}});assert.match(await memory.journeyMemoryPage('memory',['memory','m']),/PRIVATE_TITLE/);gone=true;const next=await memory.journeyMemoryPage('memory',['memory','m']);assert.doesNotMatch(next,/PRIVATE_TITLE|jx-memory-accept/);assert.match(next,/已删除|无权/);
});

test('switching the visible record collection clears hidden selections instead of silently arranging another page',async()=>{
 let writes=0;memory.initJourneyMemory({state:{me:{customer:{id:'me'}}},toast(){},api:async(path,method)=>{if(method==='POST'){writes++;throw new Error('unexpected selection');}return path.includes('/years/')?{year:2024,summary:{},items:[{id:'year-record',text:'年度记录'}]}:{items:[{id:'search-record',text:'搜索记录'}],total:1};}});await memory.journeyMemoryPage('memory-search',['memory-search']);const form={id:'jx-memory-create-form',dataset:{owner:'me'},elements:{namedItem:()=>({value:''})},querySelector:()=>null,querySelectorAll:()=>[]};memory.journeyMemoryInput({name:'moment_ids',value:'search-record',checked:true,closest:selector=>selector==='form'?form:null});await memory.journeyMemoryPage('memory-year',['memory-year','2024']);await memory.journeyMemorySubmit(form);assert.equal(writes,0);
});
