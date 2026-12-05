import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {SQLiteD1} from '../server/sqlite.js';
import {handleApi} from '../server/api.js';
import {fixture} from './v12-fixture.mjs';
const module={exports:{}};
vm.runInNewContext(readFileSync(new URL('../miniprogram/utils/travel-discovery.js',import.meta.url),'utf8'),{module});
const travel=module.exports;

test('project shortcuts preserve a real location choice and competing offers',()=>{
 const offers=[{id:'a',city:'shaxi'},{id:'b',city:'snow'}];
 assert.equal(travel.projectEntry(offers,['shaxi'],true).offer.id,'a');
 assert.equal(travel.projectEntry(offers).city,'');
 assert.equal(travel.projectEntry(offers.slice(0,1)).offer.id,'a');
 assert.equal(travel.projectEntry(offers.slice(0,1),['elsewhere'],true).city,'');
 assert.equal(travel.projectEntry([...offers,{id:'c',city:'shaxi'}],['shaxi'],true).offer,null);
});

test('WeChat market pages restore a custom draft, confirm the onward route and carry filters into booking',async()=>{
 const storage=new Map(),wx={getStorageSync:k=>storage.get(k),setStorageSync:(k,v)=>storage.set(k,v),removeStorageSync:k=>storage.delete(k),showToast(){},getAccountInfoSync:()=>({miniProgram:{envVersion:'develop'}})};
 const modules={'./travel-discovery':travel,'./edition-library':{scope:()=>'test-user'},'./api':{key:()=>'request-test'},'./edition-preview':true,'./rail-control':{}};
 function load(n){if(modules[n])return modules[n];const m={exports:{}};
  vm.runInNewContext(readFileSync(new URL('../miniprogram/utils/'+n.slice(2)+'.js',import.meta.url),'utf8'),{module:m,require:load,wx,getApp:()=>({globalData:{apiBase:''}})});return modules[n]=m.exports}
 function page(area){const p=load('./market-page')(area);p.data=JSON.parse(JSON.stringify(p.data));p.setData=o=>{for(const [k,v] of Object.entries(o)){const bits=k.split('.'),last=bits.pop();let root=p.data;for(const bit of bits)root=root[bit];root[last]=v}};p.stack=[];p.userKey=load('./market-model').scope(area);p.data.local=true;p.rows=load('./market-model').demo(area);p.rebuild();return p}
 const event=(id,level)=>({currentTarget:{dataset:{id,level}}}),service=page('service');service.axis(event('plan','primary'));assert.equal(service.data.sectionTitle,'行程 DIY');
 service.custom(event('full'));service.nextForm();assert.match(service.data.sheetError,/抵达地/);
 const date=new Date(Date.now()+8*86400000).toISOString().slice(0,10);Object.assign(service.data.form,{origin:'南京',arrival:'大理',stops:'喜洲、沙溪、丽江',date,end:date,people:4,retained:'有高铁票'});service.nextForm();service.nextForm();assert.equal(service.data.step,2);
 service.dismiss();service.custom(event('full'));assert.equal(service.data.step,2);assert.equal(service.data.form.origin,'南京');await service.submit();assert.equal(service.data.record.title,'南京 → 大理 行程 DIY');assert.equal(service.data.record.values.stops,'喜洲、沙溪、丽江');
 const tours=page('tour');tours.openFilter('all');for(const name of ['喜洲','丽江'])tours.filterPlace({currentTarget:{dataset:{name,mode:'include'}}});tours.applyFilter();assert.equal(tours.data.results.length,1);tours.openFilter('party');tours.filterValue({currentTarget:{dataset:{name:'people'}},detail:{value:3}});tours.applyFilter();tours.beginForm(tours.data.lead);assert.equal(tours.data.form.people,3);
});

