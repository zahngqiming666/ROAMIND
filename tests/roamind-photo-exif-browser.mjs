import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {browserFixture} from './journey-browser-fixture.mjs';
import {jpegWithExif} from './fixtures/photo-exif.mjs';

const f=await browserFixture('photo-exif',Number(process.env.EXIF_TEST_PORT||4378));
try{
 await f.context.request.post(f.base+'/dev/session',{data:{persona:'traveler'}});
 await f.page.goto(f.base+'/#memory-import');
 await f.page.locator('[data-action="jx-memory-import"]').click();
 const form=f.page.locator('#jx-memory-import-form');
 const original=readFileSync(new URL('../miniprogram/assets/visual-paper.jpg',import.meta.url));
 await form.locator('#jx-media-files').setInputFiles({name:'测试照片.jpg',mimeType:'image/jpeg',buffer:jpegWithExif({original})});
 const gps=form.getByRole('button',{name:'用照片坐标替换地点'});
 await gps.waitFor();
 assert.equal(await form.locator('[name="time_precision"]').inputValue(),'unknown');
 assert.equal(await form.locator('[name="latitude"]').inputValue(),'');
 await form.getByRole('button',{name:'采用拍摄日期'}).click();
 await f.page.waitForFunction(()=>document.querySelector('[name="local_date"]').value==='2024-02-29');
 assert.equal(await form.locator('[name="latitude"]').inputValue(),'');
 await gps.click();await f.page.waitForFunction(()=>document.querySelector('[name="latitude"]').value==='-12.5');
 await form.locator('[name="timezone"]').fill('Asia/Shanghai');
 await form.getByRole('button',{name:'采用拍摄时刻'}).click();
 await f.page.waitForFunction(()=>document.querySelector('[name="local_time"]').value.startsWith('11:22:33'));
 await form.locator('[name="confirm_import"]').check();
 await form.locator('.jx-upload[data-status="ready"]').waitFor();
 await form.locator('button[type="submit"]').click();await form.waitFor({state:'detached'});
 const list=await (await f.api('/moments?limit=100')).json();
 const saved=list.items.find(x=>x.place?.latitude===-12.5);
 assert(saved);assert.equal(saved.occurred_at,'2024-02-29T03:22:33.000Z');assert.equal(saved.place.longitude,-30.25);assert.deepEqual(saved.companions,[]);assert.equal(saved.visibility,'private');
 f.report.checks.push('Browser imported a real JPEG with EXIF. No auto-fill, independent date/location/clock selection, confirmed private save and SQLite readback.');
 await f.finish();console.log('Web EXIF flow passed.');
}catch(e){await f.close();throw e;}
