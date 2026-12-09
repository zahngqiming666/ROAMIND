import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const ctx=vm.createContext({TextEncoder,TextDecoder,btoa,atob,Date,console});
for(const file of ['itinerary-model','travel-transfer'])vm.runInContext(readFileSync(new URL('../mobile-review/'+file+'.js',import.meta.url),'utf8'),ctx);
const T=ctx.TravelTransfer,M=ctx.ItineraryModel;
const days=[{id:'d1',title:'抵达'},{id:'d2',title:'离开'}];
const entry=(patch)=>({id:'walk',kind:'activity',refId:'',dayId:'d1',title:'古桥散步',time:'16:10',place:'玉津桥',note:'看天气',leg:'',...patch});
const trip=(entries,patch={})=>({id:'trip-1',title:'大理到沙溪',destinations:['大理','沙溪'],startDate:'2030-05-10',days,entries,lead:30,duration:60,...patch});
const remoteEntries=()=>[
  entry({id:'go',title:'出发去沙溪',time:'08:30',place:'大理站',note:'带水',leg:'departure'}),
  entry({id:'walk',title:'古桥散步',time:'16:10'}),
  entry({id:'again',dayId:'d2',title:'古桥散步',time:'09:00',place:'寺登街'}),
  entry({id:'back',dayId:'d2',title:'返程回大理',time:'18:00',place:'沙溪',leg:'return'}),
  entry({id:'photo',kind:'service',refId:'photo',title:'沙溪旅拍',time:'14:00',place:'沙溪',note:'680元旅拍'})
];

test('single v1 reminder stays a one-item token without price or service fields',()=>{
  const task=T.reminder({entry:entry({}),date:'2030-05-10',time:'16:10',journeyTitle:'大理到沙溪',lead:30,duration:60});
  const text=T.taskText(task);
  assert.match(text,/^bangtask:v1:[A-Za-z0-9_-]+$/);
  const payload=T.decode(text.slice(12));
  assert.equal(payload.v,1);
  assert.equal(payload.title,'古桥散步');
  assert.equal(payload.charge,undefined);
  assert.equal(payload.leg,undefined);
  assert.doesNotMatch(JSON.stringify(payload),/price|service|680|旅拍/);
});

test('remote handshake uses the v2 envelope and leaves paid services out',()=>{
  const prepared=T.prepareItineraryHandoff(trip(remoteEntries()),['walk','again','photo']);
  assert.equal(prepared.version,2);
  assert.match(prepared.text,/^bangtask:v2:[A-Za-z0-9_-]+$/);
  assert.equal(prepared.jump.action,'android.intent.action.SEND');
  assert.equal(prepared.jump.type,'text/plain');
  assert.deepEqual(Object.keys(prepared.jump.extras),['android.intent.extra.TEXT']);
  assert.equal(prepared.jump.extras['android.intent.extra.TEXT'],prepared.text);
  const payload=T.decode(prepared.text.slice(12));
  assert.equal(payload.v,2);
  assert.equal(payload.kind,'ITINERARY');
  assert.equal(payload.charge,'FREE');
  assert.deepEqual(Array.from(payload.items,item=>item.title),['古桥散步','古桥散步']);
  assert.ok(payload.items.every(item=>item.leg==null&&item.charge==null&&item.tripKind==='LOCAL'));
  assert.equal(payload.departure.tripKind,'OUT_OF_TOWN');
  assert.equal(payload.return.tripKind,'OUT_OF_TOWN');
  assert.equal(payload.departure.title,'出发去沙溪');
  assert.equal(payload.return.title,'返程回大理');
  assert.ok(payload.departure.due<payload.items[0].due);
  const end=Math.max(...payload.items.map(item=>item.due+item.durationMinutes*60000));
  assert.ok(payload.return.due>end);
  assert.equal(payload.items[1].tripDay,'2030-05-11');
  assert.doesNotMatch(JSON.stringify(payload),/沙溪旅拍|680|price|photo|uid|PLAN/);
  assert.deepEqual(Array.from(prepared.services,item=>item.title),['沙溪旅拍']);
});

test('a title that starts with 出发 stays in the itinerary body',()=>{
  const entries=[
    entry({id:'named',title:'出发去沙溪',time:'10:00',place:'寺登街'}),
    entry({id:'walk',title:'古桥散步',time:'16:10'}),
    entry({id:'go',title:'出发',time:'08:00',place:'大理站',leg:'departure'}),
    entry({id:'back',dayId:'d2',title:'返程',time:'18:00',place:'沙溪',leg:'return'})
  ];
  const payload=T.decode(T.prepareItineraryHandoff(trip(entries),['named','walk']).text.slice(12));
  assert.deepEqual(Array.from(payload.items,item=>item.title),['出发去沙溪','古桥散步']);
  assert.equal(payload.departure.title,'出发');
  assert.ok(payload.items.every(item=>item.leg==null));
});

test('missing return asks for the itinerary page instead of sending a partial batch',()=>{
  const entries=remoteEntries().filter(item=>item.id!=='back');
  const guide=T.itineraryGuidance(trip(entries),['walk','again']);
  assert.equal(guide.remote,true);
  assert.deepEqual(Array.from(guide.missing),['return']);
  assert.match(guide.message,/返程/);
  assert.match(guide.message,/返程要晚于行程结束/);
  assert.equal(guide.pages.return.action,'edit-journey');
  assert.equal(guide.pages.return.control,'add-entry');
  assert.equal(guide.pages.return.leg,'return');
  assert.equal(guide.pages.return.id,'trip-1');
  assert.equal(guide.pages.departure,undefined);
  assert.throws(()=>T.prepareItineraryHandoff(trip(entries),['walk']),error=>error.name==='ItineraryGap'&&error.missing.length===1&&error.missing[0]==='return'&&error.pages.return.leg==='return');
});

