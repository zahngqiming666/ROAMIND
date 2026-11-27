import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {browserFixture} from './journey-browser-fixture.mjs';
import {fixture as tourFixture} from './v12-fixture.mjs';

const f=await browserFixture('profile-travel',4381,{viewport:{width:390,height:844}}),{page,api}=f;
const call=async(route,method='GET',body)=>(await api(route,{method,body})).json();
const checks=[];
async function go(route){await page.goto(f.base+'/?qa='+crypto.randomUUID()+'#'+route);await page.waitForFunction(route=>document.querySelector('#youxin-root')?.dataset.route==='#'+route&&document.querySelector('#youxin-root')?.getAttribute('aria-busy')!=='true',route);await page.locator('main:not(.loading)').waitFor();await settle();}
async function settle(){await page.evaluate(async()=>{await document.fonts.ready;await Promise.all(document.getAnimations().filter(x=>x.effect?.getTiming().iterations!==Infinity).map(x=>x.finished.catch(()=>{})));});}
async function shot(name){await settle();await page.screenshot({path:path.join(f.directory,name+'.png'),fullPage:false,animations:'disabled'});f.report.screenshots.push(path.relative(f.root,path.join(f.directory,name+'.png')).replaceAll('\\','/'));}
async function upload(file){const bytes=readFileSync(path.join(f.root,'public/images',file)),session=await call('/journey-media/uploads','POST',{name:'隔离验收照片-'+path.basename(file),mime:'image/jpeg',size:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),client_id:crypto.randomUUID()});if(session.item.status==='ready')return session.item.id;for(let i=0;i<Math.ceil(bytes.length/session.chunk_size);i++)await call('/journey-media/uploads/'+session.item.id+'/chunks/'+i,'PUT',{base64:bytes.subarray(i*session.chunk_size,(i+1)*session.chunk_size).toString('base64')});return (await call('/journey-media/uploads/'+session.item.id+'/complete','POST',{})).item.id;}
let journeys=[],tour,service;
try{
 await f.step('fresh account has honest zero counts, a single share entry, and real profile editing',async()=>{
  await go('profile');assert.match(await page.locator('.pt-stats').innerText(),/0 段旅行/);assert.equal(await page.locator('.pt-toolbar,.yx-topbar').count(),0);
  assert.equal(await page.locator('.pt-share-toolbar a').count(),1);assert.equal(await page.locator('.pt-primary-actions a').count(),1);assert.equal(await page.locator('.pt-share-toolbar a').getAttribute('aria-label'),'分享与同行');
  await page.getByRole('button',{name:'编辑个人资料',exact:true}).click();await page.locator('#pt-profile-name').fill('沿途的鑫 · 本地验收');await page.locator('#pt-profile-form button[type=submit]').click();await page.locator('dialog').waitFor({state:'hidden'});await page.getByRole('heading',{name:'沿途的鑫 · 本地验收',exact:true}).waitFor();assert.equal((await call('/me')).customer.name,'沿途的鑫 · 本地验收');await shot('profile-empty-390');
 });
 await f.step('settings submit and explicitly withdraw a real fifteen-day deletion request without automatic tickets',async()=>{
  const before=(await call('/me/tickets')).items.length;await go('profile-settings');await page.locator('.pt-deletion-panel summary').click();await page.locator('#pt-deletion-reason').selectOption('mood');await page.locator('#pt-deletion-confirm').fill('注销账号');await shot('deletion-form-390');await page.locator('#pt-deletion-form button[type=submit]').click();await page.locator('.pt-deletion-status').waitFor();
  const state=await call('/me/deletion');assert.equal(state.request.reason,'mood');assert.equal(state.request.status,'pending');assert.equal(Date.parse(state.request.delete_after)-Date.parse(state.request.requested_at),15*86400000);assert.equal(state.can_cancel,true);assert.equal((await call('/me/tickets')).items.length,before);await shot('deletion-pending-390');
  await page.locator('[data-action=pt-cancel-deletion]').click();await page.locator('.pt-deletion-panel').waitFor();assert.equal((await call('/me/deletion')).request.status,'cancelled');assert.equal((await call('/me')).customer.name,'沿途的鑫 · 本地验收');assert.equal(await page.locator('a[href^="tel:"]').count(),0);assert.equal(await page.locator('[data-action=logout]').count(),1);
 });
 await f.step('gallery fixtures persist through real Journey and media APIs without fabricated personal images',async()=>{
  const photos=[await upload('mood/rain-train.jpg'),await upload('mood/blue-evening.jpg')];
  for(let i=0;i<26;i++){
   const j=(await call('/journeys','POST',{title:i===25?'隔离演示 · 大理慢行，记住那些途中的长长片刻':i===24?'隔离演示 · 雨后列车':'隔离演示旅行 '+String(i+1).padStart(2,'0'),destination:i%2?'大理':'昆明'})).item;journeys.push(j);
   if(i>=24)await call('/journeys/'+j.id+'/moments','POST',{text:'仅隔离浏览器验收的演示记录',media_ids:[photos[i-24]],visibility:'private'});
  }
  await go('profile');await page.locator('.pt-cover img').first().waitFor();assert.equal(await page.locator('.pt-card[data-journey-id]').count(),24);assert.match(await page.locator('.pt-stats').innerText(),/26 段旅行/);
  await page.locator('[data-action=pt-more]').click();await page.waitForFunction(()=>document.querySelectorAll('.pt-card[data-journey-id]').length===26);assert.equal(await page.locator('[data-action=pt-more]').count(),0);
 });
 await f.step('private treasures add and remove the actual selected Journey without changing its content',async()=>{
  await go('profile?tab=treasures');await page.locator('[data-action=pt-pick]').click();await page.locator('[data-action=pt-save][data-id="'+journeys[25].id+'"]').click();await page.locator('[data-action=pt-remove]').waitFor();assert.equal((await call('/journey-treasures')).items[0].journey_id,journeys[25].id);await shot('profile-treasure-added');
  await page.locator('[data-action=pt-remove]').click();await page.waitForFunction(()=>!document.querySelector('[data-action=pt-remove]'));assert.equal((await call('/journey-treasures')).total,0);assert.equal((await call('/journeys/'+journeys[25].id)).item.id,journeys[25].id);
  await call('/journey-treasures','POST',{journey_id:journeys[25].id});
 });
 await f.step('real isolated tour and service order fixtures use the existing verification workflows',async()=>{
  const admin=await f.identityContext('admin'),parttime=await f.identityContext('parttime');
  try{
   const a=async(route,method='GET',body)=>(await admin.api(route,{method,...(method==='GET'?{}:{body:body||{}})})).json(),p=async(route,method='GET',body)=>(await parttime.api(route,{method,...(method==='GET'?{}:{body:body||{}})})).json();
   tour=await tourFixture(async(route,method='GET',body=null,persona='admin')=>(persona==='parttime'?p:a)(route,method,body));
   const booking=(await call('/tour-bookings','POST',{departure_id:tour.departure.id,people:2,notes:'仅本地订单整合验收'})).item;
   await a('/admin/tour-bookings/'+booking.id+'/confirm','POST',{status:'agency_confirmed',confirmed_total_cents:256000,expires_at:tour.future(2),evidence:'TEST-ONLY',reason:'隔离订单整合验收'});
   await a('/admin/tour-bookings/'+booking.id+'/order','POST',{contract_text:'TEST-非真实合同',contract_evidence:'TEST-ONLY',reason:'隔离订单整合验收'});
   const sku=(await a('/admin/skus','POST',{supplier_id:tour.supplier.id,title:'隔离演示旅拍 · 非真实供给',destination:'大理',category:'摄影',description:'仅浏览器验收测试服务',duration_minutes:120,capacity:6,min_price_cents:50000,details:{service_type:'photo',cancellation_policy:'TEST人工核实',safety_notes:'TEST',audience:'TEST',booking_requirements:'TEST',image_url:'/images/mood/coffee-morning.jpg',image_source:'项目AI氛围图，仅隔离测试'}})).item;
   await a('/admin/skus/'+sku.id+'/publish','POST',{status:'bookable',expires_at:tour.future(60),reason:'本地隔离验收'});
   await a('/admin/suppliers/'+tour.supplier.id+'/service-profile','POST',{mode:'individual',service_types:['photo'],areas:['大理'],min_notice_minutes:0,reason:'TEST服务能力'});
   const day=tour.future(30).slice(0,10);await p('/supplier/availability','POST',{supplier_id:tour.supplier.id,date:day,status:'available',slots:[{time_start:'08:00',time_end:'20:00',service_types:['photo'],areas:['大理'],capacity:6}]});
   const demand=(await call('/service-demands','POST',{service_type:'photo',description:'隔离订单验收旅拍',destination:'大理',service_date:day,time_start:'12:00',time_end:'14:00',place:'TEST大理酒店',place_type:'hotel',people:2})).item;
   const candidate=(await a('/admin/service-demands/'+demand.id)).candidates.find(x=>x.status==='invited');assert.ok(candidate);
   await p('/supplier/service-tasks/'+candidate.task_id+'/respond','POST',{action:'accept'});
   service=(await a('/admin/service-demands/'+demand.id+'/verify','POST',{success:true,note:'TEST-隔离核实',facts:{availability:true,place_reachable:true,service_scope:true,people:true,price_terms:true},total_cents:60000,payment_mode:'manual_transfer',terms:'TEST-非真实服务',customer_confirmed:true,customer_evidence:'TEST-仅隔离验收'})).item;
  }finally{await admin.context.close();await parttime.context.close();}
  const list=(await call('/journey-orders')).items;assert.equal(list.length,2);assert.deepEqual(new Set(list.map(x=>x.kind)),new Set(['services','tours']));
 });
 await f.step('five viewport widths keep profile, shared memories, commerce search and order filters usable',async()=>{
  for(const width of [320,375,390,768,1280]){
   await page.setViewportSize({width,height:width<600?844:1000});
   for(const route of ['profile','profile?tab=treasures','profile?view=ours','profile-settings','services','tours','my-orders','my-orders?kind=services','my-orders?kind=tours']){
    await go(route);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,route+' overflows '+width);assert.equal(await page.getByText('暂时无法获取最新信息',{exact:true}).count(),0,route+' failed');
    if(route==='profile'){assert.equal(await page.locator('.pt-grid').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),2);assert.ok(await page.locator('.pt-cover').first().evaluate(el=>parseFloat(getComputedStyle(el).borderRadius)>=24));}
    if(route==='services'||route==='tours'){
     await page.evaluate(()=>scrollTo(0,450));await settle();const sticky=page.locator('.rm-discovery-top'),bounds=await sticky.boundingBox(),topbar=page.locator('.yx-topbar'),header=await topbar.isVisible()?await topbar.boundingBox():null;const top=header?header.y+header.height:0;assert.ok(bounds.y>=top-1,route+' overlaps header '+width);assert.ok(bounds.y<=top+20,route+' search is not sticky '+width);await page.evaluate(()=>scrollTo(0,0));
    }
    if(width===390||width===1280&&['profile','services','tours','my-orders'].includes(route)||route==='profile'&&[320,375,768].includes(width))await shot(route.replaceAll('?','-').replaceAll('=','-')+'-'+width);
    checks.push({route,width,overflow:false});
   }
  }f.report.viewport_checks=checks;
 });
 await f.step('persistent searches reach the existing APIs and service matches retain actual detail actions',async()=>{
  await page.setViewportSize({width:390,height:844});await go('services');await page.locator('#pt-service-search [name=q]').fill('隔离演示旅拍');await page.locator('#pt-service-search button').click();await page.locator('.pt-service-result').waitFor();assert.match(await page.locator('.pt-service-result').innerText(),/隔离演示旅拍/);await shot('service-search-results-390');
  await page.locator('.pt-service-result [data-action=experience]').click();await page.locator('dialog[open]').waitFor();assert.match(await page.locator('dialog').innerText(),/隔离演示旅拍/);await page.locator('.dialog-close').click();
  await go('tours?destination='+encodeURIComponent('大理')+'&budget_cents=200000');await page.locator('#pt-tour-search [name=q]').fill('自动验收测试线路');await page.locator('#pt-tour-search button').click();await page.locator('.gx-tour-card').waitFor();const params=new URLSearchParams(new URL(page.url()).hash.split('?')[1]);assert.equal(params.get('destination'),'大理');assert.equal(params.get('budget_cents'),'200000');await shot('tour-search-results-390');
 });
 await f.step('mixed and filtered order links open the actual service and tour detail pages',async()=>{
  await go('my-orders');assert.equal(await page.locator('.pt-order-card').count(),2);await page.getByRole('navigation',{name:'订单类型'}).getByRole('link',{name:'游心服务',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('.pt-order-card').length===1);await page.locator('.pt-order-link').click();await page.locator('.service-redemption').waitFor();assert.ok(new URL(page.url()).hash.includes(service.id));
  await go('my-orders?kind=tours');await page.locator('.pt-order-link').click();await page.waitForURL(/#tour-order\//);await page.locator('main').waitFor();assert.equal(await page.getByText('暂时无法获取最新信息',{exact:true}).count(),0);
 });
 await f.step('unavailable data and other accounts never masquerade as the original gallery',async()=>{
  await page.route('**/api/v1/journey-profile',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:{message:'隔离验收：连接暂时不可用'}})}));await page.route('**/api/v1/journeys?*',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:{message:'隔离验收：连接暂时不可用'}})}));
  await go('profile');assert.match(await page.locator('.pt-stats').innerText(),/— 段旅行/);assert.equal(await page.locator('.pt-card[data-journey-id]').count(),0);assert.match(await page.locator('.pt-error').innerText(),/连接暂时不可用/);await shot('profile-unavailable-390');await page.unroute('**/api/v1/journey-profile');await page.unroute('**/api/v1/journeys?*');
  const other=await f.identityContext('other');try{await other.page.goto(f.base+'/#profile');await other.page.locator('.pt-stats').waitFor();assert.match(await other.page.locator('.pt-stats').innerText(),/0 段旅行/);assert.equal(await other.page.locator('.pt-card[data-journey-id]').count(),0);assert.equal((await (await other.api('/journey-orders')).json()).items.length,0);}finally{await other.context.close();}
 });
 await f.finish();console.log(JSON.stringify({passed:true,evidence:f.directory,viewports:[320,375,390,768,1280],checks:f.report.checks.length}));
}catch(error){f.report.error=error.stack;await f.close();throw error;}
