/* Module 1 on the actual staged Android client. Schedule/state/storage, form
   guards and capture are production JS. The Android bridge is synthetic;
   no launcher widget is pinned and no external app is opened. */
const {chromium}=require(process.env.ROAMIND_QA_PLAYWRIGHT||'playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const assets=path.resolve(process.env.ROAMIND_QA_ASSETS||'work/qa/assets'),root=path.join(assets,'client'),out=path.resolve(process.env.ROAMIND_ITINERARY_QA_OUT||'work/qa/itinerary-state');
const trip='module1-qa-trip',key='roamind.journal-studio.v1.'+trip;
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2','.ttf':'font/ttf','.mp4':'video/mp4'};
const report={revision:process.env.ROAMIND_QA_REVISION||'',scope:'Actual staged itinerary, state model, local storage, form guard and moment capture; synthetic native bridge only.',results:[],pageErrors:[],externalRequests:[]};
const server=http.createServer((req,res)=>{try{const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname),base=name.startsWith('/journal/')?assets:root,file=path.resolve(base,'.'+(name==='/'?'/index.html':name));if(!file.startsWith(base+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())throw Error('missing');res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});fs.createReadStream(file).pipe(res)}catch{res.writeHead(404).end()}});

function bridge(){
 const key='roamind.journal-studio.v1.module1-qa-trip';
 if(!localStorage.getItem(key)){
  const soft=(id,dayId,title)=>({id,dayId,title,kind:'activity',refId:'',time:'',place:'大理',note:'',leg:'plan',node_type:'flex_pool',exact_time:null,fuzzy_slot:'afternoon',status:'pending',updated_at:1});
  const book={id:'module1-qa-trip',trip:'module1-qa-trip',kind:'plan',title:'大理随缘清单',startDate:'2031-12-31',destinations:['大理'],template:'lake',routes:[{id:'qa-route',title:'去大理站',place:'大理站'}],services:[],pages:[],visibility:'private',itinerary:{days:[{id:'d1',title:'今天慢慢走'},{id:'d2',title:'明天再看看'}],entries:[soft('soft-a','d1','午后散步'),{id:'hard-a',dayId:'d1',title:'去车站',kind:'route',refId:'qa-route',time:'10:30',place:'大理站',note:'从北门进站',leg:'departure'},soft('soft-b','d1','喝一杯茶'),{...soft('last-a','d2','次日预约'),node_type:'hard_anchor',time:'09:15',exact_time:'09:15',fuzzy_slot:'anytime'},soft('unassigned','','还没选日期的书店')]} };
  const other={...book,id:'module1-other',trip:'module1-other',title:'另一次旅行',routes:[],itinerary:{days:[{id:'other-day',title:''}],entries:[]}};
  localStorage.setItem(key,JSON.stringify(book));localStorage.setItem('roamind.journal-studio.v1.module1-other',JSON.stringify(other));
  localStorage.setItem('roamind.client.v2',JSON.stringify({moments:[],captureLibrary:{active:'unrelated-draft',items:{'unrelated-draft':{id:'unrelated-draft',created:1,modified:1,body:'其他行程的未完成草稿',trip:'module1-other',bookId:'module1-other',bookTitle:'另一次旅行',visibility:'private',attachments:[],cursor:0}}}}));localStorage.setItem('roamind.client.legacy-v1','1');
 }
 window.__qaReady=false;window.__qaNative=[];window.__qaSaved=[];
 window.__qaProfile={base:'',demo:true,demoSigned:true,signed:false,name:'Module 1 界面测试',fixed:false};
 window.addEventListener('roamind:moment-saved',event=>window.__qaSaved.push(structuredClone(event.detail)));
 window.AndroidClient={profile:()=>JSON.stringify(window.__qaProfile),ready(){window.__qaReady=true},stopAdvice(){},reloadProfile(){},request(id,action,json){
  const args=JSON.parse(json);window.__qaNative.push({action,args});let result={ok:true,items:[]};
  if(action==='legacy')result={books:[],moments:[]};
  // Module 2 reads owner-bound queues before projecting a fresh snapshot.
  if(action==='widgets'&&['read-deltas','read-inbox'].includes(args[0]))result={owner:window.YouyouDrafts.currentOwner(),items:[]};
  if(action==='device-model'&&args[0]==='settings')result={has_key:false,memory_consent:false,providers:{deepseek:{has_key:false},qwen:{has_key:false}}};
  setTimeout(()=>window.roamindResult(id,true,result),0);
 }};
}
async function ready(p){await p.waitForFunction(()=>window.__qaReady&&window.ItineraryState&&window.JourneyBooks&&RoamindAccount.authenticated&&!document.documentElement.hasAttribute('data-roamind-boot'))}
async function open(p){await p.evaluate(()=>enterPlan('module1-qa-trip'));await p.locator('[data-itinerary-view="'+trip+'"]').waitFor()}
async function book(p){return p.evaluate(()=>structuredClone(JourneyBooks.get('module1-qa-trip')))}
async function plan(p){return p.evaluate(()=>ItineraryState.read(JourneyBooks.get('module1-qa-trip')))}
async function item(p,id){return (await plan(p)).entries.find(e=>e.id===id)}
const stateButton=(p,id,action)=>p.locator('[data-it-state-entry="'+id+'"][data-it-set-state="'+action+'"]');
const entryButton=(p,id)=>p.locator('[data-it-entry="'+id+'"]');
async function add(p){await p.locator('[data-it-add]').click();await p.locator('[data-it-entry-form]').waitFor()}
async function save(p){await p.locator('[data-it-entry-form] [type=submit]').click();await p.waitForFunction(()=>!document.querySelector('#ltDialog').open)}
async function keepDraft(p){await p.locator('#ltClose').click();await p.locator('[data-exit=draft]').click();await p.waitForFunction(()=>!document.querySelector('#ltDialog').open)}
async function layout(p,label){
 for(const viewport of [{width:320,height:740},{width:390,height:844},{width:844,height:390}]){
  await p.setViewportSize(viewport);await p.waitForTimeout(80);
  const geometry=await p.evaluate(()=>({viewport:innerWidth,page:document.documentElement.scrollWidth,pane:document.querySelector('.it-pane').getBoundingClientRect().height,buttons:[...document.querySelectorAll('.it-state-actions button')].map(b=>{const r=b.getBoundingClientRect();return {width:r.width,height:r.height,nested:!!b.parentElement.closest('button')}})}));
  assert.ok(geometry.page<=geometry.viewport+1,'page must fit width');assert.ok(geometry.pane>100,'itinerary retains a scrolling area');assert.ok(geometry.buttons.every(b=>b.width>=44&&b.height>=44&&!b.nested),'state controls must be independent 44px targets');await p.screenshot({path:path.join(out,label+'-'+viewport.width+'x'+viewport.height+'.png')});
 }
}