test('multi-stop and exact-party filters must match the same scheduled departure',()=>{
  const row=travel.sampleTour(),f={...travel.fresh(),include:['喜洲','丽江'],people:3,date:'2028-01-04',period:'3'};
  const slots=[{date:f.date,remaining:2},{date:'2028-01-05',remaining:9}];
  assert.equal(travel.matches(row,f,slots),false);
  slots[0].remaining=3;assert.ok(travel.matches(row,f,slots));
  assert.equal(travel.matches(row,travel.setPlace(f,'沙溪','exclude'),slots),false);
  assert.equal(travel.matches(row,{...f,region:'迪庆周边'},slots),false);
  assert.equal(travel.matches(row,f,[{date:f.date,remaining:null}]),false);
});

test('custom travel intake stores origin, arrival and ordered stops while preserving older trip requests',async()=>{
 const DB=new SQLiteD1();
 try{
  DB.migrate(new URL('../drizzle/',import.meta.url));const env={DB,AUTH_MODE:'standalone',LOCAL_DEV:'true'};
  const call=async(path,body)=>{const r=await handleApi(new Request('https://test.local/api/v1'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','x-local-persona':'traveler','Idempotency-Key':crypto.randomUUID()},...(body?{body:JSON.stringify(body)}:{})}),env);return [r.status,await r.json()]};
  await handleApi(new Request('https://test.local/api/v1/me',{headers:{'x-local-persona':'admin'}}),env);
  const start=new Date(Date.now()+7*86400000).toISOString().slice(0,10),end=new Date(Date.now()+10*86400000).toISOString().slice(0,10);
  const draft=travel.tripPayload({origin:'上海',arrival:'昆明',stops:'大理、沙溪、丽江',date:start,end,people:3,budget:'5000',extra:'自订往返机票',details:['stay']});
  const [status,res]=await call('/trip-requests',draft);assert.equal(status,200,JSON.stringify(res));
  assert.equal(res.item.details.origin,'上海');assert.equal(res.item.details.arrival,'昆明');assert.equal(res.item.details.budget_max,500000);assert.equal(res.item.details.transport_advice_only,true);
  assert.deepEqual(res.item.details.destinations,['大理','沙溪','丽江']);assert.equal((await call('/me/trip-requests'))[1].items[0].id,res.item.id);
  assert.equal((await call('/trip-requests',{...draft,details:{...draft.details,origin:''}}))[0],422);
  assert.equal((await call('/trip-requests',{destination:'丽江',details:{wishes:'看雪山'}}))[0],200);
 }finally{DB.close()}
});

test('public catalogue includes a visited stop, removes excluded stops and filters the actual allocation',async()=>{
 const DB=new SQLiteD1();
 try{
  DB.migrate(new URL('../drizzle/',import.meta.url));const env={DB,AUTH_MODE:'standalone',LOCAL_DEV:'true'};
  async function call(path,method='GET',body=null,persona='admin',expected=200){
   const r=await handleApi(new Request('https://test.local/api/v1'+path,{method,headers:{'Content-Type':'application/json','x-local-persona':persona,'Idempotency-Key':crypto.randomUUID()},...(body?{body:JSON.stringify(body)}:{})}),env);
   const value=await r.json();assert.equal(r.status,expected,JSON.stringify(value));return value;
  }
  const f=await fixture(call),query='?include='+encodeURIComponent('大理')+'&include='+encodeURIComponent('测试停靠点 B')+'&date='+f.start;
  assert.equal((await call('/tours'+query)).items[0].id,f.product.id);
  assert.equal((await call('/tours'+query+'&exclude='+encodeURIComponent('测试停靠点 A'))).items.length,0);
  assert.equal((await call('/tours'+query+'&people=2')).items.length,0);
  DB.raw.prepare('INSERT INTO departure_allocations (id,departure_id,capacity,evidence,created_at,updated_at) VALUES (?,?,?,?,?,?)').run('test-seats',f.departure.id,3,'fixture',new Date().toISOString(),new Date().toISOString());
  assert.equal((await call('/tours'+query+'&people=3')).items.length,1);
  assert.equal((await call('/tours'+query+'&people=4')).items.length,0);
 }finally{DB.close()}
});
