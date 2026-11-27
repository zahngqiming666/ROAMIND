import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function load(name,wx){
 const box={exports:{}};let source;
 try{source=fs.readFileSync(new URL('../miniprogram/utils/'+name+'.js',import.meta.url),'utf8')}catch{}
 assert.equal(typeof source,'string',name+' native module must exist');
 vm.runInNewContext(source,{module:box,require:n=>load(n.replace('./',''),wx),wx,Intl,Date,console,getApp:()=>wx.__app||({globalData:{}})});
 return box.exports;
}
function fixture(options={}){
 const store=options.store||new Map(),calls=[],routes=[];let serial=0,owner=options.owner||'u1',offline=false;
 const wx={__app:{globalData:{token:'session-u1',customer:{id:owner}}},getStorageSync:k=>store.get(k),setStorageSync:(k,v)=>store.set(k,JSON.parse(JSON.stringify(v))),removeStorageSync:k=>store.delete(k),showModal:o=>o.success({confirm:true}),switchTab:o=>routes.push(['tab',o.url]),navigateTo:o=>routes.push(['page',o.url]),showToast(){}};
 const api={key:()=>`op${++serial}`,request:async(path,method='GET',body,auth,retry,key)=>{
  if(offline)throw Error('网络连接失败');if(path==='/journeys/sync'){const [kind,action]=body.action.split('.'),route=kind==='journey'?'/journeys'+(body.entity_id?'/'+body.entity_id:''):action==='create'?'/journeys/'+body.journey_id+'/moments':'/moments/'+body.entity_id;const result=await api.request(route,action==='create'?'POST':action==='update'?'PATCH':'DELETE',body.payload,auth,retry,key);return {op_id:body.op_id,status:'applied',...(action==='delete'?{deleted:true,id:body.entity_id}:{item:{...result.item,...(kind==='moment'&&action==='create'?{journey_id:body.journey_id}:{}),id:body.entity_id||result.item.id,version:(body.payload.version||0)+1}})}}calls.push({path,method,body,key});if(path==='/me')return {customer:{id:owner}};
  const custom=await options.request?.(path,method,body,key);if(custom!==undefined)return custom;
  if(path.startsWith('/journeys?'))return {items:[],next_cursor:null};
  if(path==='/journeys'&&method==='POST')return {item:{id:'j1',customer_id:owner,version:1,...body}};
  if(path==='/journeys/j1')return {item:{id:'j1',customer_id:owner,title:'随手记',timezone:'Asia/Shanghai',version:1},role:'owner'};
  if(path.startsWith('/journeys/j1/moments')&&method==='POST')return {item:{id:'m1',author_id:owner,version:1,recorded_at:'2026-11-05T00:00:00Z',...body}};
  if(path.includes('/moments'))return {items:[],next_cursor:null};
  return {item:{id:'j1',customer_id:owner,version:1,...body}};
 }};
 const mount=(mode='moments')=>{const factory=load('journeys',wx);assert.equal(typeof factory,'function');const p=factory(mode,api);p.data=JSON.parse(JSON.stringify(p.data));p.setData=function(patch){for(const [key,value]of Object.entries(patch)){const parts=key.split('.');let target=this.data;for(const part of parts.slice(0,-1))target=target[part];target[parts.at(-1)]=value}};p.options={};return p};
 return {store,calls,wx,api,mount,routes,setOwner:v=>{owner=v;wx.__app.globalData.customer={id:v}},setOffline:v=>offline=v};
}
const input=(p,field,value)=>p.input({currentTarget:{dataset:{field}},detail:{value}});

test('native floating dock hides for a real retained draft and reappears after local text save',async()=>{
 const f=fixture(),p=f.mount(),dock=[];p.getTabBar=()=>({setData:patch=>dock.push(patch)});await p.load();p.newMoment();assert.equal(dock.at(-1).hidden,true);input(p,'text','抽屉里的一句话');await p.closeComposer();assert.equal(dock.at(-1).hidden,false);assert.equal(f.store.get('youxin:journey-draft:v1:u1').form.text,'抽屉里的一句话');p.restoreDraft();assert.equal(dock.at(-1).hidden,true);await p.saveMoment();assert.equal(p.data.view,'library');assert.equal(dock.at(-1).hidden,false);assert.equal(p.offline().items('moment')[0].text,'抽屉里的一句话');
});

