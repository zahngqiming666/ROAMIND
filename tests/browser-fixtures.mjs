// 仅针对隔离 QA 服务执行；此模块不会由应用、迁移或生产启动调用。
import assert from 'node:assert/strict';
export async function createTimelineFixture(base){
 assert.ok(/^http:\/\/127\.0\.0\.1:4318$/.test(base),'浏览器业务夹具仅可写入 4318 回环 QA 服务');
 const future=n=>new Date(Date.now()+n*86400000).toISOString();
 async function call(path,body,persona='admin'){
  const response=await fetch(base+'/api/v1'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',Cookie:'yx_local='+persona,'Idempotency-Key':crypto.randomUUID()},body:body?JSON.stringify(body):undefined});const result=await response.json();assert.equal(response.status,200,JSON.stringify(result));return result;
 }
 const supplier=(await call('/admin/suppliers',{name:'自动验收测试工坊（非真实资源）',legal_name:'仅隔离 QA 主体',destination:'大理',contact:'TEST'})).item;
 await call('/admin/suppliers/'+supplier.id+'/qualifications',{type:'TEST',evidence:'TEST',expires_at:future(90),reason:'浏览器隔离验收'});
 await call('/admin/suppliers/'+supplier.id+'/verify',{expires_at:future(90),authorization_confirmed:true,legal_operation_confirmed:true,reason:'浏览器隔离验收'});
 const sku=(await call('/admin/skus',{supplier_id:supplier.id,title:'自动验收 · 手作体验（非真实供给）',destination:'大理',category:'手工艺',description:'仅用于隔离浏览器验收',duration_minutes:120,capacity:4,details:{cancellation_policy:'仅测试条款',safety_notes:'仅测试安全说明',audience:'测试人群',booking_requirements:'测试要求',pay_on_arrival:true,image_url:'/images/erhai.jpg',image_source:'测试'}})).item;
 await call('/admin/skus/'+sku.id+'/publish',{status:'bookable',expires_at:future(60),reason:'隔离验收'});
 const request=(await call('/trip-requests',{destination:'大理',details:{adults:2,wishes:'自动验收测试时间轴'}},'traveler')).item;
 const date=future(20).slice(0,10),booking=(await call('/bookings',{request_id:request.id,sku_id:sku.id,date,people:2},'traveler')).item;
 await call('/admin/skus/'+sku.id+'/availability',{date,capacity:4,status:'available',reason:'隔离验收'});
 await call('/admin/bookings/'+booking.id+'/confirm',{status:'awaiting_supplier',reason:'隔离验收'});
 await call('/admin/bookings/'+booking.id+'/confirm',{status:'confirmed',confirmed_price_cents:20000,expires_at:future(30),evidence:'TEST-NOT-REAL-CONFIRMATION',reason:'隔离验收'});
 const quote=(await call('/admin/quotes',{request_id:request.id,expires_at:future(5),payment_mode:'pay_on_arrival',items:[{booking_id:booking.id}],terms:'自动验收条款，非实际交易',reason:'隔离验收'})).item;
 const order=(await call('/quotes/'+quote.id+'/accept',{accept_terms:true},'traveler')).item;
 const item=(await call('/orders/'+order.id,null,'traveler')).items[0];
 for(const hour of ['01','02'])await call('/admin/order-items/'+item.id+'/schedule',{starts_at:date+'T'+hour+':00:00Z',ends_at:date+'T04:00:00Z',meeting_point:'测试集合位置（非真实地点）',contact:'测试联系人',notes:'只用于验收布局、状态及变更显示。',reason:hour==='01'?'首次确定测试安排':'测试变更：时间后移一小时'});
 await call('/admin/order-items/'+item.id+'/status',{status:'preparing',reason:'隔离验收：服务准备中'});
 await call('/admin/suppliers/'+supplier.id+'/suspend',{reason:'验收数据不向目录继续展示'});
 return order.id;
}
