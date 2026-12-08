/* Run against sync-visual-assets output. The browser bridge captures actual exported bytes. */
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require(process.env.ROAMIND_PLAYWRIGHT||'playwright');
const assets=path.resolve(process.env.ROAMIND_QA_ASSETS),out=path.resolve(process.env.ROAMIND_QA_OUT);
const mime={'.html':'text/html;charset=utf-8','.js':'application/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.ttf':'font/ttf','.mp4':'video/mp4','.m4a':'audio/mp4','.wav':'audio/wav','.json':'application/json'};
const errors=[],results=[];
fs.mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{
 try{
  const url=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  const folder=/^\/journal\//.test(url)?assets:path.join(assets,'client');
  const file=path.resolve(folder,'.'+(url==='/'?'/index.html':url));
  assert.ok(file.startsWith(folder+path.sep));const bytes=fs.readFileSync(file);
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});res.end(bytes);
 }catch{res.writeHead(404);res.end()}
});
function bridge(){
 if(location.protocol==='http:')localStorage.setItem('roamind.theme.v1','light');
 window.__files={};window.__sent=[];
 window.AndroidClient={profile:()=>JSON.stringify({base:'',demo:true,demoSigned:true,signed:false,preview:false,name:'演示旅行者'}),ready(){},stopAdvice(){},readerSpread(open){window.__readerSpread=open},
  request(id,action,args){
   const a=JSON.parse(args);let result=null;
   if(action==='legacy')result={books:[],moments:[]};
   if(action==='moment-start'){result=String(Object.keys(__files).length);__files[result]={name:a[0],chunks:[]}}
   if(action==='moment-write')__files[a[0]].chunks.push(a[1]);
   if(action==='moment-share'||action==='moment-save')__sent.push(Array.isArray(a[0])?a[0][0]:a[0]);
   if(action==='device-model')result={};
   queueMicrotask(()=>roamindResult(id,true,result));
  }};
}
async function run(browser,size){
 const [width,height]=size,dir=path.join(out,width+'x'+height);fs.mkdirSync(dir,{recursive:true});
 const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',colorScheme:width===390?'light':'dark',hasTouch:true,isMobile:true});
 await context.addInitScript(bridge);
 function observe(page){
  page.on('pageerror',e=>errors.push(['PAGE_ERROR',width,e.message]));
  page.on('console',m=>{if(m.type()==='error')errors.push(['CONSOLE',width,m.text()])});
  page.on('response',r=>{if(r.status()>=400)errors.push(['HTTP',width,r.status(),r.url()])});
  page.on('requestfailed',r=>{if(!r.failure()?.errorText.includes('ABORTED'))errors.push(['REQUEST',width,r.failure()?.errorText,r.url().slice(0,200)])});
 }
 const base='http://127.0.0.1:'+server.address().port;
 async function test(name,fn){
  const p=await context.newPage();observe(p);p.setDefaultTimeout(5500);
  const shot=async label=>{await p.waitForTimeout(270);await p.screenshot({path:path.join(dir,label+'.png')});assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'document overflow')};
  const click=async sel=>p.locator(sel).first().click();
  const exported=async file=>{await p.waitForFunction(()=>__sent.length>0);const chunks=await p.evaluate(()=>__files[__sent.shift()].chunks);const target=path.join(dir,file);fs.writeFileSync(target,Buffer.concat(chunks.map(s=>Buffer.from(s,'base64'))));return target};
  try{
   if(name==='launch'){await p.route('**/client.js',async r=>{await new Promise(resolve=>setTimeout(resolve,800));await r.continue()})}
   await p.goto(base,{waitUntil:'commit'});
   if(name==='launch'){await p.locator('#roamindLaunch .rl-name').waitFor();assert.equal(await p.locator('#roamindLaunch svg,.rl-mark-wrap').count(),0);await shot('01-launch')}
   await p.waitForFunction(()=>window.RoamindAccount&&document.querySelector('#ltMain button'));
   await p.locator('#roamindLaunch').waitFor({state:'hidden'});await p.evaluate(()=>document.fonts.ready);
   await fn(p,{shot,click,exported,dir});
   results.push({width,height,name,pass:true});console.log('PASS',width,name);
  }catch(e){results.push({width,height,name,pass:false,reason:e.message});console.log('FAIL',width,name,e.message.slice(0,550));await p.screenshot({path:path.join(dir,'fail-'+name+'.png')}).catch(()=>{});fs.writeFileSync(path.join(dir,'fail-'+name+'.txt'),await p.locator('body').innerText().catch(()=>''))}
  finally{await p.close()}
 }
 await test('launch',async(p,{shot})=>{await shot('02-moments');assert.equal(await p.locator('#liteDock .rm-sign').count(),3);assert.equal(await p.locator('#ltBrand').evaluate(e=>e.naturalWidth),408);assert.deepEqual(await p.evaluate(()=>[document.documentElement.dataset.uiTheme,localStorage.getItem('roamind.theme.v1'),getComputedStyle(document.documentElement).colorScheme]),['dark',null,'dark'])});
 await test('moment',async(p,{click,shot,exported})=>{
  await click('[data-rm-holo]');await shot('03-card-studio');
  await click('[data-hv-save]');await click('[data-hv-html]');const file=await exported('moment.html');
  const html=fs.readFileSync(file,'utf8');assert.ok(html.includes('data:image/')&&html.includes('class="rm-sign"'));
  await p.goto('file:///'+file.replaceAll('\\','/'));await shot('04-wax-envelope');
  await click('#hvWaxBtn');await p.waitForFunction(()=>!document.querySelector('main').inert);await click('#flipBtn');
  await click('[data-s=kraft]');assert.equal(await p.locator('#card').getAttribute('data-flipped'),'true');await shot('05-card-back');
 });
 await test('reader',async(p,{click,shot})=>{
  await p.evaluate(()=>enterBook('dianxi'));await p.locator('.rr-room').waitFor();
  await click('[data-rr-step="1"]');await p.waitForTimeout(700);await click('[data-rr-pin]');await shot('06-reader-ribbon');
  await click('[data-rr-menu]');await click('[data-rr-spread-toggle]');await shot('07-spread');assert.equal(await p.evaluate(()=>window.__readerSpread),true);
  if(width>height)assert.ok(await p.locator('.rr-reading-modes button').evaluateAll(buttons=>buttons.every(b=>b.scrollWidth<=b.clientWidth+1)&&buttons[0].getBoundingClientRect().bottom<=buttons[1].getBoundingClientRect().top));
  await click('[data-rr-mode=flat]');await shot('08-scroll');assert.equal(await p.evaluate(()=>window.__readerSpread),false);await click('[data-rr-directory]');await shot('09-directory');
 });
 await test('workshop',async(p,{click,shot})=>{
  await p.evaluate(()=>enterBook('dianxi'));await click('[data-rr-edit]');await p.locator('.jr-editor-main').waitFor();await shot('10-workshop');await click('[data-jr-tool=words]');
  await p.locator('[name=jrTitle]').fill('沿途的山色');await click('[data-jr=revert]');assert.notEqual(await p.locator('[name=jrTitle]').inputValue(),'沿途的山色');
  await click('[data-jr=redo]');assert.equal(await p.locator('[name=jrTitle]').inputValue(),'沿途的山色');await shot('11-workshop-redo');
  await click('[data-jr-tool=stamp]');await click('[data-jr-sticker]');
  const canvas=p.locator('.jr-workproof canvas').first();await canvas.evaluate(el=>el.scrollIntoView({block:'center'}));const r=await canvas.boundingBox();
  const cx=r.x+r.width/2,cy=Math.max(85,Math.min(height-85,r.y+r.height*.45));
  await p.mouse.move(cx-28,cy);await p.mouse.down();await p.mouse.move(cx+5,cy,{steps:8});await shot('11b-magnetic-guide');await p.mouse.up();
  await p.waitForFunction(()=>Object.keys(localStorage).filter(k=>k.startsWith('roamind.page-edit.v1.')).some(k=>JSON.parse(localStorage.getItem(k)).page?.stickers?.at(-1)?.x===.5));
 });
 await test('itinerary',async(p,{shot})=>{await p.evaluate(()=>enterPlan());await shot('12-trips');await p.evaluate(()=>enterPlan('dianxi'));await shot('13-trip-detail')});
 await test('service',async(p,{click,shot})=>{
  await click('[data-area=service]');await p.evaluate(()=>CommerceService.openItem(CommerceService.catalog().find(o=>o.type==='guide').id));
  await p.locator('.svc-verify-card').scrollIntoViewIfNeeded();await shot('14-expert');
  await click('[data-svc-voice-btn]');await p.waitForFunction(()=>!document.querySelector('[data-svc-voice] audio').paused);
  await p.evaluate(()=>{window.__priorAudio=document.querySelector('[data-svc-voice] audio')});
  await click('[data-svc-action=cart]');assert.ok(await p.evaluate(()=>__priorAudio.paused&&!__priorAudio.isConnected));await p.locator('[data-tc-config] [type=submit]').click();await p.locator('.tc-added').waitFor();await click('[data-tc-view]');
  await click('[data-tc-split="4"]');await shot('15-bag');assert.match(await p.locator('.tc-per-person').innerText(),/4 人/);
  await click('[data-tc-checkout]');await click('[data-tc-confirm] [type=submit]');await shot('16-receipt');assert.match(await p.locator('.tc-receipt').innerText(),/按 4 人/);
 });
 await test('route',async(p,{click,shot,exported})=>{
  await click('[data-area=tour]');await p.evaluate(()=>CommerceTours.openItem(CommerceTours.baseProducts()[0].id));
  const current=p.locator('[data-ct-current]');await current.locator('[data-folio-dir="1"]').click();await p.waitForTimeout(800);
  await current.locator('[data-ct-folio]').scrollIntoViewIfNeeded();await shot('17-field-book');assert.match(await current.locator('[data-folio-count]').innerText(),/02/);await current.locator('[data-voice-toggle]').click();await p.waitForFunction(()=>!document.querySelector('[data-ct-current] audio').paused);
  await current.locator('[data-route-action=quote]').click();await shot('18-route-quote');await click('[data-q-png]');await exported('19-quote.png');
 });
 await test('desk',async(p,{click,shot})=>{
  await click('#railToggle');await click('[data-ra-partner]');const f=p.locator('[data-partner-form]');
  await f.locator('[name=advisor]').fill('山野顾问');await f.locator('[type=submit]').click();assert.match(await p.locator('[data-partner-sig]').innerText(),/山野顾问/);await shot('20-desk');
  await click('[data-desk-card-tour]');assert.match(await p.locator('[data-hv-advisor]').inputValue(),/山野顾问/);await shot('21-advisor-card');await p.evaluate(()=>window.clientBack());await p.locator('[data-partner-form]').waitFor();
 });
 await test('long-quote',async(p,{dir})=>{
  const uri=await p.evaluate(async()=>{const {dataUrl}=await RoamindShare.renderQuotePNG({title:'沿途'.repeat(50),subtitle:'远方'.repeat(60),total:'¥123,456,789.98',perPerson:'¥61,728,394.99 / 人',code:'A'.repeat(80),items:Array.from({length:30},(_,i)=>({title:'第'+(i+1)+'项 喜洲慢行'.repeat(7),meta:'大理 · 沙溪 · '.repeat(8),price:'¥9,999,999.98'})),note:'顾问与旅行社核对档期。'.repeat(20)});return dataUrl});
  fs.writeFileSync(path.join(dir,'22-long-quote.png'),Buffer.from(uri.split(',')[1],'base64'));
 });
 await test('offline-book',async(p,{shot,dir})=>{
  const html=await p.evaluate(async()=>{const book=JourneyBooks.get('dianxi');return (await RoamindShare.bookFile(book)).text()});const file=path.join(dir,'journal.html');fs.writeFileSync(file,html);
  await p.goto('file:///'+file.replaceAll('\\','/'));await p.locator('.wxf-shell').waitFor();await shot('23-offline-journal');
 });
