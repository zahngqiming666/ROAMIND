import test from 'node:test';
import assert from 'node:assert/strict';
import {SQLiteD1} from '../server/sqlite.js';
import {handleApi} from '../server/api.js';
import {fixture} from './v12-fixture.mjs';
import {routeView} from '../web/route-view.js';

test('tour suitability, activity intensity and local free-time intervals survive review, legacy edits and public reads',async()=>{
  const DB=new SQLiteD1();try{
    DB.migrate(new URL('../drizzle/',import.meta.url));DB.migrate(new URL('../drizzle/',import.meta.url));
    const env={DB,AUTH_MODE:'standalone',LOCAL_DEV:'true'};
    async function call(path,method='GET',body=null,persona='admin',expected=200){
      const res=await handleApi(new Request('https://test.local/api/v1'+path,{method,headers:{'Content-Type':'application/json','x-local-persona':persona,'Idempotency-Key':crypto.randomUUID()},...(body?{body:JSON.stringify(body)}:{})}),env);
      const data=await res.json();assert.equal(res.status,expected,JSON.stringify(data));return data;
    }
    const {product}=await fixture(call),base='/admin/tours/'+product.id;
    const legacy=(await call('/tours/'+product.id)).item;
    assert.equal(legacy.suitable_for,null);assert.equal(legacy.itinerary[0].free_time_windows,null);
    assert.match(routeView(legacy.itinerary),/自由活动 · 待确认/);
    await call(base,'PATCH',{suitable_for:{wrong:true},reason:'测试校验'},'admin',422);
    await call(base,'PATCH',{suitable_for:'适合习惯山地步行的旅行者',reason:'来自旅行社测试行程'});
    const days=legacy.itinerary.map(d=>({title:d.title,source:d.source,transport:d.transport,accommodation:d.accommodation,meals:d.meals,stops:d.stops}));
    const update=(list,status=200)=>call(base+'/itinerary','PUT',{days:list,reason:'测试行程资料'},'admin',status);
    await update([{...days[0],activity_intensity:'夸张强度'},days[1]],422);
    for(const intervals of [[{start:'22:00',end:'01:00'}],[{start:'8:00',end:'10:00'}],[{start:'09:00',end:'11:00'},{start:'10:30',end:'12:00'}]]){
      await update([{...days[0],free_time_windows:intervals},days[1]],422);
    }
    const ordered=[{start:'09:00',end:'10:30'},{start:'23:00',end:'24:00'}];
    await update([{...days[0],activity_intensity:'适中',free_time_windows:ordered.toReversed()},{...days[1],activity_intensity:'轻松',free_time_windows:[]}]);
    await update(days); // older writer has no keys for the new fields
    const saved=(await call(base)).itinerary;assert.deepEqual(saved[0].free_time_windows,ordered);assert.deepEqual(saved[1].free_time_windows,[]);
    for(const status of ['reviewing','published'])await call(base+'/status','POST',{status,reason:'隔离测试复核'});
    const publicTour=(await call('/tours/'+product.id,'GET',null,'traveler')).item;
    assert.equal(publicTour.suitable_for,'适合习惯山地步行的旅行者');assert.equal(publicTour.itinerary[0].activity_intensity,'适中');
    assert.match(routeView(publicTour.itinerary,1),/09:00–10:30、23:00–24:00/);
    assert.match(routeView(publicTour.itinerary,2),/当天无自由活动时段/);
    await update([{...days[0],activity_intensity:null,free_time_windows:null},days[1]]);
    const cleared=(await call(base)).itinerary;assert.equal(cleared[0].free_time_windows,null);assert.deepEqual(cleared[1].free_time_windows,[]);
  }finally{DB.close();}
});
