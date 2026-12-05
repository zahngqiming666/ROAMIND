// Actual staged UI, DOM and storage. Native model/export/app discovery use an explicit test bridge.
// Stage: node android/sync-visual-assets.mjs --output work/qa/assets --include-example true
// Set ROAMIND_QA_ASSETS, ROAMIND_QA_BROWSER, ROAMIND_QA_PLAYWRIGHT and ROAMIND_QA_OUT as needed.
// ROAMIND_QA_ONLY optionally selects scenario names by comma-separated substrings.
const {chromium}=require(process.env.ROAMIND_QA_PLAYWRIGHT||process.env.ROAMIND_PLAYWRIGHT||'playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(process.env.ROAMIND_QA_ASSETS||path.join(__dirname,'../work/qa/assets'));
const out=path.resolve(process.env.ROAMIND_QA_OUT||path.join(__dirname,'../work/qa/navigation-shortcuts'));
const report={created:new Date().toISOString(),synthetic_native_transport:true,results:[],errors:[],measurements:[]};
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.ttf':'font/ttf','.mp4':'video/mp4','.wav':'audio/wav','.m4a':'audio/mp4'};
const server=http.createServer((req,res)=>{
 try{const name=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname),base=name.startsWith('/journal/')?root:path.join(root,'client'),file=path.resolve(base,'.'+(name==='/'?'/index.html':name));
  if(!file.startsWith(base+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});fs.createReadStream(file).pipe(res);
 }catch(e){res.writeHead(500);res.end(e.message);}
});
function bridge({signed=true}={}){
 window.__ready=false;window.__calls=[];window.__files={};window.__model={provider:'deepseek',model:'deepseek-flash',has_key:true,memory_consent:false};window.__holdReminder=false;
 window.AndroidClient={profile:()=>JSON.stringify({base:'',demo:true,demoSigned:signed,signed:false,name:'可用性测试桥',fixed:false}),ready(){window.__ready=true;},reloadProfile(){},stopAdvice(){},request(id,action,args){
  const a=JSON.parse(args);window.__calls.push({action,args:a});const done=v=>window.roamindResult(id,true,v),fail=e=>window.roamindResult(id,false,e);
  if(action==='reminder-apps'&&window.__holdReminder){window.__resolveReminders=()=>done([]);return;}
  setTimeout(()=>{
   if(action==='legacy')done({books:[],moments:[]});
   else if(action==='device-model'&&a[0]==='settings')done(window.__model);
   else if(action==='device-model'&&a[0]==='save'){window.__model={...window.__model,...a[1],has_key:!!a[1].api_key||window.__model.has_key};done(window.__model);}
   else if(action==='device-model'&&a[0]==='test')done({model:window.__model.model});
   else if(action==='reminder-apps')done([]);
   else if(['copy-text','share-text','reminder-send','moment-cancel'].includes(action))done(true);
   else if(action==='moment-start'){const key='fixture-'+crypto.randomUUID();window.__files[key]={name:a[0],type:a[1],chunks:[]};done(key);}
   else if(action==='moment-write'){window.__files[a[0]].chunks.push(a[1]);done(true);}
   else if(['moment-save','moment-share'].includes(action))done({destination:'document'});
   else fail('测试桥未实现 '+action);
  },0);
 }};
}
async function main(){
 const {contrastRatio}=await import('../design/color-checks.js');
 fs.mkdirSync(out,{recursive:true});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.ROAMIND_QA_BROWSER,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const context=await browser.newContext({viewport:{width:360,height:780}});await context.addInitScript(bridge,{});
 const page=await context.newPage();page.setDefaultTimeout(10000);page.on('pageerror',e=>report.errors.push(e.message));
 const shot=async name=>{await page.waitForTimeout(250);await page.screenshot({path:path.join(out,name+'.png')});};
 const title=()=>page.locator('#ltSheetTitle').textContent();
 async function run(name,work){const only=(process.env.ROAMIND_QA_ONLY||'').split(',').filter(Boolean);if(only.length&&!only.some(part=>name.includes(part)))return;try{await work();report.results.push({name,pass:true});console.log('PASS '+name);}catch(e){report.results.push({name,pass:false,error:e.stack});console.error('FAIL '+name+': '+e.message);await shot(name+'-failed').catch(()=>{});}}
 async function tabs(){
  const state=await page.locator('#ltTabs .rm-band button').evaluateAll(items=>items.map(e=>{const r=e.getBoundingClientRect();return {name:e.textContent,x:r.x,y:r.y,width:r.width,height:r.height,visible:r.height>0};}));
  assert.deepEqual(state.map(x=>x.name),['行程','手账','片刻']);assert.ok(state.every(x=>x.visible&&x.height>=44&&x.width>=44));assert.ok(state[0].x<state[1].x&&state[1].x<state[2].x);return state;
 }
 try{
  await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.__ready);await page.evaluate(()=>document.fonts.ready);
  await run('memory-tabs-stay-ordered-and-journeys-to-books-is-one-tap',async()=>{
   report.measurements.push({name:'memory-tabs',tabs:await tabs()});assert.equal(await page.locator('[data-rm-plans],[data-rm-library]').count(),0);await shot('memory-home-360');
   await page.locator('#ltTabs :is([data-view=itinerary],[data-rm-scope=trip])').click();await page.locator('.pi-index').waitFor();await tabs();assert.ok(await page.locator('#railToggle').isVisible());assert.ok(await page.locator('[data-pi-create]').isVisible());await shot('my-journeys-360');
   await page.locator('#ltTabs :is([data-view=books],[data-rm-scope=book])').click();await page.waitForFunction(()=>document.querySelector('#liteApp').dataset.view==='memory-books');await tabs();await shot('bookshelf-360');
   await page.locator('#ltTabs [data-view=latest]').click();await page.locator('.rm-feed').waitFor();await tabs();
  });
  await run('account-three-distinct-shortcuts-have-readable-labels-and-touch-space',async()=>{
   await page.locator('#railToggle').click();assert.equal(await title(),'我的游心');
   const buttons=await page.locator('.ra-shortcuts button').evaluateAll(items=>items.map(e=>{const r=e.getBoundingClientRect();return {text:e.textContent,x:r.x,width:r.width,height:r.height,icon:!!e.querySelector('svg')};}));
   assert.equal(buttons.length,3);assert.ok(buttons.every(x=>x.width>=44&&x.height>=44&&x.icon));assert.ok(buttons[0].x<buttons[1].x&&buttons[1].x<buttons[2].x);assert.ok(buttons[0].text.includes('免费'));report.measurements.push({name:'account-shortcuts-360',buttons});await shot('my-youxin-360');
  });
  await run('ai-shortcut-saves-a-tap-and-keeps-unsaved-settings-guard',async()=>{
   const saves=await page.evaluate(()=>window.__calls.filter(x=>x.action==='device-model'&&x.args[0]==='save').length);
   await page.locator('.ra-shortcuts [data-ra-ai]').click();assert.equal(await title(),'模型与记忆');await page.waitForFunction(()=>!document.querySelector('.yx-config [data-save]').disabled);
   await page.locator('.yx-config [name=secret]').fill('fixture-unsaved-value');await page.locator('#sheetBack').click();await page.locator('.jr-exit-confirm[open]').waitFor();await page.locator('[data-exit=cancel]').click();assert.equal(await page.locator('.yx-config [name=secret]').inputValue(),'fixture-unsaved-value');
   await page.locator('#sheetBack').click();await page.locator('.jr-exit-confirm[open]').waitFor();await page.locator('[data-exit=discard]').click();await page.locator('.ra-home').waitFor();assert.equal(await title(),'我的游心');assert.equal(await page.evaluate(()=>window.__calls.filter(x=>x.action==='device-model'&&x.args[0]==='save').length),saves);
  });
  await run('backup-shortcut-and-native-back-preserve-account-context',async()=>{
   await page.locator('.ra-shortcuts [data-ra-storage]').click();await page.locator('#journalSettings[open]').waitFor();assert.equal(await page.locator('#ltDialog').evaluate(e=>e.open),true);assert.ok(await page.locator('[data-js-export]').isVisible());
   assert.equal(await page.evaluate(()=>window.clientBack()),true);await page.waitForFunction(()=>!document.querySelector('#journalSettings').open);assert.equal(await title(),'我的游心');
   await page.locator('[data-ra-settings]').click();await page.locator('[data-ra-storage]').click();await page.locator('#journalSettings[open]').waitFor();await page.locator('[data-js-close]').click();assert.equal(await title(),'设置');await page.locator('#sheetBack').click();assert.equal(await title(),'我的游心');
  });
  await run('diy-shortcut-opens-input-without-creating-or-sending',async()=>{
   const before=await page.evaluate(()=>({count:JourneyBooks.list().length,calls:window.__calls.filter(x=>x.action==='companion-stream'||x.action==='device-model'&&x.args[0]==='generate').length}));
   await page.locator('.ra-shortcuts [data-ra-diy]').click();await page.locator('.aj-diy-form').waitFor();assert.equal(await title(),'行程 DIY');assert.equal(await page.locator('.aj-diy-form [name=brief]').inputValue(),'');await page.locator('#sheetBack').click();assert.equal(await title(),'我的游心');
   assert.deepEqual(await page.evaluate(()=>({count:JourneyBooks.list().length,calls:window.__calls.filter(x=>x.action==='companion-stream'||x.action==='device-model'&&x.args[0]==='generate').length})),before);
  });
  await run('profile-and-secondary-settings-remain-reachable',async()=>{
   await page.locator('[data-ra-profile]').click();assert.equal(await title(),'我的账号');await page.locator('#sheetBack').click();await page.locator('[data-ra-settings]').click();assert.ok(await page.locator('[data-ra-recorder]').isVisible());assert.ok(await page.locator('[data-ra-logout]').isVisible());await page.locator('#sheetBack').click();
   const before=await page.locator('#liteApp').getAttribute('data-rail-hidden');await page.locator('[data-ra-rail]').click();await page.waitForFunction(()=>!document.querySelector('#ltDialog').open);assert.notEqual(await page.locator('#liteApp').getAttribute('data-rail-hidden'),before);
   await page.locator('#railToggle').click();await page.locator('[data-ra-rail]').click();await page.waitForFunction(()=>!document.querySelector('#ltDialog').open);assert.equal(await page.locator('#liteApp').getAttribute('data-rail-hidden'),before);
  });
  for(const size of [{width:320,height:640},{width:320,height:450}])await run('shortcuts-and-tabs-fit-'+size.width+'x'+size.height,async()=>{
   await page.setViewportSize(size);await page.locator('#ltTabs :is([data-view=itinerary],[data-rm-scope=trip])').click();await page.locator('.pi-index').waitFor();await tabs();await shot('my-journeys-'+size.width+'x'+size.height);
   await page.locator('#railToggle').click();await page.waitForTimeout(250);const metrics=await page.evaluate(()=>{const d=document.querySelector('#ltDialog'),r=d.getBoundingClientRect();return {width:innerWidth,height:innerHeight,dialogLeft:r.left,dialogRight:r.right,overflow:document.documentElement.scrollWidth>innerWidth||d.scrollWidth>d.clientWidth+1,buttons:[...d.querySelectorAll('.ra-home button')].map(e=>{const r=e.getBoundingClientRect();return {name:e.getAttribute('aria-label')||e.textContent,width:r.width,height:r.height,overflow:e.scrollWidth>e.clientWidth+1};})};});
   assert.equal(metrics.overflow,false);assert.ok(metrics.dialogLeft>=0&&metrics.dialogRight<=size.width);assert.ok(metrics.buttons.every(b=>b.width>=44&&b.height>=44&&!b.overflow));report.measurements.push({name:'account-'+size.width+'x'+size.height,...metrics});await shot('my-youxin-'+size.width+'x'+size.height);
   await page.locator('[data-ra-rail]').scrollIntoViewIfNeeded();const r=await page.locator('[data-ra-rail]').boundingBox();assert.ok(r.y>=0&&r.y+r.height<=size.height);await page.locator('#ltClose').click();
  });
  await run('route-map-tabs-keep-paper-contrast-order-and-touch-space',async()=>{
   await page.setViewportSize({width:360,height:780});await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.__ready);await page.evaluate(()=>document.fonts.ready);
   await page.locator('#ltTabs :is([data-view=books],[data-rm-scope=book])').click();await page.locator('[data-jr-open-book]').first().click();await page.locator('.rr-room').waitFor();await page.locator('[data-rr-menu]').click();await page.locator('.rr-menu [data-jr=route]').click();await page.waitForFunction(()=>document.querySelector('#liteApp').dataset.material==='map');
   const geometry=await tabs(),colors=await page.evaluate(()=>{const app=document.querySelector('#liteApp'),style=getComputedStyle(app);return {material:app.dataset.material,view:app.dataset.view,background:style.backgroundColor,backgroundImage:style.backgroundImage,tabs:[...document.querySelectorAll('#ltTabs .rm-band button')].map(el=>({name:el.textContent,color:getComputedStyle(el).color,current:el.getAttribute('aria-current')}))};});
   const hex=value=>{const channels=value.match(/[\d.]+/g);assert.ok(channels&&channels.length>=3,'computed color must contain RGB channels');return '#'+channels.slice(0,3).map(n=>Math.round(Number(n)).toString(16).padStart(2,'0')).join('');};
   assert.equal(colors.material,'map');assert.deepEqual(colors.tabs.filter(t=>t.current==='true').map(t=>t.name),['手账']);
   for(const tab of colors.tabs){tab.contrast=contrastRatio(hex(tab.color),hex(colors.background));assert.ok(tab.contrast>=4.5,tab.name+' contrast '+tab.contrast+' must be at least 4.5 against the paper background');}
   report.measurements.push({name:'route-map-tabs-360',geometry,...colors});await shot('route-map-tabs-360');await page.locator('#ltTabs [data-view=latest]').click();await page.locator('.rm-feed').waitFor();await tabs();
  });
 }finally{await context.close();await browser.close();await new Promise(r=>server.close(r));fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({passed:report.results.filter(x=>x.pass).length,total:report.results.length,pageErrors:report.errors}));if(report.results.some(x=>!x.pass)||report.errors.length)process.exitCode=1;}
}
main().catch(e=>{console.error(e);server.close();process.exitCode=1;});
