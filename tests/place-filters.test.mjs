import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source=fs.readFileSync(new URL('../mobile-review/place-picker.js',import.meta.url),'utf8');
const key='roamind.review.place.v2',legacy='roamind.review.place.v1';
const place=(id,name,source='manual')=>({id,name,source});
const empty=()=>({selected:null,recent:[]});
function runtime(data=new Map(),failWrites=false){
 const events=new Map(),window={addEventListener:(name,fn)=>events.set(name,fn)};
 const localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>{if(failWrites)throw Error('QuotaExceeded');data.set(k,String(v))}};
 vm.runInNewContext(source,{window,localStorage});
 return {api:window.PlacePicker,data,storage:v=>events.get('storage')(v)};
}

test('legacy location migrates only to memory and an explicit clear never resurrects it',()=>{
 const data=new Map([[legacy,JSON.stringify({home:place('dali','大理','geo'),recent:[place('dali','大理','geo')]})]]);
 const {api}=runtime(data);assert.equal(api.current('memory').id,'dali');assert.equal(api.current('service'),null);assert.equal(api.currentLocation(),null);
 assert.equal(api.clear('memory'),true);const reopened=runtime(data).api;
 assert.equal(reopened.current('memory'),null);assert.equal(reopened.current('service'),null);assert.equal(reopened.currentLocation(),null);assert.ok(data.has(legacy));
});

test('memory location matches actual recorded places without treating book or trip destinations as locations',()=>{
 const data=new Map([[key,JSON.stringify({version:2,memory:{selected:place('shaxi','沙溪'),recent:[]},service:empty()})]]),{api}=runtime(data);
 assert.equal(api.matchesMoment({place:'玉津桥',trip:'unrelated'}),true);
 assert.equal(api.matchesMoment({place:{name:'沙溪古镇',city:'大理'}}),true);
 assert.equal(api.matchesMoment({place:'上海',trip:'shaxi',destinations:['沙溪']}),false);
 assert.equal(api.matchesMoment({trip:'shaxi',bookId:'shaxi'}),false);
 api.clear('memory');assert.equal(api.matchesMoment({place:''}),true);
});

test('service filters use their own city, including regional sub-places, and clearing memory leaves them intact',()=>{
 const data=new Map([[key,JSON.stringify({version:2,memory:{selected:place('snow','丽江城区与玉龙周边'),recent:[]},service:{selected:place('dali','大理'),recent:[]}})]]),{api}=runtime(data);
 let memories=0,services=0;api.subscribe('memory',()=>memories++);api.subscribe('service',()=>services++);
 assert.equal(api.matchesService({city:'dianxi',place:'喜洲院落'}),true);assert.equal(api.matchesService({city:'shaxi',place:'寺登街'}),true);
 assert.equal(api.matchesService({city:'snow',place:'玉湖村'}),false);assert.equal(api.matchesService({city:'上海',place:'外滩'}),false);
 api.clear('memory');assert.equal(api.current('service').id,'dali');assert.equal(memories,1);assert.equal(services,0);
});

test('cross-window changes notify only the changed filter and persistent data cannot seed a companion reference',()=>{
 const initial={version:2,memory:empty(),service:{selected:place('snow','丽江城区与玉龙周边'),recent:[]},companion:{selected:place('shanghai','上海'),recent:[]}};
 const {api,storage}=runtime(new Map([[key,JSON.stringify(initial)]]));let memories=0,services=0;api.subscribe('memory',()=>memories++);api.subscribe('service',()=>services++);
 storage({key,newValue:JSON.stringify({...initial,memory:{selected:place('dali','大理'),recent:[]}})});
 assert.equal(api.current('memory').id,'dali');assert.equal(api.current('service').id,'snow');assert.equal(memories,1);assert.equal(services,0);assert.equal(api.currentLocation(),null);
});

test('a failed filter write preserves the previous choice, and unknown scopes cannot clear another page',()=>{
 const data=new Map([[key,JSON.stringify({version:2,memory:{selected:place('dali','大理'),recent:[]},service:empty()})]]),{api}=runtime(data,true);
 let notices=0;api.subscribe('memory',()=>notices++);assert.equal(api.clear('memory'),false);assert.equal(api.current('memory').id,'dali');assert.equal(notices,0);
 assert.throws(()=>api.clear('tour'),/未知的位置范围/);assert.equal(api.current('memory').id,'dali');
});
