import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {serviceFixture} from './service-fixture.mjs';
import {fixture as tourFixture} from './v12-fixture.mjs';
import {Context,uid} from '../server/core.js';
import {runMaintenance} from '../server/jobs.js';
const reference=(kind,id)=>'/journey-services/references/'+kind+'/'+id;
async function diy(f){
 const c=new Context(new Request('http://fixture.local'),f.env);c.user=f.admin.customer;
 const request=c.insert('trip_requests',{customer_id:f.customer.customer.id,owner_id:f.admin.staff.id,destination:'大理',status:'submitted',details:'{}'}),booking=c.insert('bookings',{customer_id:f.customer.customer.id,request_id:request.id,sku_id:f.suppliers[0].sku_id,date:f.day,people:1,status:'confirmed',expires_at:f.until}),quote=c.insert('quotes',{customer_id:f.customer.customer.id,request_id:request.id,revision:1,status:'accepted',total_cents:50000,expires_at:f.until,terms:'TEST',payment_mode:'bank_transfer'}),order=c.insert('orders',{customer_id:f.customer.customer.id,request_id:request.id,quote_id:quote.id,owner_id:f.admin.staff.id,status:'confirmed',total_cents:50000,payment_mode:'bank_transfer',terms:'TEST'}),item=c.insert('order_items',{order_id:order.id,booking_id:booking.id,sku_id:f.suppliers[0].sku_id,supplier_id:f.suppliers[0].id,title:'TEST原订单快照',date:f.day,status:'confirmed',amount_cents:50000,details:'{}'});await c.commit();return {booking,order,item};
}

test('cancelled DIY item never inherits an active parent booking state, and real item reviews retain original dimensions',async()=>{
 const f=await serviceFixture({providers:1});try{const {item,order,booking}=await diy(f);
  await f.call('/admin/order-items/'+item.id+'/status','POST',{status:'cancelled',reason:'TEST客户与供应商核实取消'});
  for(const [kind,id]of [['order_item',item.id],['booking',booking.id]]){const r=(await f.call(reference(kind,id),'GET',{},'customer')).item;assert.equal(r.state,'planned');assert.equal(r.business_status,'cancelled');assert.equal(r.review.eligible,false);}
  f.db.raw.prepare("UPDATE orders SET status='completed' WHERE id=?").run(order.id);assert.equal((await f.call(reference('order_item',item.id),'GET',{},'customer')).item.state,'planned');const second=await diy(f);await f.call('/admin/orders/'+second.order.id+'/status','POST',{status:'fulfilling',reason:'TEST开始履约'});for(const status of ['preparing','in_progress','completed'])await f.call('/admin/order-items/'+second.item.id+'/status','POST',{status,reason:'TEST原履约流程'});
  assert.equal((await f.call(reference('order_item',second.item.id),'GET',{},'customer')).item.review.eligible,false);
  await f.call('/admin/orders/'+second.order.id+'/status','POST',{status:'completed',reason:'TEST所有约定服务完成'});
  const ready=(await f.call(reference('order_item',second.item.id),'GET',{},'customer')).item;assert.equal(ready.state,'fulfilled');assert.equal(ready.review.action.item_id,second.item.id);
  const ratings={agreement:5,quality:4,communication:5,timing:4,transparency:5,overall:4},review=(await f.call('/orders/'+second.order.id+'/reviews','POST',{item_id:second.item.id,ratings,comment:'PRIVATE_INDEPENDENT_REVIEW'},'customer')).item;
  assert.equal((await f.call(reference('order_item',second.item.id),'GET',{},'customer')).item.review.existing_id,review.id);const out=f.db.raw.prepare('SELECT payload FROM integration_events WHERE entity_id=?').get(review.id);assert.deepEqual(JSON.parse(out.payload).ratings,ratings);assert.ok(!out.payload.includes('PRIVATE_'));await f.call('/admin/orders/'+second.order.id+'/status','POST',{status:'after_sales',reason:'TEST进入原售后流程'});const aftercare=(await f.call(reference('order_item',second.item.id),'GET',{},'customer')).item;assert.equal(aftercare.state,'planned');assert.equal(aftercare.business_status,'after_sales');await f.call(reference('order',order.id),'GET',{},'test-admin',404);
 }finally{f.close();}
});

