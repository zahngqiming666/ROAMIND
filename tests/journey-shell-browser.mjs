import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright';

const base=process.env.JOURNEY_BASE_URL||'http://127.0.0.1:4329';
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/,'Browser QA only runs against an isolated local service');
mkdirSync('docs/next-stage/evidence',{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const failures=[];
try {
 const page=await browser.newPage({viewport:{width:1440,height:960}});
 page.on('pageerror',error=>failures.push(error.message));
 await page.goto(base+'/#home');
 await page.locator('main:not(.loading)').waitFor();
 assert.equal(await page.locator('.yx-sidebar').count(),0,'The application uses one persistent floating navigation');assert.equal(await page.locator('.yx-bottom-nav').isVisible(),true);
 assert.equal(await page.getByRole('button',{name:'记下一刻',exact:true}).count()>0,true,'The primary recording action is one click away');
 for(const width of [1440,768,390]){
  await page.setViewportSize({width,height:width<600?844:960});
  await page.evaluate(()=>document.fonts.ready);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,'No horizontal page overflow at '+width);
  if(width===390)assert.equal(await page.locator('.yx-bottom-nav').isVisible(),true);
  await page.screenshot({path:`docs/next-stage/evidence/shell-${width}.png`,fullPage:true});
 }
 await page.getByRole('link',{name:'去旅行',exact:true}).last().click();
 await page.locator('[data-travel-screen]').waitFor();
 assert.equal(await page.getByRole('link',{name:/定制旅行/}).count()>0,true,'Existing DIY flow remains reachable');
 assert.deepEqual(failures,[]);
 writeFileSync('docs/next-stage/evidence/shell-browser.json',JSON.stringify({passed:true,widths:[1440,768,390],page_errors:failures},null,2));
 console.log('Shell desktop/tablet/mobile, primary record action and legacy travel navigation passed.');
}finally{await browser.close();}
