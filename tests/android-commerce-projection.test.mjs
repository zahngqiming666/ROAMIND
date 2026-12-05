import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import {demandInput} from '../server/services-core.js';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const plain=v=>JSON.parse(JSON.stringify(v));
async function catalogue(rows,demo=true){
 const scope={Event,Client:{demo,origin:'https://catalog.example',api:async()=>({items:rows}),media:value=>value?'/remote-media/'+encodeURIComponent(value):''},mediaArt:{}};
 scope.window=scope;scope.dispatchEvent=()=>{};
 vm.runInNewContext(read('android/client/catalog.js'),scope);await scope.TourCatalog.refresh();return scope.TourCatalog;
}
function discovery(){const module={exports:{}};vm.runInNewContext(read('miniprogram/utils/travel-discovery.js'),{module});return module.exports}
const base=[{id:'demo',image:'blue-lake',poster:'tour-poster-lake',posterName:'蓝月谷',minimum:4,length:'一日',supplier:{name:'样例旅行社',policyHours:48,lateRate:.8,audience:'样例人群'}}];
const slot={id:'departure-real',start_date:'2030-05-10',end_date:'2030-05-12',price_cents:125050,price_valid_until:'2030-05-09T08:00:00.000Z',available_seats:8,min_people:2,conditions:'两人成团，登山装备自备',meeting_point:'08:30 古镇南门'};
test('published catalogue preserves actual departure and contract facts without sample defaults',async()=>{
 const cat=await catalogue([{id:'real',title:'真实路线',destination:'沙溪',agency:{name:'已核验旅行社',contract_entity:'签约甲',payment_entity:'收款乙',refund_entity:'退款丙'},includes:'讲解与交通',excludes:'个人餐食',cancellation_policy:'以确认的合同条款办理',itinerary:[{title:'古镇',stops:[{name:'古镇南门',note:'步行体验'}],accommodation:'自理'}],departures:[slot]}]);
 const p=cat.apply(base)[0],d=p.departures[0];
 assert.equal(p.image,'');assert.equal(p.poster,'');assert.equal(p.posterName,'沙溪');assert.equal(p.minimum,undefined);
 assert.deepEqual(plain(d),{id:slot.id,date:slot.start_date,endDate:slot.end_date,unit:1250.5,priceValidUntil:slot.price_valid_until,capacity:8,remaining:8,manual:false,minimum:2,conditions:slot.conditions,meetingPoint:slot.meeting_point});
 assert.equal(p.supplier.includes,'讲解与交通');assert.equal(p.supplier.extra,'个人餐食');assert.equal(p.supplier.cancellationPolicy,'以确认的合同条款办理');
 assert.equal(p.supplier.policyHours,undefined);assert.equal(p.supplier.lateRate,undefined);assert.equal(p.supplier.audience,undefined);assert.equal(p.supplier.name,'已核验旅行社');
 assert.match(p.days[0][2],/步行体验/);assert.match(p.days[0][2],/住宿：自理/);
});
test('missing published duration, agency and seats remain explicitly unknown',async()=>{
 const cat=await catalogue([{id:'unknown',title:'待补全路线',departures:[{...slot,available_seats:null,min_people:null}]}]);
 const p=cat.apply(base)[0],travel=discovery();assert.equal(p.durationKnown,false);assert.equal(p.length,'天数待确认');assert.equal(travel.periodOf(p),'unknown');
 assert.equal(travel.matches(p,{...travel.fresh(),period:'1'}),false);assert.equal(travel.matches(p,travel.fresh()),true);
 assert.equal(p.supplier.name,'承办方名称待提供');assert.equal(p.departures[0].remaining,null);assert.equal(p.departures[0].manual,true);assert.equal(p.departures[0].joined,undefined);
 const known=(await catalogue([{id:'known',days:3,departures:[slot]}])).apply(base)[0];assert.equal(known.length,'3日');assert.equal(known.durationKnown,true);assert.equal(travel.periodOf(known),'3');
});
test('missing prices never become free departures and demo fallback is explicit',async()=>{
 const cat=await catalogue([{id:'no-price',departures:[{...slot,price_cents:null},{...slot,price_cents:-1}]}]);assert.equal(cat.apply(base)[0].departures.length,0);assert.equal(cat.apply(base)[0].yuan,null);
 assert.equal((await catalogue([],true)).apply(base)[0].id,'demo');assert.equal((await catalogue([],false)).apply(base).length,0);
});
function client(){
 const calls=[],data=new Map(),scope={crypto:webcrypto,URL,Intl,Map,Blob,Uint8Array,setTimeout,clearTimeout,localStorage:{getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}};
 const events=new EventTarget();scope.window=scope;scope.addEventListener=events.addEventListener.bind(events);scope.removeEventListener=events.removeEventListener.bind(events);scope.dispatchEvent=events.dispatchEvent.bind(events);scope.AndroidClient={profile:()=>JSON.stringify({signed:true,demo:true}),request(id,action,args){const values=JSON.parse(args);calls.push({action,args:values});queueMicrotask(()=>scope.roamindResult(id,true,{id:'received',message:'已收到'}))}};
 vm.runInNewContext(read('android/client/client.js')+'\nglobalThis.instance=Client;',scope);
 const button=()=>({textContent:'提交需求',style:{minWidth:''},dataset:{},disabled:false,isConnected:false,getBoundingClientRect:()=>({width:180}),closest:()=>null,classList:{add(){},remove(){}},setAttribute(){},removeAttribute(){}});
 return {api:scope.instance,calls,button};
}
test('service inquiry carries room count and both stay dates into the existing server contract',async()=>{
 const c=client();await c.api.inquire({id:'stay-real',published:true,type:'stay',title:'古镇客房',place:'大理'},{specific:'双床房',rooms:2,people:3,date:'2030-05-10',end:'2030-05-12',notes:'同行长辈',budget:''},c.button());
 const body=c.calls[0].args[1],parsed=demandInput(body);assert.equal(body.preferred_sku_id,'stay-real');assert.equal(body.date_end,'2030-05-12');assert.equal(body.destination,'大理');assert.equal('budget_cents' in body,false);
 assert.match(body.description,/房间数：2/);assert.deepEqual(JSON.parse(parsed.details),{checkin:'2030-05-10',checkout:'2030-05-12',room_type:'双床房 · 房间数：2'});assert.equal(parsed.date_end,'2030-05-12');
});
test('transfer inquiry preserves flight, exact time, place and cents without bypassing validation',async()=>{
 const c=client();await c.api.inquire({id:'demo-transfer',type:'transfer',title:'接送',city:'shaxi'},{specific:'大理站',extra:'沙溪酒店',more:'D1234',people:2,date:'2030-05-10',time:'16:20',budget:'126.50',notes:'两件行李'},c.button());
 const body=c.calls[0].args[1],parsed=demandInput(body);assert.equal(body.budget_cents,12650);assert.equal(body.time_start,'16:20');assert.equal(body.place,'大理站');assert.equal(body.destination,'沙溪');assert.equal('preferred_sku_id' in body,false);assert.match(body.description,/D1234/);assert.equal(JSON.parse(parsed.details).flight_number,'D1234');
 assert.throws(()=>demandInput({...body,budget_cents:-1}));assert.ok(c.calls[0].args[2]);
});
