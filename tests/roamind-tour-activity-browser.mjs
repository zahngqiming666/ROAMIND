import {createRequire} from 'node:module';import {pathToFileURL} from 'node:url';import {spawn} from 'node:child_process';import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
fs.mkdirSync(path.join(root,'work'), {recursive:true});
const req=createRequire(path.join(root,'package.json')),{chromium}=req('playwright'),tmp=fs.mkdtempSync(path.resolve(root,'work/tour-activity-')),base='http://127.0.0.1:14329',checks=[];
const {fixture}=await import(pathToFileURL(path.join(root,'tests/v12-fixture.mjs')));
const server=spawn(process.execPath,['server/local.mjs'],{cwd:root,env:{...process.env,PORT:'14329',DATABASE_PATH:path.join(tmp,'fixture.sqlite'),PRIVATE_STORAGE_PATH:path.join(tmp,'media')},stdio:'ignore',windowsHide:true});let browser;
async function call(path,method='GET',data=null,persona='admin',expected=200){const r=await fetch(base+'/api/v1'+path,{method,headers:{Cookie:'yx_local='+persona,'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID()},...(data?{body:JSON.stringify(data)}:{})});const o=await r.json();assert.equal(r.status,expected,JSON.stringify(o));return o;}
try{for(let i=0;i<60;i++){try{if((await fetch(base+'/api/v1/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,150));}
 const {product}=await fixture(call),admin='/admin/tours/'+product.id;
 browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 const p=await browser.newPage({viewport:{width:1440,height:960}});p.setDefaultTimeout(7000);
 await p.request.post(base+'/dev/session',{data:{persona:'admin'}});await p.goto(base+'/#studio/tour/'+product.id);
 await p.getByRole('button',{name:'编辑线路资料'}).click();const d=p.locator('dialog[open]');await d.locator('[name=suitable_for]').fill('适合能连续步行两小时的旅行者');await d.locator('[name=reason]').fill('合成测试资料更新');await d.locator('button[type=submit]').click();await d.waitFor({state:'hidden'});checks.push('运营人员从线路资料写入适合人群');
 await p.getByRole('button',{name:'编辑每日行程'}).click();await d.locator('[name=d_1_intensity]').selectOption('适中');await d.locator('[name=d_1_free]').fill('09:00-10:30\n14:00-15:15');await d.locator('[name=d_2_free]').fill('无');await d.locator('[name=reason]').fill('核对当地时间与活动安排');await d.locator('button[type=submit]').click();await d.waitFor({state:'hidden'});assert.equal((await call(admin)).itinerary[0].free_time_windows.length,2);checks.push('每日编辑器保存强度、两个时段和第二日无自由活动');
 for(const status of ['reviewing','published'])await call(admin+'/status','POST',{status,reason:'隔离测试发布审核'});
 await p.request.post(base+'/dev/session',{data:{persona:'visitor'}});await p.setViewportSize({width:390,height:844});await p.goto(base+'/#tour/'+product.id);await p.getByText('适合人群 · 适合能连续步行两小时的旅行者').waitFor();await p.getByText('活动强度 · 适中').waitFor();await p.getByText('自由活动 · 09:00–10:30、14:00–15:15（当地时间）').waitFor();assert(await p.evaluate(()=>innerWidth>=document.documentElement.scrollWidth-1));checks.push('游客手机宽度能读取核验发布的人群、每日强度和当地时段');
 const out=path.join(root,'deliverables/screenshots/web/tour-activity.png');await p.screenshot({path:out,fullPage:true});fs.writeFileSync(path.join(root,'deliverables/reports/tour-activity-browser.json'),JSON.stringify({passed:true,at:new Date().toISOString(),browser:browser.version(),viewports:['1440x960','390x844'],checks,screenshots:['deliverables/screenshots/web/tour-activity.png'],scope:'真实 Chrome、隔离 SQLite、合成旅行社和本地测试身份，未向供应商发单。'},null,2)+'\n');console.log(checks);
}finally{await browser?.close();server.kill();}
