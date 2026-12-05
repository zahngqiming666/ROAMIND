// Actual staged UI, DOM and storage. Native model/export/app discovery use an explicit test bridge.
// Stage: node android/sync-visual-assets.mjs --output work/qa/assets --include-example true
// Set ROAMIND_QA_ASSETS, ROAMIND_QA_BROWSER, ROAMIND_QA_PLAYWRIGHT and ROAMIND_QA_OUT as needed.
const {chromium}=require(process.env.ROAMIND_QA_PLAYWRIGHT||process.env.ROAMIND_PLAYWRIGHT||'playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(process.env.ROAMIND_QA_ASSETS||path.join(__dirname,'../work/qa/assets'));
const out=path.resolve(process.env.ROAMIND_QA_OUT||path.join(__dirname,'../work/qa/companion-usability'));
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
 fs.mkdirSync(out,{recursive:true});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.ROAMIND_QA_BROWSER,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const context=await browser.newContext({viewport:{width:360,height:780}});await context.addInitScript(bridge,{});const page=await context.newPage();page.setDefaultTimeout(10000);page.on('pageerror',e=>report.errors.push(e.message));
 const shot=async name=>{await page.waitForTimeout(240);await page.screenshot({path:path.join(out,name+'.png')});};
 const close=async()=>{if(await page.locator('#ltDialog').evaluate(x=>x.open)){await page.locator('#ltClose').click();await page.waitForFunction(()=>!document.querySelector('#ltDialog').open);}};
 async function run(name,work){try{await work();report.results.push({name,pass:true});console.log('PASS '+name);}catch(e){report.results.push({name,pass:false,error:e.stack});console.error('FAIL '+name+': '+e.message);await shot(name+'-failed').catch(()=>{});}}
 let savedId,longId;
 try{
  await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.__ready);await page.evaluate(()=>document.fonts.ready);
  await run('settings-shortcuts-open-target-and-preserve-return',async()=>{
   await page.locator('#railToggle').click();assert.ok(await page.locator('.ra-menu .ru-icon').count()>=8);await shot('account-menu-360');await page.locator('[data-ra-settings]').click();await page.locator('[data-ra-ai]').click();assert.equal(await page.locator('#ltSheetTitle').textContent(),'模型与记忆');
   await page.waitForFunction(()=>!document.querySelector('.yx-config [data-save]').disabled);await page.locator('.yx-model-options>summary').click();await page.locator('.yx-config [data-modes] button').click();assert.equal(await page.locator('#ltSheetTitle').textContent(),'账号与服务连接');await page.locator('#sheetBack').click();assert.equal(await page.locator('#ltSheetTitle').textContent(),'模型与记忆');await page.locator('#sheetBack').click();assert.equal(await page.locator('#ltSheetTitle').textContent(),'设置');await close();
  });
  await run('saved-ai-plan-shows-persistent-summary-and-returns-from-share-reminders',async()=>{
   await page.locator('#ask').click();await page.getByRole('button',{name:'看预置 DIY · 离线演示',exact:true}).click();await page.getByRole('button',{name:'预览并保存为待出发',exact:true}).last().click();await page.waitForFunction(()=>!document.querySelector('.aj-save-form [name=title]').disabled);
   await page.locator('.aj-save-form [name=title]').fill('测试 · 已确认的下一程');await page.locator('.aj-save-form [name=start]').fill('2031-05-10');await page.locator('.aj-save-form [type=submit]').click();await page.locator('.aj-saved-summary').waitFor({state:'visible'});
   savedId=await page.evaluate(()=>JourneyBooks.list().find(b=>b.title==='测试 · 已确认的下一程').id);assert.equal(await page.locator('.aj-saved-summary h2').textContent(),'测试 · 已确认的下一程');assert.match(await page.locator('.aj-saved-summary').textContent(),/2031-05-10/);assert.equal(await page.locator('.aj-save-form input:enabled').count(),0);assert.equal(await page.locator('.aj-draft-fields').isVisible(),false);assert.ok(await page.getByRole('button',{name:'编辑行程',exact:true}).isVisible());await shot('saved-plan-summary-360');
   await page.getByRole('button',{name:'分享行程',exact:true}).click();assert.ok(await page.locator('#sheetBack').isVisible());await page.locator('#sheetBack').click();assert.equal(await page.locator('.aj-saved-summary h2').textContent(),'测试 · 已确认的下一程');
   await page.getByRole('button',{name:'办了么提醒',exact:true}).click();await page.locator('.rt-reminders').waitFor();assert.ok(await page.locator('#sheetBack').isVisible());await page.locator('#sheetBack').click();assert.match(await page.locator('.aj-saved-summary').textContent(),/2031-05-10/);
  });
  await run('reopened-ai-proposal-reads-edited-journey-values',async()=>{
   await page.getByRole('button',{name:'编辑行程',exact:true}).click();await page.getByRole('button',{name:'编辑行程名称和出发日期',exact:true}).click();await page.locator('[data-it-meta-form] [name=title]').fill('测试 · 后来修改的名称');await page.locator('[data-it-meta-form] [name=startDate]').fill('2031-06-06');await page.locator('[data-it-meta-form] [type=submit]').click();await page.waitForFunction(()=>!document.querySelector('#ltDialog').open);await page.locator('[data-it-back]').click();await page.locator('[data-pi-back]').click();
   await page.locator('#ask').click();await page.getByRole('button',{name:'预览并保存为待出发',exact:true}).last().click();await page.locator('.aj-saved-summary').waitFor({state:'visible'});assert.equal(await page.locator('.aj-saved-summary h2').textContent(),'测试 · 后来修改的名称');assert.match(await page.locator('.aj-saved-summary').textContent(),/2031-06-06/);assert.equal(await page.evaluate(id=>JourneyBooks.list().filter(b=>b.id===id).length,savedId),1);await shot('saved-plan-reopened-360');await close();
  });
  await run('reminder-discovery-is-visible-preserves-input-and-cannot-reopen-after-close',async()=>{
   await page.evaluate(id=>{window.__holdReminder=true;RoamindReminders.open({journeyId:id});},savedId);assert.equal(await page.locator('.rt-target').getAttribute('aria-busy'),'true');assert.match(await page.locator('[data-target-status]').textContent(),/正在检查/);await page.locator('[data-reminder-start]').fill('2031-07-07');await page.locator('[data-select-none]').click();await page.evaluate(()=>window.__resolveReminders());await page.waitForFunction(()=>document.querySelector('.rt-target').getAttribute('aria-busy')==='false');assert.equal(await page.locator('[data-reminder-start]').inputValue(),'2031-07-07');assert.equal(await page.locator('[data-reminder-entry] input:checked').count(),0);await close();
   await page.evaluate(id=>RoamindReminders.open({journeyId:id}),savedId);await page.locator('.rt-reminders').waitFor();await close();await page.locator('#liteDock [data-area=service]').click();await page.evaluate(()=>{window.__holdReminder=false;window.__resolveReminders();});assert.equal(await page.locator('#ltDialog').evaluate(x=>x.open),false);assert.equal(await page.locator('#liteDock [data-area=service]').getAttribute('aria-current'),'true');
  });
  await run('reminder-day-selection-exports-only-selected-day-with-visible-footer',async()=>{
   await page.setViewportSize({width:320,height:450});longId=await page.evaluate(()=>{const days=Array.from({length:3},(_,i)=>({id:'qa-day-'+i,title:'第'+(i+1)+'天'})),entries=days.flatMap((d,i)=>Array.from({length:4},(_,j)=>({id:'qa-entry-'+i+'-'+j,dayId:d.id,kind:'activity',refId:'',title:'【界面测试】'+(i+1)+'-'+(j+1)+' 走进古镇慢慢看看，留时间喝茶与记录一路遇见的人和风景',time:'09:00',place:'喜洲古镇与田野',note:'用于长内容界面测试。'})));const b=JourneyBooks.create({kind:'plan',title:'【界面测试】三日十二项安排',startDate:'2031-05-10',destinations:['喜洲'],itinerary:{days,entries}});RoamindReminders.open({journeyId:b.id});return b.id;});await page.waitForFunction(()=>document.querySelector('.rt-target').getAttribute('aria-busy')==='false');
   assert.equal(await page.locator('.rt-day-group').count(),3);assert.equal(await page.locator('[data-reminder-entry] input:checked').count(),12);assert.match(await page.locator('[data-export-calendar]').textContent(),/已选 12 项/);await page.waitForTimeout(240);const metrics=await page.evaluate(()=>{const b=document.querySelector('[data-export-calendar]').getBoundingClientRect(),s=document.querySelector('.rt-scroll');return {name:'reminders-320x450',buttonY:b.y,buttonBottom:b.bottom,buttonHeight:b.height,viewport:innerHeight,scrollHeight:s.scrollHeight,visibleScrollHeight:s.clientHeight,horizontalOverflow:document.documentElement.scrollWidth>innerWidth};});report.measurements.push(metrics);assert.ok(metrics.buttonY>=0&&metrics.buttonBottom<=450&&metrics.buttonHeight>=44);assert.equal(metrics.horizontalOverflow,false);await shot('reminders-short-first-320');
   await page.locator('[data-select-none]').click();assert.equal(await page.locator('[data-export-calendar]').isDisabled(),true);assert.match(await page.locator('[data-export-calendar]').textContent(),/已选 0 项/);const day=page.locator('.rt-day-group[data-day-index="1"]');await day.locator('summary').click();await day.locator('[data-select-day]').click();assert.equal(await page.locator('[data-reminder-entry] input:checked').count(),4);assert.match(await page.locator('[data-export-calendar]').textContent(),/已选 4 项/);await page.locator('[data-export-calendar]').click();await page.waitForFunction(()=>window.__calls.some(x=>x.action==='moment-save'));
   const calendar=await page.evaluate(()=>Object.values(window.__files).find(x=>x.type==='text/calendar'));const text=calendar.chunks.map(x=>Buffer.from(x,'base64').toString('utf8')).join('');assert.equal((text.match(/BEGIN:VEVENT/g)||[]).length,4);assert.equal((text.match(/DTSTART:20310511T010000Z/g)||[]).length,4);assert.ok(!text.includes('DTSTART:20310510'));await shot('reminders-selected-day-320');await close();
  });
  for(const width of [320,390])await run('share-actions-visible-on-short-screen-'+width,async()=>{
   await page.setViewportSize({width,height:450});await page.evaluate(id=>RoamindShare.open({kind:'journey',id}),longId);await page.waitForTimeout(240);const metrics=await page.evaluate(()=>({name:'share-'+innerWidth+'x450',actions:[...document.querySelectorAll('.rs-actions button')].map(b=>{const r=b.getBoundingClientRect();return {label:b.textContent,y:r.y,bottom:r.bottom,height:r.height};}),horizontalOverflow:document.documentElement.scrollWidth>innerWidth}));report.measurements.push(metrics);assert.ok(metrics.actions.every(x=>x.y>=0&&x.bottom<=450&&x.height>=44));assert.equal(metrics.horizontalOverflow,false);assert.equal(await page.locator('.rs-preview-details').evaluate(x=>x.open),false);assert.match(await page.locator('.rs-help').textContent(),/行程安排中的说明会一并分享/);await shot('share-short-first-'+width);await page.locator('.rs-preview-details summary').click();assert.ok(await page.locator('.rs-preview').isVisible());await close();
  });
  await run('closing-share-preparation-does-not-launch-late-native-share',async()=>{
   await page.evaluate(id=>{RoamindShare.open({kind:'journey',id});window.__beforeExport=window.__calls.filter(x=>x.action==='moment-start').length;const original=HTMLCanvasElement.prototype.toBlob;HTMLCanvasElement.prototype.toBlob=function(callback,...args){const canvas=this;window.__finishPoster=()=>{HTMLCanvasElement.prototype.toBlob=original;original.call(canvas,callback,...args);};};},longId);
   await page.locator('[data-share-poster]').click();await page.waitForFunction(()=>typeof window.__finishPoster==='function');await close();await page.evaluate(()=>{RoamindAccount.settings();window.__finishPoster();});await page.waitForTimeout(180);assert.equal(await page.evaluate(()=>window.__calls.filter(x=>x.action==='moment-start').length-window.__beforeExport),0);assert.equal(await page.locator('#ltSheetTitle').textContent(),'设置');await close();
  });
  await run('model-settings-short-screen-keeps-primary-fields-and-reference-city-draft',async()=>{
   await page.setViewportSize({width:320,height:450});await page.evaluate(()=>YouXin.settings());await page.waitForFunction(()=>!document.querySelector('.yx-config [data-save]').disabled);const key=await page.locator('.yx-config [name=secret]').boundingBox();assert.ok(key.y>=0&&key.y+key.height<=450);assert.ok(await page.locator('.yx-load-row').isVisible());assert.equal(await page.locator('.yx-model-options').evaluate(x=>x.open),false);await shot('model-short-first-320');
   await page.locator('.yx-config [name=secret]').fill('fixture-unsaved-key');await page.locator('[data-reference-city]').click();await page.locator('#placePicker [data-place-id=shanghai]').first().click();assert.equal(await page.locator('.yx-config [name=secret]').inputValue(),'fixture-unsaved-key');await page.locator('[data-save]').scrollIntoViewIfNeeded();await shot('model-short-actions-320');await close();
  });
  await run('login-primary-action-visible-without-scroll-and-full-touch-targets',async()=>{
   const loggedOut=await browser.newContext({viewport:{width:320,height:450}});await loggedOut.addInitScript(bridge,{signed:false});const login=await loggedOut.newPage();login.on('pageerror',e=>report.errors.push(e.message));await login.goto('http://127.0.0.1:'+server.address().port);await login.waitForFunction(()=>window.__ready);await login.evaluate(()=>document.fonts.ready);const sizes=await login.evaluate(()=>{const d=document.querySelector('#roamindLogin'),b=d.querySelector('[data-demo-login]').getBoundingClientRect(),brand=d.querySelector('.ra-brand').getBoundingClientRect();return {scrollTop:d.scrollTop,brandTop:brand.top,buttonTop:b.top,buttonBottom:b.bottom,buttonHeight:b.height,summary:d.querySelector('.ra-login-methods summary').getBoundingClientRect().height,about:d.querySelector('[data-ra-about]').getBoundingClientRect().height,overflow:d.scrollWidth>innerWidth};});assert.ok(sizes.summary>=44&&sizes.about>=44);assert.equal(sizes.overflow,false);assert.equal(sizes.scrollTop,0);assert.ok(sizes.brandTop>=16&&sizes.buttonTop>=0&&sizes.buttonBottom<=434&&sizes.buttonHeight>=44);report.measurements.push({name:'login-320x450',...sizes});await login.screenshot({path:path.join(out,'login-short-320.png')});await loggedOut.close();
  });
 }finally{await context.close();await browser.close();await new Promise(r=>server.close(r));fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({passed:report.results.filter(x=>x.pass).length,total:report.results.length,pageErrors:report.errors}));if(report.results.some(x=>!x.pass)||report.errors.length)process.exitCode=1;}
}
main().catch(e=>{console.error(e);server.close();process.exitCode=1;});
