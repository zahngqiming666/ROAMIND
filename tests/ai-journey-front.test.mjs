import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {webcrypto,createHash} from 'node:crypto';
import M from '../mobile-review/ai-journey-model.js';
import Itinerary from '../mobile-review/itinerary-model.js';
import Services from '../mobile-review/ai-service-suggestions.js';

const fixture={version:1,intent:'plan',journey:{title:'下一程',destinations:['喜洲'],days:[{title:'留白',items:[{kind:'activity',title:'田野慢走',place:'喜洲',note:'给自己留一点时间'}]}]}};
const raw=value=>'这份安排可以继续聊着调整。\n```roamind-journey\n'+JSON.stringify(value)+'\n```';
function runtime({now,timeZone}={}){
 const books=[],calls=[];let available=true,creates=0,memory=false;
 const TestDate=now===undefined?Date:class extends Date{constructor(...args){super(...(args.length?args:[now]));}static now(){return now;}};
 const TestIntl=timeZone?{NumberFormat:Intl.NumberFormat,DateTimeFormat:(...args)=>{const formatter=new Intl.DateTimeFormat(...args);return {resolvedOptions:()=>({...formatter.resolvedOptions(),timeZone})};}}:Intl;
 const ctx={window:null,AIJourneyModel:M,AIServiceSuggestions:Services,ItineraryModel:Itinerary,crypto:webcrypto,TextEncoder,Intl:TestIntl,Date:TestDate,Map,WeakMap,Set,Promise,console,RoamindAccount:{authenticated:true},requireSignedIn(fn){return ctx.RoamindAccount.authenticated?fn():false},Client:{signed:false,demo:true,origin:'https://fixture.invalid',profile:()=>({id:'fixture-owner'}),media:x=>x||'',changed(){},async deviceModel(action){calls.push('model:'+action);return {memory_consent:memory}},async aiRequest(){return {memory_consent:memory}},async api(path){calls.push(path);return {items:path==='/catalog/search'&&available?[{id:'real-service',title:'目录茶席',destination:'喜洲',description:'测试目录',min_price_cents:9800,status:'bookable',details:{}}]:[]}}},JourneyBooks:{list:()=>books,get:id=>books.find(b=>b.id===id),planVersion:id=>JSON.stringify(books.find(b=>b.id===id)),create(data){creates++;const b={...data,id:'local-'+creates,pages:[]};books.push(b);return b},revisePlan(){throw Error('unexpected revision target')}}};ctx.window=ctx;
 vm.createContext(ctx);
 vm.runInContext(readFileSync(new URL('../mobile-review/ui-affordances.js',import.meta.url),'utf8'),ctx);
 vm.runInContext(readFileSync(new URL('../mobile-review/ai-journey.js',import.meta.url),'utf8'),ctx);
 return {api:ctx.AIJourney,ctx,books,calls,get creates(){return creates},setAvailable:value=>{available=value},setMemory:value=>{memory=value}};
}
const proposal=r=>r.api.complete(raw(fixture),{catalogue:[]},{});

test('short follow-up uses structured raw history, caches directory only, and always rereads memory permission',async()=>{
 const r=runtime(),messages=[{role:'user',text:'去喜洲一天'},{role:'assistant',raw:raw(fixture),text:'这份安排可以继续聊着调整。',status:'complete'}];
 const first=await r.api.prepare('就周六吧',{device:true,messages});
 assert.equal(first.request.journey_mode,true);assert.equal(first.request.conversation_context.active_plan.days[0].items[0].title,'田野慢走');assert.equal(first.history.length,2);assert.ok(first.request.client_time_zone);assert.equal(first.request.current_clock,undefined);
 await r.api.prepare('其他不变',{device:true,messages});assert.equal(r.calls.filter(x=>x==='/catalog/search').length,1);assert.equal(r.calls.filter(x=>x==='/tours').length,1);assert.equal(r.calls.filter(x=>x==='model:settings').length,2);
 r.ctx.RoamindAccount.authenticated=false;await assert.rejects(()=>r.api.loadCatalogue(),/先登录/);assert.equal(r.calls.filter(x=>x==='/catalog/search').length,1);
});

test('withdrawing memory permission removes contextual answers and plan from the next request',async()=>{
 const r=runtime(),p=proposal(r),messages=[{role:'assistant',text:'私有偏好对应的回答',proposal:p,contextual:true,status:'complete'}];r.setMemory(true);const allowed=await r.api.prepare('接着说',{device:true,messages});assert.ok(allowed.request.conversation_context.active_plan);r.setMemory(false);const revoked=await r.api.prepare('接着说',{device:true,messages});assert.equal(revoked.request.conversation_context.active_plan,undefined);assert.equal(revoked.history.length,0);assert.equal(revoked.request.authorized_preferences,undefined);
});

