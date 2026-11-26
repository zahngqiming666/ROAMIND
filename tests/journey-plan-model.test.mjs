import test from 'node:test';
import assert from 'node:assert/strict';
const {normalizeJourneyPlan}=await import('../server/journey-plan-model.js').catch(error=>{if(error.code==='ERR_MODULE_NOT_FOUND')return {};throw error;});
const stop=(extra={})=>({key:'stop-one',day:1,title:'一段计划',...extra});
const invalid=value=>assert.throws(()=>normalizeJourneyPlan(value),error=>error instanceof TypeError||error instanceof RangeError);

test('plan model: an empty plan stays undated and contains no invented memories or transactions',()=>{
 assert.equal(typeof normalizeJourneyPlan,'function');assert.deepEqual(normalizeJourneyPlan({}),{title:'',destination:null,start_date:null,end_date:null,timezone:'Asia/Shanghai',duration_days:1,budget_cents:null,party:{adults:1,children:0,seniors:0},interests:[],pace:'balanced',stops:[]});
});

test('plan model: nested privacy and transaction fields are rejected rather than silently copied',()=>{
 for(const key of ['moments','days','emotion','companions','media_ids','order_id','author_id','price_cents','fulfilled','source_journey_id'])invalid({[key]:[]});
 for(const extra of [{media_ids:['private']},{companions:['private']},{text:'原片刻'},{occurred_at:'2026-01-01T00:00:00Z'},{state:'fulfilled'}])invalid({stops:[stop(extra)]});
 for(const extra of [{latitude:25},{longitude:100},{address:'私人地址'},{customer_id:'private'}])invalid({stops:[stop({place:{name:'大理',...extra}})]});
 for(const reference of [{kind:'order',id:'private'},{kind:'sku',id:'one',badge:true},{kind:'sku',id:'one',title:'客户写的服务名'},{kind:'sku',id:'one',price:1}])invalid({stops:[stop({service_refs:[reference]})]});
 invalid({party:{adults:1,names:['private']}});invalid(JSON.parse('{"__proto__":{"polluted":true}}'));assert.equal({}.polluted,undefined);
});

test('plan model: dates validate real calendar spans including leap years and the full supported range without day expansion',()=>{
 const leap=normalizeJourneyPlan({start_date:'2024-02-28',end_date:'2024-03-01',duration_days:3,timezone:'America/New_York'});assert.equal(leap.duration_days,3);assert.equal(leap.start_date,'2024-02-28');
 const long=normalizeJourneyPlan({start_date:'0001-01-01',end_date:'9999-12-31',duration_days:3652059,stops:[stop({day:3652059})]});assert.equal(long.stops.length,1);assert.equal(long.stops[0].day,3652059);
 for(const value of [{start_date:'2026-01-01'},{end_date:'2026-01-01'},{start_date:'2025-02-29',end_date:'2025-02-29'},{start_date:'2026-02-02',end_date:'2026-02-01'},{start_date:'2026-02-01',end_date:'2026-02-03',duration_days:2},{start_date:'0000-01-01',end_date:'0000-01-01'},{timezone:'+08:00'},{timezone:'not/a-zone'},{duration_days:3652060},{duration_days:1.2}])invalid(value);
});

test('plan model: normalization copies nested values, preserves explicit stop order and never modifies its source',()=>{
 const source={title:' 下一程 ',duration_days:100,party:{adults:2},interests:['  建筑  '],stops:[stop({key:'last',day:100,place:{name:' 大理 ',country:' 中国 '},service_refs:[{kind:'sku',id:'service-one'}]}),stop({key:'first',day:1})]},before=structuredClone(source),result=normalizeJourneyPlan(source);
 assert.deepEqual(source,before);assert.equal(result.title,'下一程');assert.deepEqual(result.party,{adults:2,children:0,seniors:0});assert.deepEqual(result.stops.map(row=>row.key),['last','first']);assert.equal(result.stops[0].place.name,'大理');assert.notEqual(result.stops,source.stops);assert.notEqual(result.stops[0].service_refs,source.stops[0].service_refs);assert.equal(result.stops[1].note,'');assert.equal(result.start_date,null);
});

test('plan model: named structure, budget and party counts have bounded explicit meanings',()=>{
 for(const value of [{budget_cents:-1},{budget_cents:1.5},{budget_cents:'100'},{budget_cents:1000000001},{party:{adults:0}},{party:{adults:70,children:20,seniors:20}},{party:{adults:1,children:-1}},{party:{adults:1,names:[]}},{pace:'experienced'},{interests:['']},{interests:Array(21).fill('自然')},{title:'x'.repeat(161)},{destination:'x'.repeat(201)}])invalid(value);
 const valid=normalizeJourneyPlan({budget_cents:0,party:{adults:1,children:49,seniors:50},pace:'slow',interests:['自然','建筑']});assert.equal(valid.budget_cents,0);assert.equal(valid.party.seniors,50);
});

test('plan model: stop and reference limits reject duplicates and overflow without truncating legitimate long plans',()=>{
 invalid({stops:[stop(),stop()]});invalid({stops:[stop({key:''})]});invalid({stops:[stop({day:2})]});invalid({stops:[stop({note:'x'.repeat(501)})]});invalid({stops:[stop({service_refs:[{kind:'sku',id:'same'},{kind:'sku',id:'same'}]})]});invalid({stops:[stop({service_refs:Array.from({length:6},(_,i)=>({kind:'sku',id:String(i)}))})]});
 invalid({stops:Array.from({length:121},(_,i)=>stop({key:String(i)}))});invalid({stops:Array.from({length:61},(_,i)=>stop({key:String(i),service_refs:Array.from({length:5},(_,n)=>({kind:'sku',id:String(n)}))}))});
 const repeated=normalizeJourneyPlan({duration_days:90,stops:[stop({key:'one',service_refs:[{kind:'sku',id:'same'}]}),stop({key:'two',day:90,service_refs:[{kind:'sku',id:'same'}]})]});assert.equal(repeated.stops.length,2);
});

test('plan model: UTF8 size is bounded and malformed non-JSON object shapes are rejected',()=>{
 invalid({stops:Array.from({length:40},(_,i)=>stop({key:String(i),note:'纸'.repeat(500)}))});for(const value of [null,[],1,'plan',new Date(),Object.create({hidden:'value'}),{party:null},{party:{adults:null}},{duration_days:null},{pace:null},{stops:null},{stops:[null]},{stops:new Array(1)},{stops:[stop({place:[]})]}])invalid(value);
});
