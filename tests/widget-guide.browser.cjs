/* Production staged guide, modal stack, plan creation/AI confirmation, widget
   snapshot/inbox, localStorage and IndexedDB. Only Android/launcher/AI transport
   is synthetic; no real launcher is pinned, and no external request is made. */
const {chromium}=require(process.env.ROAMIND_QA_PLAYWRIGHT||'playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const assets=path.resolve(process.env.ROAMIND_QA_ASSETS||'work/qa/assets'),root=path.join(assets,'client'),out=path.resolve(process.env.ROAMIND_WIDGET_QA_OUT||'work/qa/widget-guide');
const trip='guide-trip',prefix='roamind.journal-studio.v1.',local='roamind.client.v2';
const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jVZkAAAAASUVORK5CYII=';
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2','.ttf':'font/ttf','.mp4':'video/mp4'};
const report={revision:process.env.ROAMIND_QA_REVISION||'',scope:'Actual staged guide, modal stack, confirmed AI plan creation, widget inbox, snapshot and browser stores. Synthetic Android/launcher/AI transport only; no real launcher pin, camera, microphone or external API.',assets_sha256:{},results:[],pageErrors:[],externalRequests:[],measurements:[]};
for(const file of ['client.js','client.css'])report.assets_sha256[file]=crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex');
const server=http.createServer((req,res)=>{try{const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname),base=name.startsWith('/journal/')?assets:root,file=path.resolve(base,'.'+(name==='/'?'/index.html':name));if(!file.startsWith(base+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())throw Error('missing');res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});fs.createReadStream(file).pipe(res)}catch{res.writeHead(404).end()}});

