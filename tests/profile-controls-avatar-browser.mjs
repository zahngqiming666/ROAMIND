import assert from 'node:assert/strict';
import path from 'node:path';
import {browserFixture} from './journey-browser-fixture.mjs';
const f=await browserFixture('profile-controls-avatar',4391,{viewport:{width:390,height:844}}),{page}=f;
async function go(route){await page.goto(f.base+'/?controls='+crypto.randomUUID()+'#'+route);await page.waitForFunction(route=>document.querySelector('#youxin-root')?.dataset.route==='#'+route&&document.querySelector('#youxin-root')?.getAttribute('aria-busy')!=='true',route);await page.evaluate(async()=>{await document.fonts.ready;await Promise.all(document.getAnimations().filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));});}
async function shot(name){await page.screenshot({path:path.join(f.directory,name+'.png'),fullPage:false,animations:'disabled'});f.report.screenshots.push(name+'.png');}
try{
 await f.step('right-side controls stay separate from left sharing, minimum44px, no overflow at320/390 in both themes',async()=>{
  for(const width of [320,390])for(const mode of ['light','dark']){
   await page.setViewportSize({width,height:844});await go('profile');await page.getByRole('button',{name:'外观',exact:true}).click();await page.locator('[data-appearance-choice='+mode+']').click();await page.locator('.dialog-close').click();
   const share=await page.locator('.pt-share-toolbar').boundingBox(),buttons=await page.locator('.pt-top-right').boundingBox();assert.ok(share.x+share.width<buttons.x);assert.equal(await page.locator('.pt-profile .yx-appearance').count(),0);
   for(const selector of ['.pt-share-toolbar a','.pt-top-right button','.pt-top-right a']){const box=await page.locator(selector).boundingBox();assert.ok(box.width>=44&&box.height>=44,selector);assert.ok(box.x>=0&&box.x+box.width<=width);}
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await shot('profile-'+mode+'-'+width);
   await page.getByRole('link',{name:'设置',exact:true}).click();await page.locator('.pt-settings-page').waitFor();assert.equal(await page.locator('main a[href="#my-orders"],main a[href="#memories"],main a[href="#assistant"],main a[href="#travel-records"]').count(),0);assert.equal(await page.locator('main [data-action=logout]').count(),1);assert.equal(await page.locator('main a[href="#privacy"]').count(),1);await shot('settings-'+mode+'-'+width);
  }
 });
 await f.step('theme selection persists through reload and resumes live system changes',async()=>{
  await go('profile');assert.equal(await page.locator('html').getAttribute('data-appearance'),'dark');await page.getByRole('button',{name:'外观',exact:true}).click();await page.locator('[data-appearance-choice=system]').click();await page.emulateMedia({colorScheme:'light'});await page.waitForFunction(()=>document.documentElement.dataset.appearance==='light');await page.emulateMedia({colorScheme:'dark'});await page.waitForFunction(()=>document.documentElement.dataset.appearance==='dark');await page.locator('.dialog-close').click();
 });
 await f.step('more services and separate support preserve real destinations outside settings',async()=>{
  await go('profile');await page.locator('.pt-more-services summary').click();await page.getByRole('link',{name:'联系与帮助',exact:false}).click();await page.getByRole('heading',{name:'联系与帮助',exact:true}).waitFor();await page.getByRole('link',{name:'给我们留言',exact:false}).click();await page.locator('#pt-support-form').waitFor();assert.match(new URL(page.url()).hash,/#profile-support/);
 });
 let avatarId;
 await f.step('real avatar upload updates profile and bottomnav then survives server reload',async()=>{
  await go('profile');assert.equal(await page.locator('.pt-avatar-image').getAttribute('src'),'/images/avatar-frog.svg');await page.getByRole('button',{name:'更换头像',exact:true}).click();await page.locator('#pt-avatar-file').setInputFiles(path.join(f.root,'public/images/mood/rain-train.jpg'));await page.getByRole('button',{name:'保存头像',exact:true}).click();await page.locator('dialog').waitFor({state:'hidden'});
  const me=await (await f.api('/me')).json();avatarId=me.customer.preferences.avatar_file_id;assert.ok(avatarId);await page.waitForFunction(()=>[...document.querySelectorAll('[data-profile-avatar]')].length>=2&&[...document.querySelectorAll('[data-profile-avatar]')].every(img=>img.src.startsWith('blob:')&&img.complete&&img.naturalWidth>0));await shot('avatar-saved-profile-and-nav');
  await go('profile');await page.waitForFunction(id=>[...document.querySelectorAll('[data-profile-avatar]')].every(img=>img.dataset.avatarFile===id&&img.src.startsWith('blob:')&&img.naturalWidth>0),avatarId);await shot('avatar-after-reload');
 });
 await f.step('foreign accounts cannot bind or read the saved avatar and keep their default frog',async()=>{
  const other=await f.identityContext('other');try{await other.api('/me/avatar?file_id='+avatarId,{status:404});await other.api('/me/profile',{method:'PATCH',body:{avatar_file_id:avatarId},status:404});await other.page.goto(f.base+'/#profile');await other.page.locator('.pt-avatar-image').waitFor();assert.equal(await other.page.locator('.pt-avatar-image').getAttribute('src'),'/images/avatar-frog.svg');}finally{await other.context.close();}
 });
 await f.step('unavailable avatar falls back and restoredefault persists',async()=>{
  await page.route('**/api/v1/me/avatar?*',r=>r.fulfill({status:404,contentType:'application/json',body:'{"error":{"message":"missing"}}'}));await go('profile');await page.waitForFunction(()=>[...document.querySelectorAll('[data-profile-avatar]')].every(img=>img.getAttribute('src')==='/images/avatar-frog.svg'));await page.unroute('**/api/v1/me/avatar?*');
  await page.getByRole('button',{name:'更换头像',exact:true}).click();await page.getByRole('button',{name:'恢复默认青蛙',exact:true}).click();await page.locator('dialog').waitFor({state:'hidden'});assert.equal((await(await f.api('/me')).json()).customer.preferences.avatar_file_id,undefined);await go('profile');assert.equal(await page.locator('.pt-avatar-image').getAttribute('src'),'/images/avatar-frog.svg');
 });
 await f.finish();console.log(JSON.stringify({passed:true,evidence:f.directory,checks:f.report.checks.length}));
}catch(error){f.report.error=error.stack;await f.close();throw error;}
