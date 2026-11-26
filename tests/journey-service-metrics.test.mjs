import test from 'node:test';
import assert from 'node:assert/strict';
import {serviceFixture} from './service-fixture.mjs';
import {Context} from '../server/core.js';
const {serviceMetrics}=await import('../server/journey-service-metrics.js').catch(error=>{if(error.code==='ERR_MODULE_NOT_FOUND')return {};throw error;});
const context=f=>new Context(new Request('http://metrics.test'),f.env);
async function records(f,count=5){await f.register(f.suppliers[0]);const items=[];for(let i=0;i<count;i++){const d=await f.demand({time_start:String(8+i*2).padStart(2,'0')+':00',time_end:String(9+i*2).padStart(2,'0')+':00',people:1});await f.accept(d);items.push(await f.verify(d));}return items;}

test('service metrics: no observations means unknown, never zero complaints or perfect punctuality',async()=>{
 const f=await serviceFixture({providers:1});try{assert.equal(typeof serviceMetrics,'function');const result=await serviceMetrics(context(f),f.suppliers[0].id);assert.equal(result.minimum_samples,5);assert.equal(result.period.days,90);for(const value of Object.values(result.metrics)){assert.equal(value.value,null);assert.equal(value.sample_count,0);assert.ok(value.reason);assert.ok(value.source);}assert.ok(Date.parse(result.period.to)>Date.parse(result.period.from));}finally{f.close();}
});

test('service metrics: explicitly attributed and resolved DIY complaints participate; unassigned or disputed cases do not',async()=>{
 const f=await serviceFixture({providers:1});try{const c=context(f);c.user=f.admin.customer;for(let i=0;i<7;i++)c.insert('service_tickets',{customer_id:f.customer.customer.id,supplier_id:i===5?null:f.suppliers[0].id,owner_id:f.admin.staff.id,category:'complaint',description:'PRIVATE_DIY_TICKET_CANARY',status:'closed',due_at:new Date().toISOString(),responsibility:i===6?'disputed':i<2?'supplier_confirmed':'no_fault',result:'PRIVATE_DIY_FINDING_CANARY'});await c.commit();const result=await serviceMetrics(context(f),f.suppliers[0].id);assert.equal(result.metrics.complaints.sample_count,5);assert.equal(result.metrics.complaints.value,.4);assert.match(result.metrics.complaints.source,/service_tickets/);assert.ok(!JSON.stringify(result).includes('PRIVATE_'));}finally{f.close();}
});

test('service metrics: only actual terminal records count, low samples remain unknown, and all source text stays private',async()=>{
 const f=await serviceFixture({providers:1});try{
  const bookings=await records(f),at=new Date(Date.now()-1000).toISOString();for(let i=0;i<bookings.length;i++){const book=bookings[i];f.db.raw.prepare('UPDATE service_bookings SET status=?,completed_at=?,cancelled_at=?,updated_at=? WHERE id=?').run(i<3?'completed':'cancelled',i<3?at:null,i>=3?at:null,at,book.id);if(i<3)await f.call(`/service-bookings/${book.id}/review`,'POST',{ratings:{agreement:5,quality:4,communication:5,timing:4,overall:4},comment:'PRIVATE_REVIEW_COMMENT_CANARY'},'customer');}
  let result=await serviceMetrics(context(f),f.suppliers[0].id,30);assert.equal(result.metrics.completion.sample_count,5);assert.equal(result.metrics.completion.value,.6);assert.equal(result.metrics.cancellation.value,.4);assert.equal(result.metrics.reviews.sample_count,3);assert.equal(result.metrics.reviews.value,null);assert.equal(result.metrics.punctuality.value,null);assert.equal(result.metrics.complaints.value,null);assert.ok(!JSON.stringify(result).includes('PRIVATE_'));
  f.db.raw.prepare('UPDATE service_bookings SET cancelled_at=? WHERE id=?').run(new Date(Date.now()-100*86400000).toISOString(),bookings[4].id);result=await serviceMetrics(context(f),f.suppliers[0].id,30);assert.equal(result.metrics.completion.sample_count,4);assert.equal(result.metrics.completion.value,null);
  const foreign=await serviceMetrics(context(f),'not-this-supplier',30);assert.equal(foreign.metrics.completion.sample_count,0);
 }finally{f.close();}
});

