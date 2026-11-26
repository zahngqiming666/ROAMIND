import test from 'node:test';
import assert from 'node:assert/strict';
import {serviceFixture} from '../../tests/service-fixture.mjs';
import {fixture as tourFixture} from '../../tests/v12-fixture.mjs';

test('项目资料审核、旧版发布快照、跨企业授权、撤权重放',async()=>{
 const f=await serviceFixture({mode:'company'});
 try{
  const [a,b]=f.suppliers, base='/desk/'+a.id;
  const tenants=await f.call('/desk/tenants','GET',{},a.persona);
  assert.deepEqual(tenants.items.map(x=>x.id),[a.id]);
  await f.call('/desk/'+b.id+'/work','GET',{},a.persona,403);
  const body={version:0,name:'测试山居',destination:'云南',overview:'演示介绍',hours:'09:00–18:00',address:'演示营业地址',experiences:'当地体验'};
  await f.call(base+'/profile','PUT',body,a.persona,200,'save-first');
  let {item}=await f.call(base+'/profile','GET',{},a.persona);
  await f.call(base+'/review','POST',{version:item.version,action:'submit'},a.persona);
  await f.call(base+'/review','POST',{version:2,action:'publish',note:'已核对'},a.persona,403);
  assert.equal((await f.call('/travel/projects')).items.length,0);
  await f.call(base+'/review','POST',{version:2,action:'publish',note:'仅本地测试'});
  assert.equal((await f.call('/travel/projects')).items[0].name,body.name);
  await f.call(base+'/profile','PUT',{...body,name:'下一稿',version:3},a.persona);
  assert.equal((await f.call('/travel/projects')).items[0].name,body.name);
  await f.call(base+'/profile','PUT',{...body,version:2},a.persona,409);
  const feed=await f.call(base+'/work?q=TEST&kind=resource','GET',{},a.persona);
  assert.equal(feed.total,1);assert.equal(feed.items[0].id,a.sku_id);
  assert.deepEqual(Object.keys(feed.items[0]).sort(),['kind','id','title','status','day','amount','note','updated_at'].sort());
  f.db.raw.prepare('UPDATE supplier_members SET active=0 WHERE id=?').run(a.membership_id);
  await f.call(base+'/profile','PUT',body,a.persona,403,'save-first');
  await f.call(base+'/review','POST',{version:4,action:'withdraw',note:'运营复核'});
  assert.equal((await f.call('/travel/projects')).items.length,0);
 }finally{f.close()}
});

test('跟团真实配额、并行争用、订单转换不重复占位、取消释放、旧人工班期兼容',async()=>{
 const f=await serviceFixture({providers:1});
 try{
  const t=await tourFixture(f.call), d=t.departure.id;
  const path='/desk/'+t.supplier.id+'/departures/'+d, tours='/tours/'+t.product.id;
  const seats=async()=>(await f.call(tours)).item.departures[0].available_seats;
  assert.equal(await seats(),null);
  await f.call('/desk/'+f.suppliers[0].id+'/departures/'+d,'GET',{},'test-admin',404);
  await f.call(path,'PUT',{version:0,capacity:2,evidence:'测试配额'});
  assert.equal(await seats(),2);
  const imported=await f.call('/desk/'+t.supplier.id+'/allocations');
  const first={...imported.rows[0],capacity:3,evidence:'批量更改'};
  await f.call('/desk/'+t.supplier.id+'/allocations','POST',{rows:[first,{...first,departure_id:'unknown_departure'}]},'test-admin',404);
  assert.equal(await seats(),2);
  await f.call('/desk/'+t.supplier.id+'/allocations','POST',{rows:[first,first]},'test-admin',422);
  assert.equal(await seats(),2);
  const enroll=async user=>(await f.call('/tour-bookings','POST',{departure_id:d,people:2},user)).item;
  const [a,b]=await Promise.all([enroll('customer'),enroll('outsider')]);
  const confirm=(booking)=>f.raw('/admin/tour-bookings/'+booking.id+'/confirm','POST',{status:'agency_confirmed',confirmed_total_cents:1200,expires_at:t.future(5),reason:'隔离验收',evidence:'测试旅行社确认'});
  const results=await Promise.all([confirm(a),confirm(b)]);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  assert.equal(await seats(),0);
  await f.call(path,'PUT',{version:1,capacity:1,evidence:'缩容测试'},'test-admin',409);
  const ok=[a,b][results.findIndex(r=>r.status===200)];
  const order=(await f.call('/admin/tour-bookings/'+ok.id+'/order','POST',{contract_text:'TEST合同',contract_evidence:'TEST',reason:'验收'})).item;
  assert.equal(await seats(),0);
  await f.call('/tour-orders/'+order.id+'/cancel','POST',{reason:'测试取消'},ok===a?'customer':'outsider');
  await f.call('/admin/tour-orders/'+order.id+'/status','POST',{status:'cancelled',reason:'已核对',evidence:'TEST取消'});
  assert.equal(await seats(),2);
  const remaining=ok===a?b:a;
  assert.equal((await confirm(remaining)).status,200);
  f.db.raw.prepare("UPDATE tour_bookings SET confirmation_expires_at='2001-01-01T00:00:00Z' WHERE id=?").run(remaining.id);
  assert.equal(await seats(),2);
 }finally{f.close()}
});

