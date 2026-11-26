// Readable-paced recording against the explicitly synthetic local demo archive.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {waitForApplication} from './application-browser-controls.mjs';
const base=process.env.JOURNEY_BASE_URL||'http://127.0.0.1:4352';
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/);
const output=path.resolve('../../outputs'),raw=path.resolve('work/application-demo-video');await fs.mkdir(output,{recursive:true});
const browser=await chromium.launch({executablePath:'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',headless:true});
const context=await browser.newContext({viewport:{width:448,height:960},locale:'zh-CN',timezoneId:'Asia/Shanghai',recordVideo:{dir:raw,size:{width:448,height:960}}});
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
await context.route('**/*',route=>new URL(route.request().url()).origin===base||/^(data|blob):/.test(route.request().url())?route.continue():route.abort());
const pause=()=>page.waitForTimeout(1100); // Deliberate presentation pacing, not readiness synchronization.
try{
 await page.goto(base+'/#moments');await waitForApplication(page,'moments');await page.evaluate(()=>document.fonts.ready);await pause();
 const journeys=await (await context.request.get(base+'/api/v1/journeys')).json();const collection=journeys.items.find(item=>item.title.includes('慢慢走过')&&item.title.includes('交互演示'));assert.ok(collection,'Only the named synthetic demo archive is used');
 await page.getByRole('link',{name:'那年的旧车票，和一直记得的海风。',exact:true}).click();await page.locator('.jx-focus-stage').waitFor();await pause();await page.locator('.jx-focus-header .jx-back').click();await waitForApplication(page,'moments');await pause();
 const photo=await page.evaluate(()=>[...document.querySelectorAll('.jx-note-with-media img')].find(image=>image.naturalHeight>image.naturalWidth*.8)?.closest('a')?.getAttribute('href'));assert.ok(photo);await page.locator('.jx-note-link[href="'+photo+'"]').click();await page.locator('.jx-focus-stage').waitFor();await pause();await page.locator('.jx-focus-header .jx-back').click();await waitForApplication(page,'moments');await pause();
 await page.locator('.yx-record').click();const form=page.locator('dialog[open] #jx-moment-form');await form.waitFor();await pause();await form.locator('[name="text"]').fill('交互演示 · 把今天的风留在这里。');await pause();await form.getByRole('button',{name:'私密保存',exact:true}).click();await page.locator('.jx-focus-stage').waitFor();await pause();
 await page.goto(base+'/#journeys');await waitForApplication(page,'journeys');await pause();await page.locator('a[href="#journey/'+collection.id+'"]').click();await page.locator('[data-action="jx-view-canvas"]').click();await page.locator('.jx-space').waitFor();await pause();
 for(let i=0;i<2;i++){await page.locator('[data-action="jx-canvas-out"]').click();await page.waitForTimeout(350);}await pause();
 const box=await page.locator('.jx-canvas-viewport').boundingBox();await page.mouse.move(box.x+box.width*.7,box.y+box.height*.6);await page.mouse.down();await page.mouse.move(box.x+box.width*.45,box.y+box.height*.4,{steps:18});await page.mouse.up();await pause();
 await page.locator('[data-action="jx-canvas-reset"]').click();await pause();await page.locator('.yx-dock-item[href="#moments"]').click();await waitForApplication(page,'moments');await page.locator('.yx-section-switch a[href="#memories"]').click();await waitForApplication(page,'memories');await pause();
 await page.locator('.yx-dock-item[href="#moments"]').click();await waitForApplication(page,'moments');await pause();assert.deepEqual(errors,[]);
 const video=page.video();await context.close();await video.saveAs(path.join(output,'游心-应用交互演示.webm'));
 await fs.writeFile(path.join(output,'交互录屏说明.json'),JSON.stringify({base,viewport:'448x960',source:'Real Chrome application interaction with synthetic isolated local records',native_device:false,external_requests_blocked:true,page_errors:errors,readable_pacing:true},null,2));
 console.log('Recorded actual application flow: '+path.join(output,'游心-应用交互演示.webm'));
}finally{await browser.close();}
