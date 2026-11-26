import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {SQLiteD1} from '../server/sqlite.js';
import {serviceFixture} from './service-fixture.mjs';
import {runMaintenance} from '../server/jobs.js';
import {uid} from '../server/core.js';

const route = (kind,id) => `/journey-services/references/${kind}/${id}`;
async function journey(f,persona='customer') {return (await f.call('/journeys','POST',{title:'PRIVATE_JOURNEY_CANARY'},persona)).item;}
async function join(f,j) {
 const invite=(await f.call(`/journeys/${j.id}/invitations`,'POST',{target_customer_id:f.other.customer.id,role:'editor'},'customer')).item;
 return (await f.call(`/journey-invitations/${invite.id}/accept`,'POST',{version:invite.version},'outsider')).member;
}
async function link(f,path,kind,id,persona='customer') {return (await f.call(path,'POST',{kind,business_id:id},persona)).item;}

test('independent service review: all old migrations and legacy links survive the additive service migration',()=>{
 const baseline=JSON.parse(readFileSync(new URL('../docs/next-stage/evidence/batch7-migration-before.json',import.meta.url),'utf8').replace(/^\uFEFF/,''));assert.equal(baseline.length,13);
 for(const row of baseline){const name=row.Path.split(/[\\/]/).at(-1);assert.equal(createHash('sha256').update(readFileSync(new URL('../drizzle/'+name,import.meta.url))).digest('hex').toUpperCase(),row.Hash,name);}
 const db=new SQLiteD1();try{
  db.raw.exec('CREATE TABLE _youxin_migrations(name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)');
  for(const name of readdirSync(new URL('../drizzle/',import.meta.url)).filter(name=>/^\d{4}_.*\.sql$/.test(name)&&Number(name.slice(0,4))<=12).sort()){db.raw.exec(readFileSync(new URL('../drizzle/'+name,import.meta.url),'utf8'));db.raw.prepare('INSERT INTO _youxin_migrations VALUES(?,?)').run(name,'2026-11-01T00:00:00Z');}
  const at='2026-11-01T00:00:00Z';db.raw.prepare('INSERT INTO customers(id,created_at,updated_at,external_id,name) VALUES(?,?,?,?,?)').run('legacy-author',at,at,'legacy-owner','旧用户');
  db.raw.prepare('INSERT INTO journeys(id,created_at,updated_at,customer_id,title) VALUES(?,?,?,?,?)').run('legacy-trip',at,at,'legacy-author','原有旅程');
  db.raw.prepare('INSERT INTO journey_links(id,created_at,updated_at,journey_id,customer_id,kind,business_id,state) VALUES(?,?,?,?,?,?,?,?)').run('legacy-source',at,at,'legacy-trip','legacy-author','itinerary','historical-business','planned');
  const before=db.raw.prepare('SELECT * FROM journey_links').get();db.migrate(new URL('../drizzle/',import.meta.url));assert.ok(db.raw.prepare("SELECT name FROM _youxin_migrations WHERE name LIKE '0013_%'").get());
  const after=db.raw.prepare('SELECT * FROM journey_links WHERE id=?').get(before.id);for(const [key,value]of Object.entries(before))assert.equal(after[key],value,key);
  db.migrate(new URL('../drizzle/',import.meta.url));assert.equal(db.raw.prepare('SELECT count(*) n FROM journey_links').get().n,1);assert.deepEqual(db.raw.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{db.close();}
});

test('independent service review: collaborators may privately link the same verified SKU without purchases or cross-author disclosure',async()=>{
 const f=await serviceFixture({providers:1});try{
  const j=await journey(f);await join(f,j);const sku=f.suppliers[0].sku_id,path=`/journeys/${j.id}/services`;
  const before=Object.fromEntries(['orders','bookings','service_bookings','tour_orders'].map(table=>[table,f.db.raw.prepare('SELECT count(*) n FROM '+table).get().n]));
  const own=await link(f,path,'sku',sku),other=await link(f,path,'sku',sku,'outsider');assert.notEqual(own.id,other.id);
  const mine=await f.call(path,'GET',{},'customer'),theirs=await f.call(path,'GET',{},'outsider');assert.deepEqual(mine.items.map(row=>row.id),[own.id]);assert.deepEqual(theirs.items.map(row=>row.id),[other.id]);
  await f.call('/journey-service-links/'+own.id,'GET',{},'outsider',404);await f.call('/journey-service-links/'+own.id,'GET',{},'test-admin',404);
  await f.call(path,'POST',{kind:'sku',business_id:'made-up-service'},'customer',404);
  for(const [table,count]of Object.entries(before))assert.equal(f.db.raw.prepare('SELECT count(*) n FROM '+table).get().n,count,table);
  const repeated=await link(f,path,'sku',sku);assert.equal(repeated.id,own.id);
 }finally{f.close();}
});

test('independent service review: author service references remain personal after leaving the container and cannot be forged from another customer booking',async()=>{
 const f=await serviceFixture({providers:1});try{
  const j=await journey(f),member=await join(f,j),m=(await f.call(`/journeys/${j.id}/moments`,'POST',{text:'PRIVATE_OTHER_AUTHOR_CANARY',visibility:'members'},'outsider')).item;
  const own=await link(f,`/moments/${m.id}/services`,'sku',f.suppliers[0].sku_id,'outsider');await f.call(`/journeys/${j.id}/leave`,'POST',{version:member.version},'outsider');
  assert.equal((await f.call(`/moments/${m.id}/services`,'GET',{},'outsider')).items[0].id,own.id);await f.call(`/moments/${m.id}/services`,'GET',{},'customer',404);
  await f.register(f.suppliers[0]);const d=await f.demand();await f.accept(d);const booking=await f.verify(d);
  await f.call(route('service_booking',booking.id),'GET',{},'outsider',404);await f.call(`/moments/${m.id}/services`,'POST',{kind:'service_booking',business_id:booking.id},'outsider',404);
  const still=(await f.call('/moments/'+m.id,'GET',{},'outsider')).item;assert.equal(still.original_text,'PRIVATE_OTHER_AUTHOR_CANARY');
 }finally{f.close();}
});

test('independent service review: actual completion enables existing reviews and minimal outbox feedback retries without private archive leakage',async()=>{
 const f=await serviceFixture({providers:1});try{
  const j=await journey(f),m=(await f.call(`/journeys/${j.id}/moments`,'POST',{text:'PRIVATE_MOMENT_CANARY',emotion:'PRIVATE_EMOTION_CANARY',companions:['PRIVATE_PERSON_CANARY'],place:{name:'PRIVATE_PLACE_CANARY'}},'customer')).item;
  await f.register(f.suppliers[0]);const d=await f.demand();await f.accept(d);const booking=await f.verify(d),p=`/moments/${m.id}/services`;await link(f,p,'service_booking',booking.id);
  const ratings={agreement:5,quality:4,communication:5,timing:4,overall:5};await f.call(`/service-bookings/${booking.id}/review`,'POST',{ratings,comment:'已明确提交的测试消费评价'},'customer',409);
  // Move only the isolated fixture clock boundary; the actual fulfillment state machine still runs.
  f.db.raw.prepare('UPDATE service_bookings SET starts_at=? WHERE id=?').run(new Date(Date.now()-3600000).toISOString(),booking.id);
  await f.call(`/supplier/service-bookings/${booking.id}/fulfill`,'POST',{action:'start',code:booking.verification_code},f.suppliers[0].persona);
  await f.call(`/supplier/service-bookings/${booking.id}/fulfill`,'POST',{action:'complete',evidence:'TEST隔离履约凭证'},f.suppliers[0].persona);
  const key=uid(),review=await f.call(`/service-bookings/${booking.id}/review`,'POST',{ratings,comment:'已明确提交的测试消费评价'},'customer',200,key),again=await f.call(`/service-bookings/${booking.id}/review`,'POST',{ratings,comment:'已明确提交的测试消费评价'},'customer',200,key);assert.equal(review.item.id,again.item.id);
  const feedback=f.db.raw.prepare("SELECT * FROM integration_events WHERE type='service.review_created' AND entity_id=?").get(review.item.id);assert.ok(feedback);assert.deepEqual(Object.keys(JSON.parse(feedback.payload)).sort(),['ratings','review_id','service_booking_id','supplier_id'].sort());
  await runMaintenance(f.env);const inbox=f.db.raw.prepare('SELECT * FROM integration_inbox WHERE event_key=?').get(feedback.event_key);assert.ok(inbox);
  const before=f.db.raw.prepare('SELECT count(*) n FROM integration_inbox WHERE event_key=?').get(feedback.event_key).n;
  f.db.raw.prepare("UPDATE integration_events SET status='failed',next_attempt_at=? WHERE id=?").run('2000-01-01T00:00:00Z',feedback.id);await runMaintenance(f.env);assert.equal(f.db.raw.prepare('SELECT count(*) n FROM integration_inbox WHERE event_key=?').get(feedback.event_key).n,before);
  const sent=JSON.stringify(f.db.raw.prepare('SELECT payload FROM integration_events UNION ALL SELECT payload FROM integration_inbox').all());for(const secret of ['PRIVATE_',m.id,j.id,'13800138000','110101199001011234'])assert.ok(!sent.includes(secret),secret);
  assert.equal((await f.call('/moments/'+m.id,'GET',{},'customer')).item.original_text,'PRIVATE_MOMENT_CANARY');
 }finally{f.close();}
});

test('independent service review: a failing feedback gateway retries the same event identity and never sends private memory',async t=>{
 const f=await serviceFixture({providers:1});try{
  const j=await journey(f);await f.call(`/journeys/${j.id}/moments`,'POST',{text:'PRIVATE_GATEWAY_MEMORY_CANARY',companions:['PRIVATE_GATEWAY_PERSON_CANARY']},'customer');await f.register(f.suppliers[0]);const d=await f.demand();await f.accept(d);const book=await f.verify(d);
  f.db.raw.prepare("UPDATE service_bookings SET status='completed',completed_at=? WHERE id=?").run(new Date().toISOString(),book.id);
  const review=(await f.call(`/service-bookings/${book.id}/review`,'POST',{ratings:{agreement:5,quality:5,communication:5,timing:5,overall:5},comment:'PRIVATE_REVIEW_TEXT_NOT_FOR_GATEWAY'},'customer')).item;
  const event=f.db.raw.prepare("SELECT * FROM integration_events WHERE entity_id=? AND type='service.review_created'").get(review.id),sent=[];
  f.env.DIMAI_URL='https://dimai-fixture.invalid/feedback';f.env.DIMAI_TOKEN='TEST-ONLY-NOT-A-REAL-TOKEN';
  t.mock.method(globalThis,'fetch',async(url,options)=>{assert.equal(String(url),f.env.DIMAI_URL);const body=JSON.parse(options.body);if(body.event_key===event.event_key){sent.push({key:options.headers['Idempotency-Key'],body});return new Response('',{status:sent.length===1?503:200});}return new Response('',{status:200});});
  await runMaintenance(f.env);let row=f.db.raw.prepare('SELECT * FROM integration_events WHERE id=?').get(event.id);assert.equal(row.status,'failed');assert.equal(row.attempts,1);assert.match(row.last_error,/503/);assert.ok(Date.parse(row.next_attempt_at)>Date.now());
  f.db.raw.prepare('UPDATE integration_events SET next_attempt_at=? WHERE id=?').run('2000-01-01T00:00:00Z',event.id);await runMaintenance(f.env);row=f.db.raw.prepare('SELECT * FROM integration_events WHERE id=?').get(event.id);assert.equal(row.status,'applied');assert.equal(row.attempts,2);assert.equal(sent.length,2);assert.equal(sent[0].key,event.event_key);assert.deepEqual(sent[1],sent[0]);assert.ok(!JSON.stringify(sent).includes('PRIVATE_'));
 }finally{f.close();}
});