test('actual private moment request completing after hide does not open or retain late detail',async()=>{
 let finish;const f=fixture({request:path=>path==='/moments/m-hidden'?new Promise(resolve=>finish=resolve):undefined}),p=f.mount();await p.load();const pending=p.openMoment({currentTarget:{dataset:{id:'m-hidden'}}});while(!finish)await Promise.resolve();p.onHide();finish({item:{id:'m-hidden',author_id:'u1',journey_id:'j1',version:1,text:'不能迟到打开',media_ids:[]}});await pending;assert.equal(p.data.view,'library');assert.equal(p.data.selectedMoment,null);assert.equal(p.data.detailMedia.length,0);
});

test('native archive opens for a user without orders and exposes only actual private data',async()=>{
 const f=fixture(),p=f.mount();await p.load();assert.equal(p.data.accountId,'u1');assert.equal(p.data.error,'');assert.deepEqual([...p.data.moments],[]);
 assert(f.calls.some(x=>x.path==='/moments?limit=20'));assert(!f.calls.some(x=>/orders|trip-requests/.test(x.path)));
});
test('light record creates one private default Journey and retry preserves operation ids and original text',async()=>{
 let fail=true;const f=fixture({request:(path,method)=>{if(method==='POST'&&path.endsWith('/moments')&&fail)throw Error('网络暂时不可用')}}),p=f.mount();
 await p.load();p.newMoment();input(p,'text','  风很好\n今天不赶路。  ');await p.saveMoment();
 assert.match(p.offline().status().error,/网络/);assert.equal(p.data.view,'library');assert.equal(p.offline().items('moment')[0].text,'  风很好\n今天不赶路。  ');assert(f.store.size>0);
 fail=false;await p.syncQueue();const journeyCreates=f.calls.filter(x=>x.path==='/journeys'&&x.method==='POST'),writes=f.calls.filter(x=>x.path.endsWith('/moments')&&x.method==='POST');
 assert.equal(journeyCreates.length,1);assert.equal(writes.length,2);assert.equal(writes[0].key,writes[1].key);assert.equal(writes[1].body.text,'  风很好\n今天不赶路。  ');assert.equal(writes[1].body.visibility,'private');assert.equal(f.store.has('youxin:journey-draft:v1:u1'),false);
});
test('restart recovers account-scoped drafts and switching identity never shows previous content',async()=>{
 const f=fixture(),p=f.mount();await p.load();p.newMoment();input(p,'text','只属于第一个账号');
 const same=f.mount();await same.load();assert.equal(same.data.draftAvailable,true);same.restoreDraft();assert.equal(same.data.form.text,'只属于第一个账号');
 f.setOwner('u2');await same.load();assert.equal(same.data.accountId,'u2');assert.equal(same.data.draftAvailable,false);assert.notEqual(same.data.form.text,'只属于第一个账号');assert.equal(same.data.view,'library');
});
test('unknown and partial dates remain explicit and edits carry current version without overwriting original_text',async()=>{
 const f=fixture(),p=f.mount();await p.load();p.data.selectedMoment={id:'m8',journey_id:'j1',author_id:'u1',version:4,text:' 原来的话 ',original_text:'最初原文',emotion:null,time_precision:'unknown',local_date:null,timezone:'Asia/Shanghai',companions:[],place:null};
 p.editMoment();input(p,'text',' 新补记 ');await p.saveMoment();const call=f.calls.find(x=>x.path==='/moments/m8'&&x.method==='PATCH');assert.equal(call.body.version,4);assert.equal(call.body.time_precision,'unknown');assert.equal(call.body.local_date,null);assert.equal(call.body.occurred_at,null);assert(!('original_text'in call.body));
});
test('version conflict preserves the queued local version for deliberate recovery',async()=>{
 const f=fixture({request:(path,method)=>{if(method==='PATCH')throw Object.assign(Error('记录已更新，请刷新后重试'),{status:409})}}),p=f.mount();await p.load();p.data.selectedMoment={id:'m8',author_id:'u1',version:2,text:'以前',time_precision:'day',local_date:'2026-10-01',timezone:'Asia/Shanghai',companions:[]};p.editMoment();input(p,'text','本机修改');await p.saveMoment();assert.equal(p.data.view,'library');assert.equal(p.offline().status().jobs[0].payload.text,'本机修改');assert.equal(p.offline().status().jobs[0].status,'conflict');assert(f.store.size>0);
});
test('native timeline applies day filtering and appends cursor pages without duplicate moments',async()=>{
 const f=fixture({request:(path)=>{if(path.startsWith('/journeys/j1/moments'))return path.includes('cursor=')?{items:[{id:'m1',text:'一'},{id:'m2',text:'二'}],next_cursor:null}:{items:[{id:'m1',text:'一'}],next_cursor:'next|cursor'}}}),p=f.mount('journeys');await p.load();await p.openJourney({currentTarget:{dataset:{id:'j1'}}});await p.filterDay({detail:{value:'2026-12-31'}});await p.loadMore();assert.equal(p.data.moments.length,2);assert(f.calls.some(x=>x.path.includes('day=2026-12-31')&&x.path.includes('cursor=next%7Ccursor')));
});
test('container deletion uses its version and preserves access to personal orphan records',async()=>{
 const f=fixture({request:(path)=>path==='/moments?limit=20'?{items:[{id:'own',author_id:'u1',journey_id:null,text:'我的片刻'}],next_cursor:null}:undefined}),p=f.mount('journeys');await p.load();await p.openJourney({currentTarget:{dataset:{id:'j1'}}});await p.deleteJourney();const call=f.calls.find(x=>x.method==='DELETE'&&x.path==='/journeys/j1');assert.equal(call.body.version,1);assert.match(p.data.notice,/个人记录.*保留/);const own=f.mount();await own.load();assert.equal(own.data.moments[0].id,'own');
});
test('native prevents editing another author and does not pretend a failed local draft write succeeded',async()=>{
 const f=fixture(),p=f.mount();await p.load();p.data.selectedMoment={id:'other',author_id:'u2',text:'别人'};p.editMoment();assert.notEqual(p.data.view,'moment-form');assert.match(p.data.error,/作者/);
 f.wx.setStorageSync=()=>{throw Error('容量已满')};p.newMoment();input(p,'text','仍在编辑器');assert.match(p.data.draftNotice,/未能/);assert.equal(p.data.form.text,'仍在编辑器');
});
test('navigation follows current four tabs and preserves all former tab destinations',()=>{
 const f=fixture(),nav=load('navigation',f.wx);for(const path of ['/pages/journey/journey','/pages/journeys/journeys','/pages/tours-home/tours-home','/pages/services-home/services-home','/pages/home/home','/pages/profile/profile','/pages/trips/trips','/pages/discover/discover','/pages/assistant/assistant'])nav.go(path);
 assert.deepEqual(f.routes.map(x=>x[0]),['tab','page','tab','tab','page','page','page','page','page']);
 const app=JSON.parse(fs.readFileSync(new URL('../miniprogram/app.json',import.meta.url),'utf8'));
 assert.deepEqual(app.tabBar.list.map(x=>'/'+x.pagePath),Array.from(nav.tabs));assert(app.pages.includes('pages/trips/trips'));assert(app.pages.includes('pages/assistant/assistant'));
});
test('editing an orphan Moment saves successfully without trying to reopen a deleted Journey',async()=>{
 const f=fixture({request:path=>{if(path==='/journeys/deleted')throw Error('旅程不存在')}}),p=f.mount();await p.load();
 p.data.selectedMoment={id:'orphan',journey_id:'deleted',author_id:'u1',version:3,text:'仍属于我',time_precision:'unknown',local_date:null,timezone:'UTC',companions:[]};
 p.editMoment();input(p,'text','退出以后仍能补记');await p.saveMoment();assert.equal(p.data.error,'');assert.equal(p.data.view,'library');assert.equal(f.calls.some(x=>x.path==='/journeys/deleted'),false);
});
test('new book can be created while a different draft stays recoverable',async()=>{
 const f=fixture(),p=f.mount();await p.load();p.newMoment();input(p,'text','不能被另一个新建动作覆盖');await p.back();p.newJourney();assert.equal(p.data.view,'journey-form');input(p,'title','给今天的手账');await p.saveJourney();assert.equal(p.data.view,'detail');await p.back();p.restoreDraft();assert.equal(p.data.view,'moment-form');assert.equal(p.data.form.text,'不能被另一个新建动作覆盖');
});
test('account changed before save blocks all mutations of the previous private draft',async()=>{
 const f=fixture(),p=f.mount();await p.load();p.newMoment();input(p,'text','账号一的记录');f.setOwner('u2');await p.saveMoment();assert.equal(p.data.accountId,'u2');assert.match(p.data.error,/账号已切换/);assert.equal(f.calls.filter(x=>x.method!=='GET').length,0);assert.notEqual(p.data.form.text,'账号一的记录');
});
test('text-only native edits preserve existing location metadata and coordinates',async()=>{
 const f=fixture(),p=f.mount();await p.load();const place={name:'河边',country:'日本',region:'京都',source:'manual',address:'自己的地点说明',latitude:35,longitude:135};
 p.data.selectedMoment={id:'located',author_id:'u1',version:2,text:'初记',place,time_precision:'day',local_date:'2026-11-05',timezone:'Asia/Tokyo',companions:[]};p.editMoment();input(p,'text','后来补的一句');await p.saveMoment();const write=f.calls.find(x=>x.path==='/moments/located'&&x.method==='PATCH');assert.deepEqual(JSON.parse(JSON.stringify(write.body.place)),place);
});
test('late private detail response is discarded after the native account changes',async()=>{
 let release;const gate=new Promise(resolve=>release=resolve);const f=fixture({request:path=>path==='/journeys/old-private'?gate:undefined}),p=f.mount();await p.load();
 const pending=p.openJourney({currentTarget:{dataset:{id:'old-private'}}});f.setOwner('u2');await p.load();release({item:{id:'old-private',customer_id:'u1',title:'前一个账号的私人标题'},role:'owner'});await pending;
 assert.equal(p.data.accountId,'u2');assert.equal(p.data.journey,null);assert.equal(JSON.stringify(p.data).includes('前一个账号的私人标题'),false);
});

