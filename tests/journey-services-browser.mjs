import {waitForApplication,clickControl} from './application-browser-controls.mjs';
import assert from 'node:assert/strict';
import path from 'node:path';
import {SQLiteD1} from '../server/sqlite.js';
import {browserFixture} from './journey-browser-fixture.mjs';

const f=await browserFixture('batch7',4348),owner={page:f.page,api:f.api,context:f.context},admin=await f.identityContext('admin'),supplierUser=await f.identityContext('parttime'),other=await f.identityContext('other');
await owner.context.request.post(f.base+'/dev/session',{data:{persona:'traveler'}});
const json=async(client,route,options)=>(await client.api(route,options)).json(),future=n=>new Date(Date.now()+n*86400000).toISOString(),date=future(20).slice(0,10);
let supplier,sku,journey,moment,booking;
async function appPage(client,route){const close=client.page.locator('dialog[open] [aria-label="关闭"]');if(await close.count())await close.click();await client.page.goto(f.base+'/#'+route);await waitForApplication(client.page,route);}
async function shot(name){const file=path.join(f.directory,name+'.png');await owner.page.screenshot({path:file,fullPage:true});f.report.screenshots.push(path.relative(f.root,file).replaceAll('\\','/'));}
async function openServices(){await appPage(owner,'journey/'+journey.id);await clickControl(owner.page.locator('[data-action="jx-services-open"][data-kind="journey"]'));await owner.page.locator('.jx-services-panel').waitFor();}
async function seedService(){
 supplier=(await json(admin,'/admin/suppliers',{method:'POST',body:{name:'验收摄影服务 · 非真实供给',legal_name:'仅本地隔离测试主体',destination:'大理',contact:'TEST-NOT-REAL'}})).item;
 await admin.api(`/admin/suppliers/${supplier.id}/qualifications`,{method:'POST',body:{type:'TEST-ONLY',evidence:'TEST-ONLY',expires_at:future(90),reason:'本地隔离验收'}});
 await admin.api(`/admin/suppliers/${supplier.id}/verify`,{method:'POST',body:{expires_at:future(90),authorization_confirmed:true,legal_operation_confirmed:true,reason:'本地隔离验收'}});
 sku=(await json(admin,'/admin/skus',{method:'POST',body:{supplier_id:supplier.id,title:'沙溪摄影验收 · 非真实商品',destination:'大理',category:'摄影',description:'仅用于本地浏览器验收，不代表实际可购买供给。',duration_minutes:120,capacity:6,min_price_cents:50000,details:{service_type:'photo',cancellation_policy:'TEST人工核实',safety_notes:'TEST安全条件',audience:'TEST人群',booking_requirements:'TEST实际预约条件',image_url:'/images/v13/shaxi-old-town.jpg',image_source:'TEST已有授权图'}}})).item;
 await admin.api(`/admin/skus/${sku.id}/publish`,{method:'POST',body:{status:'bookable',expires_at:future(60),reason:'本地隔离验收'}});
 await admin.api(`/admin/suppliers/${supplier.id}/service-profile`,{method:'POST',body:{mode:'individual',service_types:['photo'],areas:['大理'],min_notice_minutes:0,reason:'TEST核实服务能力'}});
 const account=(await json(supplierUser,'/me')).customer;await admin.api('/admin/supplier-members',{method:'POST',body:{supplier_id:supplier.id,customer_id:account.id,expires_at:future(60),reason:'TEST绑定供应商'}});
 await supplierUser.api('/supplier/availability',{method:'POST',body:{supplier_id:supplier.id,date,status:'available',slots:[{time_start:'08:00',time_end:'20:00',service_types:['photo'],areas:['大理'],capacity:6}]}});
 journey=(await json(owner,'/journeys',{method:'POST',body:{title:'风从山谷来 · 服务验收',destination:'大理'}})).item;
 moment=(await json(owner,`/journeys/${journey.id}/moments`,{method:'POST',body:{text:'PRIVATE_SERVICE_MOMENT_CANARY',emotion:'PRIVATE_SERVICE_EMOTION_CANARY',companions:['PRIVATE_SERVICE_PERSON_CANARY']}})).item;
}

