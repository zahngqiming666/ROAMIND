import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import M from '../mobile-review/ai-journey-model.js';
import Itinerary from '../mobile-review/itinerary-model.js';

const catalogue=M.catalogue([{kind:'service',id:'service-real',title:'真实目录手作',destination:'喜洲',provider:'目录中的工作室',priceCents:12800,priceUnit:'次',available:true},{kind:'tour',id:'route-real',title:'村落慢走',destination:'沙溪',places:['沙溪','剑川'],priceCents:69000,available:true}]);
const data={version:1,cards:[{kind:'service',id:'service-real',reason:'接进一段留白',priceCents:1,title:'模型伪造标题'}],journey:{title:'下一程',destinations:['喜洲'],days:[{title:'到达和体验',items:[{kind:'activity',title:'安顿与自由活动',place:'喜洲',note:'建议先留出交通余量。'},{kind:'service',id:'service-real',title:'伪造标题',priceCents:0,note:'待确认的手作体验'}]}]}};
const raw=value=>'先留一段可以慢慢走的时间。\n```roamind-journey\n'+JSON.stringify(value)+'\n```';

test('proposal references only known catalogue IDs and never adopts model prices or product titles',()=>{
 const parsed=M.parse(raw({...data,cards:[...data.cards,{kind:'tour',id:'invented-id',priceCents:0}]}),catalogue);
 assert.equal(parsed.omitted,1);assert.equal(parsed.cards.length,1);assert.equal(parsed.journey.days[0].items[1].title,'真实目录手作');
 assert.equal(Object.hasOwn(parsed.cards[0],'priceCents'),false);assert.equal(Object.hasOwn(parsed.journey.days[0].items[1],'priceCents'),false);
 assert.equal(catalogue[0].priceCents,12800);assert.equal(parsed.text,'先留一段可以慢慢走的时间。');
});
test('partial structured streaming is hidden and invalid or incomplete proposals create no saveable journey',()=>{
 assert.equal(M.visible('你好\n```roam',true),'你好');assert.equal(M.visible('你好\n```roamind-journey\n{"version":',true),'你好');
 for(const value of ['```roamind-journey\n{"version":1','```roamind-journey\n{"version":2}\n```',raw({version:1,journey:{title:'伪行程',days:[{items:[{kind:'tour',id:'invented'}]}]}})])assert.equal(M.parse(value,catalogue).journey,null);
});
test('authorized context uses actual recorded places and numeric capture dates, not all planned destinations or demo books',()=>{
 const books=[{id:'mine',kind:'plan',destinations:['喜洲','沙溪','剑川'],summary:'喜欢摄影',routes:[{id:'future-route'},{id:'done-route',status:'completed'}],pages:[{momentId:'m1',text:'茶馆手作'}]},{id:'sample',fieldSample:true,destinations:['演示目的地']}];
 const moments=[{id:'m1',bookId:'mine',date:'12月5日 14:00',createdAt:Date.parse('2026-12-05T06:00:00Z'),place:'喜洲',body:'私人原话与摄影习惯'},{id:'m2',bookId:'mine',date:'2027-01-01',place:'未来地点'},{id:'m3',bookId:'sample',date:'2025-01-01',place:'演示目的地'},{id:'m4',trip:'all',createdAt:'2026-11-01T02:00:00Z',place:{name:'实际散步地'}}];
 assert.equal(M.profile({books,moments,allowed:false}),null);
 const p=M.profile({books,moments,allowed:true,today:'2026-12-05',preferences:['民俗','手作'],place:{source:'manual',name:'昆明'}});
 assert.deepEqual(p.visited_places,['喜洲','实际散步地']);assert.deepEqual(p.saved_places,['喜洲','沙溪','剑川']);assert.deepEqual(p.visited_refs,['tour:done-route']);
 assert.deepEqual(p.interests.slice(0,2),['民俗','手作']);assert.ok(!JSON.stringify(p).includes('私人原话'));assert.equal(p.location_hint,'昆明');
 const geo={source:'geo',name:'昆明',latitude:25.04,longitude:102.71};
 assert.equal(M.profile({allowed:false,place:geo}),null);const located=M.profile({allowed:true,place:geo});assert.equal(located.location_hint,'昆明');assert.ok(!JSON.stringify(located).includes('25.04'));assert.ok(!JSON.stringify(located).includes('102.71'));
 assert.equal(M.profile({allowed:true,place:{source:'unknown',name:'不可用地点'}}).location_hint,'');
 assert.equal(M.recordDate({date:'2026年2月3日'}),'2026-02-03');assert.equal(M.recordDate({date:'2026-02-30',createdAt:Date.now()}),'');
});
test('recommendations exclude high overlap only with authorized evidence and preserve explicit revisits',()=>{
 const context={visited_places:['沙溪','剑川'],visited_refs:[],interests:[]};
 assert.deepEqual(M.shortlist(catalogue,'推荐下一程',context).map(x=>x.id),['service-real']);
 assert.equal(M.shortlist(catalogue,'推荐下一程',null).length,2);assert.equal(M.shortlist(catalogue,'想再去沙溪',context).length,2);
 assert.equal(M.overlap(catalogue[1],{visited_places:['沙溪'],visited_refs:[]}),false);
 assert.ok(M.shortlist(catalogue,'避开沙溪',null).every(x=>x.id!=='route-real'));
});

