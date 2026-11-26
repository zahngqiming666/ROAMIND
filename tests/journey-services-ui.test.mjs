import test from 'node:test';
import assert from 'node:assert/strict';

const services=await import('../web/journey-services.js').catch(error=>{if(error.code==='ERR_MODULE_NOT_FOUND')return {};throw error;});

test('existing demand prefill carries only the selected public service and never private record fields',()=>{
 assert.equal(typeof services.serviceInquiryPrefill,'function');
 const value=services.serviceInquiryPrefill({sku_id:'verified-sku',service_type:'photo',title:'在地拍摄',destination:'大理',text:'PRIVATE_TEXT',emotion:'PRIVATE_EMOTION',media_ids:['PRIVATE_MEDIA'],companions:['PRIVATE_PERSON'],order_id:'PRIVATE_ORDER',contact_phone:'PRIVATE_PHONE'});
 assert.deepEqual(value,{preferred_sku_id:'verified-sku',service_type:'photo',description:'想了解：在地拍摄',destination:'大理'});
 assert.doesNotMatch(JSON.stringify(value),/PRIVATE_/);
});

test('unknown service types cannot silently prefill a different service category',()=>{
 assert.equal(typeof services.serviceInquiryPrefill,'function');assert.throws(()=>services.serviceInquiryPrefill({sku_id:'sku',service_type:'invented',title:'未知'}),/类型|服务/);
});

test('linking a verified reference sends only existing business IDs and cannot claim booking or fulfillment',async()=>{
 assert.equal(typeof services.createJourneyServiceClient,'function');const calls=[];const client=services.createJourneyServiceClient({getOwner:()=> 'owner',api:async(...args)=>{calls.push(args);return {item:{id:'link',state:'planned'}};}});
 await client.link({kind:'moment',id:'m'},{kind:'sku',id:'s',state:'fulfilled',title:'PRIVATE_TITLE',text:'PRIVATE_BODY'});
 assert.deepEqual(calls[0].slice(0,3),['/moments/m/services','POST',{kind:'sku',business_id:'s'}]);assert.ok(calls[0][3]);
 await assert.rejects(()=>client.link({kind:'moment',id:'m'},{kind:'unverified_merchant',id:'handwritten'}),/关联|引用/);assert.equal(calls.length,1);
});

test('service responses arriving after an account switch are discarded and mutating retries reuse their key',async()=>{
 assert.equal(typeof services.createJourneyServiceClient,'function');let owner='a',release;const keys=[];const client=services.createJourneyServiceClient({getOwner:()=>owner,api:async(path,method,body,key)=>{keys.push(key);if(keys.length===1)throw new Error('temporary');if(path.endsWith('/services'))return {item:{id:'link'}};return new Promise(resolve=>release=resolve);}});
 const target={kind:'journey',id:'j'},ref={kind:'sku',id:'s'};await assert.rejects(()=>client.link(target,ref),/temporary/);await client.link(target,ref);assert.equal(keys[0],keys[1]);const pending=client.read('/journey-services/catalog');owner='b';release({items:[{title:'OWNER_A_PRIVATE_ORDER'}]});await assert.rejects(()=>pending,/账号/);
});

test('unverified names never render the service badge and unknown or unavailable data does not become a success claim',()=>{
 assert.equal(typeof services.serviceNodeMarkup,'function');const invalid=services.serviceNodeMarkup({id:'link',state:'planned',service:{title:'手填商家',badge:{verified:false},availability:{available:false,reason:'当前不可预约'},state:'planned',review:{eligible:false}}});assert.doesNotMatch(invalid,/✓ 游心服务|已预订|已履约|评价实际服务/);assert.match(invalid,/当前不可预约/);
 const verified=services.serviceNodeMarkup({id:'real',state:'fulfilled',service:{title:'已完成的真实服务',badge:{verified:true},availability:{available:false,reason:'仅保留历史引用'},state:'fulfilled',review:{eligible:false}}});assert.match(verified,/✓ 游心服务/);assert.match(verified,/已履约/);assert.match(verified,/仅保留历史引用/);
});

