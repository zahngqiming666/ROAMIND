import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {browserFixture} from './journey-browser-fixture.mjs';
const f=await browserFixture('account-deletion-browser',4384,{viewport:{width:390,height:844}}),{page}=f;
const db=new DatabaseSync(path.join(f.root,'work','account-deletion-browser-'+f.report.run_id+'.sqlite'));
db.exec('PRAGMA busy_timeout=5000');
const api=async(url,method='GET',body)=>(await f.api(url,{method,body})).json();
const token='test-revocation-'+crypto.randomUUID(),tokenHash=createHash('sha256').update(token).digest('hex');
let owner;
try{
 owner=(await api('/me')).customer.id;const at=new Date().toISOString();db.prepare('INSERT INTO sessions(id,created_at,updated_at,customer_id,token_hash,expires_at) VALUES(?,?,?,?,?,?)').run(crypto.randomUUID(),at,at,owner,tokenHash,new Date(Date.now()+7*86400000).toISOString());
 await f.context.request.post(f.base+'/dev/session',{data:{persona:'visitor'}});
 await page.goto(f.base+'/#login');await page.locator('#login-form').waitFor();await page.locator('#login-form [name=token]').fill(token);await page.locator('#login-form button').click();await page.locator('[data-journey-screen=moments]').waitFor();
 await page.evaluate(async owner=>{
  async function rows(name,store,keyPath,values){const db=await new Promise((resolve,reject)=>{const r=indexedDB.open(name,1);r.onupgradeneeded=()=>{const table=r.result.createObjectStore(store,{keyPath});if(store==='uploads')table.createIndex('owner_draft',['owner','draft_id']);};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});await new Promise((resolve,reject)=>{const tx=db.transaction(store,'readwrite');for(const row of values)tx.objectStore(store).put(row);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});db.close();}
  await rows('youxin-private-records-v1','accounts','owner',[{owner,state:{entities:[],operations:[],cache:{}}},{owner:'cache-other',state:{entities:[],operations:[],cache:{}}}]);
  await rows('youxin-private-media-v1','uploads','key',[{key:owner+':private-test',owner,draft_id:'terminal-test',blob:new Blob(['private'])},{key:'cache-other:preserved',owner:'cache-other',draft_id:'other-test',blob:new Blob(['preserve'])}]);
  localStorage.setItem('youxin-private-v1:'+encodeURIComponent(owner)+':moment:new',JSON.stringify({owner,data:{text:'UNSYNCED_PRIVATE_TEST'}}));localStorage.setItem('youxin-private-v1:cache-other:moment:new','PRESERVE_OTHER');
 },owner);
 await f.step('a real pending deletion request retains its private device draft during the buffer period',async()=>{await page.goto(f.base+'/#profile-settings');await page.locator('.pt-deletion-panel summary').click();await page.locator('#pt-deletion-confirm').fill('注销账号');await page.locator('#pt-deletion-form button').click();await page.locator('.pt-deletion-status').waitFor();assert.ok(await page.evaluate(owner=>!!localStorage.getItem('youxin-private-v1:'+encodeURIComponent(owner)+':moment:new'),owner));});
 await f.step('completed server deletion revokes the actual bearer and clears only its local private partition',async()=>{db.prepare("UPDATE account_deletions SET delete_after=? WHERE customer_id=?").run(new Date(Date.now()-1000).toISOString(),owner);const admin=await f.identityContext('admin');try{await admin.api('/admin/jobs/run',{method:'POST',body:{}});}finally{await admin.context.close();}assert.equal(db.prepare('SELECT status FROM account_deletions WHERE customer_id=?').get(owner).status,'completed');const result=await f.context.request.get(f.base+'/api/v1/me',{headers:{Authorization:'Bearer '+token}});assert.equal(result.status(),403);assert.equal((await result.json()).error.code,'ACCOUNT_DELETED');await page.reload();await page.getByRole('link',{name:'登录游心',exact:true}).waitFor();await page.waitForFunction(owner=>localStorage.getItem('youxin-private-v1:'+encodeURIComponent(owner)+':moment:new')===null,owner);const remaining=await page.evaluate(async()=>{const read=(name,store)=>new Promise((resolve,reject)=>{const r=indexedDB.open(name);r.onsuccess=()=>{const db=r.result,q=db.transaction(store).objectStore(store).getAll();q.onsuccess=()=>{resolve(q.result.map(x=>x.owner));db.close();};q.onerror=()=>reject(q.error);};});return {records:await read('youxin-private-records-v1','accounts'),media:await read('youxin-private-media-v1','uploads'),other:localStorage.getItem('youxin-private-v1:cache-other:moment:new')};});assert.deepEqual(remaining.records,['cache-other']);assert.deepEqual(remaining.media,['cache-other']);assert.equal(remaining.other,'PRESERVE_OTHER');});
 db.close();await f.finish();console.log(f.directory);
}catch(error){console.error(error);db.close();await f.close();process.exitCode=1;}