test('verification withdrawn between service resolution and commit prevents creating a verified plan',async()=>{
 const f=await serviceFixture({providers:1});try{const j=(await f.call('/journeys','POST',{},'customer')).item,commit=f.db.batch.bind(f.db);let changed=false;
  f.db.batch=async statements=>{if(!changed&&statements.some(s=>s.sql.startsWith('INSERT INTO journey_links'))){changed=true;f.db.raw.prepare("UPDATE service_skus SET status='hidden',version=version+1 WHERE id=?").run(f.suppliers[0].sku_id);}return commit(statements);};
  await f.call('/journeys/'+j.id+'/services','POST',{kind:'sku',business_id:f.suppliers[0].sku_id},'customer',409);assert.equal(f.db.raw.prepare('SELECT count(*) n FROM journey_links').get().n,0);
 }finally{f.close();}
});

test('legacy DIY supply without an explicit service type never offers an enabled structured service inquiry',async()=>{
 const f=await serviceFixture({providers:1});try{f.db.raw.prepare('UPDATE service_skus SET details=? WHERE id=?').run(JSON.stringify({cancellation_policy:'TEST'}),f.suppliers[0].sku_id);const item=(await f.call(reference('sku',f.suppliers[0].sku_id),'GET',{},'customer')).item;assert.equal(item.line,'diy');const inquiry=item.actions.find(a=>a.type==='inquiry');assert.equal(inquiry.enabled,false);assert.ok(inquiry.reason);assert.ok(item.actions.some(a=>a.type==='view'&&a.enabled));assert.ok(item.actions.some(a=>a.type==='purchase'&&a.enabled));}finally{f.close();}
});

test('elapsed confirmed booking retention is projected as expired with an explanation before the maintenance job runs',async()=>{
 const f=await serviceFixture({providers:1});try{const c=new Context(new Request('http://fixture.local'),f.env),booking=c.insert('bookings',{customer_id:f.customer.customer.id,sku_id:f.suppliers[0].sku_id,date:f.day,people:1,status:'confirmed',expires_at:'2000-01-01T00:00:00Z'});await c.commit();const item=(await f.call(reference('booking',booking.id),'GET',{},'customer')).item;assert.equal(item.state,'planned');assert.equal(item.business_status,'expired');assert.match(item.availability.reason,/保留期/);assert.equal(f.db.raw.prepare('SELECT status FROM bookings WHERE id=?').get(booking.id).status,'confirmed');}finally{f.close();}
});

test('same operation concurrency is idempotent; member revoke prevents old receipts but owned moment anchors remain manageable',async()=>{
 const f=await serviceFixture({providers:1});try{const j=(await f.call('/journeys','POST',{},'customer')).item,invite=(await f.call('/journeys/'+j.id+'/invitations','POST',{target_customer_id:f.other.customer.id,role:'editor'},'customer')).item,member=(await f.call('/journey-invitations/'+invite.id+'/accept','POST',{version:invite.version},'outsider')).member;
  const path='/journeys/'+j.id+'/services',body={kind:'sku',business_id:f.suppliers[0].sku_id},key=uid(),results=await Promise.all([f.raw(path,'POST',body,'outsider',key),f.raw(path,'POST',body,'outsider',key)]);assert.deepEqual(results.map(r=>r.status),[200,200]);assert.equal(results[0].data.item.id,results[1].data.item.id);
  const m=(await f.call('/journeys/'+j.id+'/moments','POST',{text:'PRIVATE_OWNER_RECORD'},'outsider')).item;await f.call('/journeys/'+j.id+'/leave','POST',{version:member.version},'outsider');await f.call(path,'POST',body,'outsider',404,key);
  const link=(await f.call('/moments/'+m.id+'/services','POST',body,'outsider')).item;await f.call('/journeys/'+j.id,'DELETE',{version:j.version},'customer');assert.equal((await f.call('/moments/'+m.id+'/services','GET',{},'outsider')).items[0].id,link.id);await f.call('/journey-service-links/'+link.id,'DELETE',{version:link.version},'outsider');assert.equal((await f.call('/moments/'+m.id,'GET',{},'outsider')).item.original_text,'PRIVATE_OWNER_RECORD');
 }finally{f.close();}
});

