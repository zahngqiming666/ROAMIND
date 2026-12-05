/*
 * Real staged UI and local storage. Only native transport is simulated.
 * No model request, booking, payment, export, or message is sent.
 * ROAMIND_QA_ASSETS: assets root containing client/ and journal/.
 * ROAMIND_QA_OUT, ROAMIND_QA_BROWSER, ROAMIND_QA_PLAYWRIGHT are optional.
 */
const {chromium}=require(process.env.ROAMIND_QA_PLAYWRIGHT||process.env.ROAMIND_PLAYWRIGHT||'playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const assets=path.resolve(process.env.ROAMIND_QA_ASSETS||path.join(__dirname,'../work/qa/assets'));
const out=path.resolve(process.env.ROAMIND_QA_OUT||path.join(__dirname,'../work/qa/ui-consistency'));
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.ttf':'font/ttf','.mp4':'video/mp4','.wav':'audio/wav','.m4a':'audio/mp4'};
const report={created:new Date().toISOString(),assets,scope:'Actual staged shared UI; synthetic native transport; no WeChat runtime',resources:[],results:[],screens:[],errors:[]};
for(const name of ['index.html','client.js','client.css','startup.js','visitor-context.js']){
 const file=path.join(assets,'client',name),data=fs.readFileSync(file);
 report.resources.push({path:'client/'+name,bytes:data.length,sha256:crypto.createHash('sha256').update(data).digest('hex')});
}
const server=http.createServer((req,res)=>{
 try{
  const name=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
  const base=name.startsWith('/journal/')?assets:path.join(assets,'client');
  const file=path.resolve(base,'.'+(name==='/'?'/index.html':name));
  if(!file.startsWith(base+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
  fs.createReadStream(file).pipe(res);
 }catch(e){res.writeHead(500).end(e.message);}
});
function bridge(){
 window.__ready=false;window.__calls=[];
 window.__model={provider:'deepseek',model:'deepseek-flash',has_key:true,memory_consent:false};
 window.AndroidClient={
  profile:()=>JSON.stringify({base:'',demo:true,demoSigned:true,signed:false,name:'界面检查',fixed:false}),
  ready(){window.__ready=true;},reloadProfile(){},stopAdvice(){},
  request(id,action,args){
   const values=JSON.parse(args);window.__calls.push({action,args:values});
   setTimeout(()=>{
    if(action==='legacy')window.roamindResult(id,true,{books:[],moments:[]});
    else if(action==='device-model'&&values[0]==='settings')window.roamindResult(id,true,window.__model);
    else if(action==='reminder-apps')window.roamindResult(id,true,[]);
    else window.roamindResult(id,false,'界面检查不执行原生操作 '+action);
   },0);
  }
 };
}
async function close(page){
 await page.evaluate(()=>{window.RoamindDateTimePicker?.close();window.JournalStorage?.close();});
 if(await page.locator('#ltDialog').evaluate(node=>node.open)){
  await page.locator('#ltClose').click();
  await page.waitForFunction(()=>!document.querySelector('#ltDialog').open||document.querySelector('.jr-exit-confirm[open]'));
  if(await page.locator('.jr-exit-confirm[open]').count())await page.locator('.jr-exit-confirm [data-exit=discard]').click();
  await page.waitForFunction(()=>!document.querySelector('#ltDialog').open);
 }
}
async function capture(page,name,{check=true}={}){
 await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(240);
 const metrics=await page.evaluate(()=>{
  const scope=[...document.querySelectorAll('dialog[open]')].at(-1)||document.querySelector('#liteApp');
  const box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom};};
  const visible=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none';};
  const controls=[...scope.querySelectorAll('button,input:not([type=hidden]),select,textarea,summary,a[href]')].filter(visible).map(e=>{
   // Checkbox/radio labels are the actual touch target, not just their painted glyph.
   const target=/^(checkbox|radio)$/.test(e.type)?e.closest('label')||e:e;
   return {tag:e.tagName,type:e.type||'',label:(e.getAttribute('aria-label')||e.textContent||e.name||e.placeholder||'').trim().slice(0,90),disabled:!!e.disabled,rect:box(e),target:box(target),color:getComputedStyle(e).color,background:getComputedStyle(e).backgroundColor,fontSize:getComputedStyle(e).fontSize,css:e.className};
  });
  return {width:innerWidth,height:innerHeight,pageWidth:document.documentElement.scrollWidth,title:scope.querySelector('header h2')?.textContent||'',scope:{id:scope.id,class:scope.className,rect:box(scope),clientWidth:scope.clientWidth,scrollWidth:scope.scrollWidth},controls};
 });
 const file=path.join(out,name+'.png');await page.screenshot({path:file});
 const small=metrics.controls.filter(x=>x.target.width<43.5||x.target.height<43.5);
 report.screens.push({name,file,...metrics,smallTargets:small.map(x=>({label:x.label,target:x.target}))});
 if(check){
  assert.ok(metrics.pageWidth<=metrics.width+1,name+': horizontal page overflow');
  assert.ok(metrics.scope.rect.x>=-1&&metrics.scope.rect.right<=metrics.width+1,name+': panel extends outside viewport');
  assert.ok(metrics.scope.scrollWidth<=metrics.scope.clientWidth+1,name+': panel horizontal overflow');
  assert.equal(small.length,0,name+': touch targets below 44px '+JSON.stringify(small.map(x=>({label:x.label,target:x.target}))));
 }
}
async function inViewport(page,selector){
 const list=await page.locator(selector).evaluateAll(nodes=>nodes.map(node=>{const r=node.getBoundingClientRect();return {label:node.textContent.trim(),top:r.top,bottom:r.bottom,height:r.height,viewport:innerHeight};}));
 assert.ok(list.length>0,selector+' must exist');
 assert.ok(list.every(r=>r.top>=0&&r.bottom<=r.viewport+1&&r.height>=43.5),selector+' must remain reachable: '+JSON.stringify(list));
}
async function chooseDate(page,input,value){
 if(!await page.evaluate(()=>!!window.RoamindDateTimePicker)){await input.fill(value);return;}
 await input.click();
 const dialog=page.locator('#roamindDateTimePicker[open]');await dialog.waitFor({state:'visible'});
 await dialog.locator('[data-rdt-month-toggle]').first().click();
 await dialog.locator('[data-rdt-year-input]').fill(value.slice(0,4));
 await dialog.locator('[data-rdt-year-input]').press('Tab');
 await dialog.locator('[data-rdt-month="'+Number(value.slice(5,7))+'"]').click();
 await dialog.locator('[data-rdt-day="'+value+'"]').click();
 await dialog.locator('[data-rdt-confirm]').click();
 assert.equal(await input.inputValue(),value);
}
async function main(){
 fs.mkdirSync(out,{recursive:true});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({executablePath:process.env.ROAMIND_QA_BROWSER,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  for(const viewport of [{width:320,height:450},{width:390,height:780}]){
   const suffix=viewport.width+'x'+viewport.height,context=await browser.newContext({viewport,locale:'zh-CN'});
   await context.addInitScript(bridge);const page=await context.newPage();page.setDefaultTimeout(10000);
   page.on('pageerror',e=>report.errors.push({screen:suffix,error:e.message}));
   await page.goto('http://127.0.0.1:'+server.address().port,{waitUntil:'domcontentloaded',timeout:30000});
   await page.waitForFunction(()=>__ready&&RoamindAccount.authenticated);
   const id=await page.evaluate(()=>JourneyBooks.create({kind:'plan',title:'周末去喜洲，慢慢看看田野与古镇',startDate:'2031-05-10',destinations:['喜洲','沙溪'],itinerary:{days:[{id:'audit-d1',title:'田野与古镇'},{id:'audit-d2',title:'去沙溪散步'}],entries:[{id:'audit-e1',dayId:'audit-d1',kind:'activity',refId:'',title:'在喜洲古镇吃午饭，然后走进田野散散步',time:'09:00',place:'喜洲古镇与田野',note:'同行有长辈，安排慢一点。'},{id:'audit-e2',dayId:'audit-d2',kind:'activity',refId:'',title:'在沙溪走走，找一家喜欢的咖啡馆',time:'14:30',place:'沙溪古镇',note:''}]}}).id);
   const shot=name=>capture(page,name+'-'+suffix);
   async function run(name,fn){
    try{await fn();report.results.push({name:name+'-'+suffix,pass:true});console.log('PASS '+name+'-'+suffix);}
    catch(e){report.results.push({name:name+'-'+suffix,pass:false,error:e.stack});console.error('FAIL '+name+'-'+suffix+': '+e.message);await capture(page,name+'-failed-'+suffix,{check:false}).catch(()=>{});}
    finally{await close(page);}
   }
   await run('account',async()=>{await page.locator('#railToggle').click();await shot('account');});
   await run('settings',async()=>{await page.evaluate(()=>RoamindAccount.settings());await shot('settings');});
   await run('storage',async()=>{
    await page.evaluate(()=>JournalStorage.settings());await shot('storage');
    await page.locator('.js-body').evaluate(node=>node.scrollTop=node.scrollHeight);await shot('storage-bottom');
   });
   await run('recorder',async()=>{
    await page.evaluate(()=>RoamindRecorder.openSettings());await shot('recorder');
    await page.locator('[data-rec-save]').scrollIntoViewIfNeeded();await shot('recorder-bottom');await inViewport(page,'[data-rec-save]');
   });
   await run('connection',async()=>{await page.evaluate(()=>Client.connectAccount());await shot('connection');});
   await run('diy',async()=>{
    await page.evaluate(()=>AIJourney.openDIY());await shot('diy');
    await page.locator('.aj-diy-form [type=submit]').scrollIntoViewIfNeeded();await shot('diy-bottom');await inViewport(page,'.aj-diy-form [type=submit]');
   });
   await run('share',async()=>{
    await page.evaluate(id=>RoamindShare.open({kind:'journey',id}),id);await shot('share');await inViewport(page,'.rs-actions button');
    await page.locator('.rs-help summary').click();await page.locator('.rs-help').scrollIntoViewIfNeeded();await shot('share-help');
   });
   await run('reminders',async()=>{
    await page.evaluate(id=>RoamindReminders.open({journeyId:id}),id);await page.waitForFunction(()=>document.querySelector('.rt-target').getAttribute('aria-busy')==='false');
    await shot('reminders');await inViewport(page,'[data-export-calendar]');
    await page.locator('.rt-scroll').evaluate(node=>node.scrollTop=node.scrollHeight);await shot('reminders-bottom');await inViewport(page,'[data-export-calendar]');
   });
   await run('cart',async()=>{
    await page.evaluate(()=>CommerceService.openItem('xizhou-inn'));await page.locator('[data-svc-action=cart]').click();await shot('cart-config');
    await chooseDate(page,page.locator('[data-tc-config] [name=date]'),'2031-05-10');
    await page.locator('[data-tc-config] [type=submit]').scrollIntoViewIfNeeded();await shot('cart-config-bottom');await inViewport(page,'[data-tc-config] [type=submit]');
    await page.locator('[data-tc-config] [type=submit]').click();await page.locator('[data-tc-view]').click();await shot('cart');await inViewport(page,'[data-tc-checkout]');
    await page.locator('[data-tc-checkout]').click();await shot('cart-review');
    await page.locator('[data-tc-confirm] [type=submit]').scrollIntoViewIfNeeded();await shot('cart-review-bottom');await inViewport(page,'[data-tc-confirm] [type=submit]');
   });
   await run('itinerary',async()=>{
    await page.evaluate(id=>enterPlan(id),id);await shot('itinerary');
    await page.getByRole('button',{name:'编辑行程名称和出发日期',exact:true}).click();await shot('itinerary-meta');await close(page);
    await page.locator('.it-item').first().click();await shot('itinerary-entry');
    await page.locator('.it-extra summary').first().click();await page.locator('[data-it-entry-form] [type=submit]').scrollIntoViewIfNeeded();await shot('itinerary-entry-bottom');await inViewport(page,'[data-it-entry-form] [type=submit]');
   });
   const forbidden=await page.evaluate(()=>window.__calls.filter(call=>!['legacy','device-model','reminder-apps'].includes(call.action)));
   assert.deepEqual(forbidden,[],'UI audit must not send external actions');await context.close();
  }
 }finally{
  await browser.close();await new Promise(resolve=>server.close(resolve));
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
  const summary={passed:report.results.filter(x=>x.pass).length,total:report.results.length,screens:report.screens.length,errors:report.errors};
  console.log(JSON.stringify(summary));if(report.results.some(x=>!x.pass)||report.errors.length)process.exitCode=1;
 }
}
main().catch(e=>{console.error(e);server.close();process.exitCode=1;});
