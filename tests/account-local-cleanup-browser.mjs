import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {browserFixture} from './journey-browser-fixture.mjs';

const f=await browserFixture('account-local-cleanup',4381,{viewport:{width:390,height:844}}),{page}=f;
try{
 await page.route(f.base+'/cleanup-harness',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="zh-CN"><body><main>按账号清理本机数据：真实 IndexedDB 浏览器验收</main></body></html>'}));
 await page.route(f.base+'/account-local-cleanup.js',route=>route.fulfill({contentType:'text/javascript',body:readFileSync(path.join(f.root,'web/account-local-cleanup.js'),'utf8')}));
 await page.goto(f.base+'/cleanup-harness');
 await page.evaluate(async()=>{
  window.cleanup=(await import('/account-local-cleanup.js')).clearLocalAccountData;
  window.cleanupOwner='用户:甲/1';window.cleanupOther='用户:甲/10';
  window.openDb=(name,store,keyPath)=>new Promise((resolve,reject)=>{const r=indexedDB.open(name,1);r.onupgradeneeded=()=>r.result.createObjectStore(store,{keyPath});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
  window.writeRows=async(name,store,keyPath,rows)=>{const db=await window.openDb(name,store,keyPath);try{await new Promise((resolve,reject)=>{const tx=db.transaction(store,'readwrite');for(const row of rows)tx.objectStore(store).put(row);tx.oncomplete=resolve;tx.onerror=tx.onabort=()=>reject(tx.error);});}finally{db.close();}};
  window.readRows=async(name,store,keyPath)=>{const db=await window.openDb(name,store,keyPath);try{return await new Promise((resolve,reject)=>{const r=db.transaction(store,'readonly').objectStore(store).getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}finally{db.close();}};
 });
 await f.step('no existing database remains absent, and invalid owners cannot remove anything',async()=>{
  const result=await page.evaluate(async()=>{
   const before=await indexedDB.databases(),result=await window.cleanup(window.cleanupOwner),after=await indexedDB.databases();
   let invalid='';try{await window.cleanup('');}catch(error){invalid=error.message;}
   return {before:before.map(x=>x.name),after:after.map(x=>x.name),result,invalid};
  });
  assert.deepEqual(result.after,result.before);assert.equal(result.result.stores.records.status,'absent');assert.equal(result.result.stores.media.status,'absent');assert.equal(result.result.complete,true);assert.match(result.invalid,/明确的账号编号/);
 });
 await f.step('real IndexedDB deletes only matching owner rows and Web Storage preserves other/unknown data',async()=>{
  const result=await page.evaluate(async()=>{
   const owner=window.cleanupOwner,other=window.cleanupOther;
   await window.writeRows('youxin-private-records-v1','accounts','owner',[{owner,state:{entities:[{id:'private-a',text:'删除账号的正文'}]}},{owner:other,state:{entities:[{id:'private-b',text:'另一账号的正文'}]}}]);
   await window.writeRows('youxin-private-media-v1','uploads','key',[{key:'a-photo',owner,blob:new Blob(['photo-a'])},{key:'a-audio',owner,blob:new Blob(['audio-a'])},{key:'b-photo',owner:other,blob:new Blob(['preserve-b'])},{key:'unknown-owner',blob:new Blob(['preserve-unknown'])}]);
   for(const id of [owner,other]){
    localStorage.setItem('youxin-private-v1:'+encodeURIComponent(id)+':moment:new',JSON.stringify({owner:id,data:{text:id}}));
    localStorage.setItem('youxin-private-v1:'+encodeURIComponent(id)+':journey:new',JSON.stringify({owner:id,data:{title:id}}));
    localStorage.setItem('youxin:city-lookup-consent:v1:'+id,'true');localStorage.setItem('youxin:assistant-read:v1:'+id,'last-read');
    sessionStorage.setItem('youxin-dialogue-v2:'+id,JSON.stringify({messages:[id]}));
   }
   localStorage.setItem('youxin-trip-draft','未知账号的旧草稿');localStorage.setItem('youxin:public-config:v1','public');sessionStorage.setItem('yx-token','no-known-owner');sessionStorage.setItem('youxin-journey-copy-return','#journey-copy/unknown');
   sessionStorage.setItem('youxin-service-intent',JSON.stringify({_owner:owner,service_type:'photo'}));
   const result=await window.cleanup(owner);
   const accounts=await window.readRows('youxin-private-records-v1','accounts','owner'),uploads=await window.readRows('youxin-private-media-v1','uploads','key');
   return {result,accounts,uploads:await Promise.all(uploads.map(async row=>({key:row.key,owner:row.owner,blob:await row.blob.text()}))),local:{...localStorage},session:{...sessionStorage}};
  });
  assert.equal(result.result.complete,true);assert.equal(result.result.stores.records.deleted,1);assert.equal(result.result.stores.media.deleted,2);assert.equal(result.result.stores.localStorage.deleted,4);assert.equal(result.result.stores.sessionStorage.deleted,2);
  assert.equal(result.accounts.length,1);assert.equal(result.accounts[0].owner,'用户:甲/10');assert.equal(result.accounts[0].state.entities[0].text,'另一账号的正文');
  assert.deepEqual(result.uploads.map(x=>[x.key,x.blob]),[['b-photo','preserve-b'],['unknown-owner','preserve-unknown']]);
  assert.equal(Object.keys(result.local).filter(key=>key.startsWith('youxin-private-v1:')).length,2);assert.equal(result.local['youxin-trip-draft'],'未知账号的旧草稿');assert.equal(result.local['youxin:public-config:v1'],'public');assert.equal(result.session['yx-token'],'no-known-owner');assert.equal(result.session['youxin-journey-copy-return'],'#journey-copy/unknown');assert.ok(result.session['youxin-dialogue-v2:用户:甲/10']);assert.ok(!('youxin-service-intent' in result.session));
 });
 await f.step('unowned, conflicting and other-account intents stay untouched while repeated cleanup is idempotent',async()=>{
  const result=await page.evaluate(async()=>{
   const variants=['not-json',JSON.stringify({service_type:'photo'}),JSON.stringify({_owner:window.cleanupOther}),JSON.stringify({_owner:window.cleanupOwner,owner:window.cleanupOther})],preserved=[];
   for(const raw of variants){sessionStorage.setItem('youxin-service-intent',raw);await window.cleanup(window.cleanupOwner);preserved.push(sessionStorage.getItem('youxin-service-intent')===raw);}
   sessionStorage.setItem('youxin-service-intent',JSON.stringify({owner:window.cleanupOwner}));const one=await window.cleanup(window.cleanupOwner),two=await window.cleanup(window.cleanupOwner);return {preserved,one,two};
  });
  assert.ok(result.preserved.every(Boolean));assert.equal(result.one.stores.sessionStorage.deleted,1);assert.ok(Object.values(result.two.stores).every(store=>store.deleted===0));
 });
 await f.step('API refusal is reported with completed-store results and never claims all data was cleared',async()=>{
  const result=await page.evaluate(async()=>{
   const owner=window.cleanupOwner;await window.writeRows('youxin-private-records-v1','accounts','owner',[{owner,state:{entities:[{text:'待清理'}]}}]);
   const key='youxin-private-v1:'+encodeURIComponent(owner)+':moment:new';localStorage.setItem(key,JSON.stringify({owner,data:{text:'拒绝删除时保留'}}));
   const refusing={get length(){return localStorage.length;},key:index=>localStorage.key(index),getItem:key=>localStorage.getItem(key),removeItem:()=>{throw new DOMException('测试：存储权限被拒绝','SecurityError');}};
   let failure;try{await window.cleanup(owner,{indexedDB,localStorage:refusing,sessionStorage});}catch(error){failure={code:error.code,result:error.result};}
   const accounts=await window.readRows('youxin-private-records-v1','accounts','owner'),preserved=localStorage.getItem(key);const retried=await window.cleanup(owner);return {failure,accounts,preserved,retried};
  });
  assert.equal(result.failure.code,'LOCAL_ACCOUNT_CLEANUP_PARTIAL');assert.equal(result.failure.result.complete,false);assert.equal(result.failure.result.stores.records.status,'cleared');assert.equal(result.failure.result.stores.records.deleted,1);assert.equal(result.failure.result.stores.localStorage.status,'failed');assert.match(result.failure.result.stores.localStorage.message,/权限被拒绝/);assert.ok(result.preserved);assert.equal(result.accounts.length,1);assert.equal(result.retried.complete,true);
 });
 await f.step('missing IndexedDB and unavailable Storage are explicit partial failures without touching other accounts',async()=>{
  const result=await page.evaluate(async()=>{
   let error;try{await window.cleanup(window.cleanupOwner,{indexedDB:null,localStorage:null,sessionStorage});}catch(value){error={code:value.code,result:value.result};}
   const accounts=await window.readRows('youxin-private-records-v1','accounts','owner'),uploads=await window.readRows('youxin-private-media-v1','uploads','key');return {error,accounts:accounts.map(x=>x.owner),uploads:uploads.map(x=>x.key)};
  });
  assert.equal(result.error.code,'LOCAL_ACCOUNT_CLEANUP_PARTIAL');assert.equal(result.error.result.stores.records.status,'failed');assert.equal(result.error.result.stores.media.status,'failed');assert.equal(result.error.result.stores.localStorage.status,'failed');assert.equal(result.error.result.stores.sessionStorage.status,'cleared');assert.deepEqual(result.accounts,['用户:甲/10']);assert.deepEqual(result.uploads,['b-photo','unknown-owner']);
 });
 await f.step('browser logout stays signed out after refresh under the fixed local session cookie',async()=>{
  await page.goto(f.base+'/#profile-settings');await page.locator('[data-action=logout]').waitFor();await page.locator('[data-action=logout]').click();await page.waitForURL(/#login$/);await page.reload();await page.locator('#login-form').waitFor();
  const response=await f.context.request.get(f.base+'/api/v1/me');assert.equal(response.status(),401);await page.goto(f.base+'/#profile');await page.locator('.pt-signed-out').waitFor();assert.equal(await page.locator('.pt-card[data-journey-id]').count(),0);
 });
 await f.finish();console.log(JSON.stringify({passed:true,evidence:f.directory,checks:f.report.checks.length}));
}catch(error){f.report.error=error.stack;await f.close();throw error;}
