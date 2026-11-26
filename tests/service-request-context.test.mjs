import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {serviceFixture} from './service-fixture.mjs';
import {initServices,serviceSubmit} from '../web/services-ui.js';

test('all service categories retain explicit current hotel and destination through submit, read and clear',async()=>{
 const f=await serviceFixture({providers:0});try{for(const service_type of ['photo','guide','transfer']){
  const d=await f.demand({service_type,details:{pickup:'本人填写的酒店大堂',destination:'本人填写的博物馆'}});
  const saved=(await f.call('/service-demands/'+d.id,'GET',{},'customer')).item;
  assert.equal(saved.details.pickup,'本人填写的酒店大堂');assert.equal(saved.details.destination,'本人填写的博物馆');
  await f.call('/service-demands/'+d.id,'PATCH',{version:saved.version,details:{pickup:'',destination:''}},'customer');
  const cleared=(await f.call('/service-demands/'+d.id,'GET',{},'customer')).item;assert.equal(cleared.details.pickup,'');assert.equal(cleared.details.destination,'');
 }}finally{f.close()}
});

test('Web form submits its edited current place and destination for a photo service',async()=>{
 const sent=[];globalThis.sessionStorage={removeItem(){}};globalThis.location={hash:''};
 initServices({state:{me:{customer:{id:'owner'}}},dataForm:()=>({service_type:'photo',description:'早上拍摄',destination:'大理',place:'服务集合点',service_pickup:'现在的酒店',service_destination:'想去的古城',budget:''}),api:async(path,method,body)=>{sent.push({path,method,body});return{}},toast(){},refresh:async()=>{}});
 await serviceSubmit({id:'service-demand-form',dataset:{mode:'single',owner:'owner'}});
 assert.deepEqual(sent[0].body.details,{pickup:'现在的酒店',destination:'想去的古城'});assert.equal(sent[0].body.place,'服务集合点');
 delete globalThis.sessionStorage;delete globalThis.location;
});

function native(options={}){const app=options.app||{globalData:{customer:{id:'owner'}}},storage=options.storage||new Map(),writes=[];const api={key:()=> 'request-key',request:async(path,method,body)=>{writes.push({path,method,body});return{item:{id:'saved'}}}},wx={getStorageSync:k=>storage.get(k),setStorageSync:(k,v)=>storage.set(k,structuredClone(v)),removeStorageSync:k=>storage.delete(k),redirectTo(){},pageScrollTo(){}};function load(name){if(name==='api')return api;const nativeModule={exports:{}};vm.runInNewContext(fs.readFileSync(new URL('../miniprogram/utils/'+name+'.js',import.meta.url),'utf8'),{module:nativeModule,require:p=>load(p.replace('./','')),getApp:()=>app,wx});return nativeModule.exports}const page=load('services')();page.data=structuredClone(page.data);page.setData=patch=>{for(const[k,v]of Object.entries(patch)){const parts=k.split('.');let target=page.data;for(const part of parts.slice(0,-1))target=target[part];target[parts.at(-1)]=v}};return{page,app,storage,writes}}
test('native service form sends current hotel and intended destination independently from city',()=>{
 const {page}=native();page.data.form={service_type:'photo',description:'早上拍照',destination:'大理',place:'服务集合点',detail_pickup:'现在的酒店',detail_destination:'想去的古城'};
 const body=page.body();assert.equal(body.destination,'大理');assert.equal(body.details.pickup,'现在的酒店');assert.equal(body.details.destination,'想去的古城');
});

test('native request draft reload remains scoped to its owner and old-owner submit is blocked',async()=>{
 const first=native();first.page.data.mode='request';first.page.resetRequestOwner();first.page.input({currentTarget:{dataset:{key:'detail_pickup'}},detail:{value:'本人的酒店'}});first.page.input({currentTarget:{dataset:{key:'detail_destination'}},detail:{value:'本人的目的地'}});
 const second=native({app:first.app,storage:first.storage});second.page.data.mode='request';second.page.resetRequestOwner();second.page.restoreRequestDraft();assert.equal(second.page.data.form.detail_pickup,'本人的酒店');assert.equal(second.page.data.form.detail_destination,'本人的目的地');
 first.app.globalData.customer.id='other';await first.page.submitDemand();assert.equal(first.writes.length,0);assert.equal(first.page.data.form.detail_pickup,undefined);second.page.resetRequestOwner();second.page.restoreRequestDraft();assert.equal(second.page.data.form.detail_destination,undefined);
});
