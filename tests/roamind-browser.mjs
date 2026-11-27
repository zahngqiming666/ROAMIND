import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {browserFixture} from './journey-browser-fixture.mjs';
const f=await browserFixture('roamind-shell',4589,{viewport:{width:390,height:844}});
const dir=new URL('../deliverables/screenshots/web/',import.meta.url);mkdirSync(dir,{recursive:true});
const {page}=f;
const shot=async name=>writeFileSync(new URL(name+'.png',dir),await page.screenshot({animations:'disabled'}));
try{
 await f.step('新账号注册进入同一个私人档案',async()=>{
  await page.goto(f.base+'/companion.html');await page.locator('#account [name=username]').fill('测试旅客'+Date.now());await page.locator('#account [name=password]').fill(crypto.randomUUID());
  await page.locator('#account [name=register]').click();await page.waitForFunction(()=>document.getElementById('identity')?.textContent.includes('测试旅客'));await shot('companion');
 });
 await f.step('记录抽屉和真实保存',async()=>{
  await page.goto(f.base+'/');await page.getByRole('button',{name:'新建手账',exact:true}).waitFor();await page.locator('.sx-record-button').click();await page.locator('dialog.sx-capture').waitFor();await shot('record-390');
  await page.locator('#jx-moment-form textarea[name=text]').fill('站在桥上听了一会儿雨。');await page.locator('.sx-capture-save').click();
  await page.waitForSelector('dialog.sx-capture',{state:'hidden'});
 });
 await f.step('3+1 导航及各目的页，含窄屏与桌面',async()=>{
  for(const w of [320,390,768,1440]){
   await page.setViewportSize({width:w,height:w>=768?900:844});
   const nav=page.locator('.sx-reference-dock .yx-bottom-nav');await nav.waitFor();assert.equal(await nav.locator('a').count(),3);assert.equal(await page.locator('.sx-reference-dock > .sx-record-button').count(),1);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   for(const route of ['tours','services','moments']){await nav.locator('a[href="#'+route+'"]').click();await page.waitForFunction(r=>document.getElementById('youxin-root')?.dataset.route==='#'+r,route);if(w===390)await shot(route+'-390');}
  }
 });
 await f.step('已保存片刻按原文检索且可打开',async()=>{
  await page.setViewportSize({width:390,height:844});await page.goto(f.base+'/companion.html');await page.locator('#lookup input').fill('桥上');await page.locator('#lookup button').click();const link=page.locator('#matches a').first();await link.waitFor();await link.click();await page.waitForFunction(()=>location.hash.startsWith('#moment/'));await page.getByText('站在桥上听了一会儿雨。',{exact:false}).first().waitFor();await shot('moment-detail');
 });
 await f.step('会话欢迎页',async()=>{await page.goto(f.base+'/#assistant');await page.locator('#chatlog').waitFor();assert.equal(await page.locator('[data-welcome=true]').count(),1);await shot('assistant');});
 f.report.passed=true;
}finally{await f.close();writeFileSync(new URL('checks.json',dir),JSON.stringify(f.report,null,2));}

