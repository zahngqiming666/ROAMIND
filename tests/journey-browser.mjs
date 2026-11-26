import {waitForApplication,reveal,clickControl} from './application-browser-controls.mjs';
// Batch 2 UI acceptance. Uses a fresh local-only database and never real accounts.
// Run with Node 24.22+; the process launches system Chrome and its own loopback API.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {existsSync,mkdirSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import net from 'node:net';
import {chromium} from 'playwright';

const root=fileURLToPath(new URL('../',import.meta.url));
const runId=new Date().toISOString().replace(/[:.]/g,'-')+'-'+process.pid;
const port=4341,base=`http://127.0.0.1:${port}`;
const evidence=path.join(root,'docs/next-stage/evidence/batch2');
const runDirectory=path.join(evidence,runId);
const database=path.join(root,'work',`batch2-browser-${runId}.sqlite`);
const executable=process.env.BROWSER_EXECUTABLE_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
mkdirSync(runDirectory,{recursive:true});
const report={passed:false,run_id:runId,started_at:new Date().toISOString(),node:process.version,browser:executable,base_url:base,database,isolation:'Fresh test-only SQLite database; simulated local identities; no external providers or purchases.',checks:[],screenshots:[],page_errors:[],blocked_external_requests:[],limitations:['Browser simulation does not establish WeChat real-device behavior or external integration readiness.']};
let server,browser,page,currentStep='initialization',serverOutput='',serverStopped=false;
const records={};