test('structured service actions reach existing detail and review handlers and reject arbitrary destinations',()=>{
 assert.equal(typeof services.serviceActionTarget,'function');assert.deepEqual(services.serviceActionTarget({type:'view',target:'sku',id:'sku',enabled:true}),{action:'experience',id:'sku'});
 assert.deepEqual(services.serviceActionTarget({type:'review',target:'order',id:'item',order_id:'order',enabled:true}),{action:'review-new',id:'order'});
 assert.deepEqual(services.serviceActionTarget({type:'review',target:'order',id:'order',item_id:'item',enabled:true}),{action:'review-new',id:'order',itemId:'item'});
 assert.deepEqual(services.serviceActionTarget({type:'review',target:'service_booking',id:'booking',enabled:true}),{action:'svc-review',id:'booking'});
 assert.deepEqual(services.serviceActionTarget({type:'purchase',target:'tour_product',id:'tour',enabled:true}),{href:'#tour/tour'});
 assert.equal(services.serviceActionTarget({type:'view',target:'javascript:alert(1)',id:'x',enabled:true}),null);assert.equal(services.serviceActionTarget({type:'purchase',target:'sku',id:'sku',enabled:false}),null);
});

test('service metrics state their sample, period and source and never show insufficient data as zero',()=>{
 assert.equal(typeof services.serviceMetricsMarkup,'function');const html=services.serviceMetricsMarkup({period:{from:'2026-01-01',to:'2026-04-01',days:90},minimum_samples:5,metrics:{punctuality:{label:'准时率',value:null,sample_count:0,source:'核验履约时间',reason:'尚无有效开始时间'},completion:{label:'履约完成率',value:0,sample_count:2,source:'实际订单状态',reason:'样本不足'}}});assert.match(html,/未知/);assert.match(html,/样本 0/);assert.match(html,/2026-01-01/);assert.match(html,/核验履约时间/);assert.doesNotMatch(html,/>0%|>0 %/);
});

test('the actual root click delegate may disable a button before the service action begins',async()=>{
 const calls=[];services.initJourneyServices({state:{me:{customer:{id:'owner'}}},api:async path=>{calls.push(path);return {items:[]};},dialog(){},toast(){}});
 await services.journeyServicesAction({dataset:{action:'jx-services-open',kind:'journey',id:'journey'},disabled:true});assert.ok(calls.some(path=>path.startsWith('/journeys/journey/services')));assert.ok(calls.some(path=>path.startsWith('/journey-services/catalog')));
});

test('a closed service picker is not reopened by its delayed catalog response',async()=>{
 const original=Object.getOwnPropertyDescriptor(globalThis,'document');let dialog,opens=0,release;Object.defineProperty(globalThis,'document',{configurable:true,value:{querySelector:selector=>selector==='dialog'?dialog:null}});
 try{services.initJourneyServices({state:{me:{customer:{id:'owner'}}},api:async path=>path.startsWith('/journey-services/catalog')?new Promise(resolve=>release=resolve):{items:[]},dialog(){opens++;const handlers={};dialog={isConnected:true,classList:{add(){}},querySelector:()=>null,addEventListener:(name,fn)=>handlers[name]=fn,close(){this.isConnected=false;handlers.close?.();}};},toast(){}});const pending=services.journeyServicesAction({dataset:{action:'jx-services-open',kind:'journey',id:'j'}});dialog.close();release({items:[]});await pending;assert.equal(opens,1);}finally{if(original)Object.defineProperty(globalThis,'document',original);else delete globalThis.document;}
});

test('the personal services archive loads retained links and favorites without exposing them across accounts',async()=>{
 assert.equal(typeof services.journeyServicesPage,'function');const state={me:{customer:{id:'owner-a'}}},calls=[];services.initJourneyServices({state,api:async path=>{calls.push(path);return {items:[{id:'link',version:1,kind:'sku',business_id:'sku',state:'planned',service:{reference:{kind:'sku',id:'sku'},title:state.me.customer.id==='owner-a'?'OWNER_A_SERVICE':'OWNER_B_SERVICE',state:'planned',badge:{verified:true},availability:{available:false},actions:[]}}]};}});
 const first=await services.journeyServicesPage();assert.match(first,/OWNER_A_SERVICE/);assert.ok(calls.some(path=>path.startsWith('/journey-service-links?')));assert.ok(calls.some(path=>path.startsWith('/journey-service-favorites?')));
 state.me={customer:{id:'owner-b'}};const second=await services.journeyServicesPage();assert.doesNotMatch(second,/OWNER_A_SERVICE/);assert.match(second,/OWNER_B_SERVICE/);
});

test('cancelled expired rejected and after-sales business references are not presented as new plans',()=>{
 for(const [business_status,label] of [['cancelled','已取消'],['expired','已过期'],['rejected','已拒绝'],['after_sales','售后处理中']]){const html=services.serviceNodeMarkup({state:'planned',service:{title:'历史真实业务',state:'planned',business_status,badge:{verified:true},availability:{available:true}}});assert.match(html,new RegExp(label));assert.doesNotMatch(html,/已加入计划|已预订|已履约/);}
});