test('native controller saves offline, closes and reopens the account queue, then maps Journey before Moment',async()=>{
 const f=fixture(),p=f.mount();await p.load();f.setOffline(true);await p.load();assert.equal(p.data.offline,true);p.newJourney();input(p,'title','没有网络的一程');await p.saveJourney();assert.match(p.data.notice,/本机/);assert.equal(p.data.view,'detail');const localJourney=p.offline().items('journey').find(x=>x.title==='没有网络的一程').id;await p.openJourney({currentTarget:{dataset:{id:localJourney}}});p.newMoment();input(p,'text','  离线写的原话  ');await p.saveMoment();assert.equal(p.offline().status().pending,2);
 const reopened=f.mount();await reopened.load();assert.equal(reopened.data.offline,true);assert.equal(reopened.data.moments[0].text,'  离线写的原话  ');assert.equal(reopened.data.moments[0].journey_id,localJourney);f.setOffline(false);reopened.setData({offline:false});await reopened.syncQueue();assert.equal(reopened.offline().status().pending,0);assert.equal(reopened.offline().items('moment')[0].journey_id,'j1');
});
test('offline restart refuses cached identity when the session is missing or belongs to another account',async()=>{
 const f=fixture(),p=f.mount();await p.load();p.newMoment();input(p,'text','旧账号的私密草稿');f.wx.__app.globalData.token='';f.setOffline(true);const signedOut=f.mount();await signedOut.load();assert.equal(signedOut.data.accountId,'');assert.equal(signedOut.data.draftAvailable,false);assert.equal(signedOut.data.moments.length,0);
 f.wx.__app.globalData.token='session-u2';f.wx.__app.globalData.customer={id:'u2'};const other=f.mount();await other.load();assert.equal(other.data.accountId,'');assert.equal(other.data.draftAvailable,false);
});