test('real tour orders and ended-trip reviews feed existing events and positive supplier metrics without private prose',async()=>{
 const f=await serviceFixture({providers:0});try{const t=await tourFixture(f.call),orders=[];
  for(let i=0;i<5;i++){const persona='tour-customer-'+i,b=(await f.call('/tour-bookings','POST',{departure_id:t.departure.id,people:1},persona)).item;await f.call('/admin/tour-bookings/'+b.id+'/confirm','POST',{status:'agency_confirmed',confirmed_total_cents:128000,expires_at:t.future(2),evidence:'TEST',reason:'TEST'});const o=(await f.call('/admin/tour-bookings/'+b.id+'/order','POST',{contract_text:'PRIVATE_CONTRACT',contract_evidence:'TEST',reason:'TEST'})).item;orders.push({...o,persona});assert.equal((await f.call(reference('tour_order',o.id),'GET',{},persona)).item.state,'planned');}
  // Isolated historical fixtures establish a completed period; the real review
  // authorization, old review endpoint, event emitter and inbox all execute.
  f.db.raw.prepare("UPDATE tour_departures SET end_date='2020-01-01' WHERE id=?").run(t.departure.id);
  for(let i=0;i<orders.length;i++){const o=orders[i];f.db.raw.prepare("UPDATE tour_orders SET status='completed' WHERE id=?").run(o.id);const before=(await f.call(reference('tour_order',o.id),'GET',{},o.persona)).item;assert.equal(before.review.eligible,true);const review=(await f.call('/tour-orders/'+o.id+'/reviews','POST',{rating:i+1,comment:'PRIVATE_TOUR_REVIEW'},o.persona)).item;const event=f.db.raw.prepare("SELECT * FROM integration_events WHERE type='tour_review.created' AND entity_id=?").get(review.id),payload=JSON.parse(event.payload);assert.deepEqual(payload,{tour_order_id:o.id,review_id:review.id,supplier_id:t.supplier.id,ratings:{overall:i+1}});assert.equal((await f.call(reference('tour_order',o.id),'GET',{},o.persona)).item.review.existing_id,review.id);}
  const metrics=await f.call(reference('tour_order',orders[0].id)+'/metrics','GET',{},orders[0].persona);assert.equal(metrics.metrics.reviews.sample_count,5);assert.equal(metrics.metrics.reviews.value,3);assert.equal(metrics.metrics.completion.sample_count,5);assert.equal(metrics.metrics.completion.value,1);await runMaintenance(f.env);const inbox=f.db.raw.prepare("SELECT payload FROM integration_inbox WHERE type='tour_review.created'").all();assert.equal(inbox.length,5);assert.ok(!JSON.stringify(inbox).includes('PRIVATE_'));
 }finally{f.close();}
});

test('generated 0013 favorite and extended relation schema match actual columns, indexes and foreign key targets',async()=>{
 const f=await serviceFixture({providers:0});try{const snapshot=JSON.parse(readFileSync(new URL('../drizzle/meta/0013_snapshot.json',import.meta.url),'utf8'));
  for(const table of ['journey_links','journey_service_favorites']){const model=snapshot.tables[table],actual=f.db.raw.prepare(`PRAGMA table_info(${table})`).all();assert.deepEqual(actual.map(x=>x.name).sort(),Object.keys(model.columns).sort());for(const [name,index]of Object.entries(model.indexes)){const info=f.db.raw.prepare(`PRAGMA index_info('${name}')`).all();assert.deepEqual(info.map(x=>x.name),index.columns);assert.equal(f.db.raw.prepare(`PRAGMA index_list('${table}')`).all().find(x=>x.name===name).unique,index.isUnique?1:0);}for(const foreign of Object.values(model.foreignKeys)){const keys=f.db.raw.prepare(`PRAGMA foreign_key_list('${table}')`).all();assert.ok(keys.some(x=>x.table===foreign.tableTo&&x.from===foreign.columnsFrom[0]&&x.to===foreign.columnsTo[0]));}}
  assert.deepEqual(f.db.raw.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{f.close();}
});
