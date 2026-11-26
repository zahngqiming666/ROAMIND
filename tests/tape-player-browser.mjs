import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {browserFixture,tenSecondWav} from './journey-browser-fixture.mjs';
const f=await browserFixture('tape-player',4388,{viewport:{width:390,height:844}}),{page,api}=f;
const json=async(route,options)=>(await api(route,options)).json();
async function upload(bytes,mime,name){const response=await json('/journey-media/uploads',{method:'POST',body:{name,mime,size:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),client_id:crypto.randomUUID()}});if(response.item.status==='ready')return response.item.id;for(let i=0;i<Math.ceil(bytes.length/response.chunk_size);i++)await json('/journey-media/uploads/'+response.item.id+'/chunks/'+i,{method:'PUT',body:{base64:bytes.subarray(i*response.chunk_size,(i+1)*response.chunk_size).toString('base64')}});return(await json('/journey-media/uploads/'+response.item.id+'/complete',{method:'POST',body:{}})).item.id;}
async function go(route){await page.goto(f.base+'/#profile');await page.locator('.pt-profile').waitFor();await page.evaluate(route=>location.hash='#'+route,route);await page.waitForFunction(route=>document.querySelector('#youxin-root')?.dataset.route==='#'+route,route);}
async function shot(name){await page.evaluate(async()=>{await document.fonts.ready;await Promise.all(document.getAnimations().filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));});await page.screenshot({path:path.join(f.directory,name+'.png'),fullPage:false});f.report.screenshots.push(name+'.png');}
async function seek(slider,seconds){await slider.evaluate((el,value)=>{el.value=String(value);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));},seconds);}
try{
 const journey=(await json('/journeys',{method:'POST',body:{title:'播放器隔离验证'}})).item;
 const audioId=await upload(tenSecondWav(),'audio/wav','那年的海风.wav'),videoId=await upload(readFileSync(path.join(f.root,'tests/fixtures/journey-media/video.mp4.bin')),'video/mp4','旧影像.mp4');
 const create=async text=>(await json('/journeys/'+journey.id+'/moments',{method:'POST',body:{text,place:{name:'海边'},media_ids:[audioId]}})).item;
 const first=await create('三年前的海风，还是记得。'),second=await create('晚一点，再听一遍。');
 const video=(await json('/journeys/'+journey.id+'/moments',{method:'POST',body:{text:'一段慢慢回看的影像。',media_ids:[videoId]}})).item;
 await f.step('VHS and video progress remain visible and contained in both themes at mobile widths',async()=>{
  for(const scheme of ['light','dark'])for(const width of [320,390]){
   await page.setViewportSize({width,height:844});await page.emulateMedia({colorScheme:scheme});await go('moments');
   const card=page.locator('[data-moment-id="'+first.id+'"]');await card.scrollIntoViewIfNeeded();await card.locator('.jx-media-seek:enabled').waitFor();
   assert.equal(await card.locator('.jx-tape-reel').count(),2);assert.equal(await card.locator('.jx-audio-duration').textContent(),'0:10');
   const metrics=await card.locator('.jx-media-player').evaluate(el=>({rect:el.getBoundingClientRect().toJSON(),scroll:el.scrollWidth,client:el.clientWidth,controls:[...el.querySelectorAll('button,input')].map(n=>({rect:n.getBoundingClientRect().toJSON(),display:getComputedStyle(n).display})),bg:getComputedStyle(el).backgroundColor}));
   assert.ok(metrics.scroll<=metrics.client+1);for(const item of metrics.controls){assert.notEqual(item.display,'none');assert.ok(item.rect.width>=44&&item.rect.height>=32);assert.ok(item.rect.x>=metrics.rect.x&&item.rect.right<=metrics.rect.right+1);}
   assert.ok(await page.locator('[data-moment-id="'+video.id+'"] .jx-media-seek').isVisible());
   await page.evaluate(()=>scrollTo(0,0));await shot('tape-and-video-'+scheme+'-'+width);
  }
 });
 await f.step('Audio seeking is real, does not auto-play, and keyboard control changes current time',async()=>{
  await page.setViewportSize({width:390,height:844});await go('moments');const card=page.locator('[data-moment-id="'+first.id+'"]');await card.scrollIntoViewIfNeeded();const slider=card.locator('.jx-media-seek');await slider.locator(':scope').waitFor();await page.waitForFunction(id=>!document.querySelector('[data-moment-id="'+id+'"] .jx-media-seek')?.disabled,first.id);
  await seek(slider,5);await page.waitForFunction(id=>Math.abs(document.querySelector('[data-moment-id="'+id+'"] audio').currentTime-5)<.1,first.id);assert.equal(await card.locator('audio').evaluate(el=>el.paused),true);
  await slider.focus();await page.keyboard.press('ArrowRight');assert.ok(await card.locator('audio').evaluate(el=>el.currentTime>5));
  await card.locator('.jx-audio-play').click();await page.waitForFunction(id=>document.querySelector('[data-moment-id="'+id+'"] .jx-tape-player').dataset.playing==='true',first.id);
  assert.equal(await card.locator('.jx-tape-reel').first().evaluate(el=>getComputedStyle(el).animationPlayState),'running');
  await card.locator('.jx-audio-play').click();assert.equal(await card.locator('audio').evaluate(el=>el.paused),true);await page.waitForFunction(id=>document.querySelector('[data-moment-id="'+id+'"] .jx-tape-player').dataset.playing==='false',first.id);
  await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await card.locator('.jx-tape-reel').first().evaluate(el=>getComputedStyle(el).animationName),'none');await page.emulateMedia({reducedMotion:'no-preference'});
 });
 await f.step('Only one audio/video plays, video seeking stays in the card, leaving the screen stops playback',async()=>{
  const a=page.locator('[data-moment-id="'+first.id+'"]'),b=page.locator('[data-moment-id="'+second.id+'"]'),v=page.locator('[data-moment-id="'+video.id+'"]');
  await a.locator('.jx-audio-play').click();await b.locator('.jx-audio-play').click();assert.equal(await a.locator('audio').evaluate(el=>el.paused),true);
  await v.scrollIntoViewIfNeeded();await v.locator('video').evaluate(el=>el.play());assert.equal(await b.locator('audio').evaluate(el=>el.paused),true);await v.locator('video').evaluate(el=>el.pause());
  const duration=await v.locator('video').evaluate(el=>el.duration);assert.ok(duration>0&&Number.isFinite(duration));await seek(v.locator('.jx-media-seek'),duration*.5);
  assert.ok(await v.locator('video').evaluate(el=>Math.abs(el.currentTime-el.duration*.5)<.15&&el.paused));assert.equal(await page.locator('#youxin-root').getAttribute('data-route'),'#moments');
  await v.locator('video').evaluate(el=>{window.oldTapeVideo=el;return el.play();});await page.evaluate(()=>location.hash='#profile');await page.locator('.pt-profile').waitFor();assert.equal(await page.evaluate(()=>window.oldTapeVideo.paused),true);
 });
 await f.step('Full record uses the same playable tape and local pending media has real seek controls',async()=>{
  await go('moment/'+first.id);const tape=page.locator('.jx-media-detail .jx-tape-player');await tape.locator('.jx-media-seek:enabled').waitFor();await seek(tape.locator('.jx-media-seek'),3);assert.equal(await tape.locator('audio').evaluate(el=>Math.round(el.currentTime)),3);await shot('tape-detail-dark-390');
  const data=tenSecondWav().toString('base64');
  await page.evaluate(async encoded=>{const media=await import('/journey-media.js'),me=await(await fetch('/api/v1/me')).json(),owner=me.customer.id,store=media.createMediaDraftStore(),queue=media.createUploadQueue({owner,store,transport:{},isCurrent:()=>true});await queue.add('tape-local',new Blob([Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))],{type:'audio/wav'}),'本机声音.wav');media.unmountMedia();document.querySelector('#youxin-root').innerHTML='<main data-journey-screen="moments">'+media.localMediaMarkup({_media_draft:'tape-local',media_ids:[]})+'</main>';media.mountJourneyMedia();},data);
  await page.locator('.jx-media-seek:enabled').waitFor();await seek(page.locator('.jx-media-seek'),4);assert.equal(await page.locator('audio').evaluate(el=>Math.round(el.currentTime)),4);assert.match(await page.locator('.jx-tape-label').textContent(),/本机/);
 });
 await f.finish();console.log('Evidence: '+f.directory);
}catch(error){f.report.error=error.stack;await f.close();throw error;}
