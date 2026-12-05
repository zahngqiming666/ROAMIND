import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';

// Real mini-program controllers with mocked wx storage; not WeChat runtime validation.
const root=fileURLToPath(new URL('../miniprogram/',import.meta.url));
function setup(legacy='喜洲'){
 const storage=new Map([['roamind:home:city',legacy]]),gps=[],chosenPlaces=[];
 const wx={getStorageSync:key=>storage.get(key)??'',setStorageSync:(key,value)=>storage.set(key,value),removeStorageSync:key=>storage.delete(key),showToast(){},getLocation:options=>gps.push(options),chooseLocation:options=>chosenPlaces.push(options),getAccountInfoSync:()=>({miniProgram:{envVersion:'develop'}})};
 const modules=new Map(Object.entries({
  'utils/edition-library.js':{scope:()=>'test-user',list:()=>[],fetchFeatured:()=>Promise.resolve({card:null})},
  'utils/field-books.js':{list:()=>[],date:()=>'2026-12-06'},
  'utils/api.js':{key:()=>'test-request'},
  'utils/sidebar.js':{sync(){},toggleRail(){},railStart(){},railFinish(){}},
  'utils/edition-preview.js':true
 }));
 function load(name){
  if(modules.has(name))return modules.get(name);
  const module={exports:{}};
  vm.runInNewContext(readFileSync(path.join(root,name),'utf8'),{module,wx,getApp:()=>({globalData:{apiBase:''}}),require:relative=>load(path.posix.normalize(path.posix.join(path.posix.dirname(name),relative+'.js')))});
  modules.set(name,module.exports);return module.exports;
 }
 function setData(patch,done){for(const [key,value] of Object.entries(patch)){const parts=key.split('.'),last=parts.pop();let target=this.data;for(const part of parts)target=target[part];target[last]=value;}done?.();}
 function market(area){const page=load('utils/market-page.js')(area);page.data=structuredClone(page.data);page.setData=setData;page.stack=[];page.userKey=load('utils/market-model.js').scope(area);page.data.local=true;page.rows=load('utils/market-model.js').demo(area);page.rebuild();return page;}
 function home(){let definition;const name='components/edition-home/index.js';vm.runInNewContext(readFileSync(path.join(root,name),'utf8'),{Component:value=>{definition=value;},wx,require:relative=>load(path.posix.normalize(path.posix.join(path.posix.dirname(name),relative+'.js')))});return {...definition.methods,data:structuredClone(definition.data),setData};}
 return {storage,gps,chosenPlaces,locations:load('utils/location-scope.js'),market,home};
}

test('browsing locations migrate independently and an explicit clear survives a legacy value',()=>{
 const h=setup();assert.equal(h.locations.read('memory'),'喜洲');assert.equal(h.locations.read('service'),'喜洲');
 h.locations.write('service','沙溪');h.locations.write('memory','');
 assert.equal(h.locations.read('memory'),'');assert.equal(h.locations.read('service'),'沙溪');assert.equal(h.storage.get('roamind:home:city'),'喜洲');
 h.storage.set('roamind:home:city','丽江');assert.equal(h.locations.read('memory'),'');assert.equal(h.locations.read('service'),'沙溪');
});

test('memory clear closes its selector while preserving time, day, and service location',()=>{
 const h=setup();h.locations.write('service','沙溪');const page=h.home();Object.assign(page.data,{city:'喜洲',location:true,cityInput:'喜洲',filter:2,selectedDay:'2026-12-05',tab:'books'});
 page.clearCity();assert.equal(page.data.city,'');assert.equal(page.data.location,false);assert.equal(page.data.cityInput,'');assert.equal(page.data.filter,2);assert.equal(page.data.selectedDay,'2026-12-05');assert.equal(page.data.tab,'books');assert.equal(h.locations.read('service'),'沙溪');assert.equal(h.locations.read('memory'),'');
});

test('service selection and clear retain its category and cannot overwrite the memory location',()=>{
 const h=setup();h.locations.write('memory','洱海');const page=h.market('service');page.openLocation();assert.equal(page.data.scene,'place');page.choosePlaceId('shaxi');assert.equal(page.data.placeLabel,'沙溪');
 page.data.activeRail=page.data.rail.find(item=>item.id!=='all').id;const category=page.data.activeRail;page.data.activeSecond='nearby';page.clearLocation();
 assert.equal(page.data.placeLabel,'');assert.equal(page.data.placeId,'');assert.equal(page.data.hasLocation,false);assert.equal(page.data.activeRail,category);assert.equal(page.data.activeSecond,'nearby');assert.equal(h.locations.read('memory'),'洱海');
 h.locations.write('memory','大理');page.rebuild();assert.equal(page.data.placeLabel,'');assert.equal(h.locations.read('service'),'');
});

test('route location clear preserves date, people, duration, budget, sorting, and theme',()=>{
 const h=setup();const page=h.market('tour');Object.assign(page.data.tourFilter,{region:'滇西',include:['喜洲'],exclude:['丽江'],date:'2030-01-05',people:3,period:'3',maxPrice:'5000',sort:'price',theme:'慢游'});page.rebuild();page.openLocation();assert.equal(page.data.heading,'路线位置');
 page.clearLocation();const f=page.data.tourFilter;assert.equal(f.region,'');assert.equal(f.include.length,0);assert.equal(f.exclude.length,0);assert.equal(page.data.hasLocation,false);assert.equal(page.data.scene,'');
 for(const [key,value] of Object.entries({date:'2030-01-05',people:3,period:'3',maxPrice:'5000',sort:'price',theme:'慢游'}))assert.equal(f[key],value,key);
 assert.equal(h.locations.read('memory'),'喜洲');assert.equal(h.locations.read('service'),'喜洲');
 page.data.activePrimary='mine';page.data.activeRail='pending';page.data.activeSecond='dianxi';page.rebuild();page.clearLocation();assert.equal(page.data.activePrimary,'mine');assert.equal(page.data.activeRail,'pending');assert.equal(page.data.activeSecond,'dianxi');
});

test('late GPS and native place results cannot restore a cleared browsing location',()=>{
 const h=setup(),service=h.market('service');service.openLocation();service.locate();assert.equal(h.gps.length,1);service.clearLocation();h.gps[0].success({latitude:26.317,longitude:99.849});h.gps[0].complete();
 assert.equal(service.data.placeLabel,'');assert.equal(service.data.scene,'');assert.equal(service.locating,false);assert.equal(h.locations.read('service'),'');
 const home=h.home();home.openCity();home.locate();assert.equal(h.chosenPlaces.length,1);home.clearCity();h.chosenPlaces[0].success({name:'沙溪古镇'});assert.equal(home.data.city,'');assert.equal(home.data.location,false);assert.equal(h.locations.read('memory'),'');
});
