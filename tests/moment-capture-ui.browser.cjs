/* Browser integration checks for the shipped Android WebView bundle.
   Viewport resizing approximates keyboard layout; media permission/recording
   callbacks are synthetic. Native device permission dialogs remain a device QA. */
const {chromium}=require(process.env.ROAMIND_QA_PLAYWRIGHT||'playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const assets=path.resolve(process.env.ROAMIND_QA_ASSETS||path.join(__dirname,'../work/qa/assets'));
const out=path.resolve(process.env.ROAMIND_CAPTURE_UI_QA_OUT||path.join(__dirname,'../work/qa/capture-ui'));
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.woff2':'font/woff2','.ttf':'font/ttf','.json':'application/json'};
const results=[],pageErrors=[];
const server=http.createServer((req,res)=>{try{const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname),base=pathname.startsWith('/journal/')?assets:path.join(assets,'client'),file=path.resolve(base,'.'+(pathname==='/'?'/index.html':pathname));if(!file.startsWith(base+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return}res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(fs.readFileSync(file))}catch{res.writeHead(500).end()}});
function bridge(){
 window.__ready=false;window.__saved=[];window.__mediaRequests=[];window.__recorders=[];window.__stoppedTracks=0;
 window.addEventListener('roamind:moment-saved',e=>window.__saved.push(structuredClone(e.detail)));
 window.AndroidClient={profile:()=>JSON.stringify({base:'',demo:true,demoSigned:true,signed:false,name:'界面测试',fixed:false}),ready(){window.__ready=true},reloadProfile(){},stopAdvice(){},request(id,action,args){
  const data=JSON.parse(args),done=value=>window.roamindResult(id,true,value);
  if(action==='legacy'){setTimeout(()=>done({books:[],moments:[]}),0);return}
  if(action==='device-model'&&data[0]==='settings'){setTimeout(()=>done({provider:'deepseek',model:'deepseek-flash',has_key:true,memory_consent:false}),0);return}
  setTimeout(()=>window.roamindResult(id,false,'本测试不调用原生功能：'+action),0);
 }};
 Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia(){return new Promise((resolve,reject)=>__mediaRequests.push({resolve:()=>resolve({getTracks:()=>[{stop(){__stoppedTracks++}}]}),reject}))}}});
 window.MediaRecorder=class {
  static isTypeSupported(){return true}
  constructor(){this.state='inactive';this.mimeType='audio/webm';this.stops=0;__recorders.push(this)}
  start(){this.state='recording'}
  stop(){if(this.state==='inactive')return;this.stops++;this.state='inactive';queueMicrotask(()=>{this.ondataavailable?.({data:new Blob(['synthetic media fixture'],{type:this.mimeType})});this.onstop?.()})}
 };
}
const pause=page=>page.waitForTimeout(100);
const openCapture=async page=>{await page.locator('#liteAdd').click();await page.locator('#pcBody').waitFor();await pause(page)};
const closeSheet=async page=>{await page.locator('#ltClose').click();await page.waitForFunction(()=>!document.querySelector('#ltDialog').open)};
const saved=page=>page.evaluate(()=>__saved);
async function held(page){const r=await page.locator('#liteAdd').boundingBox();await page.mouse.move(r.x+r.width/2,r.y+r.height/2);await page.mouse.down();await page.waitForTimeout(500);}
async function main(){
 fs.mkdirSync(out,{recursive:true});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({executablePath:process.env.ROAMIND_QA_BROWSER,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 async function run(name,fn){
  const context=await browser.newContext({viewport:{width:360,height:780},deviceScaleFactor:1,hasTouch:true,timezoneId:'Asia/Shanghai'});await context.addInitScript(bridge);const page=await context.newPage();page.setDefaultTimeout(10000);page.on('pageerror',e=>pageErrors.push({name,message:e.message}));
  try{await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>__ready&&RoamindAccount.authenticated&&!document.documentElement.hasAttribute('data-roamind-boot'));await fn(page);results.push({name,pass:true});console.log('PASS '+name)}catch(error){results.push({name,pass:false,error:error.stack});console.log('FAIL '+name+': '+error.message);await page.screenshot({path:path.join(out,name+'-FAILED.png')}).catch(()=>{})}finally{await context.close()}
 }
 try{
  await run('composer-keyboard-and-private-save',async page=>{
   await openCapture(page);assert.equal(await page.locator('[data-cs-private]').isChecked(),true);
   await page.locator('[data-cs-private]').click();assert.equal(await page.locator('[data-cs-private]').isChecked(),true);assert.match(await page.locator('.cs-notice').textContent(),/同行行程/);
   await page.locator('#pcBody').fill('输入时，文字与地点不再挤在一起。\n第二行仍然能完整看到。');
   for(const width of [360,320]){
    await page.setViewportSize({width,height:420});await page.locator('#pcBody').focus();await pause(page);
    const m=await page.evaluate(()=>{const rect=s=>{const r=document.querySelector(s).getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right,height:r.height}};return {writing:rect('.cs-writing'),tags:rect('.cs-quick-tags'),meta:rect('.cs-meta-stack'),foot:rect('.cs-foot'),sheet:rect('#ltDialog'),body:rect('.cs-scroll'),horizontal:document.documentElement.scrollWidth>innerWidth}});
    assert.ok(m.writing.bottom<=m.tags.top+1,'textarea and prompts must not overlap');assert.ok(m.tags.bottom<=m.meta.top+1,'prompts and metadata must not overlap');assert.ok(m.body.bottom<=m.foot.top+1,'fixed save bar must stay outside the scroll body');assert.ok(m.foot.bottom<=420&&m.foot.top>=0,'save actions stay visible');assert.equal(m.horizontal,false);assert.ok(m.body.height>80,'keyboard leaves a usable scroll area');
    await page.screenshot({path:path.join(out,'composer-keyboard-'+width+'.png')});
   }
   await page.locator('[data-cs-publish]').click();await page.waitForFunction(()=>document.querySelector('.cs-compose').dataset.saved==='true');
   await page.evaluate(()=>document.querySelector('.cs-compose').requestSubmit());const events=await saved(page);assert.equal(events.length,1);assert.equal(events[0].record.visibility,'private');assert.equal(events[0].id,events[0].record.id);assert.equal(await page.evaluate(id=>JSON.parse(localStorage.getItem(localKey)).moments.filter(m=>m.id===id).length,events[0].id),1);
  });
  await run('linked-members-and-storage-failure',async page=>{
   const id=await page.evaluate(()=>{const b=JourneyBooks.create({kind:'plan',title:'同行测试',startDate:'2026-12-10',destinations:['大理']});localStorage.setItem('roamind.folio-link.'+(Client.origin||'demo'),JSON.stringify({[b.id]:'journey-members'}));return b.id});
   await openCapture(page);await page.locator('[data-cs-trip-toggle]').click();await page.locator('[data-cs-trip-option="'+id+'"]').click();await page.locator('[data-cs-private]').uncheck();await page.locator('#pcBody').fill('分享给这趟行程的同行者。');
   await page.evaluate(()=>{window.__originalWrite=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key===localKey)throw new DOMException('Full','QuotaExceededError');return __originalWrite.call(this,key,value)}});await page.locator('[data-cs-publish]').click();assert.equal((await saved(page)).length,0);assert.match(await page.locator('.cs-notice').textContent(),/未能|无法|未成功/);
   await page.evaluate(()=>Storage.prototype.setItem=window.__originalWrite);await page.locator('[data-cs-publish]').click();await page.waitForFunction(()=>__saved.length===1);const record=(await saved(page))[0].record;assert.equal(record.visibility,'members');assert.equal(record.bookId,id);assert.equal(record.trip,id);
  });
  await run('destination-shared-only-between-commerce',async page=>{
   await page.evaluate(()=>PlacePicker.open({scope:'memory'}));await page.locator('[data-place-id=shanghai]').first().click();
   await page.locator('[data-area=service]').click();await page.locator('#homePlace').click();await page.locator('[data-place-id=dianxi]').first().click();
   assert.equal(await page.locator('#ltRail [data-axis]').count(),0);assert.ok(await page.locator('#ltMain').evaluate(el=>el.getBoundingClientRect().left<20),'service content reclaims the empty sidebar');assert.deepEqual(await page.locator('#ltTabs [data-band=rail] button').allTextContents(),['全部','住宿','交通','影像','体验','向导']);
   await page.locator('[data-area=tour]').click();assert.match(await page.locator('#homePlace').textContent(),/喜洲/);assert.ok(await page.locator('[data-tour]').count()>0);
   const unrelated=await page.evaluate(()=>Array.from(document.querySelectorAll('[data-tour]')).map(el=>CommerceTours.cartProduct(el.dataset.tour)).filter(p=>p&&!PlacePicker.matchesTour(p)).length);assert.equal(unrelated,0);
   await page.locator('#homePlace').click();await page.locator('[data-place-reset]').click();await page.locator('[data-area=service]').click();assert.match(await page.locator('#homePlace').textContent(),/全部目的地/);assert.equal(await page.evaluate(()=>PlacePicker.current('memory').id),'shanghai');
   await page.screenshot({path:path.join(out,'service-horizontal-categories.png')});
  });
  await run('shared-travel-list-count',async page=>{
   await page.locator('[data-area=service]').click();
   await page.evaluate(()=>TravelCart.addService(CommerceService.catalog().find(o=>o.id==='shaxi-photo')));await page.locator('[data-tc-config] button[type=submit]').click();await page.locator('[data-tc-continue]').click();
   assert.equal(await page.locator('[data-travel-cart] em').textContent(),'1');
   await page.locator('[data-area=tour]').click();assert.equal(await page.locator('[data-travel-cart] em').textContent(),'1');await page.locator('[data-travel-cart]').click();await page.locator('[data-tc-remove]').click();assert.equal(await page.locator('[data-travel-cart] em').isHidden(),true);
  });
  await run('quick-record-denial-release-and-cancel',async page=>{
   const count=await page.evaluate(()=>store.moments.length);await held(page);await page.evaluate(()=>__mediaRequests[0].reject(new DOMException('Denied','NotAllowedError')));await page.mouse.up();await pause(page);assert.equal((await saved(page)).length,0);assert.equal(await page.locator('.cs-compose').count(),0);
   await page.waitForTimeout(750);await held(page);await page.mouse.up();await page.evaluate(()=>__mediaRequests[1].resolve());await pause(page);assert.equal(await page.evaluate(()=>__stoppedTracks),1);assert.equal((await saved(page)).length,0);
   await page.waitForTimeout(750);await held(page);await page.evaluate(()=>__mediaRequests[2].resolve());await page.waitForTimeout(250);const box=await page.locator('#liteAdd').boundingBox();await page.mouse.move(box.x+box.width/2,box.y-45);await page.mouse.up();await pause(page);assert.equal((await saved(page)).length,0);assert.equal(await page.evaluate(()=>store.moments.length),count);
  });
  await run('quick-record-release-saves-current-trip',async page=>{
   const id=await page.evaluate(()=>{const d=new Date(),today=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');return JourneyBooks.create({kind:'plan',title:'正在旅行',startDate:today,destinations:['大理']}).id});
   await held(page);await page.evaluate(()=>__mediaRequests[0].resolve());await page.waitForTimeout(450);await page.mouse.up();await page.waitForFunction(()=>__saved.length===1);const record=(await saved(page))[0].record;assert.equal(record.visibility,'private');assert.equal(record.bookId,id);assert.ok(record.attachments[0].durationMs>=150);assert.ok(record.attachments[0].durationMs<=10000);assert.equal(record.capturedAt,record.attachments[0].captureStartedAt);assert.equal(await page.evaluate(()=>__recorders[0].stops),1);assert.equal(await page.locator('.cs-compose').count(),0);
  });
  await run('quick-record-ten-second-limit',async page=>{
   await page.clock.install();const box=await page.locator('#liteAdd').boundingBox();await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await page.clock.runFor(460);await page.evaluate(()=>__mediaRequests[0].resolve());await page.clock.runFor(10300);await page.waitForFunction(()=>__saved.length===1);await page.mouse.up();await page.clock.runFor(500);assert.equal((await saved(page)).length,1);assert.equal((await saved(page))[0].record.attachments[0].durationMs,10000);assert.equal(await page.evaluate(()=>__recorders[0].stops),1);assert.equal(await page.locator('.cs-compose').count(),0);
  });
  await run('quick-camera-cancel-and-persist',async page=>{
   const chooser=page.waitForEvent('filechooser');await page.locator('#liteAdd').dblclick({delay:80});await chooser;assert.equal(await page.locator('input[data-quick-camera]').count(),1);assert.equal(await page.locator('.cs-compose').count(),0);await page.locator('input[data-quick-camera]').dispatchEvent('cancel');assert.equal((await saved(page)).length,0);
   const nextChooser=page.waitForEvent('filechooser');await page.locator('#liteAdd').dblclick({delay:80});await nextChooser;const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9YEEL5sAAAAASUVORK5CYII=','base64');await page.locator('input[data-quick-camera]').setInputFiles({name:'camera.png',mimeType:'image/png',buffer:bytes});await page.waitForFunction(()=>__saved.length===1);const m=(await saved(page))[0].record;assert.equal(m.type,'photo');assert.equal(m.visibility,'private');assert.ok(m.file.startsWith('pc-media-'));assert.equal(await page.evaluate(async key=>(await fetch(await fileURL(key))).ok,m.file),true);
  });
  await run('header-account-and-date-rail-safe-targets',async page=>{
   const geometry=await page.evaluate(()=>{const r=id=>{const n=document.querySelector(id),b=n.getBoundingClientRect();return {left:b.left,right:b.right,width:b.width,height:b.height}};return {brand:r('#ltBrand'),account:r('#railToggle'),date:r('[data-rm-day]'),rail:r('#ltRail'),dock:parseFloat(getComputedStyle(document.querySelector('#liteDock')).paddingBottom),gap:parseFloat(getComputedStyle(document.querySelector('#ltRail')).paddingLeft)}});
   assert.ok(geometry.account.left>geometry.brand.right);assert.ok(geometry.account.width>=44&&geometry.account.height>=44);assert.ok(geometry.date.width>=44&&geometry.date.height>=44);assert.ok(geometry.gap>=8&&geometry.gap<=12);assert.ok(geometry.dock>=12&&geometry.dock<=16);await page.locator('#railToggle').click();assert.equal(await page.locator('#ltDialog').evaluate(el=>el.open),true);
  });
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({results,pageErrors},null,2))}
 assert.equal(pageErrors.length,0,JSON.stringify(pageErrors));assert.ok(results.every(r=>r.pass),'Some browser cases failed');
}
main().catch(error=>{console.error(error);process.exitCode=1});
