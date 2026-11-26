import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {browserFixture,tenSecondWav} from './journey-browser-fixture.mjs';

const f=await browserFixture('memory-result-interactions',4390,{viewport:{width:390,height:844}}),{page,api}=f;
const call=async(path,method='GET',body)=>(await(await api(path,{method,body})).json());
async function go(route){await page.goto(f.base+'/#'+route);await page.waitForFunction(r=>{const root=document.querySelector('#youxin-root');return root?.dataset.route==='#'+r&&root.getAttribute('aria-busy')!=='true';},route);}
async function uploadAudio(){const bytes=tenSecondWav(),u=await call('/journey-media/uploads','POST',{name:'审查试听.wav',mime:'audio/wav',size:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),client_id:crypto.randomUUID()});if(u.item.status==='ready')return u.item.id;
 for(let i=0;i<Math.ceil(bytes.length/u.chunk_size);i++)await call('/journey-media/uploads/'+u.item.id+'/chunks/'+i,'PUT',{base64:bytes.subarray(i*u.chunk_size,(i+1)*u.chunk_size).toString('base64')});return (await call('/journey-media/uploads/'+u.item.id+'/complete','POST',{})).item.id;}
try{
 const mediaId=await uploadAudio(),journey=(await call('/journeys','POST',{title:'回忆交互隔离验收'})).item;
 const moment=(await call('/journeys/'+journey.id+'/moments','POST',{text:'录下当时的海风。',media_ids:[mediaId],local_date:'2024-02-29',time_precision:'day'})).item;
 const memory=(await call('/journey-memories','POST',{moment_ids:[moment.id],title:'隔离播放测试',client_id:crypto.randomUUID()})).item;
 await page.emulateMedia({colorScheme:'dark'});
 await f.step('Arrangement tape accepts real pointer and keyboard seeking without activating the source link',async()=>{
  const route='memory/'+memory.id;await go(route);const slider=page.locator('.jx-media-seek:enabled'),audio=page.locator('audio');await slider.waitFor();await slider.scrollIntoViewIfNeeded();
  assert.equal(await slider.evaluate(node=>node.closest('a')),null,'Interactive player is not nested in an anchor');
  const box=await slider.boundingBox();await slider.click({position:{x:box.width*.5,y:box.height*.5}});
  await page.waitForFunction(()=>{const audio=document.querySelector('audio');return audio?.currentTime>3&&audio.currentTime<7;});
  assert.equal(new URL(page.url()).hash,'#'+route);assert.equal(await audio.evaluate(node=>node.paused),true);
  const before=await audio.evaluate(node=>node.currentTime);await slider.focus();await page.keyboard.press('ArrowRight');assert.ok(await audio.evaluate((node,value)=>node.currentTime>value,before));assert.equal(new URL(page.url()).hash,'#'+route);
  await f.shot('arrangement-seek-stays-in-place');
  await page.locator('.jx-memory-source-link').click();await page.waitForFunction(id=>location.hash==='#moment/'+id,moment.id);
 });
 await f.step('Pending creation freezes selection and title; failed submission restores the actual zero-selection rule',async()=>{
  await go('memory-search');const form=page.locator('#jx-memory-create-form'),check=form.locator('[name=moment_ids]').first(),submit=form.locator('button[type=submit]'),title=form.locator('[name=title]');
  assert.equal(await submit.isDisabled(),true);await check.focus();await page.keyboard.press('Space');assert.equal(await check.isChecked(),true);assert.equal(await submit.isDisabled(),false);assert.match(await form.locator('.jx-memory-selected-count').textContent(),/已选 1 条/);
  await form.locator('.jx-memory-title-option summary').click();await title.fill('失败后仍保留的标题');
  let release,started,payload;const pending=new Promise(resolve=>release=resolve),observed=new Promise(resolve=>started=resolve);
  const intercept=async route=>{if(route.request().method()!=='POST')return route.continue();payload=route.request().postDataJSON();started();await pending;await route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:{message:'隔离测试的可重试故障'}})});};
  await page.route('**/api/v1/journey-memories',intercept);
  try{await submit.click();await observed;assert.equal(await check.isDisabled(),true);assert.equal(await title.isDisabled(),true);assert.equal(await submit.isDisabled(),true);assert.deepEqual(payload.moment_ids,[moment.id]);assert.equal(payload.title,'失败后仍保留的标题');assert.match(await form.locator('.jx-memory-selected-count').textContent(),/已选 1 条/);
  }finally{release();}
  await form.locator('.jx-form-error').filter({hasText:'隔离测试'}).waitFor();await page.waitForFunction(()=>!document.querySelector('#jx-memory-create-form')?.dataset.pending);
  assert.equal(await check.isDisabled(),false);assert.equal(await title.isDisabled(),false);assert.equal(await check.isChecked(),true);assert.equal(await title.inputValue(),'失败后仍保留的标题');assert.equal(await submit.isDisabled(),false);
  await check.uncheck();assert.match(await form.locator('.jx-memory-selected-count').textContent(),/已选 0 条/);assert.equal(await submit.isDisabled(),true);
  assert.equal((await call('/journey-memories')).items.length,1,'Failed request created no extra arrangement');await f.shot('failed-create-empty-selection-disabled');await page.unroute('**/api/v1/journey-memories',intercept);
 });
 await f.finish();console.log('Evidence: '+f.directory);
}catch(error){f.report.error=error.stack;await f.close();throw error;}