function nativeFixture(){
 if(!localStorage.getItem('roamind.qa.widget-seeded')){
  const base={id:'guide-trip',trip:'guide-trip',kind:'plan',title:'大理慢慢走',startDate:'2031-12-31',destinations:['大理'],template:'lake',routes:[],services:[],pages:[],visibility:'private',itinerary:{days:[{id:'day-1',title:'湖边一天'},{id:'day-2',title:'古城一天'}],entries:[{id:'walk-1',dayId:'day-1',kind:'activity',refId:'',title:'湖边散步',place:'洱海',time:'',note:'',node_type:'flex_pool',exact_time:null,fuzzy_slot:'afternoon',status:'pending',updated_at:1}]}};
  localStorage.setItem('roamind.journal-studio.v1.guide-trip',JSON.stringify(base));localStorage.setItem('roamind.journal-studio.v1.guide-other',JSON.stringify({...base,id:'guide-other',trip:'guide-other',title:'另一趟独立行程',startDate:'2032-01-02'}));
  localStorage.setItem('roamind.client.v2',JSON.stringify({moments:[]}));localStorage.setItem('roamind.client.legacy-v1','1');localStorage.setItem('roamind.qa.widget-seeded','1');
 }
 window.__qaReady=false;window.__wgCalls=[];window.__wgEvents=[];window.__wgJobs=[];window.__wgPins=[];window.__wgPending=[];window.__wgPinStates={};window.__wgCounts={board:0,quick:0};window.__wgMode='requested';window.__wgSupported=true;window.__wgStatusFail=false;window.__wgSyncFail=false;window.__wgAckFail=0;window.__wgHoldSync=false;window.__wgHoldPin=false;window.__wgHoldInbox=false;
 window.__qaProfile={base:'',demo:true,demoSigned:true,signed:false,name:'桌面控件浏览器测试',fixed:false};
 const currentOwner=()=>JSON.stringify(['',window.__qaProfile.signed?window.__qaProfile.owner:'local-demo',!!window.__qaProfile.signed,!!window.__qaProfile.demo,!!window.__qaProfile.demoSigned]);
 window.__wgInbox=JSON.parse(sessionStorage.getItem('qa.native.inbox')||'[]');window.__wgDeltas=JSON.parse(sessionStorage.getItem('qa.native.deltas')||'[]');
 window.__wgSetInbox=items=>{window.__wgInbox=items;sessionStorage.setItem('qa.native.inbox',JSON.stringify(items));};window.__wgSetDeltas=items=>{window.__wgDeltas=items;sessionStorage.setItem('qa.native.deltas',JSON.stringify(items));};
 window.addEventListener('roamind:journey-created',event=>window.__wgEvents.push(structuredClone(event.detail)));
 window.AndroidClient={profile:()=>JSON.stringify(window.__qaProfile),ready(){window.__qaReady=true;},stopAdvice(){},reloadProfile(){},request(id,action,json){
  const args=JSON.parse(json),done=value=>setTimeout(()=>window.roamindResult(id,true,structuredClone(value)),0),fail=message=>setTimeout(()=>window.roamindResult(id,false,message),0);
  if(action==='legacy')return done({books:[],moments:[]});
  if(action==='device-model'){
   if(args[0]==='generate'){window.__wgJobs.push({id,turn:args[2],body:args[1]});return;}
   return done({has_key:true,memory_consent:false,providers:{deepseek:{has_key:true,base_url:'https://api.deepseek.com',model:'deepseek-flash'},qwen:{has_key:false}}});
  }
  if(action!=='widgets')return done({ok:true,items:[]});
  const [operation,payload]=args,call={operation,payload:structuredClone(payload||{}),at:Date.now()};window.__wgCalls.push(call);
  if(operation==='pin-status'){
   if(window.__wgStatusFail)return fail('桌面状态暂时不可用');
   const result={supported:window.__wgSupported,board_count:window.__wgCounts.board,quick_count:window.__wgCounts.quick};
   if(payload?.request_id){result.request_id=window.__wgWrongRequest?'other-request':payload.request_id;result.state=window.__wgPinStates[payload.request_id]||'requested';result.requested=true;}
   return done(result);
  }
  if(operation==='pin'){
   const request_id='pin-'+(window.__wgPins.length+1),kind=payload.kind;window.__wgPins.push({request_id,kind});window.__wgPinStates[request_id]=window.__wgMode;
   const result={supported:window.__wgSupported,requested:!['failed','cancelled'].includes(window.__wgMode),request_id,state:window.__wgMode==='cancelled'?'failed':window.__wgMode};
   if(window.__wgMode==='pinned')window.__wgCounts[kind]++;
   if(window.__wgHoldPin){window.__wgPending.push({operation,id,result});return;}return done(result);
  }
  if(operation==='sync'){
   if(window.__wgSyncFail)return fail('模拟桌面存储失败，原件仍在本机');
   if(window.__wgHoldSync){window.__wgPending.push({operation,id,result:{ok:true}});return;}
   window.__wgSnapshot=structuredClone(payload);return done({ok:true});
  }
  if(operation==='read-deltas')return done({owner:currentOwner(),items:window.__wgDeltas});
  if(operation==='read-inbox'){
   const result={owner:currentOwner(),items:structuredClone(window.__wgInbox)};
   if(window.__wgHoldInbox){window.__wgPending.push({operation,id,result});return;}return done(result);
  }
  if(operation==='read-media'){const data=atob(window.__wgMedia[payload.id]);return done({mime:'image/png',length:data.length,data:btoa(data.slice(payload.offset,payload.offset+65536))});}
  if(operation==='ack-deltas'||operation==='ack-inbox'){
   call.saved=JSON.parse(localStorage.getItem('roamind.client.v2'));call.book=JSON.parse(localStorage.getItem('roamind.journal-studio.v1.guide-trip'));
   if(window.__wgAckFail>0){window.__wgAckFail--;return fail('模拟 ACK 中断');}
   const ids=payload.ids,finish=()=>{if(operation==='ack-deltas')window.__wgSetDeltas(window.__wgDeltas.filter(row=>!ids.includes(row.id)));else window.__wgSetInbox(window.__wgInbox.filter(row=>!ids.includes(row.id)));done({ok:true});};
   const photos=operation==='ack-inbox'?call.saved.moments.filter(m=>m.file&&ids.includes(m.desktopCaptureId)):[];
   if(photos.length){
    Promise.resolve(db()).then(database=>Promise.all(photos.map(m=>new Promise((resolve,reject)=>{
     const request=database.transaction('clips').objectStore('clips').get(m.file);request.onsuccess=()=>resolve({file:m.file,size:request.result?.size||0,type:request.result?.type||''});request.onerror=()=>reject(request.error);
    })))).then(files=>{call.files=files;finish();}).catch(error=>fail(error.message));return;
   }
   return finish();
  }
  return done({ok:true});
 }};
 window.__wgRelease=(operation,override)=>{const i=window.__wgPending.findIndex(row=>row.operation===operation);if(i<0)return false;const row=window.__wgPending.splice(i,1)[0];window.roamindResult(row.id,true,override||row.result);return true;};
}

