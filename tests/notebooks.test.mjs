import test from 'node:test';
import assert from 'node:assert/strict';
import {buildNotebooks,notebookDays} from '../web/notebook-model.js';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as notebookModel from '../web/notebook-model.js';
import {initNotebooks,notebookPage} from '../web/notebooks-ui.js';
function nativeModule(file,DateType=Date){const moduleBox={exports:{}};vm.runInNewContext(readFileSync(new URL('../miniprogram/utils/'+file+'.js',import.meta.url),'utf8'),{module:moduleBox,Date:DateType,require:name=>{if(name==='./notebook-model')return nativeModule('notebook-model',DateType);if(name==='./navigation')return nativeModule('navigation',DateType);throw Error('Unexpected native import '+name)},wx:{navigateTo(){},switchTab(){}}});return moduleBox.exports}
const nativeFactory=nativeModule('notebooks');
function nativePage(mode,request,options={}){const p=nativeFactory(mode,{request});p.data=JSON.parse(JSON.stringify(p.data));p.options=options;p.setData=x=>Object.assign(p.data,x);return p}
test('every real DIY request and trip context forms one stable notebook; AI handoff does not',()=>{const input={requests:[{id:'r1',destination:'大理',details:{adults:2}},{id:'chat',details:{source:'ai_handoff'}},{id:'multi-turn-chat',details:{source:'ai_dialogue_handoff'}}],contexts:[{id:'c1',destination:'丽江'}],quotes:[{id:'q1',request_id:'r1',total_cents:50000}],orders:[{id:'o1',request_id:'r1'}],plans:[{id:'p1',request_id:'r1',revision:1},{id:'p2',request_id:'r1',revision:2}],demands:[{id:'d1',trip_context_id:'c1'},{id:'unlinked'}],bookings:[{id:'b1',demand_id:'d1'},{id:'b2',demand_id:'unlinked'}]};const books=buildNotebooks(input);assert.equal(books.length,2);const r=books.find(x=>x.key==='request:r1'),c=books.find(x=>x.key==='context:c1');assert.equal(r.quotes[0].id,'q1');assert.equal(r.plans[0].id,'p2');assert.equal(c.bookings.length,1);assert.equal(c.bookings[0].id,'b1');assert.deepEqual(buildNotebooks(input).map(x=>[x.key,x.color]),books.map(x=>[x.key,x.color]))});
test('calendar pages distinguish unconfirmed plans from actual bookings and do not invent activities',()=>{const book=buildNotebooks({requests:[{id:'r1',start_date:'2026-12-20',end_date:'2026-12-22'}]})[0];const pages=notebookDays(book,[{id:'pi1',title:'计划看日落',starts_at:'2026-12-20T10:00:00Z',details:{}}],[]);assert.equal(pages.length,3);assert.equal(pages[0].date,'2026-12-20');assert.equal(pages[0].items[0].source,'plan');assert.equal(pages[1].items.length,0);assert.equal(pages[2].items.length,0)});
test('undated notebooks keep real service dates and long notebooks remain reachable after day 60',()=>{const book=buildNotebooks({contexts:[{id:'c1'}],demands:[{id:'d',trip_context_id:'c1',service_date:'2026-12-21',place:'酒店'}],bookings:[{id:'b',demand_id:'d',starts_at:'2026-12-21T02:00:00Z',status:'confirmed'}]})[0];const pages=notebookDays(book,[],[]);assert.equal(pages.length,1);assert.equal(pages[0].items[0].source,'service');assert.equal(pages[0].items[0].status,'confirmed');const long=buildNotebooks({requests:[{id:'long',start_date:'2026-01-01',end_date:'2026-12-31'}]})[0];assert.equal(notebookDays(long,[],[]).length,365);const later=notebookDays(long,[],[{id:'late',date:'2026-12-31'}],{offset:364,limit:10});assert.equal(later.length,1);assert.equal(later[0].date,'2026-12-31');assert.equal(later[0].number,365);assert.equal(later[0].items[0].id,'late')});
test('notebook pagination includes real dated events outside its declared date range',()=>{const book=buildNotebooks({requests:[{id:'range',start_date:'2026-06-02',end_date:'2026-06-03'}]})[0];const events=[{id:'before',date:'2026-06-01'},{id:'after',date:'2026-06-05'}];const page=notebookDays(book,[],events,{offset:2,limit:2});assert.deepEqual(page.map(x=>[x.date,x.number]),[['2026-06-03',3],['2026-06-05',4]]);assert.equal(page[1].items[0].id,'after');assert.throws(()=>notebookDays(book,[],events,{offset:-1,limit:2}));assert.throws(()=>notebookDays(book,[],events,{limit:0}))});
test('native notebook uses the same projection and pages without creating orders or altering reservations',async()=>{const calls=[];const request=async(path,method)=>{calls.push({path,method});if(path==='/me/trip-requests')return {items:[{id:'r1',destination:'大理',start_date:'2026-12-20',end_date:'2026-12-21'}]};return {items:[]}};const p=nativePage('reader',request,{line:'request',id:'r1'});await p.load();assert.equal(p.data.error,'');assert.equal(p.data.pageCount,4);assert.equal(p.data.active.kind,'overview');p.turn({currentTarget:{dataset:{step:1}}});assert.equal(p.data.active.date,'2026-12-20');assert.equal(p.data.active.items.length,0);p.choosePage({detail:{value:p.data.pageOptions.findIndex(x=>x.pageIndex===3)}});assert.equal(p.data.active.kind,'records');assert(calls.every(x=>!x.method||x.method==='GET'))});
test('native notebook rejects an id absent from the current personal collections',async()=>{const p=nativePage('reader',async()=>({items:[]}),{line:'request',id:'someone-else'});await p.load();assert.equal(p.data.book,null);assert.match(p.data.error,/不存在|当前账号/)});
test('shared native and web notebook models stay identical',()=>{const input={requests:[{id:'one',destination:'大理',start_date:'2026-12-20',end_date:'2026-12-22'}],contexts:[{id:'context',destination:'丽江'}]};assert.equal(JSON.stringify(nativeModule('notebook-model').buildNotebooks(input)),JSON.stringify(buildNotebooks(input)))});
test('an actual ordered booking supersedes its draft plan entry rather than duplicating the day',()=>{const b=buildNotebooks({requests:[{id:'r'}]})[0];const pages=notebookDays(b,[{id:'draft',booking_id:'b1',starts_at:'2026-12-20T01:00:00Z'}],[{id:'ordered',booking_id:'b1',date:'2026-12-20',status:'confirmed'}]);assert.equal(pages[0].items.length,1);assert.equal(pages[0].items[0].id,'ordered');assert.equal(pages[0].items[0].source,'order')});

