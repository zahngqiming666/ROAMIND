import assert from 'node:assert/strict';
import {browserFixture} from './journey-browser-fixture.mjs';
const f=await browserFixture('app-appearance',4387,{viewport:{width:390,height:844}}),{page}=f;
const mode=()=>page.locator('html').getAttribute('data-appearance');
async function settled(){await page.evaluate(async()=>{await document.fonts.ready;await Promise.all(document.getAnimations().filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));});}
async function go(route){await page.goto(f.base+'/?theme-check='+crypto.randomUUID()+'#'+route);await page.waitForFunction(route=>document.querySelector('#youxin-root')?.dataset.route==='#'+route&&document.querySelector('#youxin-root')?.getAttribute('aria-busy')!=='true',route);await settled();}
async function shot(name){await settled();await page.screenshot({path:f.directory+'/'+name+'.png',fullPage:false});f.report.screenshots.push(f.directory+'/'+name+'.png');}
try{
 await f.step('First paint honors system dark even before the application module executes',async()=>{
  await page.emulateMedia({colorScheme:'dark'});
  await page.route('**/client.js',route=>route.abort());
  await page.goto(f.base+'/#profile');
  assert.equal(await mode(),'dark');
  assert.equal(await page.locator('body').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(8, 8, 8)');
  await page.unroute('**/client.js');
 });
 await f.step('Profile choice persists, system changes are live, and appearance sends no mutation requests',async()=>{
  await go('profile');
  let mutations=0;const track=request=>{if(request.url().includes('/api/')&&!['GET','HEAD','OPTIONS'].includes(request.method()))mutations++;};page.on('request',track);
  assert.equal(await page.getByRole('button',{name:'跟随系统',exact:true}).getAttribute('aria-pressed'),'true');
  await page.getByRole('button',{name:'浅色',exact:true}).click();assert.equal(await mode(),'light');
  await page.emulateMedia({colorScheme:'light'});await page.emulateMedia({colorScheme:'dark'});assert.equal(await mode(),'light');
  await page.reload();await page.locator('.pt-profile').waitFor();assert.equal(await mode(),'light');await page.getByRole('button',{name:'外观',exact:true}).click();
  await page.getByRole('button',{name:'跟随系统',exact:true}).click();assert.equal(await mode(),'dark');
  await page.emulateMedia({colorScheme:'light'});await page.waitForFunction(()=>document.documentElement.dataset.appearance==='light');
  await shot('profile-system-light-390');
  await page.emulateMedia({colorScheme:'dark'});await page.waitForFunction(()=>document.documentElement.dataset.appearance==='dark');
  await shot('profile-system-dark-390');
  assert.equal(mutations,0);page.off('request',track);
 });
 await f.step('Cross-tab preference changes synchronize and dark native controls remain dark',async()=>{
  const second=await f.context.newPage();await second.goto(f.base+'/#profile');await second.locator('.pt-profile').waitFor();await second.getByRole('button',{name:'外观',exact:true}).click();
  await second.getByRole('button',{name:'浅色',exact:true}).click();await page.waitForFunction(()=>document.documentElement.dataset.appearance==='light');
  await second.getByRole('button',{name:'深色',exact:true}).click();await page.waitForFunction(()=>document.documentElement.dataset.appearance==='dark');
  await second.close();
  await go('memory-search');
  assert.equal(await page.locator('[name=from]').evaluate(el=>getComputedStyle(el).colorScheme),'dark');
  for(const route of ['memory-search','memory-settings','memory-exports','services','tours','assistant']){
   await go(route);assert.equal(await mode(),'dark');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await shot(route+'-dark-390');
  }
 });
 await f.step('Storage-denied session can switch appearance without startup failure',async()=>{
  const blocked=await f.context.browser().newContext({viewport:{width:390,height:844},colorScheme:'dark'});
  await blocked.addInitScript(()=>{Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Blocked','SecurityError');}});});
  const tab=await blocked.newPage(),errors=[];tab.on('pageerror',error=>errors.push(error.message));
  await tab.goto(f.base+'/#profile');await tab.locator('.pt-profile').waitFor();
  assert.equal(await tab.locator('html').getAttribute('data-appearance'),'dark');
  await tab.getByRole('button',{name:'浅色',exact:true}).click();
  assert.equal(await tab.locator('html').getAttribute('data-appearance'),'light');
  assert.deepEqual(errors,[]);await blocked.close();
 });
 await f.finish();console.log('Evidence: '+f.directory);
}catch(error){f.report.error=error.stack;await f.close();throw error;}