async function ready(p){await p.waitForFunction(()=>window.__qaReady&&window.WidgetGuide&&window.widgetInbox&&window.widgetBridge&&RoamindAccount.authenticated&&!document.documentElement.hasAttribute('data-roamind-boot'));await p.evaluate(()=>widgetBridge.syncTodaySnapshot());}
async function calls(p,operation){return p.evaluate(operation=>window.__wgCalls.filter(row=>row.operation===operation),operation);}
const guide=p=>p.locator('[data-widget-guide]'),pin=(p,kind)=>p.locator('[data-widget-pin="'+kind+'"]'),state=(p,kind)=>p.locator('[data-widget-step="'+kind+'"]');
async function open(p,id=trip){await p.evaluate(bookId=>WidgetGuide.open({bookId}),id);await guide(p).waitFor();await p.waitForFunction(()=>!document.querySelector('[data-widget-guide-refresh]').disabled);}
async function close(p){await p.locator('[data-widget-guide-close]').click();await p.waitForFunction(()=>!document.querySelector('[data-widget-guide]'));}
async function planCreate(p,title='新的周末行程'){
 await p.evaluate(()=>enterPlan());await p.locator('[data-pi-create]').click();await p.locator('.pi-create [name=title]').fill(title);await p.locator('.pi-create [name=places]').fill('大理');await p.locator('.pi-create [type=submit]').click();await p.locator('[data-widget-offer]').waitFor();return p.locator('[data-widget-offer]').getAttribute('data-widget-offer');
}
async function localData(p){return p.evaluate(()=>JSON.parse(localStorage.getItem('roamind.client.v2')));}
async function capture(p,id,kind='text'){return p.evaluate(({id,kind})=>({version:1,id,kind,text:kind==='photo'?'':'桌面原话，请保留。',captured_at:Date.now()-60000,local_date:'2031-12-31',timezone:'Asia/Shanghai',trip_id:'guide-trip',day_index:1,visibility:'private'}),{id,kind});}
async function layout(p,label){
 for(const viewport of [{width:320,height:740},{width:390,height:844},{width:844,height:390}]){
  await p.setViewportSize(viewport);const m=await p.evaluate(()=>{const d=document.querySelector('[data-widget-guide]'),body=d.querySelector('.wg-body'),r=d.getBoundingClientRect();return {width:innerWidth,height:innerHeight,page:document.documentElement.scrollWidth,dialog:{x:r.x,y:r.y,right:r.right,bottom:r.bottom},body:{width:body.clientWidth,scroll:body.scrollWidth,height:body.clientHeight},buttons:[...d.querySelectorAll('button,select,summary')].filter(e=>e.getClientRects().length).map(e=>{const r=e.getBoundingClientRect();return {width:r.width,height:r.height}})};});
  assert.ok(m.page<=m.width+1&&m.body.scroll<=m.body.width+1);assert.ok(m.dialog.x>=-1&&m.dialog.y>=-1&&m.dialog.right<=m.width+1&&m.dialog.bottom<=m.height+1);assert.ok(m.body.height>70);assert.ok(m.buttons.every(b=>b.width>=44&&b.height>=44));report.measurements.push({label,...m});await p.screenshot({path:path.join(out,label+'-'+viewport.width+'x'+viewport.height+'.png')});
 }
}