test('import requires explicit time precision and confirmation and never substitutes today or file modification time',async()=>{const f=fixture(),p=f.mount();await p.load();p.newImportMoment();assert.equal(p.data.form.time_precision,'unknown');assert.equal(p.data.form.local_date,'');input(p,'text','导入文件旁独立写的文字');await p.saveMoment();assert.match(p.data.error,/确认/);assert.equal(f.calls.some(x=>x.method==='POST'&&x.path.endsWith('/moments')),false);p.pickPrecision({detail:{value:0}});assert.equal(p.data.form.local_date,'');input(p,'local_date','2004-02-29');p.confirmImportTime({detail:{value:['confirmed']}});input(p,'timezone','Asia/Shanghai');assert.equal(p.data.importConfirmed,false);p.confirmImportTime({detail:{value:['confirmed']}});await p.saveMoment();const body=f.calls.find(x=>x.method==='POST'&&x.path.endsWith('/moments')).body;assert.equal(body.local_date,'2004-02-29');assert.equal(body.time_precision,'day');assert.equal(body.text,'导入文件旁独立写的文字')});
test('import confirmation and unknown date survive an owner-scoped draft restart without affecting ordinary recording defaults',async()=>{const f=fixture(),p=f.mount();await p.load();p.newImportMoment();input(p,'text','导入时间不详');p.confirmImportTime({detail:{value:['confirmed']}});const restored=f.mount();await restored.load();restored.restoreDraft();assert.equal(restored.data.importMode,true);assert.equal(restored.data.importConfirmed,true);assert.equal(restored.data.form.time_precision,'unknown');await restored.saveMoment();const body=f.calls.find(x=>x.method==='POST'&&x.path.endsWith('/moments')).body;assert.equal(body.local_date,null);assert.equal(body.time_precision,'unknown');restored.newMoment();assert.equal(restored.data.importMode,false);assert.equal(restored.data.form.time_precision,'exact')});