try{
 await f.step('a verified catalog opens from the Journey with no orders or invented fulfillment',async()=>{
  await seedService();await openServices();const search=owner.page.locator('#jx-service-search-form');await search.locator('[name="q"]').fill('沙溪摄影验收');await search.locator('button[type="submit"]').click();await owner.page.locator('[data-service-ref]').filter({hasText:sku.title}).waitFor();
  for(const width of [1440,768,390]){await owner.page.setViewportSize({width,height:1000});assert.ok(await owner.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await shot('service-catalog-'+width);}
 });
 await f.step('a service is explicitly added to a private plan without placing an order',async()=>{
  const row=owner.page.locator('[data-service-ref]').filter({hasText:sku.title});const saved=owner.page.waitForResponse(response=>response.url().endsWith(`/journeys/${journey.id}/services`)&&response.request().method()==='POST');await row.locator('[data-action="jx-service-link"]').click();assert.equal((await saved).status(),200);
  const links=await json(owner,`/journeys/${journey.id}/services`);assert.equal(links.items.length,1);assert.equal(links.items[0].state,'planned');assert.equal((await json(owner,'/me/service-demands')).items.length,0);
 });
 await f.step('favorites persist and the existing service detail and inquiry receive only the selected public service',async()=>{
  await openServices();let row=owner.page.locator('.jx-services-results [data-service-ref="sku:'+sku.id+'"]');const favorited=owner.page.waitForResponse(response=>response.url().endsWith('/journey-service-favorites')&&response.request().method()==='POST');await row.locator('[data-action="jx-service-favorite"]').click();assert.equal((await favorited).status(),200);
  const favorites=await json(owner,'/journey-service-favorites');assert.ok(favorites.items.some(item=>item.business_id===sku.id));assert.equal((await json(other,'/journey-service-favorites')).items.length,0);
  await owner.page.locator('[data-action="jx-services-tab"][data-tab="favorites"]').click();row=owner.page.locator('.jx-services-results [data-service-ref="sku:'+sku.id+'"]');await row.locator('[data-action="experience"]').first().click();await owner.page.locator('#booking-form').waitFor();assert.equal(await owner.page.locator('#booking-form').getAttribute('data-sku'),sku.id);
  await openServices();row=owner.page.locator('.jx-services-results [data-service-ref="sku:'+sku.id+'"]');await row.locator('[data-action="jx-service-inquiry"]').click();await owner.page.waitForURL(/#service-request\/single$/);await owner.page.locator('#service-demand-form').waitFor();const description=await owner.page.locator('#service-demand-form [name="description"]').inputValue();assert.ok(description.includes(sku.title));assert.ok(!description.includes('PRIVATE_'));assert.equal(await owner.page.locator('#service-demand-form [name="service_type"]').inputValue(),'photo');assert.equal((await json(owner,'/me/service-demands')).items.length,0);await shot('service-inquiry-390');
 });
 await f.step('an actual confirmed booking is private to its buyer and becomes fulfilled only through existing supplier actions',async()=>{
  const demand=(await json(owner,'/service-demands',{method:'POST',body:{service_type:'photo',description:'服务关联浏览器验收',destination:'大理',place:'TEST景区',service_date:date,time_start:'12:00',time_end:'14:00',people:2}})).item;
  let detail=await json(admin,'/admin/service-demands/'+demand.id);const task=detail.candidates.find(candidate=>candidate.status==='invited');assert.ok(task);await supplierUser.api(`/supplier/service-tasks/${task.task_id}/respond`,{method:'POST',body:{action:'accept'}});
  booking=(await json(admin,`/admin/service-demands/${demand.id}/verify`,{method:'POST',body:{success:true,note:'TEST电话已核实',facts:{availability:true,place_reachable:true,service_scope:true,people:true,price_terms:true},total_cents:60000,payment_mode:'manual_transfer',terms:'TEST客户已确认服务与取消处理',customer_confirmed:true,customer_evidence:'TEST价格确认记录'}})).item;
  await owner.api(`/moments/${moment.id}/services`,{method:'POST',body:{kind:'service_booking',business_id:booking.id}});await other.api(`/journey-services/references/service_booking/${booking.id}`,{status:404});
  let linked=(await json(owner,`/moments/${moment.id}/services`)).items[0];assert.equal(linked.state,'booked');
  // Isolated local fixture clock, followed by the real supplier state machine.
  const db=new SQLiteD1(path.join(f.root,'work',`batch7-${f.report.run_id}.sqlite`));try{db.raw.prepare('UPDATE service_bookings SET starts_at=? WHERE id=?').run(new Date(Date.now()-3600000).toISOString(),booking.id);}finally{db.close();}
  await supplierUser.api(`/supplier/service-bookings/${booking.id}/fulfill`,{method:'POST',body:{action:'start',code:booking.verification_code}});await supplierUser.api(`/supplier/service-bookings/${booking.id}/fulfill`,{method:'POST',body:{action:'complete',evidence:'TEST履约凭证'}});
  linked=(await json(owner,`/moments/${moment.id}/services`)).items[0];assert.equal(linked.state,'fulfilled');
 });
 await f.step('the existing review interface submits only separately written service feedback',async()=>{
  await appPage(owner,'service-order/'+booking.id);await owner.page.locator('[data-action="svc-review"]').click();await owner.page.locator('dialog [name="comment"]').fill('这是我另行填写的消费评价，不是片刻原文。');
  await owner.context.request.post(f.base+'/dev/session',{data:{persona:'other'}});const switched=owner.page.waitForResponse(response=>response.url().endsWith(`/service-bookings/${booking.id}/review`)&&response.request().method()==='POST');await owner.page.locator('dialog button[type="submit"]').click();assert.equal((await switched).status(),401);await owner.page.locator('dialog .form-error').filter({hasText:/账号|身份/}).waitFor();await owner.context.request.post(f.base+'/dev/session',{data:{persona:'traveler'}});
  const reviewed=owner.page.waitForResponse(response=>response.url().endsWith(`/service-bookings/${booking.id}/review`)&&response.request().method()==='POST');await owner.page.locator('dialog button[type="submit"]').click();assert.equal((await reviewed).status(),200);await owner.page.locator('dialog').waitFor({state:'hidden'});
  assert.equal((await json(owner,'/moments/'+moment.id)).item.original_text,'PRIVATE_SERVICE_MOMENT_CANARY');await shot('service-existing-review-390');
 });
 await f.finish();
}catch(error){f.report.error=error.stack;try{await shot('failure-owner');f.report.last_ui_errors=await owner.page.locator('.jx-form-error,#toast').allTextContents();}catch{}throw error;}finally{await f.close();}
