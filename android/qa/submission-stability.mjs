// Actual staged client, with a synthetic Android bridge. No live service requests.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile,writeFile,mkdir,stat} from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const require=createRequire(import.meta.url);
const {chromium}=require(process.env.ROAMIND_QA_PLAYWRIGHT||'playwright');
const repository=fileURLToPath(new URL('../../',import.meta.url));
const argument=name=>{const i=process.argv.indexOf(name);return i<0?null:process.argv[i+1];};
const assets=path.resolve(argument('--assets')||path.join(repository,'android/app/build/generated/roamindCommonArtwork'));
const output=path.resolve(argument('--output')||path.join(repository,'work/qa/submission-stability'));
await mkdir(output,{recursive:true});
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.ttf':'font/ttf','.mp4':'video/mp4','.wav':'audio/wav'};
const server=http.createServer(async(req,res)=>{
 try{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  const root=pathname.startsWith('/journal/')?assets:path.join(assets,'client');
  const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(root+path.sep)||!(await stat(file)).isFile())throw Error('not found');
  res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(await readFile(file));
 }catch{res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
function bridge(){
 window.__ready=false;window.__serviceCalls=[];window.__profile={base:'',demo:true,demoSigned:true,signed:false,name:'',fixed:false};
 window.AndroidClient={profile:()=>JSON.stringify(window.__profile),ready(){window.__ready=true;},reloadProfile(){},stopAdvice(){},request(id,action,args){
  const values=JSON.parse(args),ok=value=>window.roamindResult(id,true,value);
  if(action==='legacy'){setTimeout(()=>ok({books:[],moments:[]}),0);return;}
  if(action==='api'){window.__serviceCalls.push({id,action,args:values});return;}
  if(action==='device-model'&&values[0]==='settings'){setTimeout(()=>ok({has_key:false}),0);return;}
  setTimeout(()=>window.roamindResult(id,false,'Synthetic bridge: unsupported action '+action),0);
 }};
}
const results=[],pageErrors=[];
const browser=await chromium.launch({executablePath:process.env.ROAMIND_QA_BROWSER||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
async function check(page,name,run){
 try{const details=await run();results.push({name,pass:true,...(details?{details}:{})});console.log('PASS '+name);}
 catch(error){results.push({name,pass:false,error:error.message});console.log('FAIL '+name+': '+error.message);await page.screenshot({path:path.join(output,name+'-failed.png')}).catch(()=>{});}
}
async function serviceForm(page){
 await page.evaluate(()=>{
  window.__profile.signed=true;window.__serviceCalls=[];
  openSheet('提交需求','<form class="svc-form"><label>你的说明<textarea name="notes" rows="3">保留这一段说明</textarea></label><div style="height:560px"></div><button type="submit" class="svc-btn solid" data-svc-submit>提交需求</button></form>',h=>{
   const f=h.querySelector('form');window.__sourceForm=f;
   f.onsubmit=e=>{e.preventDefault();Client.inquire({type:'guide',title:'合成验收需求',place:'沙溪'},{city:'沙溪',specific:'界面验收',notes:f.elements.notes.value,people:1},f.querySelector('[type=submit]'));};
  });
 });
 await page.waitForTimeout(240);
 await page.evaluate(()=>{document.getElementById('ltSheetBody').scrollTop=10000;});
}
try{
 const context=await browser.newContext({viewport:{width:360,height:780}});await context.addInitScript(bridge);const page=await context.newPage();
 page.on('pageerror',e=>pageErrors.push(e.message));
 await page.goto(origin);await page.waitForFunction(()=>window.__ready);await page.evaluate(()=>document.fonts.ready);
 await check(page,'same-sheet-update-preserves-reading-and-focus',async()=>{
  await page.evaluate(()=>{window.__editHTML='<section><input id="stable-input" name="title" value="保留光标位置"><div style="height:1500px"></div></section>';openSheet('编辑',window.__editHTML);});await page.waitForTimeout(240);
  const value=await page.evaluate(()=>{
   const input=document.getElementById('stable-input'),paper=document.getElementById('ltSheetBody');input.focus({preventScroll:true});input.setSelectionRange(2,4);paper.scrollTop=220;
   const before=paper.scrollTop;openSheet('编辑',window.__editHTML,null,{update:true});
   return {before,after:paper.scrollTop,focused:document.activeElement.id,start:document.activeElement.selectionStart,end:document.activeElement.selectionEnd,animations:document.getElementById('ltDialog').getAnimations().length+paper.getAnimations().length};
  });
  assert.equal(value.after,value.before);assert.equal(value.focused,'stable-input');assert.equal(value.start,2);assert.equal(value.end,4);assert.equal(value.animations,0);return value;
 });
 await check(page,'sheet-height-changes-are-continuous',async()=>{
  const before=await page.evaluate(()=>document.getElementById('ltDialog').getBoundingClientRect().height);
  const start=await page.evaluate(()=>{openSheet('下一页','<section class="client-form"><p>新页面内容</p><button>完成</button></section>');return document.getElementById('ltDialog').getBoundingClientRect().height;});
  assert.ok(Math.abs(start-before)<3);await page.waitForTimeout(240);
  const end=await page.evaluate(()=>document.getElementById('ltDialog').getBoundingClientRect().height);assert.ok(end<before-100);return {before,start,end};
 });
 await check(page,'rapid-navigation-cancels-previous-close',async()=>{
  await page.evaluate(()=>{closeSheet();openSheet('继续编辑','<section class="client-form"><p>仍在当前编辑流程</p></section>');});await page.waitForTimeout(260);
  assert.equal(await page.locator('#ltDialog').evaluate(e=>e.open),true);assert.equal(await page.locator('#ltSheetTitle').textContent(),'继续编辑');
 });
 await check(page,'service-submit-stays-in-place-and-runs-once',async()=>{
  await serviceForm(page);
  const before=await page.evaluate(()=>{const b=document.querySelector('[data-svc-submit]');return {scroll:document.getElementById('ltSheetBody').scrollTop,width:b.getBoundingClientRect().width,height:document.getElementById('ltDialog').getBoundingClientRect().height};});
  await page.evaluate(()=>{const f=window.__sourceForm;f.dispatchEvent(new Event('submit',{cancelable:true}));f.dispatchEvent(new Event('submit',{cancelable:true}));});
  assert.equal(await page.evaluate(()=>window.__serviceCalls.length),1);assert.equal(await page.locator('[data-svc-submit]').getAttribute('aria-busy'),'true');
  const pending=await page.evaluate(()=>({scroll:document.getElementById('ltSheetBody').scrollTop,width:document.querySelector('[data-svc-submit]').getBoundingClientRect().width,height:document.getElementById('ltDialog').getBoundingClientRect().height}));
  assert.equal(pending.scroll,before.scroll);assert.ok(Math.abs(pending.width-before.width)<1);assert.ok(Math.abs(pending.height-before.height)<1);
  await page.screenshot({path:path.join(output,'submit-pending.png')});
  await page.evaluate(()=>window.roamindResult(window.__serviceCalls[0].id,true,{message:'申请已收到，可在我的咨询中查看。'}));await page.waitForTimeout(20);
  const done=await page.evaluate(()=>({same:window.__sourceForm===document.querySelector('#ltSheetBody form'),draft:window.__sourceForm.elements.notes.value,title:document.getElementById('ltSheetTitle').textContent,scroll:document.getElementById('ltSheetBody').scrollTop,disabled:document.querySelector('[data-svc-submit]').disabled}));
  assert.equal(done.same,true);assert.equal(done.draft,'保留这一段说明');assert.equal(done.title,'提交需求');assert.equal(done.scroll,before.scroll);assert.equal(done.disabled,true);
  await page.evaluate(()=>window.__sourceForm.dispatchEvent(new Event('submit',{cancelable:true})));assert.equal(await page.evaluate(()=>window.__serviceCalls.length),1);
  await page.screenshot({path:path.join(output,'submit-saved-in-place.png')});
  await page.setViewportSize({width:320,height:780});const narrow=await page.locator('[data-svc-submit]').evaluate(b=>({left:b.getBoundingClientRect().left,right:b.getBoundingClientRect().right,viewport:innerWidth,minWidth:b.style.minWidth}));assert.ok(narrow.left>=0&&narrow.right<=narrow.viewport);assert.equal(narrow.minWidth,'');await page.setViewportSize({width:360,height:780});return {before,pending,done,narrow};
 });
 await check(page,'failed-submit-keeps-draft-and-reuses-operation',async()=>{
  await serviceForm(page);await page.evaluate(()=>window.__sourceForm.dispatchEvent(new Event('submit',{cancelable:true})));
  await page.evaluate(()=>window.roamindResult(window.__serviceCalls[0].id,false,'暂时没有连上，请重试。'));await page.waitForTimeout(20);
  assert.equal(await page.locator('[data-svc-submit]').isEnabled(),true);assert.equal(await page.locator('textarea[name=notes]').inputValue(),'保留这一段说明');assert.match(await page.locator('.client-submit-status').textContent(),/请重试/);
  await page.evaluate(()=>window.__sourceForm.dispatchEvent(new Event('submit',{cancelable:true})));const operations=await page.evaluate(()=>window.__serviceCalls.map(c=>c.args[2]));assert.equal(operations.length,2);assert.equal(operations[0],operations[1]);
  await page.evaluate(()=>window.roamindResult(window.__serviceCalls[1].id,true,{message:'重试成功。'}));
 });
 await check(page,'late-submit-response-cannot-reopen-old-form',async()=>{
  await serviceForm(page);await page.evaluate(()=>{window.__sourceForm.dispatchEvent(new Event('submit',{cancelable:true}));openSheet('已经返回','<section><p>当前页面保持不变</p></section>');});
  await page.evaluate(()=>window.roamindResult(window.__serviceCalls[0].id,true,{message:'旧请求已成功。'}));await page.waitForTimeout(240);
  assert.equal(await page.locator('#ltSheetTitle').textContent(),'已经返回');assert.equal(await page.locator('[data-svc-submit]').count(),0);
 });
 await check(page,'list-loading-has-status-and-respects-navigation',async()=>{
  await page.evaluate(()=>{window.__serviceCalls=[];openSheet('我的记录','<section data-list></section>',h=>Client.commercialList(h.querySelector('[data-list]'),'service'));});
  assert.equal(await page.locator('.client-request-list .ui-busy').count(),1);assert.equal(await page.evaluate(()=>window.__serviceCalls.length),3);
  await page.evaluate(()=>{openSheet('其他页面','<section><p>已离开记录列表</p></section>');for(const c of window.__serviceCalls)window.roamindResult(c.id,true,{items:[{id:'synthetic',title:'只用于界面检查'}]});});await page.waitForTimeout(240);
  assert.equal(await page.locator('#ltSheetTitle').textContent(),'其他页面');assert.equal(await page.locator('[data-request-items]').count(),0);
 });
 await check(page,'quick-section-switches-keep-one-small-transition',async()=>{
  await page.evaluate(()=>closeSheet());await page.waitForTimeout(180);
  const measured=await page.evaluate(()=>{switchTo('service','browse','all');switchTo('tour','browse','all');const main=document.getElementById('ltMain'),style=getComputedStyle(main);return {animations:main.getAnimations().length,opacity:Number(style.opacity),transform:style.transform,view:document.getElementById('liteApp').dataset.view};});
  assert.equal(measured.animations,1);assert.ok(measured.opacity>=.93);assert.equal(measured.view,'tour-browse');return measured;
 });
 await context.close();
 const quiet=await browser.newContext({viewport:{width:360,height:780},reducedMotion:'reduce'});await quiet.addInitScript(bridge);const still=await quiet.newPage();await still.goto(origin);await still.waitForFunction(()=>window.__ready);
 await check(still,'reduced-motion-skips-surface-and-spinner-motion',async()=>{
  const measured=await still.evaluate(()=>{openSheet('等待','<p class="ui-busy" role="status">正在读取</p>');const panel=document.getElementById('ltDialog'),count=panel.getAnimations().length,spinner=getComputedStyle(document.querySelector('.ui-busy'),'::before').animationName;closeSheet();return {count,spinner,closed:!panel.open};});
  assert.equal(measured.count,0);assert.equal(measured.spinner,'none');assert.equal(measured.closed,true);return measured;
 });
 await quiet.close();
}finally{
 await browser.close();await new Promise(resolve=>server.close(resolve));
 await writeFile(path.join(output,'results.json'),JSON.stringify({scope:'Actual staged WebView client in Chromium; synthetic Android bridge and service responses. No real backend, Android system flow, or model provider validated.',results,pageErrors},null,2));
}
console.log(JSON.stringify({passed:results.filter(r=>r.pass).length,failed:results.filter(r=>!r.pass),pageErrors},null,2));
if(results.some(r=>!r.pass)||pageErrors.length)process.exitCode=1;