await test('future-trip',async(p,{click,shot})=>{
  await p.evaluate(()=>enterPlan());await click('[data-pi-create]');
  const form=p.locator('form.pi-create');
  await form.locator('[name=title]').fill('沙溪次日出发');await form.locator('[name=places]').fill('大理、沙溪');
  await form.locator('[name=start]').fill(new Date(Date.now()+32*3600000).toISOString().slice(0,10));
  await form.locator('[type=submit]').click();await click('[data-pi-open]');await click('[data-it-back]');
  const card=p.locator('.pi-card').filter({hasText:'沙溪次日出发'});
  assert.equal(await card.locator('.pi-countdown').innerText(),'明天出发');await card.scrollIntoViewIfNeeded();await shot('24-countdown');
  await card.locator('[data-pi-plan]').click();await p.locator('[data-it-bridge]').scrollIntoViewIfNeeded();await shot('25-recommend');await click('[data-it-bridge-dismiss]');assert.equal(await p.locator('[data-it-bridge]:visible').count(),0);
 });
 await test('combine-history',async(p,{click,shot})=>{
  await click('[data-area=service]');await p.evaluate(()=>CommerceService.openItem(CommerceService.catalog().find(o=>o.type==='guide').id));
  await click('[data-svc-action=cart]');await click('[data-tc-config] [type=submit]');await click('[data-tc-view]');await click('[data-tc-split="4"]');
  await click('[data-tc-combo]');await click('[data-tc-config] [type=submit]');await click('[data-tc-view]');assert.equal(await p.locator('[data-tc-select]').count(),2);
  await shot('26-combination');await click('[data-tc-checkout]');await click('[data-tc-confirm] [type=submit]');assert.match(await p.locator('.tc-receipt').innerText(),/按 4 人/);
  await p.evaluate(()=>TravelCart.open());await click('[data-tc-history]');await click('[data-tc-order]');assert.match(await p.locator('.tc-receipt').innerText(),/按 4 人/);await shot('27-history');
 });
 await context.close();
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.ROAMIND_QA_BROWSER,headless:true});try{for(const size of [[390,844],[844,390]])await run(browser,size)}finally{await browser.close();server.close();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({results,errors},null,2))}console.log('PAGE_ERRORS:',errors.filter(e=>e[0]==='PAGE_ERROR').length, 'ERRORS:',errors.length);if(results.some(r=>!r.pass)||errors.length)process.exitCode=1})().catch(e=>{console.error(e);server.close();process.exitCode=1});