test('native creating a book opens its detail, and the assistant can be entered explicitly',async()=>{const f=fixture(),p=f.mount();await p.load();p.newJourney();input(p,'title','新的一程');await p.saveJourney();assert.equal(p.data.view,'detail');assert.equal(p.data.journey.id,'j1');assert.equal(f.routes.length,0);const count=f.routes.length;await p.openJourney({currentTarget:{dataset:{id:'j1'}}});p.editJourney();input(p,'title','改个名字');await p.saveJourney();assert.equal(f.routes.length,count);p.setData({journey:{id:'j1',customer_id:'u1'}});p.openJourneyDialogue();assert.equal(f.routes.at(-1)[1],'/pages/assistant/assistant?journey_id=j1');});

test('first launch offline preserves a guest Moment, draft and private archive across restart without any account requests', async()=>{
 const f=fixture();
 f.wx.__app.globalData={token:'',customer:null};
 let p=f.mount();
 await p.load(); assert.equal(p.data.guest,true);
 p.newMoment(); input(p,'text','下班路上看见一盏灯');
 const staged=f.mount();await staged.load();assert.equal(staged.data.draftAvailable,true);
 staged.restoreDraft();assert.equal(staged.data.form.text,'下班路上看见一盏灯');await staged.saveMoment();
 assert.equal(staged.data.error,'');
 p=f.mount();await p.load();assert.equal(p.data.moments.length,1);
 assert.equal(p.data.moments[0].text,'下班路上看见一盏灯');
 p.guestSearch({detail:{value:'路上'}});assert.equal(p.data.moments.length,1);
 p.guestSearch({detail:{value:'不存在的地点'}});assert.equal(p.data.moments.length,0);
 assert.equal(f.calls.length,0);
 f.wx.__app.globalData={token:'session-u1',customer:{id:'u1'}};
 await p.load();assert(!p.data.moments.some(m=>m.text==='下班路上看见一盏灯'));
 assert(!f.calls.some(c=>c.method==='POST'));
});

