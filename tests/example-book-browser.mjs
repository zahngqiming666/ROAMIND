import assert from 'node:assert/strict';
import fs from 'node:fs';
import {browserFixture} from './journey-browser-fixture.mjs';
const f=await browserFixture('release-2-0-2',14832,{viewport:{width:390,height:844}}),{page}=f;
const shots=new URL('../deliverables/screenshots/web-2.0.2/',import.meta.url);
fs.mkdirSync(shots,{recursive:true});const measure=[];
const shot=async key=>fs.writeFileSync(new URL(key+'.png',shots),await page.screenshot({animations:'disabled'}));
try{
 await f.step('搜索、开原片、预览并下载单文件，断网打开',async()=>{
  await page.goto(f.base+'/example/index.html');await page.locator('.moment').first().waitFor();await page.locator('img').first().evaluate(e=>e.decode());assert.equal(await page.locator('.moment').count(),3);await shot('album');
  await page.locator('#suggest').click();assert.equal(await page.locator('.moment').count(),1);await page.locator('.moment').click();await page.getByText('仅自己可见的备注：给家里人留了一张原片。').waitFor();
  await page.locator('#back').click();await page.locator('#compose').click();await page.locator('[value=lake]').check();await page.locator('[name=photos]').check();await page.getByText('预览分享页',{exact:true}).click();await page.locator('#download').waitFor();await shot('share-preview');
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#download').click()]);const output=await download.path(),html=fs.readFileSync(output,'utf8');
  assert.match(html,/data:image\/jpeg;base64,/);assert.doesNotMatch(html,/仅自己可见|丽江 · 蓝月谷|屋檐底下的早晨|雪线以上/);
  const offline=await f.context.newPage();await f.context.setOffline(true);await offline.setContent(html);assert.ok(await offline.locator('img').evaluate(async i=>{await i.decode();return i.naturalWidth>200;}));await offline.close();await f.context.setOffline(false);
 });
  await page.goto(f.base+'/companion.html');await page.locator('#account [name=username]').fill('演示校验'+Date.now());await page.locator('#account [name=password]').fill(crypto.randomUUID());await page.locator('#account [name=register]').click();await page.waitForFunction(()=>document.getElementById('identity')?.textContent.includes('演示校验'));
 await f.step('跟团与服务栏目改变结果，所选需求类型进入真实表单',async()=>{
  await page.goto(f.base+'/#tours');const rail=page.getByRole('navigation',{name:'跟团栏目'});await rail.getByText('湖畔').click();await page.waitForFunction(()=>document.querySelector('.rm-photo-strip')?.children.length===1);assert.match(await page.locator('.rm-photo-strip').innerText(),/蓝月谷/);await rail.getByText('全部').click();await page.waitForFunction(()=>document.querySelector('.rm-photo-strip')?.children.length===3);await page.locator('.rm-section-bar img').first().evaluate(i=>i.decode());await shot('tours');
  await page.goto(f.base+'/#services');const svc=page.getByRole('navigation',{name:'服务栏目'});await svc.getByText('交通').click();await page.getByRole('link',{name:/接送与交通/}).waitFor();assert.match(await page.locator('.gx-service-list').innerText(),/接送与交通/);await shot('transport');await svc.getByText('住宿').click();await page.getByRole('link',{name:/住宿咨询/}).click();
  await page.locator('#service-demand-form').waitFor();assert.equal(await page.locator('[name=service_type]').inputValue(),'stay');
 });
 await f.step('三档手机宽度上的实际媒体面板和底部触控区',async()=>{
  await page.goto(f.base+'/');await page.getByRole('button',{name:'新建手账',exact:true}).waitFor();await page.locator('.sx-record-button').click();await page.locator('dialog.sx-capture').waitFor();
  for(const width of [320,390,430]){
    await page.setViewportSize({width,height:844});const dims=await page.locator('.gx-capture-choice').evaluateAll(ns=>ns.map(n=>{const r=n.getBoundingClientRect();return [r.x,r.y,r.width,r.height];}));
    assert.equal(dims.length,4);assert.equal(dims[0][1],dims[1][1]);assert.equal(dims[0][0],dims[2][0]);assert.ok(dims.every(d=>d[2]>100&&d[3]>=64));const close=await page.locator('.sx-capture-close').boundingBox();assert.ok(Math.abs(close.width-close.height)<2);measure.push({width,controls:dims,close});await shot('capture-'+width);
  }
 });
 await f.finish();
}finally{await f.close();fs.writeFileSync(new URL('../../reports/web-2.0.2.json',shots),JSON.stringify({...f.report,measure},null,2));}

