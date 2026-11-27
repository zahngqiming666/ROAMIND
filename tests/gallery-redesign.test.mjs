import {memoriesBar} from '../web/travel-sections.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SQLiteD1} from '../server/sqlite.js';
import {handleApi} from '../server/api.js';
import {Context,uid} from '../server/core.js';
import {shellArea,appHeader,appMobileNav} from '../web/app-shell.js';
import {initServices,isServicePage,servicePage} from '../web/services-ui.js';
import {initJourneyOffline,offlineRequest} from '../web/journey-offline.js';
import {tourBrowse} from '../web/editorial-pages.js';
function fixture(){
 const db=new SQLiteD1();db.migrate(new URL('../drizzle/',import.meta.url));const objects=new Map();
 const env={DB:db,AUTH_MODE:'standalone',LOCAL_DEV:'true',BUCKET:{async put(k,b){objects.set(k,new Uint8Array(b));},async get(k){return objects.has(k)?{body:objects.get(k)}:null;},async delete(k){objects.delete(k);}}};
 const call=async(route,method='GET',body={},persona='traveler',status=200)=>{const r=await handleApi(new Request('http://test/api/v1'+route,{method,headers:{'Content-Type':'application/json','x-local-persona':persona,'Idempotency-Key':uid()},body:method==='GET'?undefined:JSON.stringify(body)}),env);const data=await r.json();assert.equal(r.status,status,JSON.stringify(data));return data;};
 return {db,env,call};
}
async function photo(f,persona='traveler'){
 const bytes=readFileSync(new URL('../miniprogram/assets/ui-icons/route.png',import.meta.url)),sha256=Buffer.from(await crypto.subtle.digest('SHA-256',bytes)).toString('hex');
 const s=await f.call('/journey-media/uploads','POST',{name:'TEST gallery image',mime:'image/png',size:bytes.length,sha256,client_id:uid()},persona);
 if(s.item.status==='ready')return s.item.id;
 for(let i=0;i<Math.ceil(bytes.length/s.chunk_size);i++)await f.call('/journey-media/uploads/'+s.item.id+'/chunks/'+i,'PUT',{base64:bytes.subarray(i*s.chunk_size,(i+1)*s.chunk_size).toString('base64')},persona);
 return (await f.call('/journey-media/uploads/'+s.item.id+'/complete','POST',{},persona)).item.id;
}
test('three navigation links keep recollection first and the capture action separate',()=>{
 const html=appMobileNav('moments');
 for(const [route,label] of [['moments','回忆'],['tours','跟团'],['services','游心服务']])assert.match(html,new RegExp('href="#'+route+'"[^>]*[\\s\\S]*?'+label));
 assert.equal((html.match(/class="yx-dock-item /g)||[]).length,3);assert.doesNotMatch(html,/href="#profile"/);assert.match(html,/data-action="jx-record"/);
 for(const [page,area]of [['moment','moments'],['memory-year','journeys'],['journey','journeys'],['tour-order','tours'],['service-request','services']])assert.equal(shellArea(page),area);
 const header=appHeader('moments',{me:{customer:{name:'小林'}}});
 assert.match(header,/href="#assistant"/);assert.match(header,/问问游心/);assert.match(header,/href="#moments"/);assert.match(memoriesBar("moments"),/href="#journeys"/);assert.match(header,/href="#memory-search"/);assert.match(header,/游心 · 搜索记录/);assert.doesNotMatch(header,/yx-section-switch/);
});
test('the fourth tab resolves to the service gateway with reachable actual service modes',async()=>{
 initServices({esc:x=>String(x??''),icon:()=>'',state:{}});assert.ok(isServicePage('services'));
 const page=await servicePage('services',[]);assert.match(page,/gx-services/);assert.match(page,/游心服务/);
 for(const route of ['service-request\/single','service-request\/place','service-request\/day','diy-full','service-orders'])assert.ok(page.includes('#'+route));
});
test('unsynced local records respect media filters instead of leaking into every tab',async()=>{
 let data={entities:[{id:'local_text',kind:'moment',body:{text:'暂存在本机的文字',media_ids:[]},status:'pending'},{id:'local_photo',kind:'moment',body:{text:'照片说明',media_ids:['photo']},status:'pending'}],operations:[],cache:{}};
 initJourneyOffline({state:{me:{customer:{id:'me'}}},offlineStore:{load:async()=>structuredClone(data),commit:async(_,next)=>{data=structuredClone(next)}},api:async path=>path==='/journey-media/photo'?{item:{id:'photo',mime:'image/jpeg'}}:{items:[],next_cursor:null}});
 assert.deepEqual((await offlineRequest('/moments?kind=image')).items.map(x=>x.id),['local_photo']);assert.deepEqual((await offlineRequest('/moments?kind=text')).items.map(x=>x.id),['local_text']);assert.deepEqual((await offlineRequest('/moments?kind=audio')).items,[]);
});
test('tour filter restores the stored cents budget in yuan for the next search',async()=>{
 const prior=globalThis.location;globalThis.location={hash:'#tours?budget_cents=100000'};
 try{const html=await tourBrowse({api:async()=>({items:[]}),esc:String,money:String,icon:()=>''});assert.match(html,/name="budget"[^>]*value="1000"/);}finally{if(prior===undefined)delete globalThis.location;else globalThis.location=prior;}
});
test('gallery filters cover the complete private result set and paginate without losing scope',async()=>{
 const f=fixture();try{
 const j=(await f.call('/journeys','POST',{})).item,id=await photo(f);
 await f.call('/journeys/'+j.id+'/moments','POST',{text:'TEXT-ONLY'});
 const image=(await f.call('/journeys/'+j.id+'/moments','POST',{text:'PHOTO',media_ids:[id]})).item;
 const images=await f.call('/moments?kind=image&limit=1');assert.deepEqual(images.items.map(x=>x.id),[image.id]);
 const notes=await f.call('/moments?kind=text');assert.deepEqual(notes.items.map(x=>x.text),['TEXT-ONLY']);
 assert.deepEqual((await f.call('/moments?kind=audio')).items,[]);
 assert.deepEqual((await f.call('/moments?kind=image','GET',{},'other')).items,[]);
 await f.call('/moments?kind=invalid','GET',{},'traveler',422);
 }finally{f.db.close();}
});
test('collection covers and counts reveal only authorized visible moments and remove withdrawn content',async()=>{
 const f=fixture();try{
 const j=(await f.call('/journeys','POST',{title:'TEST collection'})).item,other=(await f.call('/me','GET',{},'other')).customer;
 const c=new Context(new Request('http://test'),f.env);c.user={id:j.customer_id};c.insert('journey_members',{journey_id:j.id,customer_id:other.id,role:'editor',status:'active'});await c.commit();
 const a=await photo(f),b=await photo(f,'other');
 await f.call('/journeys/'+j.id+'/moments','POST',{text:'private owner',media_ids:[a]});
 const publicMoment=(await f.call('/journeys/'+j.id+'/moments','POST',{text:'shared author',media_ids:[b],visibility:'members'},'other')).item;
 const own=(await f.call('/journeys')).items[0],peer=(await f.call('/journeys','GET',{},'other')).items[0];
 assert.equal(own.visible_moment_count,2);assert.equal(peer.visible_moment_count,1);
 assert.ok(own.cover_media.some(x=>x.id===a));assert.deepEqual(peer.cover_media.map(x=>x.id),[b]);
 assert.ok(!JSON.stringify(peer.cover_media).includes('storage_key'));
 await f.call('/moments/'+publicMoment.id,'PATCH',{version:publicMoment.version,visibility:'private'},'other');
 const after=(await f.call('/journeys')).items[0];assert.equal(after.visible_moment_count,1);assert.deepEqual(after.cover_media.map(x=>x.id),[a]);
 }finally{f.db.close();}
});

