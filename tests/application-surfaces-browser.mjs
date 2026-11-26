import assert from 'node:assert/strict';
import path from 'node:path';
import {browserFixture} from './journey-browser-fixture.mjs';
import {waitForApplication} from './application-browser-controls.mjs';

const f=await browserFixture('application-surfaces',4353),{page}=f;
try{
 for(const width of [390,1440])await f.step('private archive, search, account and existing travel tools remain reachable at '+width,async()=>{
  await page.setViewportSize({width,height:width===390?844:1000});
  for(const route of ['moments','journeys','memories','memory-search','memory-settings','memory-exports','travel','profile']){
   await page.goto(f.base+'/#'+route);await waitForApplication(page,route);await page.evaluate(async()=>{await document.fonts.ready;await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));await Promise.all(document.getAnimations().filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));});
   assert.equal(await page.getByText('暂时无法获取最新信息',{exact:true}).count(),0,route);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),route+' must fit '+width);
   assert.equal(await page.locator('.yx-dock-item').count(),4,route);
   const file=path.join(f.directory,route+'-'+width+'.png');await page.screenshot({path:file,fullPage:false});f.report.screenshots.push(path.relative(f.root,file).replaceAll('\\','/'));
  }
 });
 await f.finish();
}catch(error){f.report.error=error.stack;throw error;}finally{await f.close();}