test('saving rechecks catalogue despite an earlier cache and refuses withdrawn products',async()=>{
 const r=runtime(),prepared=await r.api.prepare('推荐茶席',{device:true}),data={version:1,intent:'plan',journey:{title:'一天',destinations:['喜洲'],days:[{title:'喝茶',items:[{kind:'service',id:'real-service'}]}]}};
 const p=r.api.complete(raw(data),prepared,{});assert.equal(p.journey.days[0].items[0].title,'目录茶席');r.setAvailable(false);await assert.rejects(()=>r.api.save(p),/状态已变化/);assert.equal(r.creates,0);assert.equal(r.calls.filter(x=>x==='/catalog/search').length,2);
});

test('new empty protocol fields keep the existing 2.1.2 saved-plan fingerprint',async()=>{
 const r=runtime(),p=proposal(r),oldJourney={title:p.journey.title,destinations:p.journey.destinations,days:p.journey.days};
 const hash=createHash('sha256').update(JSON.stringify({mode:'model',journey:oldJourney})).digest('hex'),existing={id:'already-saved',sourcePlan:'ai:'+hash,title:'用户后来改过的名称',pages:[]};r.books.push(existing);
 const saved=await r.api.save(p,{title:'不能创建重复行程'});assert.equal(saved.id,'already-saved');assert.equal(saved.title,'用户后来改过的名称');assert.equal(r.creates,0);
});

test('unknown references cannot turn into an apparently complete smaller saved plan',async()=>{
 const r=runtime(),data=structuredClone(fixture);data.journey.days[0].items.push({kind:'service',id:'invented-id'});const p=r.api.complete(raw(data),{catalogue:[]},{});assert.equal(p.omitted,1);assert.ok(p.journey);await assert.rejects(()=>r.api.save(p),/尚未核实/);assert.equal(r.creates,0);
});

test('both native and gateway incomplete flags prohibit a trusted full-plan overwrite',async()=>{
 for(const result of [{active_plan_incomplete:true},{journey:{active_plan_incomplete:true}}]){
  const r=runtime(),data={...fixture,intent:'revise'},p=r.api.complete(raw(data),{catalogue:[],revisionTarget:{id:'original',title:'原行程',expected:'snapshot'},dialogue:{version:1}},result);await assert.rejects(()=>r.api.save(p),/没有拿到完整/);assert.equal(r.creates,0);
 }
});

test('model-supplied book identifiers never create a trusted revision target',async()=>{
 const r=runtime(),data={...fixture,intent:'revise',bookId:'must-not-update',revisionTarget:{id:'must-not-update'},journey:{...fixture.journey,bookId:'must-not-update'}};r.books.push({id:'must-not-update',title:'现有手账',pages:[{text:'必须保留'}]});const p=r.api.complete(raw(data),{catalogue:[]},{});const saved=await r.api.save(p);assert.equal(saved.id,'local-1');assert.equal(r.books[0].title,'现有手账');assert.equal(r.books[0].pages[0].text,'必须保留');
});


test('Honolulu device date accepts its current day while China is already tomorrow',async()=>{
 const r=runtime({now:Date.parse('2030-12-05T07:00:00Z'),timeZone:'Pacific/Honolulu'}),p=proposal(r);
 assert.equal(r.api.toBook(p,{startDate:'2030-12-04'},[]).startDate,'2030-12-04');
 assert.throws(()=>r.api.toBook(p,{startDate:'2030-12-03'},[]),/今天或之后/);
 const prepared=await r.api.prepare('明天出发',{device:true});assert.equal(prepared.request.client_time_zone,'Pacific/Honolulu');
});

test('revising an already-started journey can retain its original date but cannot move to another past day',()=>{
 const r=runtime({now:Date.parse('2030-12-05T07:00:00Z'),timeZone:'Pacific/Honolulu'}),data={...fixture,intent:'revise'},prepared={catalogue:[],revisionTarget:{id:'existing',title:'已开始的行程',expected:JSON.stringify({startDate:'2030-11-20'})},dialogue:{version:1}};
 const p=r.api.complete(raw(data),prepared,{});
 assert.equal(r.api.toBook(p,{startDate:'2030-11-20'},[]).startDate,'2030-11-20');
 assert.throws(()=>r.api.toBook(p,{startDate:'2030-11-21'},[]),/今天或之后/);
 assert.equal(r.api.toBook(p,{startDate:'2030-12-04'},[]).startDate,'2030-12-04');
});

test('copying a proposal keeps the confirmed departure date and constraints',()=>{
 const r=runtime(),data={...fixture,journey:{...fixture.journey,startDate:'2031-05-10',brief:['每人预算800元'],assumptions:['交通单独核实']}};
 const p=r.api.complete(raw(data),{catalogue:[]},{}),copy=r.api.copyText({text:'这是一份建议',proposal:p});
 assert.match(copy,/出发日：2031-05-10/);assert.match(copy,/出行要求：每人预算800元/);assert.match(copy,/其他条件：交通单独核实/);assert.match(copy,/田野慢走/);
});