test('service metrics: repeated event delivery never increases business review samples or exposes customer identity',async()=>{
 const f=await serviceFixture({providers:1});try{
  const bookings=await records(f),at=new Date(Date.now()-1000).toISOString();for(let i=0;i<bookings.length;i++){f.db.raw.prepare("UPDATE service_bookings SET status='completed',completed_at=?,updated_at=? WHERE id=?").run(at,at,bookings[i].id);await f.call(`/service-bookings/${bookings[i].id}/review`,'POST',{ratings:{agreement:5,quality:5,communication:5,timing:5,overall:i+1},comment:'PRIVATE_REVIEW_COMMENT_CANARY'},'customer');}
  const before=await serviceMetrics(context(f),f.suppliers[0].id,365);assert.equal(before.metrics.reviews.sample_count,5);assert.equal(before.metrics.reviews.value,3);assert.equal(before.metrics.reviews.unit,'rating');
  f.db.raw.prepare("UPDATE integration_events SET attempts=attempts+5,status='failed'").run();const after=await serviceMetrics(context(f),f.suppliers[0].id,365);assert.deepEqual(after.metrics,before.metrics);const serialized=JSON.stringify(after);for(const secret of ['PRIVATE_',f.customer.customer.id,...bookings.map(row=>row.id)])assert.ok(!serialized.includes(secret));
 }finally{f.close();}
});

test('service metrics: timely responses require valid deadlines and genuine dispatched tasks, unresolved complaints do not become findings',async()=>{
 const f=await serviceFixture({providers:1});try{
  const books=await records(f),base=Date.now()-86400000,at=n=>new Date(base+n*60000).toISOString();
  const tasks=f.db.raw.prepare('SELECT t.id FROM supplier_tasks t JOIN dispatch_candidates x ON x.task_id=t.id WHERE x.supplier_id=?').all(f.suppliers[0].id);assert.equal(tasks.length,5);
  for(let i=0;i<tasks.length;i++){f.db.raw.prepare('UPDATE supplier_tasks SET dispatched_at=?,response_due_at=?,first_response_at=? WHERE id=?').run(at(0),at(10),at(i<4?5:15),tasks[i].id);f.db.raw.prepare('UPDATE dispatch_candidates SET notification_success_at=? WHERE task_id=?').run(at(0),tasks[i].id);}
  const result=await serviceMetrics(context(f),f.suppliers[0].id);assert.equal(result.metrics.response.sample_count,5);assert.equal(result.metrics.response.value,.8);
  const item=(await f.call(`/service-bookings/${books[0].id}/cases`,'POST',{kind:'disputed',description:'尚未核实的私人投诉'},'customer')).item;assert.ok(item.id);const after=await serviceMetrics(context(f),f.suppliers[0].id);assert.equal(after.metrics.complaints.sample_count,0);assert.equal(after.metrics.complaints.value,null);
  for(let i=0;i<books.length;i++){const current=i===0?item:(await f.call(`/service-bookings/${books[i].id}/cases`,'POST',{kind:'disputed',description:'PRIVATE_COMPLAINT_CANARY'},'customer')).item;await f.call('/admin/service-cases/'+current.id+'/review','POST',{responsibility:i<2?'supplier':'customer',facts_verified:true,conclusion:'PRIVATE_CASE_FINDING_CANARY'});}
  const findings=await serviceMetrics(context(f),f.suppliers[0].id);assert.equal(findings.metrics.complaints.sample_count,5);assert.equal(findings.metrics.complaints.value,.4);assert.ok(!JSON.stringify(findings).includes('PRIVATE_'));
  f.db.raw.prepare('UPDATE dispatch_candidates SET notification_success_at=NULL WHERE task_id=?').run(tasks[0].id);const undelivered=await serviceMetrics(context(f),f.suppliers[0].id);assert.equal(undelivered.metrics.response.sample_count,4);assert.equal(undelivered.metrics.response.value,null);
  await assert.rejects(serviceMetrics(context(f),f.suppliers[0].id,31),error=>error.status===422);
 }finally{f.close();}
});