async function step(name,fn){
 currentStep=name;const check={name,status:'running',started_at:new Date().toISOString()};report.checks.push(check);
 try{await fn();check.status='passed';check.completed_at=new Date().toISOString();console.log('PASS '+name);}
 catch(error){check.status='failed';check.error=error.stack||String(error);throw error;}
}
async function freePort(){
 await new Promise((resolve,reject)=>{const probe=net.createServer();probe.once('error',reject);probe.listen(port,'127.0.0.1',()=>probe.close(resolve));});
}
async function ready(){
 for(let attempt=0;attempt<60;attempt++){
  if(server.exitCode!==null)throw new Error('Isolated API exited before readiness: '+serverOutput);
  try{const result=await fetch(base+'/api/v1/health',{signal:AbortSignal.timeout(500)});if(result.ok)return;}catch{}
  await new Promise(resolve=>setTimeout(resolve,100));
 }
 throw new Error('Isolated API did not become ready: '+serverOutput);
}
async function api(route,{method='GET',body,status=200}={}){
 const response=await page.request.fetch(base+'/api/v1'+route,{method,headers:{'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID()},...(body!==undefined?{data:body}:{})});
 const data=await response.json();assert.equal(response.status(),status,`${method} ${route}: ${JSON.stringify(data)}`);return data;
}
async function goto(route,screen){
 await page.goto(base+'/#'+route);await waitForApplication(page,route);
 if(screen)await page.locator(`main[data-journey-screen="${screen}"]`).waitFor({state:'attached'});
 else await page.locator('#youxin-root main:not(.loading)').waitFor();
  if(['journey','moment'].includes(screen))await page.locator(`main [data-action="jx-edit-${screen}"][data-id="${route.split('/')[1]}"]`).waitFor({state:'attached'});
 assert.equal(await page.getByText('暂时无法获取最新信息',{exact:true}).count(),0,'Route failed: '+route);
}
async function fill(form,name,value){
 let field=form.locator(`[name="${name}"]`);await reveal(field);
 if(await field.first().getAttribute('type')==='radio'){
  field=form.locator(`[name="${name}"][value="${value}"]`);assert.equal(await field.count(),1,'Missing radio option '+name+'='+value);await field.locator('xpath=ancestor::label[1]').click();assert.ok(await field.isChecked());return;
 }
 assert.equal(await field.count(),1,'Missing unique field '+name);
 const details=field.locator('xpath=ancestor::details[1]');if(await details.count()&&!await details.evaluate(element=>element.open))await details.locator('summary').first().click();
 const tag=await field.evaluate(element=>element.tagName);
 if(tag==='SELECT')await field.selectOption(value);
 else if(await field.getAttribute('type')==='checkbox')await field.setChecked(value===true);
 else await field.fill(String(value));
}
async function submit(form,method,pathname,button){
 const kind=pathname.includes('/moments')?'moment':'journey',action=kind+(method==='POST'?'.create':'.update');
 const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/journeys/sync'&&r.request().method()==='POST'&&r.request().postDataJSON()?.action===action);
 await form.getByRole('button',{name:button,exact:true}).click();
 const result=await response,data=await result.json();assert.equal(result.status(),200,JSON.stringify(data));
 assert.equal(data.status,'applied');assert.equal(data.op_id,result.request().postDataJSON().op_id);
 await form.waitFor({state:'hidden'});
 if(data.item?.id){
  // Cloud receipts and durable local routes are separate identities in Batch 4.
  // Wait for both the actual cloud ACK and its persisted mapping, not just a local toast.
  await page.waitForFunction(async({kind,serverId})=>{const {createOfflineStore}=await import('/offline/journey-offline.js');const owner=JSON.parse(localStorage.getItem('youxin:offline-session:v1')).owner;const row=(await createOfflineStore().load(owner)).entities.find(row=>row.kind===kind&&row.server_id===serverId);return !!row&&row.cloud?.id===serverId&&location.hash==='#'+kind+'/'+row.id;},{kind,serverId:data.item.id});
  data.item._local_id=decodeURIComponent(new URL(page.url()).hash.split('/')[1]);
  assert.match(data.item._local_id,/^local_/);
  await page.locator(`main [data-action="jx-edit-${kind}"][data-id="${data.item._local_id}"]`).waitFor({state:'attached'});
 }
 return data;
}
async function createJourney(values){
 await goto('journeys','journeys');await page.locator('main [data-action="jx-new-journey"]').first().click();
 const form=page.locator('#jx-journey-form');await form.waitFor();
 for(const [key,value] of Object.entries(values))await fill(form,key,value);
 const result=await submit(form,'POST','/api/v1/journeys','创建旅程');
 await goto('journey/'+result.item._local_id,'journey');return result.item;
}
async function openComposer(journey){
 await goto(journey?'journey/'+(journey._local_id||journey.id):'moments',journey?'journey':'moments');
 const button=page.locator('.yx-record[data-action="jx-record"]');
 await button.click();const form=page.locator('#jx-moment-form');await form.waitFor();return form;
}
async function createMoment(journey,values){
 const form=await openComposer(journey);
 if(values.time_precision!==undefined)await fill(form,'time_precision',values.time_precision);
 for(const [key,value] of Object.entries(values))if(key!=='time_precision')await fill(form,key,value);
 const result=await submit(form,'POST','/api/v1/journeys/'+journey.id+'/moments','私密保存');
 assert.equal(result.item.journey_id,journey.id);return result.item;
}
async function closeDialog(){await page.locator('dialog[open] [aria-label="关闭"]').click();await page.locator('dialog[open]').waitFor({state:'hidden'});}
async function persona(name){
 await page.setViewportSize({width:1440,height:1000});
 const details=page.locator('.yx-dev-switch');await reveal(details);if(!await details.evaluate(element=>element.open))await details.locator('summary').click();
 const me=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/me');
 await details.locator(`[data-action="persona"][data-id="${name}"]`).click();
 const identity=await (await me).json();await page.locator('main[data-journey-screen="moments"]').waitFor();return identity.customer;
}
async function screenshot(label){
 const filename=label+'.png';await page.screenshot({path:path.join(runDirectory,filename),fullPage:true});report.screenshots.push({label,path:path.relative(root,path.join(runDirectory,filename)).replaceAll('\\','/')});
}
async function layout(label){
 for(const width of [1440,768,390]){
  await page.setViewportSize({width,height:width===1440?1000:900});
  await page.evaluate(()=>document.fonts.ready);
  const dimensions=await page.evaluate(()=>({viewport:innerWidth,document:document.documentElement.scrollWidth,body:document.body.scrollWidth}));
  assert.ok(dimensions.document<=width+1&&dimensions.body<=width+1,`${label}: horizontal overflow at ${width}: ${JSON.stringify(dimensions)}`);
  await screenshot(`${label}-${width}`);
 }
}

try{
 await step('isolated server and real Chrome start',async()=>{
  assert.ok(existsSync(path.join(root,'web/journeys-ui.js')),'Journey UI module must exist before browser run');
  assert.ok(existsSync(path.join(root,'public/journey.css')),'Journey stylesheet must exist before browser run');
  assert.ok(existsSync(executable),'System Chrome executable not found');await freePort();
  const env={SystemRoot:process.env.SystemRoot,WINDIR:process.env.WINDIR,TEMP:process.env.TEMP,TMP:process.env.TMP,PATH:process.env.PATH,PORT:String(port),DATABASE_PATH:database};
  server=spawn(process.execPath,['server/local.mjs'],{cwd:root,env,windowsHide:true,stdio:['ignore','pipe','pipe']});
  server.once('exit',()=>{serverStopped=true;});
  server.stdout.on('data',data=>{serverOutput+=data;});server.stderr.on('data',data=>{serverOutput+=data;});await ready();
  browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-first-run','--disable-default-apps']});
  const context=await browser.newContext({viewport:{width:1440,height:1000},locale:'zh-CN',timezoneId:'Asia/Shanghai',reducedMotion:'reduce'});
  await context.route('**/*',route=>{const url=new URL(route.request().url());if(url.origin===base||['data:','blob:'].includes(url.protocol))return route.continue();report.blocked_external_requests.push(url.origin+url.pathname);return route.abort();});
  page=await context.newPage();page.setDefaultTimeout(12000);page.setDefaultNavigationTimeout(15000);
  page.on('pageerror',error=>report.page_errors.push(error.message));
  page.on('dialog',dialog=>{if(dialog.type()==='confirm'&&/删除/.test(dialog.message()))return dialog.accept();return dialog.dismiss();});
  await goto('moments','moments');records.owner=(await api('/me')).customer;
  assert.equal((await api('/journeys')).items.length,0);assert.equal((await api('/moments?owned=1')).items.length,0);
 });
 await step('create independent 18-day and 100-day Journeys in UI',async()=>{
  records.eighteen=await createJourney({title:'浏览器验收 · 十八日慢行',color:'ocean',start_date:'2026-11-01',end_date:'2026-11-18',timezone:'America/Los_Angeles'});
  records.hundred=await createJourney({title:'浏览器验收 · 一百天',color:'moss',start_date:'2026-01-01',end_date:'2026-04-10',timezone:'Asia/Shanghai'});
  assert.equal((Date.parse(records.eighteen.end_date)-Date.parse(records.eighteen.start_date))/86400000+1,18);
  assert.equal((Date.parse(records.hundred.end_date)-Date.parse(records.hundred.start_date))/86400000+1,100);
  assert.equal(records.eighteen.visibility,'private');assert.equal(records.hundred.visibility,'private');
  await page.reload();await page.locator('main[data-journey-screen="journey"]').waitFor();assert.ok((await page.locator('main').innerText()).includes(records.hundred.title));
  await clickControl(page.locator('[data-action="jx-view-days"]'));await page.locator('.jx-calendar-paging').waitFor();
  for(let index=1;index<=4;index++){await page.locator('[data-action="jx-days-next"]').click();await page.waitForFunction(start=>document.querySelector('.jx-calendar-paging')?.textContent.includes('第 '+start+'–'),index*21+1);}
  assert.ok((await page.locator('.jx-calendar-paging').innerText()).includes('85–100'));assert.ok(await page.locator('[data-action="jx-days-next"]').isDisabled());await screenshot('journey-day-100');
  await goto('journeys','journeys');await layout('journey-list');
 });
 await step('save text, emotion, place and intentional blank through actual composer',async()=>{
  const text='  风从海边吹来。\n这一刻不用写成攻略。  ';
  records.exact=await createMoment(records.eighteen,{text,time_precision:'exact',local_date:'2026-11-04',local_time:'18:30',timezone:'America/Los_Angeles',companions:'妈妈、朋友'});
  assert.equal(records.exact.original_text,text);assert.equal(records.exact.occurred_at,'2026-11-05T02:30:00.000Z');assert.equal(records.exact.local_date,'2026-11-04');assert.equal(records.exact.time_precision,'exact');
  assert.equal(records.exact.recorded_at,records.exact.created_at);assert.notEqual(records.exact.recorded_at,records.exact.occurred_at);assert.deepEqual(records.exact.companions,['妈妈','朋友']);
  records.emotion=await createMoment(records.eighteen,{emotion:'平静',time_precision:'unknown'});assert.equal(records.emotion.text,'');assert.equal(records.emotion.emotion,'平静');assert.equal(records.emotion.occurred_at,null);
  records.place=await createMoment(records.eighteen,{place_name:'回家的小路',time_precision:'unknown'});assert.equal(records.place.place.name,'回家的小路');assert.equal(records.place.local_date,null);
  records.blank=await createMoment(records.eighteen,{intentional_blank:true,time_precision:'unknown'});assert.equal(records.blank.intentional_blank,true);assert.equal(records.blank.text,'');
  for(const row of [records.exact,records.emotion,records.place,records.blank])assert.equal(row.visibility,'private');
 });
 await step('backdated note follows happened date and edit preserves original and timestamp',async()=>{
  records.backdated=await createMoment(records.eighteen,{text:'补记那年冬天',time_precision:'day',local_date:'2020-01-02',timezone:'Asia/Shanghai'});
  await goto('journey/'+records.eighteen.id,'journey');
  const links=await page.locator('main a[href^="#moment/"]').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('href')));assert.ok([records.backdated.id,records.backdated._local_id].some(id=>links[0]==='#moment/'+id),'Backdated card must appear before later happened dates, using either verified identity alias');
  const timeline=await api('/journeys/'+records.eighteen.id+'/moments');assert.equal(timeline.items[0].id,records.backdated.id);
  await goto('moment/'+records.exact.id,'moment');await page.locator('[data-action="jx-edit-moment"][data-id="'+records.exact.id+'"]').click();
  const form=page.locator('#jx-moment-form');await form.waitFor();await fill(form,'text','后来补充：还记得那阵海风。');
  const edited=(await submit(form,'PATCH','/api/v1/moments/'+records.exact.id,'保存修改')).item;
  assert.equal(edited.original_text,records.exact.original_text);assert.equal(edited.text,'后来补充：还记得那阵海风。');assert.equal(edited.occurred_at,records.exact.occurred_at);assert.equal(edited.recorded_at,records.exact.recorded_at);
  const detail=await api('/moments/'+records.exact.id);assert.equal(detail.revisions.length,2);
  await page.reload();await page.locator('main[data-journey-screen="moment"]').waitFor();assert.ok((await page.locator('main').innerText()).includes(edited.text));await clickControl(page.locator('.jx-detail-inspector > summary'));assert.ok((await page.locator('main').innerText()).includes('记录于'));
  await screenshot('moment-original-and-edited');
 });
 await step('private record pages and composer fit 1440, 768 and 390 widths',async()=>{
  await goto('journey/'+records.eighteen.id,'journey');await layout('journey-timeline');
  await goto('moments','moments');await layout('personal-moments');
  await page.setViewportSize({width:390,height:844});const form=await openComposer(records.eighteen);await fill(form,'text','手机上未提交的草稿');
  const box=await form.boundingBox();assert.ok(box.x>=0&&box.x+box.width<=391,'Mobile composer extends beyond viewport');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Composer causes page overflow');await screenshot('composer-390');await closeDialog();
 });
 await step('draft reload, account switch and unauthorized reads remain isolated',async()=>{
  await page.setViewportSize({width:1440,height:1000});let form=await openComposer(null);await fill(form,'text','只有原账号可见的草稿 A');
  await page.waitForFunction(()=>Object.keys(localStorage).some(key=>key.startsWith('youxin-private-v1:')&&localStorage.getItem(key).includes('只有原账号可见的草稿 A')));
  await page.reload();await page.locator('main[data-journey-screen="moments"]').waitFor();form=await openComposer(null);assert.equal(await form.locator('[name="text"]').inputValue(),'只有原账号可见的草稿 A');await closeDialog();
  records.other=await persona('other');assert.notEqual(records.other.id,records.owner.id);assert.equal((await api('/journeys')).items.length,0);assert.equal((await api('/moments?owned=1')).items.length,0);
  assert.equal(await page.locator('main a[href="#moment/'+records.exact.id+'"], main a[href="#moment/'+records.exact._local_id+'"]').count(),0);assert.ok(!(await page.locator('main').innerText()).includes('后来补充：还记得那阵海风。'));
  await api('/journeys/'+records.eighteen.id,{status:404});await api('/moments/'+records.exact.id,{status:404});
  form=await openComposer(null);assert.equal(await form.locator('[name="text"]').inputValue(),'');await fill(form,'text','另一账号的草稿 B');await closeDialog();
  await persona('traveler');form=await openComposer(null);assert.equal(await form.locator('[name="text"]').inputValue(),'只有原账号可见的草稿 A');assert.ok(!(await form.innerText()).includes('另一账号的草稿 B'));await closeDialog();
 });
 await step('existing catalog, DIY and transaction entry links still work without making orders',async()=>{
  await goto('travel');await page.locator('main[data-travel-screen]').waitFor();await page.locator('main a[href="#catalog"]').first().click();await page.locator('#cmp-catalog').waitFor();
  await goto('travel');await page.locator('main a[href="#diy-full"]').first().click();await waitForApplication(page,'diy-full');await page.locator('#youxin-root[data-page="diy-full"] main:not(.loading)').waitFor();assert.equal(await page.getByText('暂时无法获取最新信息',{exact:true}).count(),0);
  await goto('travel');await clickControl(page.locator('main a[href="#travel-records"]'));await page.locator('#youxin-root[data-page="travel-records"] main:not(.loading)').waitFor();
  for(const route of ['/me/orders','/me/tour-orders','/me/service-bookings'])assert.equal((await api(route)).items.length,0,route+' should remain empty');
  await screenshot('legacy-travel-records');
 });
 await step('deleting a Journey container preserves author records in personal archive',async()=>{
  await goto('journey/'+records.eighteen.id,'journey');
  const deleted=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/journeys/sync'&&r.request().method()==='POST'&&r.request().postDataJSON()?.action==='journey.delete'&&r.request().postDataJSON()?.entity_id===records.eighteen.id);
  await clickControl(page.locator('[data-action="jx-delete-journey"][data-id="'+records.eighteen.id+'"]'));
  await page.locator('dialog[open] [data-action="jx-confirm-delete"]').click();
  assert.equal((await deleted).status(),200);
  await page.waitForURL(url=>url.hash==='#journeys');await page.locator('main[data-journey-screen="journeys"]').waitFor();await page.locator('main a[href="#journey/'+records.hundred._local_id+'"]').waitFor();
  await api('/journeys/'+records.eighteen.id,{status:404});
  const archive=await api('/moments?owned=1');assert.ok(archive.items.some(row=>row.id===records.exact.id));assert.ok(archive.items.some(row=>row.id===records.blank.id));
  await goto('moments','moments');await page.locator('main a[href="#moment/'+records.exact._local_id+'"]').waitFor();
  await goto('moment/'+records.exact.id,'moment');assert.ok((await page.locator('main').innerText()).includes('后来补充：还记得那阵海风。'));await screenshot('personal-record-after-container-delete');
 });
 await step('no uncaught browser JavaScript errors',async()=>{assert.deepEqual(report.page_errors,[]);});
 report.passed=true;
}catch(error){
 report.failure={step:currentStep,message:error.message,stack:error.stack};
 if(page&&!page.isClosed())try{await screenshot('failure');}catch{}
 console.error(error.stack||error);process.exitCode=1;
}finally{
 if(browser)await browser.close().catch(()=>{});
 if(server&&!serverStopped){const exited=new Promise(resolve=>server.once('exit',resolve));server.kill();await Promise.race([exited,new Promise(resolve=>setTimeout(resolve,4000))]);if(!serverStopped){server.kill('SIGKILL');await exited;}}
 report.completed_at=new Date().toISOString();report.server_stopped=!server||serverStopped;
 writeFileSync(path.join(runDirectory,'server.log'),serverOutput);
 writeFileSync(path.join(runDirectory,'report.json'),JSON.stringify(report,null,2));
 writeFileSync(path.join(evidence,'latest-browser-report.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify({passed:report.passed,checks:report.checks.length,report:path.relative(root,path.join(runDirectory,'report.json')),server_stopped:report.server_stopped}));
}
