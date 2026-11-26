import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {SQLiteD1} from '../server/sqlite.js';
import {handleApi} from '../server/api.js';
import {uid} from '../server/core.js';
import {fixture} from './v12-fixture.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
function nativePage(key,request,storage=new Map()){
 const actions=[],nativeModule={exports:{}};
 const wx={getStorageSync:k=>storage.get(k),setStorageSync:(k,v)=>storage.set(k,v),removeStorageSync:k=>storage.delete(k),switchTab:o=>actions.push(o.url),navigateTo:o=>actions.push(o.url),showToast:()=>{}};
 const navigation={exports:{}};vm.runInNewContext(readFileSync(root+'miniprogram/utils/navigation.js','utf8'),{module:navigation,wx});
 vm.runInNewContext(readFileSync(root+'miniprogram/utils/controller.js','utf8'),{module:nativeModule,require:name=>name==='./navigation'?navigation.exports:({request,key:()=>uid()}),wx,getApp:()=>({globalData:{apiBase:'https://test.local'}}),console});
 const page=nativeModule.exports(key);page.data=JSON.parse(JSON.stringify(page.data));
 page.setData=function(values){for(const [key,value] of Object.entries(values)){const parts=key.split('.');let object=this.data;for(const name of parts.slice(0,-1))object=object[name]??=( {} );object[parts.at(-1)]=value}};
 return {page,actions,storage};
}

test('文档对照：原生小程序推荐、入口与后端真实闭环',async t=>{
 const DB=new SQLiteD1();DB.migrate(root+'drizzle');const env={DB,AUTH_MODE:'standalone',LOCAL_DEV:'true'};
 const requests=[];
 async function call(path,method='GET',data=null,persona='admin',expected=200){const r=await handleApi(new Request('https://test.local/api/v1'+path,{method,headers:{'Content-Type':'application/json','x-local-persona':persona,'Idempotency-Key':uid()},body:data?JSON.stringify(data):undefined}),env);const result=await r.json();assert.equal(r.status,expected,JSON.stringify(result));return result}
 const request=async(p,m='GET',d)=>{requests.push({path:p,method:m,body:d});const r=await handleApi(new Request('https://test.local/api/v1'+p,{method:m,headers:{'Content-Type':'application/json','x-local-persona':'traveler','Idempotency-Key':uid()},body:d?JSON.stringify(d):undefined}),env);const result=await r.json();if(!r.ok)throw Error(result.error.message);return result};
 try{
  const f=await fixture(call),{page,actions}=nativePage('assistant',request);
  await t.test('选择跟团而缺少出行日期时明确失败，不降级为无日期承诺',async()=>{page.pickProductLine({detail:{value:1}});await page.recommend();assert.match(page.data.error,/日期/);assert.equal(page.data.recommendations.length,0)});
  await t.test('原生表单确实传递产品线、日期、人数、自由度与预算，返回真实线路',async()=>{page.data.form={destination:'大理',product_line:'tour',date:f.start,people:'2',budget:'1500',freedom:'low'};await page.recommend();assert.equal(page.data.error,'');assert.equal(page.data.recommendations.length,1);assert.equal(page.data.recommendations[0].tour_product_id,f.product.id);assert.equal(page.data.recommendations[0].recommendation_key,f.product.id);const body=requests.findLast(r=>r.path==='/ai/recommendations').body;assert.equal(body.budget_cents,150000);assert.equal(body.product_line,'tour');assert.equal(body.people,2);assert.equal(body.freedom,'low')});
  await t.test('跟团反馈使用产品ID写入本次推荐记录，不误传SKU；详情进入正确页面',async()=>{await page.feedback({currentTarget:{dataset:{id:f.product.id,line:'tour',type:'interested'}}});const log=DB.raw.prepare('SELECT feedback FROM recommendation_logs WHERE id=?').get(page.data.recommendationId);assert.equal(JSON.parse(log.feedback)[0].tour_product_id,f.product.id);page.openRecommendation({currentTarget:{dataset:{id:f.product.id,line:'tour'}}});assert.equal(actions.at(-1),'/pages/tours/tours?mode=detail&id='+f.product.id)});
  await t.test('首页只读取入口配置，体验目录失败不应拖垮首页',async()=>{const paths=[],h=nativePage('home',async path=>{paths.push(path);if(path.startsWith('/experiences'))throw Error('目录故障');return call(path)}).page;await h.load();assert.equal(h.data.error,'');assert.deepEqual(paths,['/config','/visual-config']);assert.equal(h.data.items.length,0)});
  await t.test('住宿入口在已打开的发现标签中真正应用类别，不止切换页面',async()=>{const storage=new Map(),home=nativePage('home',request,storage),discover=nativePage('discover',request,storage);home.page.nav({currentTarget:{dataset:{page:'discover',category:'特色旅居'}}});await discover.page.onShow();assert.equal(discover.page.data.category,'特色旅居');assert.ok(requests.some(r=>r.path.includes('category='+encodeURIComponent('特色旅居'))));assert.equal(storage.has('youxin-catalog-category'),false)});
  await t.test('首页跟团记录入口直接到报名合同列表，不误入线路目录',()=>{const home=nativePage('home',request);home.page.nav({currentTarget:{dataset:{page:'tours',mode:'records'}}});assert.equal(home.actions.at(-1),'/pages/tours/tours?mode=records')});
  await t.test('体验接口实际支持预算、季节、人群、时长与预约状态组合过滤',async()=>{const sku=(await call('/admin/skus','POST',{supplier_id:f.supplier.id,title:'验收测试工坊 · 非真实供给',destination:'大理',category:'手工艺',description:'仅测试多条件过滤',duration_minutes:90,capacity:4,min_price_cents:10000,details:{image_url:'/images/v12/yulong-snow-mountain.jpg',image_source:'TEST',cancellation_policy:'TEST',safety_notes:'TEST',audience:'成人',audiences:['成人'],seasons:[10],booking_requirements:'TEST'}})).item;await call('/admin/skus/'+sku.id+'/publish','POST',{status:'consultation',expires_at:f.future(30),reason:'测试核验'});assert.equal((await call('/experiences?budget_cents=15000&season=10&audience='+encodeURIComponent('成人')+'&duration_minutes=120&status=consultation')).total,1);assert.equal((await call('/experiences?budget_cents=9000')).total,0);assert.equal((await call('/experiences?season=1')).total,0);assert.equal((await call('/experiences?duration_minutes=60')).total,0);assert.equal((await call('/experiences?status=bookable')).total,0)});
 }finally{DB.close()}
});
