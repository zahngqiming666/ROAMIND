import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {browserFixture,tenSecondWav} from './journey-browser-fixture.mjs';
import {fixture as tourFixture} from './v12-fixture.mjs';
const f=await browserFixture('gallery-redesign',4365,{viewport:{width:390,height:844},recordVideo:true}),{page,api}=f;
const call=async(route,method='GET',body)=>(await api(route,{method,body})).json();
async function go(route){await page.goto(f.base+'/?qa='+crypto.randomUUID()+'#'+route);await page.waitForFunction(route=>document.querySelector('#youxin-root')?.dataset.route==='#'+route&&document.querySelector('#youxin-root')?.getAttribute('aria-busy')!=='true',route);if(route==='moments'){await page.locator('dialog.sx-capture').waitFor();await page.locator('.sx-capture-close').click();await page.locator('dialog').waitFor({state:'hidden'});}}
async function settle(){await page.evaluate(async()=>{await document.fonts.ready;await Promise.all(document.getAnimations().filter(x=>x.effect?.getTiming().iterations!==Infinity).map(x=>x.finished.catch(()=>{})));});}
async function cloudMoment(predicate){for(let i=0;i<70;i++){const item=(await call('/moments?limit=100')).items.find(predicate);if(item)return item;await page.waitForTimeout(150);}throw Error('Locally saved record did not synchronize');}
async function shot(name){await settle();await page.locator('#toast.show').waitFor({state:'hidden'});await page.screenshot({path:path.join(f.directory,name+'.png'),fullPage:false});f.report.screenshots.push(path.relative(f.root,path.join(f.directory,name+'.png')).replaceAll('\\','/'));}
async function upload(file,mime){const bytes=typeof file==='string'?readFileSync(path.join(f.root,'public/images',file)):file;const s=await call('/journey-media/uploads','POST',{name:typeof file==='string'?'演示照片-'+path.basename(file):'演示声音.wav',mime,size:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),client_id:crypto.randomUUID()});if(s.item.status==='ready')return s.item.id;for(let i=0;i<Math.ceil(bytes.length/s.chunk_size);i++)await call('/journey-media/uploads/'+s.item.id+'/chunks/'+i,'PUT',{base64:bytes.subarray(i*s.chunk_size,(i+1)*s.chunk_size).toString('base64')});return (await call('/journey-media/uploads/'+s.item.id+'/complete','POST',{})).item.id;}
let journey,audioId,tour;
try{
 await f.context.setGeolocation({latitude:25.69,longitude:100.16});await f.context.grantPermissions(['geolocation']);
 await f.step('explicit record opens the white capture surface and history preserves a draft',async()=>{
  await page.goto(f.base+'/');await page.getByRole('button',{name:'新建手账',exact:true}).waitFor();await page.locator('.sx-record-button').click();await page.locator('dialog.sx-capture').waitFor();
  assert.equal(await page.locator('#jx-moment-form textarea[name=text]').evaluate(x=>document.activeElement===x),true);
  assert.equal(await page.locator('dialog.sx-capture').evaluate(x=>getComputedStyle(x).backgroundColor),'rgb(255, 255, 255)');
  assert.deepEqual(await page.locator('.gx-capture-choice>span:first-of-type').allTextContents(),['拍照','上传影像','拍摄视频','录音']);
  assert.equal(await page.locator('#jx-moment-form [name=time_precision]').inputValue(),'exact');
  await page.locator('.sx-capture-optional>summary').click();await page.locator('[data-compose-field=visibility]>summary').click();
  await page.locator('[name=visibility][value=members]').check();assert.equal(await page.locator('.sx-capture-top>span').innerText(),'对同行可见');assert.equal(await page.locator('.sx-capture-save').getAttribute('aria-label'),'保存给同行');
  await page.locator('[name=visibility][value=private]').check();assert.equal(await page.locator('.sx-capture-top>span').innerText(),'仅自己可见');await page.locator('.sx-capture-optional>summary').click();
  await page.waitForFunction(()=>document.querySelector('#jx-moment-form [name=latitude]')?.value==='25.69');
  await page.locator('#jx-moment-form textarea[name=text]').fill('先留在这里，等会儿继续。');await shot('capture-start');
  await page.locator('[data-action=jx-record-history]').click();await page.locator('[data-journey-screen=record-history]').waitFor();
  await page.locator('[data-action=jx-record]').first().click();await page.locator('dialog.sx-capture').waitFor();
  assert.equal(await page.locator('#jx-moment-form textarea[name=text]').inputValue(),'先留在这里，等会儿继续。');
  await page.locator('#jx-moment-form textarea[name=text]').fill('');await page.locator('.sx-capture-close').click();
  await page.locator('dialog').waitFor({state:'hidden'});await page.waitForURL('**/#record-history');await page.locator('.yx-dock-item[href="#moments"]').click();await page.locator('[data-journey-screen=moments]').waitFor();assert.equal(await page.locator('.jx-draft-notice').count(),0,'Automatic metadata alone is not an unfinished personal record');
 });
 await f.step('a new user saves only one sentence privately without purchase, title or chosen journey',async()=>{
  await go('moments');await page.locator('.gx-first-record').waitFor();await shot('empty-records');
  await page.locator('.gx-first-record [data-action="jx-record"]').click();await page.locator('#jx-moment-form').waitFor();await page.locator('#jx-moment-form textarea[name=text]').fill('没有安排的下午，也想记下来。');await shot('capture-text');
  await page.locator('#jx-moment-form button[type=submit]').click();await page.locator('dialog').waitFor({state:'hidden'});
  assert.equal(new URL(page.url()).hash,'#moments');const saved=await cloudMoment(x=>x.text==='没有安排的下午，也想记下来。');assert.equal(saved.visibility,'private');
 });
 await f.step('representative gallery data uses actual photo and audio bytes in isolated explicitly marked demo journeys',async()=>{
  journey=(await call('/journeys','POST',{title:'在云南，慢慢走 · 演示',destination:'云南',start_date:'2023-11-05',end_date:'2023-11-12'})).item;
  const pictures=[];for(const file of ['mood/rain-train.jpg','mood/blue-evening.jpg','mood/sunlit-room.jpg','mood/night-walk.jpg','mood/windy-path.jpg','mood/coffee-morning.jpg'])pictures.push(await upload(file,'image/jpeg'));
  audioId=await upload(tenSecondWav(),'audio/wav');
  for(let i=0;i<16;i++)await call('/journeys/'+journey.id+'/moments','POST',{text:i%4===2?'那天走了很久。没有赶上日落，却碰到了一阵很好闻的风。':'',media_ids:i%4===2?[]:[pictures[i%pictures.length]],local_date:'2023-11-'+String(5+i%8).padStart(2,'0'),time_precision:'day',place:i%5===0?{name:'沙溪'}:undefined});
  await call('/journeys/'+journey.id+'/moments','POST',{text:'三年前，留了十秒钟的风。',media_ids:[audioId],local_date:'2023-11-05',time_precision:'day'});
  await call('/journeys/'+journey.id+'/moments','POST',{media_ids:[pictures[1]],local_date:'2023-11-11',time_precision:'day'});
  const second=(await call('/journeys','POST',{title:'周末的小出走 · 演示',destination:'大理',start_date:'2024-02-18'})).item;
  await call('/journeys/'+second.id+'/moments','POST',{text:'留一点时间，慢慢走。',media_ids:[pictures[0]],local_date:'2024-02-18',time_precision:'day'});
  await call('/journeys/'+second.id+'/moments','POST',{text:'那天没做什么。\n但我一直记得。',local_date:'2024-02-18',time_precision:'day'});
  f.report.demo_notice='All records are synthetic QA/demo records. Original AI-created mood photos; audio is a generated test tone. No real user archive or actual supplier offer.';
  await page.reload();
 });
 await f.step('four labeled tabs, real gallery media and compact non-image records work at phone size',async()=>{
  await go('moments');await page.waitForFunction(()=>document.querySelectorAll('[data-media-loaded="true"]').length>=4);await settle();
  assert.deepEqual(await page.locator('.yx-bottom-nav .yx-dock-item').evaluateAll(xs=>xs.map(x=>x.getAttribute('aria-label'))),['瞬间','游心服务','跟团旅行','我的']);
  assert.ok(await page.locator('.sx-record-button').isVisible());
  assert.ok(await page.locator('.jx-media-card img').evaluateAll(xs=>xs.every(x=>parseFloat(getComputedStyle(x).borderRadius)>=22)),'Content corners match the large-radius reference');
  assert.equal(await page.locator('.yx-assistant-entry').innerText(),'问问游心');
  const sizes=await page.locator('.jx-media-card img').evaluateAll(imgs=>imgs.map(x=>({w:x.getBoundingClientRect().width,h:x.getBoundingClientRect().height})));assert.ok(sizes.every(x=>x.h>=x.w/1.51&&x.h<=x.w/.74),'Extreme media cannot turn into slivers');
  const audio=page.locator('.jx-audio-card').first();await audio.waitFor();assert.ok((await audio.boundingBox()).height<=180);await shot('records-390');
 });
 await f.step('filter and reading position survive photo detail and return; full image fits in detail',async()=>{
  await go('moments?kind=image');await page.waitForFunction(()=>document.querySelectorAll('[data-media-loaded="true"]').length>=4);await page.evaluate(()=>scrollTo(0,350));await settle();
  const card=page.locator('img[data-action=jx-open-moment]').nth(5);await card.evaluate(el=>el.scrollIntoView({block:'center'}));await settle();const top=await page.evaluate(()=>scrollY);await card.click();await page.locator('.jx-focus-stage img').first().waitFor();assert.equal(await page.locator('.jx-focus-stage img').first().evaluate(x=>getComputedStyle(x).objectFit),'contain');await shot('photo-detail');
  await page.locator('[data-motion-return]').click();await page.waitForFunction(()=>document.querySelector('#youxin-root')?.dataset.route==='#moments?kind=image');await settle();assert.ok(Math.abs(await page.evaluate(()=>scrollY)-top)<8);assert.equal(await page.locator('.gx-filters [aria-current=page]').innerText(),'照片');
  await go('moments?kind=audio');await page.locator('.jx-audio-card').waitFor();assert.equal(await page.locator('.jx-note').count(),1);await page.locator('[data-action=jx-media-inline-toggle]').click();await page.waitForFunction(()=>document.querySelector('.jx-audio-card audio')?.currentTime>0);assert.equal(new URL(page.url()).hash,'#moments?kind=audio');await page.locator('[data-action=jx-media-inline-toggle]').click();assert.equal(await page.locator('.jx-audio-card audio').evaluate(x=>x.paused),true);await shot('audio-filter');
 });
 await f.step('memory collections use authorized actual covers and open into continuous reading',async()=>{
  await go('journeys');await page.locator('.gx-collection-cover img').first().waitFor();await shot('memories-390');
  await page.locator('a[href="#journey/'+journey.id+'"]').click();await page.locator('.jx-timeline').waitFor();await page.locator('.jx-timeline img').first().waitFor();await shot('memory-reading');
  assert.equal(await page.locator('[data-action=jx-view-timeline]').getAttribute('aria-selected'),'true');
  assert.equal(await page.locator('.jx-time-group>div').first().evaluate(x=>getComputedStyle(x).columnCount),'1');
 });
 await f.step('media failure preserves the visible detail entry and original record access',async()=>{
  await page.route('**/api/v1/journey-media/*/content',route=>route.fulfill({status:503,body:'Unavailable for test'}));
  await go('moments?kind=image');await page.locator('.jx-media-unavailable').first().waitFor();
  const link=page.locator('.jx-note-link').first();assert.ok(await link.isVisible());await link.click();await page.locator('.jx-focus-stage').waitFor();
  await page.unroute('**/api/v1/journey-media/*/content');
 });
 await f.step('photo-only recording syncs and network failure retains a local record for explicit retry',async()=>{
  await go('moments');await page.locator('.sx-record-button').click();await page.locator('#jx-media-files').setInputFiles({name:'TEST-only-photo.jpg',mimeType:'image/jpeg',buffer:readFileSync(path.join(f.root,'public/images/v13/blue-moon-valley.jpg'))});await page.locator('#jx-moment-form button[type=submit]').click();await page.locator('dialog').waitFor({state:'hidden'});const top=await cloudMoment(x=>x.journey_id!==journey.id&&x.media_ids.length&&x.text==='');assert.equal(top.visibility,'private');assert.equal(new URL(page.url()).hash,'#moments');
  await page.locator('.sx-record-button').click();await page.locator('#jx-moment-form textarea').fill('失败时，这句话也应该还在。');
  await page.route('**/api/v1/journeys/sync',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:{code:'TEST_OFFLINE',message:'测试连接中断'}})}));
  await page.locator('#jx-moment-form button[type=submit]').click();await page.locator('dialog').waitFor({state:'hidden'});await page.locator('.jx-note-copy').filter({hasText:'失败时，这句话也应该还在。'}).waitFor();await page.locator('[data-sync-state=pending]').waitFor();await shot('saved-locally');
  await page.unroute('**/api/v1/journeys/sync');await page.locator('[data-action=jx-sync-retry]').click();await cloudMoment(x=>x.text==='失败时，这句话也应该还在。');
 });
 await f.step('a saved standalone record can later move into a journey privately without losing original text',async()=>{
  await go('moments');await page.locator('.jx-note-link').filter({hasText:'失败时，这句话也应该还在。'}).click();await page.locator('[data-action=jx-move-moment]').click();await page.locator('#jx-move-form').waitFor();await page.locator('#jx-move-form select').selectOption(journey.id);await shot('move-to-memory');await page.locator('#jx-move-form button[type=submit]').click();await page.locator('#jx-move-form').waitFor({state:'hidden'});
  const moved=await cloudMoment(x=>x.text==='失败时，这句话也应该还在。');assert.equal(moved.journey_id,journey.id);assert.equal(moved.original_text,moved.text);assert.equal(moved.visibility,'private');
 });
 await f.step('actual service entrance and a verified demo tour retain owner-scoped AI context without submitting purchases',async()=>{
  await go('services');await page.locator('.gx-services').waitFor();assert.equal(await page.locator('.gx-service-entry').count(),4);await shot('services-actual');await page.locator('.gx-service-entry').first().click();await page.locator('#service-demand-form').waitFor();await page.locator('#service-demand-form [name=description]').fill('演示咨询：想找一位向导，只查看表单，不提交。');await shot('service-request');
  const admin=await f.identityContext('admin'),parttime=await f.identityContext('parttime');try{tour=await tourFixture(async(route,method='GET',body=null,persona='admin',status=200)=>{if(route==='/admin/media-assets'&&method==='POST')body={...body,url:'/images/mood/windy-path.jpg',author:'游心 AI 氛围创作',license:'游心项目创作素材',evidence:'public/images/mood/credits.json · isolated demo only'};return (await (persona==='parttime'?parttime:admin).api(route,{method,...(method==='GET'?{}:{body:body||{}}),status})).json();});}finally{await admin.context.close();await parttime.context.close();}
  await go('tours');await page.locator('.gx-tour-card').waitFor();await shot('tour-gallery');const me=(await call('/me')).customer.id;await page.evaluate(({owner,date})=>sessionStorage.setItem('youxin-service-intent',JSON.stringify({_owner:owner,people:3,service_date:date})),{owner:me,date:tour.start});await page.locator('.gx-tour-card').first().click();await page.locator('#v12-tour-book').waitFor();assert.equal(await page.locator('#v12-tour-book [name=people]').inputValue(),'3');assert.equal(await page.locator('#v12-tour-book [name=departure_id]').inputValue(),tour.departure.id);await shot('tour-detail');
  await page.locator('a[href="#assistant"]').filter({hasText:'返回与游心的对话'}).click();await page.locator('#chat-form').waitFor();
  await page.evaluate(()=>sessionStorage.setItem('youxin-service-intent',JSON.stringify({_owner:'different-owner',people:9})));await go('tour/'+tour.product.id);assert.equal(await page.locator('#v12-tour-book [name=people]').inputValue(),'2');assert.equal((await call('/me/tour-bookings')).items.length,0);
 });
 await f.step('main screens have no overflow and stay readable at five widths',async()=>{
  for(const width of [360,390,448,768,1440]){
   await page.setViewportSize({width,height:900});
   for(const route of ['moments','journeys','tours','services']){
    await go(route);await settle();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),route+' overflow '+width);
    if(route==='services')await page.locator('.gx-services').waitFor();if(route==='tours')await page.locator('.gx-tour-card').waitFor();
    if(route==='moments'||route==='journeys')await page.waitForTimeout(450);
    await shot(route+'-'+width);
   }
  }
  await page.setViewportSize({width:390,height:580});await go('moments');await page.locator('.sx-record-button').click();await page.locator('#jx-moment-form textarea').fill('键盘出现时也能继续。');const save=page.locator('#jx-moment-form button[type=submit]');await save.scrollIntoViewIfNeeded();assert.ok(await save.isVisible());await shot('short-viewport-capture');await page.locator('.sx-capture-close').click();
  await page.emulateMedia({reducedMotion:'reduce'});await go('journeys');assert.ok(await page.locator('.yx-bottom-nav').isVisible());
 });
 await f.finish();console.log(f.directory);
}catch(error){f.report.error=error.stack;try{await shot('failure');}catch{}throw error;}finally{await f.close();}