test('native JPEG suggestions are inert until explicitly applied and an unselected photo cannot modify the draft',async()=>{
 const f=fixture(),p=f.mount();await p.load();p.newImportMoment();
 const candidate={date:'2024-02-29',clock:'11:22:33',offset:'+08:00',latitude:-12.5,longitude:-30.25};
 p.media=()=>({items:()=>[{localId:'chosen',photoCandidate:candidate}]});
 const event=kind=>({currentTarget:{dataset:{id:'chosen',kind}}});
 p.usePhotoCandidate(event('gps'));assert.equal(p.data.form.latitude,'');
 p.draft.selectedMedia=['chosen'];p.data.form.companions='自己';p.data.form.timezone='UTC';
 assert.equal(p.data.form.time_precision,'unknown');p.usePhotoCandidate(event('clock'));assert.equal(p.data.form.time_precision,'unknown');
 p.usePhotoCandidate(event('day'));assert.equal(p.data.form.local_date,'2024-02-29');assert.equal(p.data.form.latitude,'');
 p.data.form.timezone='Asia/Shanghai';p.usePhotoCandidate(event('clock'));assert.equal(p.data.form.occurred_at,'2024-02-29T03:22:33.000Z');
 p.usePhotoCandidate(event('gps'));assert.equal(p.data.form.longitude,'-30.25');assert.equal(p.data.form.companions,'自己');assert.equal(p.draft.importConfirmed,false);
});
test('guest books with identical names remain separate after restart and keep their selected attachments scoped', async()=>{
 const f=fixture();
 f.wx.__app.globalData={token:'',customer:null};
 const p=f.mount();
 await p.load();
 p.newJourney();
 input(p,'title','  ');
 await p.saveJourney();
 assert.equal(p.data.view,'journey-form');
 assert.equal(p.data.bookTitleValid,false);
 assert.match(p.data.error,/名称/);
 input(p,'title','春天');
 await p.saveJourney();
 const first=p.data.journey.id;
 p.newMoment();
 input(p,'text','第一本的片刻');
 await p.saveMoment();
 assert.equal(p.data.view,'detail');
 assert.equal(p.data.journey.id,first);
 assert.equal(p.data.moments[0].journey_id,first);
 await p.back();
 p.newJourney();
 input(p,'title','春天');
 await p.saveJourney();
 const second=p.data.journey.id;
 assert.notEqual(second,first);
 assert.equal(p.data.moments.length,0);
 const reopened=f.mount();
 await reopened.load();
 await reopened.fetchJourney(first);
 assert.equal(reopened.data.moments.length,1);
 assert.equal(reopened.data.moments[0].text,'第一本的片刻');
 await reopened.fetchJourney(second);
 assert.equal(reopened.data.moments.length,0);
});

test('development demonstration settings are local, opt-in and inactive in trial and release builds',()=>{
 const {demoEnabled,LOCAL_DEMO_KEY}=load('product-mode',{});
 for(const stage of ['develop','trial','release']){
  for(const opted of [true,false,'true',undefined]){
   const wx={getAccountInfoSync:()=>({miniProgram:{envVersion:stage}}),getStorageSync:key=>key===LOCAL_DEMO_KEY&&opted};
   assert.equal(demoEnabled(wx),stage==='develop'&&opted===true);
  }
 }
 assert.equal(demoEnabled({}),false);
});