(async()=>{
 fs.mkdirSync(out,{recursive:true});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,executablePath:process.env.ROAMIND_QA_BROWSER,args:['--no-sandbox','--disable-dev-shm-usage']});
 async function run(name,fn){
  if(process.env.ROAMIND_WIDGET_QA_ONLY&&!process.env.ROAMIND_WIDGET_QA_ONLY.split(',').some(part=>name.includes(part)))return;
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',timezoneId:'Asia/Shanghai'});await context.addInitScript(nativeFixture);const p=await context.newPage();p.setDefaultTimeout(12000);await p.clock.install({time:new Date('2031-12-31T08:00:00+08:00')});
  p.on('pageerror',error=>report.pageErrors.push({name,error:error.message}));await context.route('**/*',route=>{const url=new URL(route.request().url());if(/^https?:$/.test(url.protocol)&&url.origin!==origin){report.externalRequests.push({name,origin:url.origin});return route.abort();}return route.continue();});
  try{await p.goto(origin);await ready(p);await fn(p);report.results.push({name,pass:true});console.log('PASS '+name);}
  catch(error){report.results.push({name,pass:false,error:error.stack});console.error('FAIL '+name+': '+error.message);await p.screenshot({path:path.join(out,name+'-FAILED.png')}).catch(()=>{});}
  finally{await context.close();}
 }
 try{
  await run('new-plan-only-offers-within-live-modal-until-click',async p=>{
   const id=await planCreate(p);assert.ok(id);assert.equal((await calls(p,'pin')).length,0);assert.equal((await calls(p,'pin-status')).length,0);assert.equal(await guide(p).count(),0);
   assert.equal(await p.locator('[data-widget-offer]').evaluate(e=>!!e.closest('dialog[open]')&&!e.closest('form')),true);await p.locator('[data-widget-offer-open]').click();await guide(p).waitFor();assert.equal(await p.locator('[data-widget-guide-trip]').inputValue(),id);assert.equal((await calls(p,'pin')).length,0);assert.equal(await p.locator('.pi-create [name=title]').inputValue(),'新的周末行程');await close(p);assert.equal(await p.locator('.pi-create [data-pi-open]').isVisible(),true);assert.equal(await p.locator('#ltDialog').evaluate(e=>e.open),true);
  });
  await run('dismiss-does-not-reoffer-duplicates-reloads-or-imports',async p=>{
   const id=await planCreate(p);await p.locator('[data-widget-offer-dismiss]').click();await p.evaluate(id=>{WidgetGuide.start();window.dispatchEvent(new CustomEvent('roamind:journey-created',{detail:{bookId:id}}));},id);await p.clock.runFor(5);assert.equal(await p.locator('[data-widget-offer]').count(),0);await p.reload();await ready(p);await p.evaluate(id=>WidgetGuide.offer(id),id);await p.clock.runFor(5);assert.equal(await p.locator('[data-widget-offer]').count(),0);
   const created=await p.evaluate(()=>{const shared=JourneyBooks.create({kind:'plan',title:'朋友的行程',sourcePlan:'shared:widget_shared_123'});const migration=JourneyBooks.create({kind:'plan',title:'迁移旧行程',widgetPrompt:false});const bad=JourneyBooks.create({kind:'plan',title:''});return {shared:shared.id,migration:migration.id,bad,sample:WidgetGuide.offer('dianxi')};});await p.clock.runFor(5);assert.equal(await p.locator('[data-widget-offer]').count(),0);assert.equal(created.bad,null);assert.equal(created.sample,false);assert.equal((await p.evaluate(()=>window.__wgEvents)).length,0);assert.equal((await calls(p,'pin')).length,0);
  });
  await run('confirmed-ai-plan-offer-preserves-chat-and-composer',async p=>{
   await p.locator('#ask').click();await p.locator('.yx-chat [name=consent]').check();await p.waitForFunction(()=>!document.querySelector('.yx-chat [name=consent]').disabled);await p.locator('.yx-chat textarea').fill('帮我安排大理一天的行程');await p.locator('.yx-chat [type=submit]').click();await p.waitForFunction(()=>window.__wgJobs.length===1);
   const payload={intent:'plan_trip',card_slots:[],action_draft:{draft_id:'widget_ai_plan',draft_type:'itinerary_patch',summary_title:'看看这个安排',diff_preview:['确认后再创建'],payload:{operation:'create',plan:{title:'确认后出发',startDate:'2031-12-31',destinations:['大理'],itinerary:{days:[{id:'new-day',title:'湖边一天'}],entries:[{id:'new-walk',dayId:'new-day',kind:'activity',title:'沿湖散步',node_type:'flex_pool',exact_time:null,time:'',fuzzy_slot:'afternoon'}]}}}}};
   await p.evaluate(payload=>{const job=window.__wgJobs[0];youXinDelta(job.turn,'先核对这份行程。\n---JSON_PAYLOAD---\n'+JSON.stringify(payload));roamindResult(job.id,true,{finish_reason:'stop'});},payload);await p.locator('[data-draft-accept]').waitFor();assert.equal(await p.locator('[data-widget-offer]').count(),0);assert.equal((await p.evaluate(()=>window.__wgEvents)).length,0);
   await p.locator('[data-draft-accept]').click();await p.locator('.yx-scroll [data-widget-offer]').waitFor();const id=await p.locator('[data-widget-offer]').getAttribute('data-widget-offer');assert.equal(await p.evaluate(id=>JourneyBooks.get(id).title,id),'确认后出发');await p.locator('.yx-chat textarea').fill('这句话还没有发送');await p.locator('[data-widget-offer-open]').click();await guide(p).waitFor();assert.equal(await p.locator('[data-widget-guide-trip]').inputValue(),id);await close(p);assert.equal(await p.locator('.yx-chat textarea').inputValue(),'这句话还没有发送');assert.equal((await calls(p,'pin')).length,0);
   for(const viewport of [{width:320,height:740},{width:844,height:390}]){await p.setViewportSize(viewport);const box=await p.locator('.yx-composer').boundingBox();assert.ok(box.y+box.height<=viewport.height+1);assert.ok(await p.locator('.yx-chat textarea').isEditable());}
  });
  await run('two-explicit-pins-sync-selected-trip-and-prevent-double-click',async p=>{
   await p.evaluate(()=>window.__wgMode='pinned');await open(p);await p.locator('[data-widget-guide-trip]').selectOption('guide-other');await p.evaluate(()=>{const button=document.querySelector('[data-widget-pin=board]');button.click();button.click();});await p.waitForFunction(()=>document.querySelector('[data-widget-step=board]').dataset.state==='pinned');assert.equal((await calls(p,'pin')).length,1);assert.equal(await pin(p,'quick').isVisible(),true);
   const native=await p.evaluate(()=>window.__wgCalls),first=native.findIndex(row=>row.operation==='pin');assert.equal(native.slice(0,first).filter(row=>row.operation==='sync').at(-1).payload.trip_id,'guide-other');assert.equal(native[first].payload.kind,'board');await pin(p,'quick').click();await p.waitForFunction(()=>document.querySelector('[data-widget-step=quick]').dataset.state==='pinned');assert.deepEqual((await calls(p,'pin')).map(row=>row.payload.kind),['board','quick']);await layout(p,'two-step-confirmed');
  });
  await run('no-callback-unconfirmed-after-eight-seconds-never-auto-pins',async p=>{
   await open(p);await pin(p,'board').click();await p.waitForFunction(()=>document.querySelector('[data-widget-step=board]').dataset.state==='requested');assert.equal(await pin(p,'quick').isVisible(),false);await p.clock.runFor(8100);assert.equal(await state(p,'board').getAttribute('data-state'),'unconfirmed');assert.equal(await pin(p,'quick').isVisible(),true);assert.equal((await calls(p,'pin')).length,1);assert.match(await state(p,'board').innerText(),/尚未收到桌面确认/);await p.clock.runFor(16000);assert.equal((await calls(p,'pin')).length,1);
   await p.evaluate(()=>{window.__wgPinStates['pin-1']='pinned';window.dispatchEvent(new Event('roamind:native-resume'));});await p.waitForFunction(()=>document.querySelector('[data-widget-step=board]').dataset.state==='pinned');assert.equal((await calls(p,'pin')).length,1);
  });
  await run('existing-count-and-wrong-request-do-not-confirm-a-new-pin',async p=>{
   await p.evaluate(()=>window.__wgCounts.board=1);await open(p);assert.equal(await state(p,'board').getAttribute('data-state'),'existing');await pin(p,'board').click();await p.waitForFunction(()=>document.querySelector('[data-widget-step=board]').dataset.state==='requested');await p.evaluate(()=>{window.__wgWrongRequest=true;window.__wgPinStates['pin-1']='pinned';window.__wgCounts.board=2;});await p.clock.runFor(8100);assert.equal(await state(p,'board').getAttribute('data-state'),'unconfirmed');assert.equal((await calls(p,'pin')).length,1);
  });
  await run('cancel-and-failure-retain-retry-with-manual-instructions',async p=>{
   await p.evaluate(()=>window.__wgMode='cancelled');await open(p);await pin(p,'board').click();await p.waitForFunction(()=>document.querySelector('[data-widget-step=board]').dataset.state==='failed');assert.equal(await pin(p,'board').isEnabled(),true);assert.equal(await p.locator('[data-widget-guide-manual]').evaluate(e=>e.open),true);assert.match(await state(p,'board').innerText(),/还没有添加/);await p.evaluate(()=>window.__wgMode='pinned');await pin(p,'board').click();await p.waitForFunction(()=>document.querySelector('[data-widget-step=board]').dataset.state==='pinned');assert.equal((await calls(p,'pin')).length,2);assert.equal((await calls(p,'pin')).some(row=>row.payload.kind==='quick'),false);
  });
  await run('unsupported-launcher-offers-manual-guide-with-no-pin',async p=>{
   await p.evaluate(()=>window.__wgSupported=false);await open(p);assert.match(await p.locator('[data-widget-guide-status]').innerText(),/不支持直接添加/);assert.equal(await pin(p,'board').isVisible(),false);assert.equal(await pin(p,'quick').isVisible(),false);assert.equal(await p.locator('[data-widget-guide-manual]').evaluate(e=>e.open),true);assert.match(await guide(p).innerText(),/长按空白处/);assert.equal((await calls(p,'pin')).length,0);await layout(p,'manual-guide');
  });
  await run('status-and-sync-failures-never-open-pin-until-retried',async p=>{
   await p.evaluate(()=>window.__wgStatusFail=true);await open(p);assert.equal(await pin(p,'board').isDisabled(),true);await p.evaluate(()=>window.__wgStatusFail=false);await p.locator('[data-widget-guide-refresh]').click();await p.waitForFunction(()=>!document.querySelector('[data-widget-pin=board]').disabled);await p.evaluate(()=>window.__wgSyncFail=true);await pin(p,'board').click();await p.waitForFunction(()=>document.querySelector('[data-widget-step=board]').dataset.state==='failed');assert.equal((await calls(p,'pin')).length,0);await p.evaluate(()=>{window.__wgSyncFail=false;window.__wgMode='pinned';});await pin(p,'board').click();await p.waitForFunction(()=>document.querySelector('[data-widget-step=board]').dataset.state==='pinned');assert.equal((await calls(p,'pin')).length,1);
  });
  await run('closed-guide-ignores-late-pin-result-and-does-not-alter-new-guide',async p=>{
   await p.evaluate(()=>window.__wgHoldPin=true);await open(p);await pin(p,'board').click();await p.waitForFunction(()=>window.__wgPending.some(row=>row.operation==='pin'));await close(p);await open(p,'guide-other');await p.evaluate(()=>__wgRelease('pin',{supported:true,requested:true,request_id:'pin-1',state:'pinned'}));await p.clock.runFor(20);assert.equal(await state(p,'board').getAttribute('data-state'),'idle');assert.equal(await p.locator('[data-widget-guide-trip]').inputValue(),'guide-other');assert.equal((await calls(p,'pin')).length,1);await p.clock.runFor(9000);assert.equal((await calls(p,'pin')).length,1);
  });
  await run('owner-switch-during-snapshot-prevents-pin-and-disposes',async p=>{
   await open(p);await p.evaluate(()=>window.__wgHoldSync=true);await pin(p,'board').click();await p.waitForFunction(()=>window.__wgPending.some(row=>row.operation==='sync'));await p.evaluate(()=>{Object.assign(window.__qaProfile,{signed:true,owner:'other-account',demo:false,demoSigned:false});__wgRelease('sync');window.dispatchEvent(new Event('roamind:native-resume'));});await p.waitForFunction(()=>!document.querySelector('[data-widget-guide]'));assert.equal((await calls(p,'pin')).length,0);
  });
  await run('settings-entry-and-error-retry-preserve-parent-modal-no-extra-pin',async p=>{
   await p.evaluate(()=>{window.__wgSyncFail=true;return widgetBridge.syncTodaySnapshot().catch(()=>{});});await p.evaluate(()=>JournalStorage.settings());await p.locator('[data-widget-guide-settings-open]').waitFor();assert.equal(await p.locator('[data-widget-sync-retry]').isVisible(),true);assert.match(await p.locator('[data-widget-sync-error]').innerText(),/存储失败/);await p.locator('[data-widget-guide-settings-open]').click();await guide(p).waitFor();assert.equal(await guide(p).evaluate(e=>!!e.parentElement.closest('#journalSettings')),true);await close(p);assert.equal(await p.locator('#journalSettings').evaluate(e=>e.open),true);await p.evaluate(()=>window.__wgSyncFail=false);await p.locator('[data-widget-sync-retry]').click();await p.waitForFunction(()=>document.querySelector('[data-widget-sync-retry]').hidden);assert.match(await p.locator('[data-widget-sync-error]').innerText(),/已更新/);assert.equal((await calls(p,'pin')).length,0);await p.evaluate(()=>WidgetGuide.settings(document.querySelector('#journalSettings')));assert.equal(await p.locator('[data-widget-guide-settings]').count(),1);
  });
  await run('deep-link-closes-only-guide-and-keeps-underlying-draft',async p=>{
   await p.evaluate(()=>enterPlan('guide-trip'));await p.locator('[data-it-add]').click();await p.locator('[name=title]').fill('还没保存的安排');await open(p);assert.equal(await p.evaluate(()=>clientBack()),true);assert.equal(await p.locator('[name=title]').inputValue(),'还没保存的安排');assert.equal(await p.evaluate(()=>WidgetGuide.back()),false);await open(p);await p.evaluate(()=>window.dispatchEvent(new CustomEvent('roamind:widget-open-trip',{detail:{trip_id:'guide-other'}})));await p.waitForFunction(()=>!document.querySelector('[data-widget-guide]'));assert.equal(await p.locator('[name=title]').inputValue(),'还没保存的安排');assert.equal(await p.locator('#ltDialog').evaluate(e=>e.open),true);assert.equal((await calls(p,'pin')).length,0);
  });
  await run('real-inbox-saves-state-and-private-text-before-ack-on-resume',async p=>{
   const row=await capture(p,'text-1');await p.evaluate(row=>{__wgSetInbox([row]);__wgSetDeltas([{id:'delta-1',trip_id:'guide-trip',item_id:'walk-1',day_index:1,status:'done',base_updated_at:1,changed_at:Date.now()}]);window.dispatchEvent(new Event('roamind:native-resume'));window.dispatchEvent(new Event('roamind:native-resume'));},row);await p.waitForFunction(()=>window.__wgInbox.length===0&&window.__wgDeltas.length===0);await p.evaluate(()=>widgetBridge.syncTodaySnapshot());
   const saved=await localData(p),moment=saved.moments.find(m=>m.id==='widget-text-1');assert.equal(moment.body,row.text);assert.equal(moment.visibility,'private');assert.equal(moment.bookId,trip);assert.equal(moment.day_index,1);assert.equal(moment.capturedAt,row.captured_at);const deltaAck=(await calls(p,'ack-deltas'))[0];assert.equal(deltaAck.book.itinerary.entries[0].status,'done');const ack=(await calls(p,'ack-inbox'))[0];assert.equal(ack.saved.moments.find(m=>m.id==='widget-text-1').body,row.text);assert.equal(saved.moments.filter(m=>m.id==='widget-text-1').length,1);
  });
  await run('inbox-storage-failure-retains-original-and-settings-retry-recovers',async p=>{
   const row=await capture(p,'quota-1');await p.evaluate(row=>{__wgSetInbox([row]);const set=Storage.prototype.setItem;window.__wgRestore=()=>Storage.prototype.setItem=set;Storage.prototype.setItem=function(key,value){if(key==='roamind.client.v2')throw new DOMException('Full','QuotaExceededError');return set.call(this,key,value);};},row);await p.evaluate(()=>widgetBridge.syncTodaySnapshot().catch(()=>{}));assert.equal((await calls(p,'ack-inbox')).length,0);assert.equal((await localData(p)).moments.some(m=>m.id==='widget-quota-1'),false);assert.equal(await p.evaluate(()=>window.__wgInbox.length),1);await p.evaluate(()=>JournalStorage.settings());assert.match(await p.locator('[data-widget-sync-error]').innerText(),/空间不足|收件箱/);await p.evaluate(()=>window.__wgRestore());await p.locator('[data-widget-sync-retry]').click();await p.waitForFunction(()=>window.__wgInbox.length===0);assert.equal((await localData(p)).moments.filter(m=>m.id==='widget-quota-1').length,1);assert.equal((await calls(p,'pin')).length,0);
  });
  await run('ack-interruption-reload-is-idempotent-and-keeps-original-time',async p=>{
   const row=await capture(p,'voice-1','voice');await p.evaluate(row=>{__wgSetInbox([row]);window.__wgAckFail=1;},row);await p.evaluate(()=>widgetBridge.syncTodaySnapshot().catch(()=>{}));assert.equal((await localData(p)).moments.filter(m=>m.id==='widget-voice-1').length,1);assert.equal(await p.evaluate(()=>window.__wgInbox.length),1);await p.reload();await ready(p);await p.waitForFunction(()=>window.__wgInbox.length===0);const saved=(await localData(p)).moments.filter(m=>m.id==='widget-voice-1');assert.equal(saved.length,1);assert.equal(saved[0].capturedAt,row.captured_at);assert.equal(saved[0].inputMethod,'voice');assert.equal(saved[0].type,'text');
  });
  await run('inbox-owner-change-ignores-late-read-without-ack-or-import',async p=>{
   const row=await capture(p,'old-owner-1'),before=await localData(p);await p.evaluate(row=>{__wgSetInbox([row]);window.__wgHoldInbox=true;window.__wgDrain=widgetInbox.drain().catch(error=>error.message);},row);await p.waitForFunction(()=>window.__wgPending.some(row=>row.operation==='read-inbox'));await p.evaluate(()=>{Object.assign(window.__qaProfile,{signed:true,owner:'different-owner',demo:false,demoSigned:false});__wgRelease('read-inbox');});assert.match(await p.evaluate(()=>window.__wgDrain),/账号已变化/);assert.equal((await calls(p,'ack-inbox')).length,0);assert.deepEqual(await localData(p),before);assert.equal(await p.evaluate(()=>window.__wgInbox.length),1);
  });
  await run('photo-original-enters-indexeddb-before-ack-and-empty-text-stays-out',async p=>{
   const row=await capture(p,'photo-1','photo');row.media={mime:'image/png',size:Buffer.from(png,'base64').length};await p.evaluate(({row,png})=>{window.__wgMedia={'photo-1':png};__wgSetInbox([row]);},{row,png});await p.evaluate(()=>widgetBridge.syncTodaySnapshot());const m=(await localData(p)).moments.find(m=>m.id==='widget-photo-1');assert.equal(m.file,'widget-media-photo-1');const original=await p.evaluate(async()=>{const database=await db();return new Promise((resolve,reject)=>{const request=database.transaction('clips').objectStore('clips').get('widget-media-photo-1');request.onsuccess=()=>resolve({size:request.result?.size,type:request.result?.type});request.onerror=()=>reject(request.error);});});assert.deepEqual(original,{size:row.media.size,type:'image/png'});const ack=(await calls(p,'ack-inbox'))[0];assert.equal(ack.saved.moments.find(m=>m.id==='widget-photo-1').file,m.file);assert.deepEqual(ack.files,[{file:m.file,size:row.media.size,type:'image/png'}]);
   const empty={...await capture(p,'empty-1'),text:'  '};await p.evaluate(row=>__wgSetInbox([row]),empty);await p.evaluate(()=>widgetBridge.syncTodaySnapshot().catch(()=>{}));assert.equal(await p.evaluate(()=>window.__wgInbox.length),1);assert.equal((await localData(p)).moments.some(m=>m.id==='widget-empty-1'),false);
  });
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({passed:report.results.filter(r=>r.pass).length,total:report.results.length,pageErrors:report.pageErrors,externalRequests:report.externalRequests.length}));if(report.results.some(r=>!r.pass)||report.pageErrors.length||report.externalRequests.length)process.exitCode=1;}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
