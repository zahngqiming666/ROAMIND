import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),M=require('../mobile-review/travel-cart-model.js');
const line=(kind='service',id='a',patch={})=>({key:kind+':'+id,kind,productId:id,title:'旅行安排',provider:'示例提供方',place:'大理',image:'sunset',unit:'组',unitCents:12345,quantity:1,people:2,nights:1,date:'2030-05-10',time:'09:00',notes:'',selected:true,departureId:kind==='tour'?'sample:2030-05-10:0':'',departureLabel:'',priceValidUntil:null,...patch});
test('mixed services, people-priced routes and room nights use integer cents without a fake price for unquoted projects',()=>{
 const items=[line('service','room',{unit:'间夜',unitCents:36800,quantity:2,nights:3}),line('tour','route',{unit:'人',unitCents:69000,quantity:2}),line('service','consultation',{unitCents:null})];
 assert.deepEqual(M.total(items),{cents:358800,unquoted:1,count:3});
 assert.deepEqual(M.total([line('service','cent',{unitCents:1,quantity:3})]),{cents:3,unquoted:0,count:1});
});
test('adding the same product updates one arrangement; service and route IDs stay distinct',()=>{
 let state=M.upsert(M.fresh(),line());state=M.upsert(state,line('service','a',{quantity:2}));state=M.upsert(state,line('tour','a'));
 assert.equal(state.items.length,2);assert.equal(state.items[0].quantity,2);assert.equal(state.items[1].kind,'tour');assert.equal(state.revision,3);
});
test('one demo receipt atomically consumes only selected items and never records payment or inventory reservation',()=>{
 const state={...M.fresh(),items:[line(),line('tour','r'),line('service','later',{selected:false})]};
 const before=JSON.stringify(state),{state:next,order}=M.checkout(state,{expected:M.signature(state),id:'DEMO-1',now:123});
 assert.equal(JSON.stringify(state),before);assert.equal(next.orders.length,1);assert.deepEqual(next.items.map(i=>i.productId),['later']);assert.equal(order.items.length,2);assert.equal(order.referenceCents,24690);assert.equal(order.paidCents,0);assert.equal(order.chargePerformed,false);assert.equal(order.status,'demo_confirmed');
 assert.equal(M.parse(JSON.stringify(next)).orders[0].id,'DEMO-1');
});
test('a changed cart, repeated confirmation, or empty selection cannot create another receipt',()=>{
 const state=M.upsert(M.fresh(),line()),expected=M.signature(state),changed=M.upsert(state,line('tour','b'));
 assert.throws(()=>M.checkout(changed,{expected,id:'DEMO-1'}),/更新/);
 const result=M.checkout(state,{expected,id:'DEMO-1'});
 assert.throws(()=>M.checkout(result.state,{expected,id:'DEMO-2'}),/更新/);
 const reused=M.upsert(result.state,line());assert.throws(()=>M.checkout(reused,{expected:M.signature(reused),id:'DEMO-1'}),/已处理/);
 const none={...state,items:state.items.map(i=>({...i,selected:false}))};assert.throws(()=>M.checkout(none,{expected:M.signature(none),id:'DEMO-2'}),/勾选/);
});
test('invalid calendar dates, fractional or negative counts, invalid prices and malformed persistent data are rejected',()=>{
 for(const patch of [{date:'2030-02-30'},{date:'not-a-date'},{quantity:0},{quantity:1.5},{people:-1},{nights:61},{unitCents:-1},{unitCents:NaN},{time:'25:00'},{notes:'x'.repeat(251)}])assert.equal(Boolean(M.validItem(line('service','x',patch))),false,JSON.stringify(patch));
 assert.equal(M.date('2028-02-29'),true);assert.equal(M.date('2029-02-29'),false);
 assert.throws(()=>M.parse('{broken'),/未被覆盖/);assert.throws(()=>M.parse(JSON.stringify({...M.fresh(),items:[line(),line()]})),/未被覆盖/);
});
test('cart limit preserves the existing selection and does not reject editing an existing product',()=>{
 let state=M.fresh();for(let i=0;i<30;i++)state=M.upsert(state,line('service','item-'+i));
 assert.throws(()=>M.upsert(state,line('tour','one-more')),/30/);assert.equal(state.items.length,30);
 assert.equal(M.upsert(state,line('service','item-1',{quantity:2})).items.find(i=>i.productId==='item-1').quantity,2);
});