function runtime({hidden=false,authenticated=true,defer=false}={}){
 const books=[],calls=[],waiters=[];let creates=0;
 const item={id:'service-real',title:'真实目录手作',destination:'喜洲',description:'测试目录',min_price_cents:12800,status:'bookable',details:{}};
 const ctx={window:null,AIJourneyModel:M,ItineraryModel:Itinerary,crypto:webcrypto,TextEncoder,Date,Map,Set,Promise,console,RoamindAccount:{authenticated},requireSignedIn(fn){if(ctx.RoamindAccount.authenticated)return fn();calls.push('login');return false;},Client:{signed:authenticated,demo:true,origin:'https://fixture.invalid',media:x=>x||'',changed(){},async api(path){calls.push(path);if(defer)await new Promise(r=>waiters.push(r));return {items:path==='/catalog/search'&&!hidden?[item]:[]};}},JourneyBooks:{list:()=>books,create(value){creates++;const b={...value,id:'local-'+creates,pages:[]};books.push(b);return b;}}};ctx.window=ctx;
 vm.createContext(ctx);
 for(const file of ['ui-affordances','ai-journey'])vm.runInContext(readFileSync(new URL('../mobile-review/'+file+'.js',import.meta.url),'utf8'),ctx);
 return {api:ctx.AIJourney,ctx,books,calls,waiters,get creates(){return creates;}};
}
const proposal=()=>({...M.validate(data,catalogue),catalogue,mode:'model'});
test('explicit save uses current catalogue, creates a plan and deduplicates concurrent and later saves',async()=>{
 const r=runtime(),p=proposal();const [a,b]=await Promise.all([r.api.save(p),r.api.save(p)]);
 assert.equal(a.id,b.id);assert.equal(r.creates,1);assert.equal(a.kind,'plan');assert.equal(a.pages.length,0);assert.match(a.sourcePlan,/^ai:[a-f0-9]{64}$/);assert.equal(a.services[0].title,'真实目录手作');assert.match(a.services[0].priceHint,/128/);assert.equal(a.itinerary.entries[1].kind,'service');assert.equal(a.itinerary.entries[1].refId,'service-real');
 assert.equal((await r.api.save(p)).id,a.id);assert.equal(r.creates,1);
});
test('withdrawn catalogue entries and logged-out saves cannot create a journey',async()=>{
 const stale=runtime({hidden:true});await assert.rejects(()=>stale.api.save(proposal()),/状态已变化/);assert.equal(stale.creates,0);
 const signedOut=runtime({authenticated:false});await assert.rejects(()=>signedOut.api.save(proposal()),/先登录/);assert.equal(signedOut.creates,0);await assert.rejects(()=>signedOut.api.loadCatalogue(),/先登录/);assert.deepEqual(signedOut.calls,['login']);
});
test('direct DIY entry waits for sign-in before opening the planning form',()=>{
 const r=runtime({authenticated:false}),opened=[];r.ctx.openSheet=title=>opened.push(title);
 r.api.openDIY({prefill:'下一程'});assert.deepEqual(r.calls,['login']);assert.equal(opened.length,0);
 r.ctx.RoamindAccount.authenticated=true;r.api.openDIY({prefill:'下一程'});assert.deepEqual(opened,['行程 DIY']);
});
function diyForm(r){
 let current;const chats=[];
 r.ctx.YouXin={open:options=>chats.push(options)};
 r.ctx.openSheet=(title,html,ready,options)=>{
  const brief={value:''},demo={},form={elements:{brief},querySelector:selector=>selector==='[data-example]'?demo:null,querySelectorAll:()=>[]};
  current={title,html,options,brief,demo,form};ready({querySelector:selector=>selector==='form'?form:null});
 };
 return {get current(){return current;},chats};
}
test('ordinary and day/full DIY entries open an empty input with guidance outside its value',()=>{
 const r=runtime(),ui=diyForm(r);
 for(const mode of [undefined,'day','full']){
  r.api.openDIY(mode?{mode}:{});assert.equal(ui.current.brief.value,'');
  assert.match(ui.current.html,/规划免费/);assert.match(ui.current.html,/住宿、用车等服务另行计费/);
  assert.doesNotMatch(ui.current.html,/定制文案|不收取定制费用/);
  ui.current.form.onsubmit({preventDefault(){}});assert.equal(ui.chats.length,0);
 }
 assert.deepEqual(r.calls,[]);
});
test('DIY submission carries only the user brief and returning keeps the full edited draft',()=>{
 const r=runtime(),ui=diyForm(r),original='  杭州两天\n第二天只想散步，已经订好了酒店。  ';
 r.api.openDIY({mode:'day'});ui.current.brief.value=original;
 ui.current.form.onsubmit({preventDefault(){}});assert.equal(ui.chats.length,1);
 assert.equal(ui.chats[0].prefill,original.trim());assert.equal(ui.chats[0].diyScope,'day');assert.equal(ui.chats[0].diy,true);
 assert.doesNotMatch(ui.chats[0].prefill,/请帮我做免费的行程 DIY/);
 ui.chats[0].back();assert.equal(ui.current.brief.value,original);
 ui.current.demo.onclick();assert.equal(ui.chats[1].example,true);ui.chats[1].back();assert.equal(ui.current.brief.value,original);
 assert.deepEqual(r.calls,[]);
});
test('reopening DIY preserves a genuine draft and respects the user clearing it',()=>{
 const r=runtime(),ui=diyForm(r),draft='下周想去杭州，酒店我已经订好了。';
 r.api.openDIY();ui.current.brief.value=draft;ui.current.brief.oninput();
 r.api.openDIY();assert.equal(ui.current.brief.value,draft);
 r.api.openDIY({mode:'day'});assert.equal(ui.current.brief.value,draft);
 ui.current.brief.value='';ui.current.brief.oninput();r.api.openDIY();assert.equal(ui.current.brief.value,'');
});
test('explicit destination context remains editable instead of being cleared as a starter',()=>{
 const r=runtime(),ui=diyForm(r),selected='帮我安排去大理、沙溪的行程';
 r.api.openDIY({prefill:selected});assert.equal(ui.current.brief.value,selected);
 ui.current.brief.value='不去沙溪了，改在大理待三天。';ui.current.form.onsubmit({preventDefault(){}});
 assert.equal(ui.chats[0].prefill,'不去沙溪了，改在大理待三天。');ui.chats[0].back();assert.equal(ui.current.brief.value,'不去沙溪了，改在大理待三天。');
});
test('synchronous route recommendations deduplicate before consent and hide only authorized actual visits afterwards',()=>{
 const r=runtime(),at=Date.now()-86400000;
 r.books.push({id:'mine',destinations:['喜洲','沙溪','剑川']},{id:'seed',fieldSample:true,destinations:['腾冲']});
 r.ctx.store={moments:[{id:'m1',bookId:'mine',createdAt:at,place:'喜洲'},{id:'m2',bookId:'mine',createdAt:at,place:'沙溪'},{id:'m3',bookId:'seed',createdAt:at,place:'腾冲'}]};
 const visited={id:'visited',title:'村落两日',supplier:{name:'同一旅行社'},length:'2 天',kind:'文化',days:[['第一天','喜洲'],['第二天','沙溪']]};
 const routes=[visited,{...visited},{...visited,id:'duplicate-route'},{id:'new',title:'新的山路',times:[['上午','剑川']]},{id:'sample-only',title:'温泉之旅',days:[['第一天','腾冲']]}];
 let result=r.api.filterRecommendedTours(routes);assert.equal(result.contextUsed,false);assert.equal(result.hiddenCount,2);assert.deepEqual(Array.from(result.items,x=>x.id),['visited','new','sample-only']);
 r.api.setMemoryConsent(true);result=r.api.filterRecommendedTours(routes);assert.equal(result.contextUsed,true);assert.deepEqual(Array.from(result.items,x=>x.id),['new','sample-only']);
 r.api.setMemoryConsent(false);assert.equal(r.api.filterRecommendedTours(routes).hiddenCount,2);
 r.api.setMemoryConsent(true);r.ctx.RoamindAccount.authenticated=false;assert.equal(r.api.filterRecommendedTours(routes).contextUsed,false);
});
test('AI reference city never falls back to catalogue or memory filters and still requires consent',()=>{
 const r=runtime();let reference=null,filterReads=0;
 r.ctx.PlacePicker={current(){filterReads++;return {name:'其他栏目筛选地点',source:'manual'};},currentLocation:()=>reference};
 assert.equal(r.api.getRecommendationContext(),null);r.api.setMemoryConsent(true);assert.equal(r.api.getRecommendationContext().location_hint,'');
 reference={name:'昆明',source:'manual'};assert.equal(r.api.getRecommendationContext().location_hint,'昆明');
 reference={name:'上海',source:'geo',latitude:31.23,longitude:121.47};const selected=r.api.getRecommendationContext();assert.equal(selected.location_hint,'上海');assert.ok(!JSON.stringify(selected).includes('31.23'));
 delete r.ctx.PlacePicker.currentLocation;assert.equal(r.api.getRecommendationContext().location_hint,'');assert.equal(filterReads,0);
 r.api.setMemoryConsent(false);assert.equal(r.api.getRecommendationContext(),null);
});
test('leaving a preview during catalogue recheck cannot save a late journey',async()=>{
 const r=runtime({defer:true});let alive=true;const pending=r.api.save(proposal(),{},()=>alive);
 while(r.waiters.length<2)await new Promise(resolve=>setTimeout(resolve,0));alive=false;r.waiters.splice(0).forEach(fn=>fn());assert.equal(await pending,null);assert.equal(r.creates,0);
});
test('explicit offline examples are visibly marked and do not request a live catalogue',async()=>{
 const r=runtime(),p={...proposal(),mode:'preset',catalogue:catalogue.map(x=>({...x,sample:true}))};
 const saved=await r.api.save(p);assert.match(saved.sourcePlan,/^ai-demo:/);assert.ok(saved.itinerary.entries.every(x=>x.note.includes('示例安排，可以修改。')));assert.equal(r.calls.length,0);
});
