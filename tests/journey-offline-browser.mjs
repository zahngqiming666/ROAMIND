import {waitForApplication,reveal} from './application-browser-controls.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {browserFixture,tenSecondWav} from './journey-browser-fixture.mjs';

const f=await browserFixture('batch4',4345);
let page=f.page,localJourney,cloudJourney;
const title='离线验收专用 · 不是真实旅行';
const photo={name:'offline-photo.jpg',mimeType:'image/jpeg',buffer:readFileSync(path.join(f.root,'public/images/v13/shaxi-old-town.jpg'))};
const audio={name:'offline-ten-seconds.wav',mimeType:'audio/wav',buffer:tenSecondWav()};
async function api(route,options={}){return (await f.api(route,options)).json();}
async function poll(check,message){for(let i=0;i<100;i++){if(await check())return;await new Promise(resolve=>setTimeout(resolve,150));}assert.fail(message);}
async function goto(hash,screen){if(await page.locator('dialog[open]').count())await page.locator('dialog[open] [aria-label="关闭"]').click();await page.goto(f.base+'/#'+hash);await waitForApplication(page,hash);await page.locator(`main[data-journey-screen="${screen}"]`).waitFor();}
async function composer(){await goto('journey/'+localJourney,'journey');await page.locator('.jx-viewbar [data-action="jx-record"]:visible, .sx-record-button[data-action="jx-record"]:visible').first().click();await page.locator('#jx-moment-form').waitFor();return page.locator('#jx-moment-form');}
async function save(form){
 const editing=await form.getAttribute('data-id');
 const before=await page.locator('main [data-action="jx-open-moment"]').evaluateAll(nodes=>nodes.map(node=>node.dataset.id));
 await form.locator('button[type="submit"]').click();await page.locator('dialog[open]').waitFor({state:'hidden'});
 if(!editing){
  const handle=await page.waitForFunction(ids=>[...document.querySelectorAll('main [data-action="jx-open-moment"]')].map(node=>node.dataset.id).find(id=>!ids.includes(id)),before);
  const created=await handle.jsonValue();
  await page.locator('main [data-action="jx-open-moment"][data-id="'+created+'"]').first().click();
 }
 await page.locator('[data-journey-screen="moment"]').waitFor();return decodeURIComponent(new URL(page.url()).hash.split('/')[1]);
}
async function shot(name){await page.locator('#toast.show').waitFor({state:'hidden'});await page.screenshot({path:path.join(f.directory,name+'.png'),fullPage:true});f.report.screenshots.push(path.relative(f.root,path.join(f.directory,name+'.png')).replaceAll('\\','/'));}
async function reopen(){await page.close();page=await f.context.newPage();page.on('pageerror',error=>f.report.page_errors.push(error.message));}
let textId,photoId,audioId,cloudText;
try{
 await f.step('offline Journey and coordinate-only/text records are durable local entries',async()=>{
  await goto('journeys','journeys');await page.waitForFunction(()=>navigator.serviceWorker.controller);
  await f.context.setOffline(true);
  await page.locator('[data-action="jx-new-journey"]').first().click();
  const form=page.locator('#jx-journey-form');await form.locator('[name="title"]').fill(title);await form.locator('[name="timezone"]').fill('Pacific/Auckland');
  await form.locator('button[type="submit"]').click();await page.locator('dialog[open]').waitFor({state:'hidden'});await page.locator('[data-action="dlg-back"]').waitFor();
  await goto('journeys','journeys');await page.locator('a[href^="#journey/"]').filter({hasText:title}).first().click();
  await page.locator('[data-journey-screen="journey"]').waitFor();
  localJourney=decodeURIComponent(new URL(page.url()).hash.split('/')[1]);assert.match(localJourney,/^local_/);
  const moment=await composer();await moment.locator('[name="text"]').fill('断网时写下的原话，不能丢。');await reveal(moment.locator('[name="place_name"]'));await moment.locator('[name="place_name"]').fill('手动标注的海边');
  await moment.locator('[name="latitude"]').evaluate(input=>{const details=input.closest('details');if(details)details.open=true;});
  await moment.locator('[name="latitude"]').fill('-36.8485');await moment.locator('[name="longitude"]').fill('174.7633');
  textId=await save(moment);assert.match(await page.locator('main').innerText(),/本机|待同步|离线/);
  const coordinates=await composer();await reveal(coordinates.locator('[name=latitude]'));await coordinates.locator('[name=latitude]').fill('0');await coordinates.locator('[name=longitude]').fill('0');await save(coordinates);
 });
 await f.step('a photograph and a ten-second voice remain saveable while upload network is absent',async()=>{
  let form=await composer();await form.locator('#jx-media-files').setInputFiles(photo);photoId=await save(form);
  form=await composer();await form.locator('[name=text]').fill('离线时保留的声音备注');await form.locator('#jx-media-files').setInputFiles(audio);audioId=await save(form);
  assert.notEqual(photoId,audioId);assert.match(await page.locator('main').innerText(),/本机|待同步|离线/);
 });
 await f.step('closing and reopening fully offline restores text, original media blobs and the Journey',async()=>{
  await reopen();await goto('moment/'+textId,'moment');assert.match(await page.locator('main').innerText(),/断网时写下的原话/);
  await goto('moment/'+photoId,'moment');await page.waitForFunction(()=>[...document.querySelectorAll('main img')].some(image=>image.src.startsWith('blob:')&&image.naturalWidth>0));
  await goto('moment/'+audioId,'moment');await page.waitForFunction(()=>{const audio=document.querySelector('main audio');return audio&&Number.isFinite(audio.duration)&&audio.duration>9;});
  await page.locator('main audio').evaluate(async audio=>{await audio.play();audio.pause();});
  await goto('journey/'+localJourney,'journey');await shot('offline-reopened-journey');
 });
 await f.step('two browser tabs concurrently persist independent drafts without losing either queue',async()=>{
  const second=await f.context.newPage();second.on('pageerror',error=>f.report.page_errors.push(error.message));await second.goto(f.base+'/#journeys');await second.locator('[data-journey-screen="journeys"]').waitFor();
  const write=async({journey,tag})=>{const {createOfflineStore,createOfflineEngine}=await import('/offline/journey-offline.js');const owner=JSON.parse(localStorage.getItem('youxin:offline-session:v1')).owner;const engine=createOfflineEngine({store:createOfflineStore(),getOwner:()=>owner,isOnline:()=>false,api:async()=>{throw Error('No network expected');}});await Promise.all([0,1].map(index=>engine.save({kind:'moment',journeyId:journey,payload:{text:tag+index,time_precision:'unknown',client_id:tag+index}})));return (await engine.list('moment')).length;};
  await Promise.all([page.evaluate(write,{journey:localJourney,tag:'并发甲'}),second.evaluate(write,{journey:localJourney,tag:'并发乙'})]);
  const count=await page.evaluate(async()=>{const {createOfflineStore}=await import('/offline/journey-offline.js');const owner=JSON.parse(localStorage.getItem('youxin:offline-session:v1')).owner;return (await createOfflineStore().load(owner)).entities.filter(row=>row.kind==='moment').length;});
  assert.equal(count,8);await second.close();
 });
 await f.step('network recovery uploads text and media once and leaves no duplicated Moments',async()=>{
  await f.context.setOffline(false);
  await poll(async()=>{const rows=(await api('/journeys')).items;cloudJourney=rows.find(row=>row.title===title);if(!cloudJourney)return false;const moments=(await api('/journeys/'+cloudJourney.id+'/moments')).items;return moments.length===8&&moments.filter(row=>row.media_ids.length===1).length===2;},'All eight local records and both originals reach the server');
  const moments=(await api('/journeys/'+cloudJourney.id+'/moments')).items;cloudText=moments.find(row=>row.text.includes('断网时写下'));assert.equal(cloudText.place.latitude,-36.8485);assert.equal(cloudText.place.longitude,174.7633);
  await page.reload();await page.locator('[data-journey-screen="journey"]').waitFor();
  if(await page.locator('[data-action="jx-sync-retry"]').count())await page.locator('[data-action="jx-sync-retry"]').first().click();
  assert.equal((await api('/journeys/'+cloudJourney.id+'/moments')).items.length,8);
 });
 await f.step('a conflicting offline edit preserves the cloud text and offers an explicit separate copy',async()=>{
  await goto('moment/'+cloudText.id,'moment');await f.context.setOffline(true);await page.locator('[data-action="jx-edit-moment"]').click();
  const form=page.locator('#jx-moment-form');await form.locator('[name="text"]').fill('本机不同的版本，需要我来决定。');await save(form);
  await api('/moments/'+cloudText.id,{method:'PATCH',body:{version:cloudText.version,text:'另一台设备已经保存的版本。'}});
  await f.context.setOffline(false);await page.locator('.jx-conflict').waitFor();
  assert.equal((await api('/moments/'+cloudText.id)).item.text,'另一台设备已经保存的版本。');
  assert.match(await page.locator('.jx-conflict').innerText(),/本机不同的版本/);
  await page.locator('[data-action="jx-conflict-copy"]').click();
  await poll(async()=>{const list=(await api('/journeys/'+cloudJourney.id+'/moments')).items;return list.length===9&&list.some(row=>row.id!==cloudText.id&&row.text==='本机不同的版本，需要我来决定。');},'The explicitly chosen local copy is independently saved');
  assert.equal((await api('/moments/'+cloudText.id)).item.original_text,'断网时写下的原话，不能丢。');
 });
 await f.step('remote deletion prevents an old offline edit from resurrecting the original record',async()=>{
  const current=(await api('/moments/'+cloudText.id)).item;await goto('moment/'+current.id,'moment');await f.context.setOffline(true);await page.locator('[data-action="jx-edit-moment"]').click();
  const form=page.locator('#jx-moment-form');await form.locator('[name="text"]').fill('删除前离线的改动');await save(form);
  await api('/moments/'+current.id,{method:'DELETE',body:{version:current.version}});await f.context.setOffline(false);
  await page.locator('[data-local-status="invalid"], [data-sync-state="invalid"]').first().waitFor();
  await goto('moments','moments');await page.locator('.jx-recovery-links summary').click();await page.locator('.jx-recovery-links a').first().click();await page.locator('.jx-unsent-recovery').waitFor();
  const downloading=page.waitForEvent('download');await page.locator('[data-action="jx-download-unsent"]').click();const download=await downloading;
  const recovery=path.join(f.directory,'unsent-recovery.txt');await download.saveAs(recovery);const restored=readFileSync(recovery,'utf8');
  assert.match(restored,/删除前离线的改动/);assert.doesNotMatch(restored,/另一台设备已经保存的版本|断网时写下的原话/);
  f.report.private_recovery_export='Only the authors new unsent text; no revoked cloud prose or automatic upload.';
  await f.api('/moments/'+current.id,{status:404});assert.equal((await api('/journeys/'+cloudJourney.id+'/moments')).items.length,8);
 });
 await f.step('manual place sketch and sync views fit desktop, tablet and phone without invented mileage',async()=>{
  const place=(await api('/journeys/'+cloudJourney.id+'/moments')).items.find(row=>row.place?.latitude!==undefined);assert.ok(place);
  await goto('journey/'+cloudJourney.id,'journey');await page.locator('[data-action="jx-view-map"]').click();await page.locator('.jx-place-sketch').waitFor();
  assert.match(await page.locator('.jx-place-sketch').innerText(),/示意/);assert.doesNotMatch(await page.locator('.jx-place-sketch').innerText(),/实际行走|累计.*公里/);
  for(const width of [1440,768,390]){await page.setViewportSize({width,height:1000});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await shot('place-sketch-'+width);}
 });
 await f.step('switching the authenticated account never uploads or displays the previous private queue',async()=>{
  await f.context.setOffline(true);const form=await composer();await form.locator('[name="text"]').fill('账号甲尚未同步的秘密');await save(form);
  const switchTo=async persona=>{const response=await f.context.request.post(f.base+'/dev/session',{data:{persona}});assert.equal(response.status(),200);};
  await switchTo('other');await f.context.setOffline(false);await page.goto(f.base+'/#moments');await page.reload();await page.locator('[data-journey-screen="moments"]').waitFor();
  assert.doesNotMatch(await page.locator('main').innerText(),/账号甲尚未同步|断网时写下|本机不同的版本/);
  assert.equal((await api('/moments')).items.length,0);
  await switchTo('traveler');await page.reload();await page.locator('[data-journey-screen="moments"]').waitFor();
  await poll(async()=>{const list=(await api('/moments')).items;return list.filter(row=>row.text==='账号甲尚未同步的秘密').length===1;},'The original account alone resumes its retained private queue');
 });
 await f.finish();
}catch(error){f.report.error=error.stack;try{await shot('failure');}catch{}throw error;}finally{await f.close();}