(async()=>{
 fs.mkdirSync(out,{recursive:true});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,executablePath:process.env.ROAMIND_QA_BROWSER,args:['--no-sandbox','--disable-dev-shm-usage']});
 async function run(name,work){
  if(process.env.ROAMIND_ITINERARY_QA_ONLY&&!name.includes(process.env.ROAMIND_ITINERARY_QA_ONLY))return;
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',timezoneId:'Asia/Shanghai'});await context.addInitScript(bridge);const p=await context.newPage();p.setDefaultTimeout(12000);await p.clock.install({time:new Date('2031-12-31T08:00:00+08:00')});
  p.on('pageerror',error=>report.pageErrors.push({name,message:error.message}));p.on('dialog',dialog=>dialog.accept());await context.route('**/*',route=>{const url=new URL(route.request().url());if(/^https?:$/.test(url.protocol)&&url.origin!==origin){report.externalRequests.push({name,origin:url.origin});return route.abort()}return route.continue()});
  try{await p.goto(origin);await ready(p);await open(p);await work(p);report.results.push({name,pass:true});console.log('PASS '+name)}catch(error){report.results.push({name,pass:false,error:error.stack});console.log('FAIL '+name+': '+error.message);await p.screenshot({path:path.join(out,name+'-FAILED.png')}).catch(()=>{})}finally{await context.close()}
 }
 try{
  await run('new-entry-defaults-to-flex-without-time',async p=>{
   await p.waitForFunction(()=>window.widgetBridge?.status().lastSnapshot?.trip_id==='module1-qa-trip');
   await add(p);const form=p.locator('[data-it-entry-form]');assert.equal(await form.locator('[name=fixed]').isChecked(),false);assert.equal(await form.locator('[name=time]').isDisabled(),true);assert.equal(await form.locator('[data-it-time-field]').isVisible(),false);assert.equal(await form.locator('[name=fuzzySlot]').inputValue(),'anytime');await form.locator('[name=title]').fill('想去时再去的咖啡店');await save(p);const entry=(await plan(p)).entries.find(e=>e.title==='想去时再去的咖啡店');assert.equal(entry.node_type,'flex_pool');assert.equal(entry.status,'pending');assert.equal(entry.time,'');assert.equal(entry.exact_time,null);assert.equal(entry.day_index,1);assert.ok(entry.updated_at>0);await p.reload();await ready(p);await open(p);assert.equal((await item(p,entry.id)).node_type,'flex_pool');
  });
  await run('fixed-time-is-opt-in-and-validates-before-save',async p=>{
   const before=(await plan(p)).entries.length;await add(p);const f=p.locator('[data-it-entry-form]');await f.locator('[name=title]').fill('固定预约');await f.locator('[name=fixed]').check();assert.equal(await f.locator('[name=time]').getAttribute('required'),'');assert.equal(await f.locator('[name=fuzzySlot]').isDisabled(),true);await f.locator('[type=submit]').click();assert.equal((await plan(p)).entries.length,before);assert.equal(await f.isVisible(),true);await f.locator('[name=time]').fill('12:30');await f.locator('[name=place]').fill('北门集合');await f.locator('.it-extra summary').first().click();await f.locator('[name=address]').fill('苍山路 18 号北入口');await save(p);let entry=(await plan(p)).entries.find(e=>e.title==='固定预约');assert.equal(entry.node_type,'hard_anchor');assert.equal(entry.exact_time,'12:30');assert.equal(entry.time,'12:30');assert.equal(entry.location_name,'北门集合');assert.equal(entry.address,'苍山路 18 号北入口');await entryButton(p,entry.id).click();await p.locator('[name=fixed]').uncheck();await p.locator('[name=fuzzySlot]').selectOption('evening');await save(p);entry=await item(p,entry.id);assert.equal(entry.node_type,'flex_pool');assert.equal(entry.exact_time,null);assert.equal(entry.time,'');assert.equal(entry.fuzzy_slot,'evening');
  });
  await run('done-strikethrough-three-second-prompt-and-restore',async p=>{
   const before=await item(p,'soft-a');await stateButton(p,'soft-a','done').click();assert.equal((await item(p,'soft-a')).status,'done');assert.ok((await item(p,'soft-a')).updated_at>before.updated_at);assert.match(await entryButton(p,'soft-a').locator('strong').evaluate(el=>getComputedStyle(el).textDecorationLine),/line-through/);assert.match(await p.locator('#ltToast').innerText(),/顺手记个片刻/);assert.ok(await p.locator('#ltToast button').evaluate(el=>parseFloat(getComputedStyle(el).minHeight)>=44));await p.waitForFunction(()=>window.widgetBridge?.status().lastSnapshot?.items.some(e=>e.id==='soft-a'&&e.status==='done'));await p.clock.runFor(2000);assert.ok(await p.locator('#ltToast button').count());await p.clock.runFor(1100);assert.equal(await p.locator('#ltToast').innerText(),'');await stateButton(p,'soft-a','pending').click();assert.equal((await item(p,'soft-a')).status,'pending');assert.doesNotMatch(await entryButton(p,'soft-a').locator('strong').evaluate(el=>getComputedStyle(el).textDecorationLine),/line-through/);
  });
  await run('done-capture-opens-fresh-private-draft-for-this-trip',async p=>{
   const before=await p.evaluate(()=>store.moments.length);await stateButton(p,'soft-a','done').click();await p.locator('#ltToast button').click();await p.locator('#pcBody').waitFor();assert.equal(await p.locator('#pcBody').inputValue(),'');assert.equal(await p.locator('[data-cs-private]').isChecked(),true);assert.match(await p.locator('[data-cs-trip-toggle]').innerText(),/大理随缘清单/);assert.equal(await p.evaluate(()=>store.moments.length),before);assert.equal(await p.evaluate(()=>store.captureLibrary.items['unrelated-draft'].body),'其他行程的未完成草稿');await p.locator('#pcBody').fill('散完步，坐下来记一阵风。');await p.locator('[data-cs-publish]').click();await p.waitForFunction(()=>window.__qaSaved.length===1);const saved=await p.evaluate(()=>window.__qaSaved[0].record);assert.equal(saved.bookId,trip);assert.equal(saved.trip,trip);assert.equal(saved.visibility,'private');assert.equal((await item(p,'soft-a')).status,'done');
  });
  await run('skip-sinks-with-neutral-style-and-restores',async p=>{
   await stateButton(p,'soft-a','skipped').click();const order=await p.locator('.it-timeline [data-it-entry]').evaluateAll(nodes=>nodes.map(n=>n.dataset.itEntry));assert.equal(order.at(-1),'soft-a');assert.equal((await item(p,'soft-a')).status,'skipped');assert.ok(await entryButton(p,'soft-a').evaluate(el=>Number(getComputedStyle(el).opacity)<1));assert.doesNotMatch(await p.locator('.it-plan').innerText(),/逾期/);assert.equal(await stateButton(p,'soft-a','pending').isEnabled(),true);await stateButton(p,'soft-a','pending').click();assert.equal((await item(p,'soft-a')).status,'pending');assert.equal(await entryButton(p,'soft-a').evaluate(el=>getComputedStyle(el).opacity),'1');
  });
  await run('postpone-last-day-clears-fixed-time-and-undo-restores',async p=>{
   await p.locator('[data-it-day=d2]').click();const before=await item(p,'last-a');await stateButton(p,'last-a','postpone').click();const moved=await item(p,'last-a'),schedule=await plan(p);assert.equal(moved.day_index,3);assert.equal(schedule.days.length,3);assert.equal(await p.evaluate(()=>ItineraryModel.dateFor('2031-12-31',2)),'2032-01-02');assert.equal(moved.node_type,'flex_pool');assert.equal(moved.status,'pending');assert.equal(moved.time,'');assert.equal(moved.exact_time,null);assert.equal(moved.postponed_from_day,2);await p.locator('#ltToast button').click();const restored=await item(p,'last-a');assert.equal(restored.dayId,before.dayId);assert.equal(restored.node_type,before.node_type);assert.equal(restored.exact_time,before.exact_time);assert.equal(restored.status,before.status);
  });
  await run('postpone-persists-and-stale-undo-keeps-later-edit',async p=>{
   await stateButton(p,'soft-a','postpone').click();await p.evaluate(()=>{const b=JourneyBooks.get('module1-qa-trip'),s=ItineraryState.read(b),entry=s.entries.find(e=>e.id==='soft-a');entry.title='稍后修改的新安排';entry.updated_at++;if(!JourneyBooks.saveItinerary(b.id,s))throw Error('fixture edit failed')});await p.locator('#ltToast button').click();assert.equal((await item(p,'soft-a')).title,'稍后修改的新安排');assert.equal((await item(p,'soft-a')).day_index,2);assert.match(await p.locator('#ltToast').innerText(),/变化|更新|重新|撤销/);await p.reload();await ready(p);await open(p);await p.locator('[data-it-day=d2]').click();assert.equal(await entryButton(p,'soft-a').isVisible(),true);assert.equal((await item(p,'soft-a')).postponed_from_day,1);
  });
  await run('checkbox-time-and-order-survive-form-draft-reopen',async p=>{
   await add(p);await p.locator('[name=title]').fill('还没写完的预约');await p.locator('[name=fixed]').check();await p.locator('[name=time]').fill('11:20');await p.locator('.it-extra summary').first().click();await p.locator('[name=address]').fill('入口处见');await p.locator('[name=position]').selectOption('hard-a');await keepDraft(p);await p.reload();await ready(p);await open(p);await add(p);assert.equal(await p.locator('[name=fixed]').isChecked(),true);assert.equal(await p.locator('[name=time]').inputValue(),'11:20');assert.equal(await p.locator('[name=time]').isEnabled(),true);assert.equal(await p.locator('[name=position]').inputValue(),'hard-a');assert.equal(await p.locator('[name=address]').inputValue(),'入口处见');await p.locator('[name=fixed]').uncheck();await p.locator('[name=fuzzySlot]').selectOption('morning');await keepDraft(p);await add(p);assert.equal(await p.locator('[name=fixed]').isChecked(),false);assert.equal(await p.locator('[name=time]').isDisabled(),true);assert.equal(await p.locator('[name=fuzzySlot]').inputValue(),'morning');await save(p);const entry=(await plan(p)).entries.find(e=>e.title==='还没写完的预约');assert.equal(entry.node_type,'flex_pool');assert.equal(entry.exact_time,null);
  });
  await run('editing-completed-legacy-route-preserves-state-and-source',async p=>{
   assert.equal((await item(p,'hard-a')).node_type,'hard_anchor');await stateButton(p,'hard-a','done').click();const before=await item(p,'hard-a');await entryButton(p,'hard-a').click();await p.locator('[name=title]').fill('车站预约已确认');await save(p);const next=await item(p,'hard-a');assert.equal(next.status,'done');assert.equal(next.kind,'route');assert.equal(next.refId,'qa-route');assert.equal(next.leg,'departure');assert.equal(next.exact_time,'10:30');assert.ok(next.updated_at>before.updated_at);assert.equal((await book(p)).routes[0].id,'qa-route');
  });
  await run('storage-failure-does-not-claim-or-paint-success',async p=>{
   const before=await book(p);await p.evaluate(()=>{const write=Storage.prototype.setItem;window.__qaRestore=()=>Storage.prototype.setItem=write;Storage.prototype.setItem=function(key,value){if(key==='roamind.journal-studio.v1.module1-qa-trip')throw new DOMException('Full','QuotaExceededError');return write.call(this,key,value)}});await stateButton(p,'soft-a','done').click();assert.equal((await item(p,'soft-a')).status,'pending');assert.deepEqual(await book(p),before);assert.match(await p.locator('#ltToast').innerText(),/未能|空间/);assert.equal(await p.locator('#ltToast button').count(),0);await p.evaluate(()=>window.__qaRestore());await stateButton(p,'soft-a','done').click();assert.equal((await item(p,'soft-a')).status,'done');
  });
  await run('old-account-toast-and-controls-cannot-write',async p=>{
   await stateButton(p,'soft-a','postpone').click();const after=await book(p);await p.evaluate(()=>Object.assign(window.__qaProfile,{signed:true,owner:'different-owner',demo:false,demoSigned:false}));await p.locator('#ltToast button').click();assert.deepEqual(await book(p),after);assert.match(await p.locator('#ltToast').innerText(),/账号已变化/);await stateButton(p,'soft-b','done').click();assert.deepEqual(await book(p),after);assert.equal(await p.locator('#ltToast button').count(),0);
  });
  await run('small-screens-and-unassigned-entry-keep-controls-usable',async p=>{
   await layout(p,'three-state-itinerary');await p.locator('[data-it-tab=pending]').click();assert.equal(await stateButton(p,'unassigned','postpone').isDisabled(),true);assert.match(await stateButton(p,'unassigned','postpone').getAttribute('title'),/选择日期/);await entryButton(p,'unassigned').click();await p.locator('[name=dayId]').selectOption('d1');await save(p);assert.equal((await item(p,'unassigned')).day_index,1);assert.equal(await stateButton(p,'unassigned','postpone').isEnabled(),true);
  });
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({passed:report.results.filter(r=>r.pass).length,total:report.results.length,pageErrors:report.pageErrors,externalRequests:report.externalRequests.length}));if(report.results.some(r=>!r.pass)||report.pageErrors.length||report.externalRequests.length)process.exitCode=1;}
})().catch(error=>{console.error(error);server.close();process.exitCode=1});