test('a destination in ordinary travel chat can receive an actual-directory service card without a protocol block',async()=>{
 const r=runtime(),prepared=await r.api.prepare('这次去喜洲一天',{device:true,session:'casual',turnId:'one'}),p=r.api.complete('留点时间在街巷慢慢走。',prepared);
 assert.equal(p.serviceSuggestion.items.length,1);assert.equal(p.serviceSuggestion.items[0].id,'real-service');assert.equal(p.serviceSuggestion.sample,false);assert.equal(p.invalid,false);assert.equal(p.journey,null);assert.equal(r.creates,0);
 assert.match(r.api.copyText({text:p.text,proposal:p}),/目录茶席/);
});

test('new service offers stop after an explicit refusal, and retained plan references remain usable',async()=>{
 const r=runtime(),first=await r.api.prepare('这次去喜洲一天',{device:true,session:'refuse',turnId:'one'}),p=r.api.complete('慢慢走就好。',first);
 const messages=[{role:'user',text:'这次去喜洲一天'},{role:'assistant',text:'慢慢走就好。',proposal:p,status:'complete'}];
 const next=await r.api.prepare('暂不安排',{device:true,session:'refuse',turnId:'two',messages});
 assert.equal(next.catalogue.filter(x=>x.kind==='service').length,0);assert.equal(r.api.complete('好的，先按自己的节奏走。',next),null);assert.equal(r.creates,0);
});

test('saving a shown proposal transfers its recommendation memory to the app-owned book',async()=>{
 const r=runtime(),prepared=await r.api.prepare('想去喜洲一天',{device:true,session:'save-offer',turnId:'one'}),p=r.api.complete(raw(fixture),prepared);
 assert.equal(p.serviceSuggestion.items[0].id,'real-service');const saved=await r.api.save(p,{title:'用户改过的标题'});
 const follow=await r.api.prepare('接着安排这一程',{device:true,session:'opened-from-itinerary',turnId:'two',bookId:saved.id});
 assert.equal(follow.catalogue.filter(x=>x.kind==='service').length,0);assert.equal(follow.activeBookId,saved.id);assert.equal(follow.request.conversation_context.active_plan.title,'用户改过的标题');assert.equal(r.creates,1);
});

test('only an existing app-selected book establishes a revision target and opening does not mutate it',async()=>{
 const r=runtime(),book=await r.api.save(proposal(r)),before=JSON.stringify(book);
 const prepared=await r.api.prepare('请帮我安排这些服务：目录茶席，其他安排保持不变',{device:true,session:'selected',turnId:'one',bookId:book.id});
 assert.equal(prepared.activeBookId,book.id);assert.equal(prepared.revisionTarget.expected,before);assert.equal(prepared.request.conversation_context.active_plan.title,book.title);assert.equal(JSON.stringify(book),before);assert.equal(r.creates,1);
 await assert.rejects(()=>r.api.prepare('接着安排',{device:true,bookId:'deleted-book'}),/已不在本机/);
});

test('passive itinerary catalogue access does not open a sign-in prompt or call the network for visitors',async()=>{
 const r=runtime();r.ctx.RoamindAccount.authenticated=false;let prompts=0;r.ctx.requireSignedIn=()=>{prompts++};
 const loaded=await r.api.loadCatalogue({passive:true});assert.equal(loaded.items.length,0);assert.equal(prompts,0);assert.equal(r.calls.length,0);
});

test('an app-selected saved empty itinerary remains complete context while model empty proposals cannot be saved',async()=>{
 const r=runtime(),book={id:'manual-empty',kind:'plan',title:'沙溪慢行',destinations:['沙溪'],startDate:'2031-05-10',routes:[],services:[],pages:[],itinerary:{days:[{id:'day-1',title:''}],entries:[]}};r.books.push(book);
 const prepared=await r.api.prepare('请帮我安排这项服务',{device:true,bookId:book.id,session:'empty',turnId:'one'});
 assert.equal(prepared.dialogue.active_plan.saved,true);assert.equal(prepared.dialogue.active_plan.days.length,1);assert.equal(prepared.dialogue.active_plan.days[0].items.length,0);assert.equal(prepared.dialogue.active_plan_incomplete,undefined);assert.equal(prepared.revisionTarget.id,book.id);
 const empty={version:1,intent:'revise',journey:{title:'不能保存空回复',destinations:['沙溪'],days:[{title:'一天',items:[]}],saved:true}};
 const p=r.api.complete(raw(empty),prepared);assert.equal(p.journey,null);assert.equal(p.invalid,true);await assert.rejects(()=>r.api.save(p),/完整|尚未/);assert.equal(r.books.length,1);assert.equal(book.title,'沙溪慢行');
 for(const saved of [false,'true',1,undefined])assert.equal(M.sanitizeDialogue({version:1,active_plan:{...prepared.dialogue.active_plan,saved}}).active_plan,undefined);
});
