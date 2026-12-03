import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

import vm from 'node:vm';


const source=readFileSync(new URL('../miniprogram/utils/edition-library.js',import.meta.url),'utf8');
const book=JSON.parse(readFileSync(new URL('../mobile-review/demo-share.json',import.meta.url),'utf8'));
function fixture(){
  const data=new Map(),app={globalData:{apiBase:''}},calls=[];
  const ctx={owner:'guest',mode:'develop',response:null,failure:null};
  const wx={getAccountInfoSync:()=>({miniProgram:{envVersion:ctx.mode}}),getStorageSync:k=>structuredClone(data.get(k)),setStorageSync:(k,v)=>data.set(k,structuredClone(v))};
  const api={key:()=>String(data.size),request:async path=>{calls.push(path);if(ctx.failure)throw ctx.failure;return ctx.response;}};
  const lib={exports:{}};
  vm.runInNewContext(source,{module:lib,wx,getApp:()=>app,require:name=>({
    './account-cache':{boundOwner:()=>ctx.owner,blockedKey:id=>'blocked:'+id},
    './connection':{guestOwner:()=>''},'./api':api,'./edition-preview':true
  })[name]});
  return {library:lib.exports,ctx,app,calls,data};
}
test('offline edition is available in a preview and a configured publisher controls withdrawn revisions',async()=>{
  const {library,ctx,app,calls}=fixture();
  assert.equal((await library.fetchFeatured()).card.local,true);
  ctx.mode='release';assert.equal((await library.fetchFeatured()).card,null);
  ctx.mode='develop';app.globalData.apiBase='https://travel.example';ctx.response={item:null};
  assert.equal((await library.fetchFeatured()).card,null);
  assert.equal((await library.fetchFeatured({local:true})).card,null);
  assert.equal(calls.at(-1),'/travel/featured-journal?revision=0');
  ctx.failure=Error('offline');await assert.rejects(library.fetchFeatured(),/offline/);
  ctx.failure=null;ctx.response={item:book,revision:7};
  const result=await library.fetchFeatured({revision:7});
  assert.equal(result.card.title,'滇西慢行');assert.equal(library.bookPath(result.card),'/folio/read?revision=7');
});
test('copy persists just the two-day itinerary, includes unscheduled services and isolates owner edits',()=>{
  const {library,ctx}=fixture();
  const s={book,key:'demo:1'},before=JSON.stringify(book);
  const p=library.copy(s);
  assert.equal(p.itinerary.days.length,2);assert.equal(p.itinerary.entries.length,9);
  assert.equal(p.itinerary.entries.filter(x=>!x.dayId).length,1);
  assert.equal(p.routes.length,2);assert.equal(p.services.length,2);
  assert.equal(p.services[0].priceHint,undefined);assert.equal(p.pages,undefined);assert.equal(p.startDate,'');
  p.itinerary.entries[0].note='早点出发';
  const updated=library.save('guest',p);assert.equal(updated.changed,1);
  assert.equal(library.copy(s).itinerary.entries[0].note,'早点出发');
  assert.equal(library.list().length,1);assert.equal(JSON.stringify(book),before);
  assert.throws(()=>library.save('guest',p),/新修改/);
  ctx.owner='different';assert.equal(library.list().length,0);assert.throws(()=>library.save('guest',updated),/切换/);
});

