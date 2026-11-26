import assert from 'node:assert/strict';
import {browserFixture} from './journey-browser-fixture.mjs';
const f=await browserFixture('batch4-shell',4344);
let page=f.page;
try{
 await f.step('a verified local identity and public shell are prepared online',async()=>{
  await page.goto(f.base+'/#moments');await page.locator('[data-action="jx-record"]').first().waitFor();
  await page.waitForFunction(()=>navigator.serviceWorker.controller);
  const prepared=await page.evaluate(async()=>({identity:JSON.parse(localStorage.getItem('youxin:offline-session:v1')),caches:await caches.keys()}));
  assert.ok(prepared.identity.owner);assert.ok(prepared.caches.some(name=>name.startsWith('youxin-public-shell-')));
 });
 await f.step('closing the page and reopening without network restores the app and local account',async()=>{
  await f.context.setOffline(true);await page.close();page=await f.context.newPage();page.on('pageerror',error=>f.report.page_errors.push(error.message));
  await page.goto(f.base+'/#moments');await page.locator('[data-action="jx-record"]').first().waitFor();
  assert.equal(await page.locator('script[src="/offline/client.js"]').count(),1);
  const owner=await page.evaluate(()=>JSON.parse(localStorage.getItem('youxin:offline-session:v1')).owner);
  assert.equal(await page.locator('[data-profile-avatar]').first().getAttribute('data-avatar-owner'),owner);
  assert.ok(await page.locator('[data-profile-avatar]').first().evaluate(img=>img.complete&&img.naturalWidth>0));
  await page.screenshot({path:f.directory+'/reopened-offline.png',fullPage:true});f.report.screenshots.push(f.directory+'/reopened-offline.png');
 });
 await f.step('CacheStorage contains no private responses, tokens or media originals',async()=>{
  const urls=await page.evaluate(async()=>{const result=[];for(const name of await caches.keys()){const cache=await caches.open(name);result.push(...(await cache.keys()).map(request=>request.url));}return result;});
  assert.ok(urls.length>10);assert.ok(urls.every(url=>!url.includes('/api/')&&!url.includes('token=')&&!url.includes('private-files')&&!url.includes('/shares/')));
  f.report.cached_public_resources=urls.length;
 });
 await f.finish();
}catch(error){f.report.error=error.stack;throw error;}finally{await f.close();}
