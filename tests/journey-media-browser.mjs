import {waitForApplication} from './application-browser-controls.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {browserFixture,tenSecondWav} from './journey-browser-fixture.mjs';

const f=await browserFixture('batch3',4343);
const {page,api,base,step,shot,report}=f;
let journey;const saved=[];
async function composer(){
 if(await page.locator('dialog[open]').count())await page.locator('dialog[open] [aria-label="关闭"]').click();
 await page.goto(base+'/#journey/'+journey.id);await waitForApplication(page,'journey/'+journey.id);
 await page.locator('.yx-record[data-action="jx-record"]').click();await page.locator('#jx-moment-form').waitFor();
 return page.locator('#jx-moment-form');
}
function waitForCloudMoment(){
 return page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/journeys/sync'&&r.request().method()==='POST'&&r.request().postDataJSON()?.action==='moment.create'&&r.request().postDataJSON()?.journey_id===journey.id);
}
async function acceptCloudMoment(response){
 const r=await response,body=await r.json();assert.equal(r.status(),200,JSON.stringify(body));
 assert.equal(body.status,'applied');assert.equal(body.op_id,r.request().postDataJSON().op_id);
 assert.equal(body.item.text,'');assert.equal(body.item.visibility,'private');assert.equal(body.item.media_ids.length,1);
 await page.waitForFunction(async serverId=>{const {createOfflineStore}=await import('/offline/journey-offline.js');const owner=JSON.parse(localStorage.getItem('youxin:offline-session:v1')).owner;const row=(await createOfflineStore().load(owner)).entities.find(row=>row.kind==='moment'&&row.server_id===serverId);return !!row&&row.cloud?.id===serverId&&location.hash==='#moment/'+row.id;},body.item.id);
 body.item._local_id=decodeURIComponent(new URL(page.url()).hash.split('/')[1]);assert.match(body.item._local_id,/^local_/);
 // A local save is insufficient: verify the real cloud record and its ready attachment.
 const persisted=await (await api('/moments/'+body.item.id)).json();assert.deepEqual(persisted.item.media_ids,body.item.media_ids);assert.equal(persisted.item.text,'');
 const attachment=await (await api('/journey-media/'+body.item.media_ids[0])).json();assert.equal(attachment.item.status,'ready');
 saved.push(body.item);return body.item;
}
async function save(form){
 const response=waitForCloudMoment();
 await form.getByRole('button',{name:'私密保存',exact:true}).click();
 await form.waitFor({state:'hidden'});
 return acceptCloudMoment(response);
}
async function audioPlace(form){await form.locator('[name=place_name]').evaluate(input=>{const details=input.closest('details');if(details)details.open=true;});await form.locator('[name=place_name]').fill('测试声音的采集地点');}
async function attachAndSave(file,tag){
 const form=await composer();if(tag==='audio')await audioPlace(form);await form.locator('#jx-media-files').setInputFiles(file);
 const item=await save(form);const media=page.locator(`${tag}[data-media-id="${item.media_ids[0]}"]`);
 await media.waitFor();await page.waitForFunction(id=>document.querySelector(`[data-media-id="${id}"][data-media-loaded="true"]`),item.media_ids[0]);
 assert.match(await media.getAttribute('src'),/^blob:/);
 return {item,media};
}
try{
 await step('media APIs and actual editor accept private uploads',async()=>{
  journey=(await (await api('/journeys',{method:'POST',body:{title:'媒体验收专用 · 不是真实用户记录'}})).json()).item;
  const quota=await (await api('/journey-media/quota')).json();assert.ok(quota.quota.available_bytes>0);assert.equal(quota.limits.chunk_size,32768);
  await composer();assert.equal(await page.locator('#jx-media-files').count(),1);
 });
 await step('a photograph alone becomes a persisted private Moment',async()=>{
  const {media,item}=await attachAndSave({name:'test-photo.jpg',mimeType:'image/jpeg',buffer:readFileSync(path.join(f.root,'public/images/v13/shaxi-old-town.jpg'))},'img');
  await page.waitForFunction(id=>document.querySelector(`img[data-media-id="${id}"]`)?.naturalWidth>0,item.media_ids[0]);
  assert.ok(await media.evaluate(image=>image.complete&&image.naturalWidth>0));
  const binary=await api('/journey-media/'+item.media_ids[0]+'/content');assert.match(binary.headers()['content-type'],/^image\/jpeg/);assert.match(binary.headers()['cache-control'],/no-store/);
  await shot('photo-private-detail');
 });
 await step('a real 10-second sound with a place saves, reloads and plays',async()=>{
  const {item}=await attachAndSave({name:'ten-seconds.wav',mimeType:'audio/wav',buffer:tenSecondWav()},'audio');
  await page.reload();const audio=page.locator('audio[data-media-id="'+item.media_ids[0]+'"]');await audio.waitFor();
  await page.waitForFunction(()=>{const audio=document.querySelector('audio[data-media-id]');return audio&&Number.isFinite(audio.duration)&&audio.duration>0;});
  assert.ok(Math.abs(await audio.evaluate(audio=>audio.duration)-10)<.1);
  await audio.evaluate(async audio=>{await audio.play();audio.pause();});await shot('audio-private-detail');
  const range=await api('/journey-media/'+item.media_ids[0]+'/content',{headers:{Range:'bytes=0-31'},status:206});assert.equal((await range.body()).length,32);
 });
 await step('actual encoded short video alone persists and decodes',async()=>{
  const videoBuffer=readFileSync(path.join(f.root,'tests/fixtures/journey-media/video.webm.bin'));
  const {media}=await attachAndSave({name:'short-video.webm',mimeType:'video/webm',buffer:videoBuffer},'video');
  await page.waitForFunction(()=>document.querySelector('video[data-media-id]')?.videoWidth>0);
  await media.evaluate(async video=>{await video.play();video.pause();});await shot('video-private-detail');
 });
 await step('interrupted upload is retained and retry never duplicates a Moment',async()=>{
  const before=(await (await api('/moments')).json()).items.length;
  const form=await composer();
  await page.route('**/api/v1/journey-media/uploads/*/chunks/*',route=>route.abort('failed'));
  await audioPlace(form);const anotherSound=tenSecondWav();anotherSound.writeInt16LE(123,100);
  await form.locator('#jx-media-files').setInputFiles({name:'another-sound.wav',mimeType:'audio/wav',buffer:anotherSound});
  // Selection may start uploading immediately, or saving may begin the upload.
  await form.getByRole('button',{name:'私密保存',exact:true}).click();
  await form.waitFor({state:'hidden'});await page.locator('main[data-journey-screen="moment"]').waitFor();
  const localId=decodeURIComponent(new URL(page.url()).hash.split('/')[1]);assert.match(localId,/^local_/);
  await page.locator('[data-action="jx-sync-retry"]').first().waitFor();
  await page.locator('[data-local-status="attachments"]').waitFor();
  assert.ok((await page.locator('main').innerText()).includes('本机'));
  assert.equal((await (await api('/moments')).json()).items.length,before);
  await page.unroute('**/api/v1/journey-media/uploads/*/chunks/*');
  const response=waitForCloudMoment();await page.locator('[data-action="jx-sync-retry"]').first().click();
  const item=await acceptCloudMoment(response);assert.equal(item._local_id,localId,'Retry must preserve the durable local record');
  assert.equal((await (await api('/moments')).json()).items.length,before+1);
  await page.reload();await page.locator('audio[data-media-id="'+item.media_ids[0]+'"]').waitFor();
  assert.equal((await (await api('/moments')).json()).items.length,before+1,'Reload after retry must not duplicate the cloud record');
 });
 await step('microphone capture offers a preview and explicit keep or discard',async()=>{
  const form=await composer();
  // Deterministic audio source exercises the actual MediaRecorder UI without
  // accessing a real microphone or claiming hardware permission verification.
  await page.evaluate(()=>{navigator.mediaDevices.getUserMedia=async()=>{const context=new AudioContext(),destination=context.createMediaStreamDestination(),oscillator=context.createOscillator(),gain=context.createGain();gain.gain.value=.005;oscillator.connect(gain);gain.connect(destination);oscillator.start();await context.resume();return destination.stream;};});
  report.recording_scope='Actual MediaRecorder with generated oscillator input; real microphone permissions require device verification.';
  await form.locator('[data-action="jx-media-record"]').click();
  await form.locator('[data-action="jx-media-stop"]').waitFor();await page.waitForTimeout(500);
  await form.locator('[data-action="jx-media-stop"]').click();await form.locator('audio.jx-audio-preview').waitFor();
  await form.locator('[data-action="jx-media-discard"]').click();assert.equal(await form.locator('audio.jx-audio-preview').count(),0);
 });
 await step('media archive stays usable on desktop, tablet and phone',async()=>{
  await page.goto(base+'/#moments');await page.locator('[data-journey-screen="moments"] [data-media-id]').first().waitFor();
  for(const width of [1440,768,390]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await shot('media-archive-'+width);}
 });
 await step('private original and metadata reject other customers and operational administrators',async()=>{
  for(const persona of ['other','admin']){
   await f.context.request.post(base+'/dev/session',{data:{persona}});
   for(const item of saved){await api('/journey-media/'+item.media_ids[0],{status:404});await api('/journey-media/'+item.media_ids[0]+'/content',{status:404});}
   await page.reload();await page.locator('[data-journey-screen="moments"]').waitFor();assert.equal(await page.locator('[data-media-id]').count(),0);
  }
 });
 await f.finish();
}catch(error){report.error=error.stack;try{await shot('failure');}catch{}console.error(error);process.exitCode=1;}finally{await f.close();}
