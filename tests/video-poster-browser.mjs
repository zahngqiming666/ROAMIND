import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {browserFixture} from './journey-browser-fixture.mjs';
import {waitForApplication} from './application-browser-controls.mjs';

const f=await browserFixture('video-posters',Number(process.env.VIDEO_POSTER_PORT||4684),{viewport:{width:390,height:844}});
let page=f.page;
const source=fileURLToPath(new URL('./fixtures/first-frame-red-then-blue.mp4',import.meta.url));
const caption='首帧验收 · 红色开场，随后蓝色';
const goto=async hash=>{await page.goto(f.base+'/#'+hash);await waitForApplication(page,hash);};
const pixelTest=async (video,later=false)=>video.evaluate(async(v,live)=>{
  const canvas=document.createElement('canvas');canvas.width=canvas.height=1;
  const draw=img=>{const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0,1,1);return [...ctx.getImageData(0,0,1,1).data].slice(0,3);};
  if(live)return draw(v);
  const img=new Image();img.src=v.poster;await img.decode();return draw(img);
},later);
async function inspect(selector,label){
 const video=page.locator(selector).first();await page.waitForFunction(sel=>document.querySelector(sel),selector);
 await page.waitForFunction(sel=>document.querySelector(sel)?.poster?.startsWith('blob:'),selector);
 await video.evaluate(v=>v.scrollIntoView({block:'center'}));
 const rgb=await pixelTest(video);assert(rgb[0]>220&&rgb[1]<30&&rgb[2]<30,label+': '+rgb);
 f.report.checks.push({screen:label,first_frame_rgb:rgb});await page.screenshot({path:f.directory+'/'+label+'.png'});f.report.screenshots.push(label+'.png');return video;
}
const cache=async(id,wrong=false)=>page.evaluate(async({id,wrong})=>{
 const {createMediaDraftStore}=await import('/offline/journey-media.js');
 const owner=JSON.parse(localStorage.getItem('youxin:offline-session:v1')).owner;
 const row=await createMediaDraftStore().get(wrong?'other-qa-owner':owner,'saved-video:'+id);
 return row?{original:row.blob.size,poster:row.poster?.size}:null;
},{id,wrong});
try{
 const journey=(await (await f.api('/journeys',{method:'POST',body:{title:'视频首帧本机验收'}})).json()).item;
 await goto('journey/'+journey.id);await page.waitForFunction(()=>navigator.serviceWorker.controller);
 await page.locator('.sx-record-button[data-action="jx-record"]').click();
 const form=page.locator('#jx-moment-form');await form.locator('[name=text]').fill(caption);
 await form.locator('#jx-media-files').setInputFiles(source);
 await inspect('#jx-moment-form video','01-draft');
 await form.locator('.jx-upload[data-status="ready"]').waitFor();
 const uploadId=await form.locator('.jx-upload').getAttribute('data-upload-id');
 await page.evaluate(async id=>{
  const {createMediaDraftStore}=await import('/offline/journey-media.js');
  const owner=JSON.parse(localStorage.getItem('youxin:offline-session:v1')).owner;
  await createMediaDraftStore().poster(owner,id,null);
 },uploadId);
 await page.reload();await waitForApplication(page,'journey/'+journey.id);
 await page.locator('.sx-record-button[data-action="jx-record"]').click();
 await inspect('#jx-moment-form video','01b-reopened-draft');
 f.report.checks.push('A previous-version draft containing only the original was reopened and backfilled with a real first frame.');
 assert.equal(await form.locator('[name=text]').inputValue(),caption);
 await form.locator('button[type=submit]').click();await form.waitFor({state:'hidden'});
 await page.waitForFunction(async title=>{const r=await fetch('/api/v1/moments?limit=100');return (await r.json()).items.some(m=>m.text===title&&m.media_ids?.length);},caption);
 page=await f.context.newPage();page.on('pageerror',e=>f.report.page_errors.push(e.message));
 await goto('moments?kind=all');await page.locator('[data-moment-id]').filter({hasText:caption}).first().waitFor();
 await inspect('main video','02-wall');
 const card=page.locator('[data-moment-id]').filter({hasText:caption}).first(),id=await card.getAttribute('data-moment-id');
 await goto('moment/'+id);
 const detail=await inspect('main video','03-detail');
 await detail.click({position:{x:20,y:20}});
 if(await detail.evaluate(v=>v.paused)){const box=await detail.boundingBox();await detail.click({position:{x:23,y:Math.floor(box.height)-23}});}
 await page.waitForFunction(()=>document.querySelector('main video')?.currentTime>1.3);
 const blue=await pixelTest(detail,true);assert(blue[2]>220&&blue[0]<30&&blue[1]<30,'original playback: '+blue);
 f.report.checks.push({screen:'playback at 1.3 seconds',actual_rgb:blue});
 await page.screenshot({path:f.directory+'/04-playing.png'});f.report.screenshots.push('04-playing.png');
 const record=(await (await f.api('/moments?limit=100')).json()).items.find(row=>row.text===caption);
 const asset=record.media_ids[0];assert(asset);
 for(let i=0;i<50&&!await cache(asset);i++)await page.waitForTimeout(150);
 const stored=await cache(asset);assert(stored?.poster>0&&stored.original>0);assert.equal(await cache(asset,true),null);
 f.report.checks.push({device_cache:stored,other_owner_access:false});
 await f.context.setOffline(true);await page.close();page=await f.context.newPage();page.on('pageerror',e=>f.report.page_errors.push(e.message));
 await goto('moments?kind=all');await inspect('main video','05-reopened-offline-wall');
 await goto('moment/'+id);await inspect('main video','06-reopened-offline-detail');
 await f.context.setOffline(false);
 await page.locator('.jx-detail-inspector > summary').click();await page.locator('[data-action="jx-delete-moment"]').click();
 await page.locator('[data-action="jx-confirm-delete"]').click();await page.locator('dialog[open]').waitFor({state:'hidden'});
 assert.equal(await cache(asset),null);f.report.checks.push('Deleting the Moment removed its own on-device original and poster.');
 await goto('journey/'+journey.id);
 const captured=await page.evaluate(async()=>{
  // A deterministic live canvas permits frame-level comparison without opening a physical camera.
  const source=document.createElement('canvas');source.width=320;source.height=240;
  const ctx=source.getContext('2d');let frame=0;
  const draw=()=>{ctx.fillStyle=frame<15?'#197fa5':'#c45b37';ctx.fillRect(0,0,320,240);ctx.fillStyle='#f1dc96';ctx.fillRect(30,40,90,110);ctx.fillStyle='#293d33';ctx.fillRect(0,190,320,50);frame++;};
  draw();const stream=source.captureStream(15),timer=setInterval(draw,65);
  try{
   const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:600000}),chunks=[];
   recorder.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};
   const finished=new Promise((resolve,reject)=>{recorder.onstop=resolve;recorder.onerror=reject;});
   recorder.start(250);await new Promise(resolve=>setTimeout(resolve,2100));recorder.stop();await finished;
   return Array.from(new Uint8Array(await new Blob(chunks,{type:'video/webm'}).arrayBuffer()));
  }finally{clearInterval(timer);stream.getTracks().forEach(track=>track.stop());}
 });
 assert(captured.length>100,'Recorded camera WebM size: '+captured.length);
 await page.getByRole('button',{name:'写入片刻'}).click();const cameraForm=page.locator('#jx-moment-form');
 await cameraForm.locator('#jx-camera-video').setInputFiles({name:'camera.webm',mimeType:'video/webm',buffer:Buffer.from(captured)});
 async function recordedPoster(selector,label){
  await page.waitForFunction(sel=>document.querySelector(sel)?.poster?.startsWith('blob:'),selector);
  const video=page.locator(selector).first();
  const result=await page.waitForFunction(async sel=>{
   const v=document.querySelector(sel);if(!v?.poster||!v.isConnected)return false;
   try{
   const image=new Image();image.src=v.poster;await image.decode();
   const original=document.createElement('video');original.muted=true;original.preload='auto';
   await new Promise((resolve,reject)=>{original.onloadeddata=resolve;original.onerror=reject;original.src=v.currentSrc||v.src;});
   const canvas=document.createElement('canvas');canvas.width=16;canvas.height=12;
   const ctx=canvas.getContext('2d');const draw=el=>{ctx.drawImage(el,0,0,16,12);return [...ctx.getImageData(0,0,16,12).data].filter((_,index)=>index%4!==3);};
   const pixels=draw(image),source=draw(original);original.removeAttribute('src');original.load();
   if(!v.isConnected)return false;
   return {width:image.naturalWidth,height:image.naturalHeight,range:Math.max(...pixels)-Math.min(...pixels),meanError:pixels.reduce((sum,value,i)=>sum+Math.abs(value-source[i]),0)/pixels.length};
   }catch{return false;}
  },selector,{timeout:9000,polling:150});const matched=await result.jsonValue();await result.dispose();
  assert(matched.width>0&&matched.height>0&&matched.range>50&&matched.meanError<25,label+JSON.stringify(matched));
  f.report.checks.push({screen:label,input:'Live canvas + MediaRecorder VP8 WebM through the camera-result file input',...matched});
  await video.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));await page.screenshot({path:f.directory+'/'+label+'.png'});f.report.screenshots.push(label+'.png');
 }
 await cameraForm.locator('.jx-upload[data-status="ready"]').waitFor();await recordedPoster('#jx-moment-form video','07-recorded-webm-draft');
 await cameraForm.locator('[name=text]').fill('浏览器现场录制的短片');await cameraForm.locator('.sx-capture-save').click();
 await page.locator('[data-moment-id]').filter({hasText:'浏览器现场录制的短片'}).first().waitFor();
 await page.reload();await waitForApplication(page,'journey/'+journey.id);await recordedPoster('.jx-note video','08-recorded-webm-reload');
 await f.finish();console.log(f.directory);
}catch(error){f.report.error=error.stack;f.report.last_route=page.url();f.report.last_dom=await page.locator('body').innerText().catch(()=>'(closed)');await f.close();throw error;}