test('a return that is not after the itinerary opens that entry instead of being omitted',()=>{
  const entries=remoteEntries().map(item=>item.id==='back'?{...item,dayId:'d1',time:'08:00'}:item);
  const guide=T.itineraryGuidance(trip(entries),['walk']);
  assert.deepEqual(Array.from(guide.missing),['return']);
  assert.equal(guide.pages.return.control,'edit-entry');
  assert.equal(guide.pages.return.itemId,'back');
  assert.equal(guide.pages.return.leg,'return');
});

test('missing departure is asked separately and a service titled like a departure stays out',()=>{
  const entries=[
    entry({id:'pickup',kind:'service',refId:'car',title:'出发接站包车',time:'07:00'}),
    entry({id:'walk',title:'古桥散步',time:'16:10'}),
    entry({id:'back',dayId:'d2',title:'返程回大理',time:'18:00',leg:'return'})
  ];
  const guide=T.itineraryGuidance(trip(entries),['walk','pickup']);
  assert.deepEqual(Array.from(guide.missing),['departure']);
  assert.equal(guide.pages.departure.control,'add-entry');
  assert.equal(guide.pages.departure.leg,'departure');
  assert.throws(()=>T.prepareItineraryHandoff(trip(entries),['pickup']),error=>error.message.includes('付费服务')&&error.name==='Error');
});

test('one local plan uses a v2 LOCAL item and is not marked out of town',()=>{
  const local=trip([entry({id:'walk',title:'田野散步',place:'喜洲'})],{title:'喜洲半日',destinations:['喜洲']});
  const guide=T.itineraryGuidance(local);
  assert.equal(guide.remote,false);
  assert.deepEqual(Array.from(guide.missing),[]);
  const prepared=T.prepareItineraryHandoff(local,['walk']);
  assert.equal(prepared.version,2);
  assert.match(prepared.text,/^bangtask:v2:/);
  const payload=T.decode(prepared.text.slice(12));
  assert.equal(payload.kind,'ITINERARY');
  assert.equal(payload.charge,'FREE');
  assert.equal(payload.items.length,1);
  assert.equal(payload.items[0].tripKind,'LOCAL');
  assert.equal(payload.items[0].leg,undefined);
  assert.equal(payload.departure,undefined);
  assert.equal(payload.return,undefined);
  assert.doesNotMatch(JSON.stringify(payload),/OUT_OF_TOWN/);
});

test('one remote plan without departure or return is not sent',()=>{
  assert.throws(()=>T.prepareItineraryHandoff(trip([entry({id:'walk',title:'古桥散步'})]),['walk']),error=>error.name==='ItineraryGap'&&Array.from(error.missing).includes('departure')&&error.pages.departure.control==='add-entry');
});

test('several local plans use a free v2 handshake without fabricating departure or return',()=>{
  const local=trip([
    entry({id:'walk',title:'田野散步',place:'喜洲'}),
    entry({id:'tea',title:'街边喝茶',time:'11:00',place:'喜洲'})
  ],{title:'喜洲半日',destinations:['喜洲']});
  const prepared=T.prepareItineraryHandoff(local,['walk','tea']);
  assert.equal(prepared.version,2);
  const payload=T.decode(prepared.text.slice(12));
  assert.equal(payload.v,2);
  assert.equal(payload.kind,'ITINERARY');
  assert.equal(payload.charge,'FREE');
  assert.equal(payload.departure,undefined);
  assert.equal(payload.return,undefined);
  assert.ok(payload.items.every(item=>item.tripKind==='LOCAL'&&item.leg==null));
});

test('staying at the destination is local; only a place change is a trip',()=>{
  const spec=trip([
    entry({id:'go',title:'出发去成都',time:'08:00',place:'上海虹桥',leg:'departure'}),
    entry({id:'lane',title:'逛宽窄巷子',time:'15:00',place:'成都'}),
    entry({id:'panda',dayId:'d2',title:'看大熊猫',time:'10:00',place:'成都'}),
    entry({id:'move',dayId:'d2',title:'换城去都江堰',time:'16:00',place:'都江堰'}),
    entry({id:'back',dayId:'d2',title:'返程',time:'20:00',place:'成都东',leg:'return'})
  ],{title:'去成都',destinations:['上海','成都','都江堰']});
  const payload=T.decode(T.prepareItineraryHandoff(spec,['lane','panda','move']).text.slice(12));
  const kind=Object.fromEntries(Array.from(payload.items,item=>[item.title,item.tripKind]));
  assert.equal(kind['逛宽窄巷子'],'LOCAL');
  assert.equal(kind['看大熊猫'],'LOCAL');
  assert.equal(kind['换城去都江堰'],'OUT_OF_TOWN');
  assert.equal(payload.departure.title,'出发去成都');
  assert.equal(payload.return.title,'返程');
  assert.doesNotMatch(JSON.stringify(payload),/price|旅拍|PLAN/);
});

test('itinerary storage keeps departure and return marks and refuses them on a paid service',()=>{
  const plan={routes:[],services:[{id:'photo'}],itinerary:{days,entries:remoteEntries()}};
  const saved=M.validate(plan.itinerary,plan);
  assert.equal(saved.entries.find(item=>item.id==='go').leg,'departure');
  assert.equal(saved.entries.find(item=>item.id==='photo').leg,'');
  const bad=structuredClone(plan.itinerary);
  bad.entries.find(item=>item.id==='photo').leg='departure';
  assert.throws(()=>M.validate(bad,plan),/付费服务/);
});