test('notebook day metadata reports complete year 9999 span while generating one selected day',()=>{
 assert.equal(typeof notebookModel.notebookDayPage,'function');
 const b=buildNotebooks({requests:[{id:'long',start_date:'0001-01-01',end_date:'9999-12-31'}]})[0];
 assert.deepEqual(notebookModel.notebookDayPage(b,[],[{id:'last',date:'9999-12-31'}],{offset:3652058,limit:1}),{items:[{date:'9999-12-31',number:3652059,items:[{id:'last',date:'9999-12-31',source:'order'}]}],total:3652059,next_offset:null});
 assert.equal(notebookModel.notebookDayPage(b,[],[],{offset:60,limit:1}).next_offset,61);
 assert.equal(notebookModel.notebookDayPage(b,[],[],{offset:Number.MAX_SAFE_INTEGER,limit:1}).items.length,0);
 const native=nativeModule('notebook-model');
 assert.equal(JSON.stringify(native.notebookDayPage(b,[],[],{offset:3652058,limit:1})),JSON.stringify(notebookModel.notebookDayPage(b,[],[],{offset:3652058,limit:1})));
});

function limitedDate(){let generated=0;return class extends Date{toISOString(){assert.ok(++generated<=10,'reader eagerly generated more than its selected date');return super.toISOString()}}}
function longRequest(path){return Promise.resolve({items:path==='/me/trip-requests'?[{id:'long-reader',destination:'长旅程',start_date:'0001-01-01',end_date:'9999-12-31'}]:[]})}

test('native year 9999 reader keeps bounded setData, absolute next/previous and picker navigation',async()=>{
 const p=nativeModule('notebooks',limitedDate())('reader',{request:longRequest});
 p.data=JSON.parse(JSON.stringify(p.data));p.options={line:'request',id:'long-reader',page:'3652059'};p.setData=patch=>Object.assign(p.data,patch);
 await p.load();assert.equal(p.data.error,'');assert.equal(p.data.pageCount,3652061);assert.equal(p.data.pageIndex,3652059);assert.equal(p.data.active.date,'9999-12-31');
 assert.ok(p.data.pageOptions.length<=7);assert.ok(JSON.stringify(p.data).length<12000);
 p.turn({currentTarget:{dataset:{step:1}}});assert.equal(p.data.active.kind,'records');assert.equal(p.data.pageIndex,3652060);
 p.turn({currentTarget:{dataset:{step:-1}}});assert.equal(p.data.active.date,'9999-12-31');
 const overview=p.data.pageOptions.findIndex(x=>x.pageIndex===0);p.choosePage({detail:{value:overview}});assert.equal(p.data.active.kind,'overview');
 const last=p.data.pageOptions.findIndex(x=>x.pageIndex===3652059);p.choosePage({detail:{value:last}});assert.equal(p.data.active.date,'9999-12-31');
});

test('web year 9999 reader renders one day with absolute page count and stable legacy links',async()=>{
 initNotebooks({state:{me:{customer:{id:'long-reader-user'}}},api:longRequest,esc:x=>String(x??''),icon:()=>'',time:x=>x,label:x=>x,btn:()=>'',money:()=>'',needLogin:()=>''});
 const RealDate=globalThis.Date;globalThis.Date=limitedDate();let html;
 try{html=await notebookPage(['notebook','request','long-reader','3652059'])}finally{globalThis.Date=RealDate}
 assert.ok(html.length<12000);assert.match(html,/3652060 \/ 3652061/);assert.match(html,/第 3652059 天/);
 assert.match(html,/#notebook\/request\/long-reader\/3652058/);assert.match(html,/#notebook\/request\/long-reader\/3652060/);
 assert.ok((html.match(/aria-current="page"/g)||[]).length===1);
});
