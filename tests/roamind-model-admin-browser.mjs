import {createRequire} from 'node:module';import {spawn} from 'node:child_process';import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
fs.mkdirSync(path.join(root,'work'), {recursive:true});
const require=createRequire(path.join(root,'package.json')),{chromium}=require('playwright'),tmp=fs.mkdtempSync(path.resolve(root,'work/model-policy-')),base='http://127.0.0.1:14321';
const server=spawn(process.execPath,['server/local.mjs'],{cwd:root,env:{...process.env,PORT:'14321',DATABASE_PATH:path.join(tmp,'qa.sqlite'),PRIVATE_STORAGE_PATH:path.join(tmp,'assets')},stdio:'ignore',windowsHide:true});let b;
try{
 for(let i=0;i<30;i++){try{const r=await fetch(base+'/model-operations.html');if(r.ok)break;}catch{}await new Promise(r=>setTimeout(r,200));}
 b=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 const page=await b.newPage({viewport:{width:1280,height:900}});await page.goto(base+'/model-operations.html');await page.getByText('没有此操作的权限').waitFor();console.log('ordinary account denied');
 await page.request.post(base+'/dev/session',{data:{persona:'admin'}});await page.goto(base+'/ops');const link=page.getByRole('link',{name:'模型策略与用量'});assert.equal(await link.getAttribute('href'),'/model-operations.html');await link.click();await page.locator('#limit').waitFor();await page.getByLabel('每个账号每日可发起的模型请求').fill('3');await page.getByRole('button',{name:'保存策略'}).click();await page.getByText('策略已生效').waitFor();await page.reload();assert.equal(await page.locator('#limit').inputValue(),'3');await page.getByText('所选日期内没有模型请求').waitFor();const img=path.join(root,'deliverables/screenshots/operations-2.0.4');fs.mkdirSync(img,{recursive:true});await page.screenshot({path:path.join(img,'model-policy.png'),fullPage:true});await page.setViewportSize({width:390,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));console.log('operator policy save reload; correct empty report; mobile width valid');
}finally{await b?.close();server.kill();}
