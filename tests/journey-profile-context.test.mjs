import test from 'node:test';
import assert from 'node:assert/strict';
import {SQLiteD1} from '../server/sqlite.js';
import {handleApi} from '../server/api.js';
import {Context,uid} from '../server/core.js';
import {readFileSync,readdirSync} from 'node:fs';
import {momentData} from '../server/journey-core.js';
import {sha} from '../server/core.js';
function fixture(){const db=new SQLiteD1();db.migrate(new URL('../drizzle/',import.meta.url));const env={DB:db,AUTH_MODE:'standalone',LOCAL_DEV:'true'};
 const call=async(url,method='GET',body={},persona='traveler',status=200,key=uid(),headers={})=>{const r=await handleApi(new Request('http://test.local/api/v1'+url,{method,headers:{'Content-Type':'application/json','x-local-persona':persona,'Idempotency-Key':key,...headers},body:method==='GET'?undefined:JSON.stringify(body)}),env),data=await r.json();assert.equal(r.status,status,method+' '+url+' '+JSON.stringify(data));return data;};
 const member=async(j,persona='other')=>{const user=(await call('/me','GET',{},persona)).customer,c=new Context(new Request('http://test.local'),env);c.user={id:j.customer_id};const m=c.insert('journey_members',{journey_id:j.id,customer_id:user.id,role:'editor',status:'active'});await c.commit();return m;};
 return {db,env,call,member,close:()=>db.close()};}
const location={country_code:'CN',province:'云南省',province_code:'530000',city:'昆明市',city_code:'530100'};
test('new APIs are private and reject a queue or tab belonging to a different account',async()=>{const f=fixture();try{
 const user=(await f.call('/me')).customer;
 for(const route of ['/journey-capture-context','/journey-profile','/journey-treasures']){await f.call(route,'GET',{},'unlogged',401);await f.call(route,'GET',{},'other',401,uid(),{'x-journey-owner':user.id});}
 assert.deepEqual((await f.call('/journey-profile')).journey_count,0);
 }finally{f.close();}});
test('legacy client create hashes remain replayable without duplicating or rewriting old records',async()=>{const f=fixture();try{
 const j=(await f.call('/journeys','POST',{})).item,body={text:'旧客户端原文',client_id:'legacy-hash'};
 const m=(await f.call('/journeys/'+j.id+'/moments','POST',body)).item,c=new Context(new Request('http://test.local'),f.env);c.user=(await f.call('/me')).customer;
 const data=await momentData(c,body,null,j.timezone);delete data.location_pending;const legacyHash=await sha(JSON.stringify({journey_id:j.id,...data}));
 f.db.raw.prepare('UPDATE moments SET client_hash=? WHERE id=?').run(legacyHash,m.id);
 const replay=(await f.call('/journeys/'+j.id+'/moments','POST',body)).item;assert.equal(replay.id,m.id);assert.equal(replay.version,1);assert.equal(replay.location_pending,false);
 await f.call('/journeys/'+j.id+'/moments','POST',{...body,location_pending:true},'traveler',409);
 }finally{f.close();}});
test('capture pending pagination is complete and unresolved administrative records never replace baseline',async()=>{const f=fixture();try{
 const j=(await f.call('/journeys','POST',{})).item,baseline=(await f.call('/journeys/'+j.id+'/moments','POST',{place:location})).item;
 for(let i=0;i<26;i++)await f.call('/journeys/'+j.id+'/moments','POST',{text:'待补 '+i,place:{province:'四川省'},location_pending:true});
 const context=await f.call('/journey-capture-context');assert.equal(context.last_location.moment_id,baseline.id);assert.equal(context.pending_count,26);assert.equal(context.pending.length,24);
 const first=await f.call('/moments?location_pending=1&limit=24');const last=await f.call('/moments?location_pending=1&limit=24&cursor='+encodeURIComponent(first.next_cursor));assert.equal(last.items.length,2);assert.equal(new Set([...first.items,...last.items].map(x=>x.id)).size,26);
 await f.call('/moments?location_pending=wat','GET',{},'traveler',422);
 }finally{f.close();}});
test('treasure covers expose only currently visible media and never private notes',async()=>{const f=fixture();try{
 const j=(await f.call('/journeys','POST',{})).item;await f.member(j);const author=(await f.call('/me')).customer;
 const seed=async(mime='image/png')=>{const c=new Context(new Request('http://test.local'),f.env);c.user=author;const media=c.insert('journey_media',{customer_id:author.id,mime,status:'ready',size:16,metadata:'{}'});await c.commit();return media;};
 const privateImage=await seed(),sharedImage=await seed(),sound=await seed('audio/mpeg');
 await f.call('/journeys/'+j.id+'/moments','POST',{text:'绝不泄漏的原文',media_ids:[privateImage.id],visibility:'private'});
 const shared=(await f.call('/journeys/'+j.id+'/moments','POST',{media_ids:[sharedImage.id],visibility:'members',intentional_blank:true})).item;
 const audio=(await f.call('/journeys/'+j.id+'/moments','POST',{media_ids:[sound.id],place:{province:'云南省',city:'昆明市'}})).item;assert.equal(audio.text,'');
 const treasure=(await f.call('/journey-treasures','POST',{journey_id:j.id},'other')).item;
 const read=()=>f.call('/journey-treasures','GET',{},'other');let listing=await read();assert.deepEqual(listing.items[0].journey.cover_media.map(x=>x.id),[sharedImage.id]);assert.equal(listing.items[0].journey.visible_moment_count,1);assert.equal(JSON.stringify(listing).includes(privateImage.id),false);assert.equal(JSON.stringify(listing).includes('绝不泄漏'),false);
 const edited=(await f.call('/moments/'+shared.id,'PATCH',{version:shared.version,visibility:'private'})).item;listing=await read();assert.equal(listing.items[0].journey.cover_media.length,0);
 await f.call('/moments/'+shared.id,'PATCH',{version:edited.version,visibility:'members'});f.db.raw.prepare("UPDATE journey_media SET deleted_at='2026-11-07' WHERE id=?").run(sharedImage.id);assert.equal((await read()).items[0].journey.cover_media.length,0);
 assert.equal((await f.call('/journey-profile','GET',{},'other')).journey_count,1);
 await f.call('/journey-treasures/'+treasure.id,'DELETE',{version:treasure.version},'other');assert.equal((await f.call('/moments/'+audio.id)).item.id,audio.id);
 }finally{f.close();}});
test('treasure pages, concurrent replay and stale delete receipts retain current ownership',async()=>{const f=fixture();try{
 for(let i=0;i<3;i++){const j=(await f.call('/journeys','POST',{title:'旅程'+i})).item;await f.call('/journey-treasures','POST',{journey_id:j.id});}
 const first=await f.call('/journey-treasures?limit=2'),last=await f.call('/journey-treasures?limit=2&cursor='+encodeURIComponent(first.next_cursor));assert.equal(first.total,3);assert.equal(last.items.length,1);assert.equal(new Set([...first.items,...last.items].map(x=>x.id)).size,3);
 const selected=first.items[0],key=uid(),deleteBody={version:selected.version};await f.call('/journey-treasures/'+selected.id,'DELETE',deleteBody,'traveler',200,key);await f.call('/journey-treasures/'+selected.id,'DELETE',deleteBody,'traveler',200,key);
 const body={journey_id:selected.journey_id},saveKey=uid(),[a,b]=await Promise.all([f.call('/journey-treasures','POST',body,'traveler',200,saveKey),f.call('/journey-treasures','POST',body,'traveler',200,saveKey)]);assert.equal(a.item.id,b.item.id);assert.equal(a.item.id,selected.id);assert.equal(a.item.version,3);
 await f.call('/journey-treasures/'+selected.id,'DELETE',deleteBody,'traveler',409,key);
 }finally{f.close();}});
test('additive migration preserves old rows/defaults and snapshot agrees with SQLite schema',()=>{
 const db=new SQLiteD1();try{
 for(const file of readdirSync(new URL('../drizzle/',import.meta.url)).filter(x=>x.endsWith('.sql')&&Number(x.slice(0,4))<16).sort())db.raw.exec(readFileSync(new URL('../drizzle/'+file,import.meta.url),'utf8'));
 db.raw.exec("INSERT INTO customers(id,external_id,name,status,created_at,updated_at) VALUES('old-user','migration-test','旧用户','active','2020','2020'); INSERT INTO moments(id,created_at,updated_at,author_id,text,original_text) VALUES('old-moment','2020','2020','old-user','保留当前','保留原文');");
 db.raw.exec(readFileSync(new URL('../drizzle/0016_journey_profile_context.sql',import.meta.url),'utf8'));
 assert.deepEqual({...db.raw.prepare('SELECT text,original_text,created_at,location_pending FROM moments WHERE id=?').get('old-moment')},{text:'保留当前',original_text:'保留原文',created_at:'2020',location_pending:0});
 const snapshot=JSON.parse(readFileSync(new URL('../drizzle/meta/0016_snapshot.json',import.meta.url),'utf8')),prior=JSON.parse(readFileSync(new URL('../drizzle/meta/0015_snapshot.json',import.meta.url),'utf8'));assert.equal(snapshot.prevId,prior.id);
 for(const name of ['moments','journey_treasures']){const expected=snapshot.tables[name],columns=db.raw.prepare('PRAGMA table_info('+name+')').all();assert.deepEqual(columns.map(c=>c.name),Object.keys(expected.columns));for(const index of Object.values(expected.indexes))assert.deepEqual(db.raw.prepare('PRAGMA index_info('+index.name+')').all().map(x=>x.name),index.columns);}
 assert.equal(db.raw.prepare('PRAGMA foreign_key_check').all().length,0);assert.throws(()=>db.raw.exec("UPDATE moments SET location_pending=2 WHERE id='old-moment'"),/CHECK/);
 }finally{db.close();}
});
test('capture context is author-only, ordered by capture creation and excludes revoked/deleted scopes',async()=>{const f=fixture();try{
 const j=(await f.call('/journeys','POST',{})).item,member=await f.member(j);
 const a=(await f.call('/journeys/'+j.id+'/moments','POST',{text:'先记',place:location,occurred_at:'2026-11-01T00:00:00Z',timezone:'Asia/Shanghai'})).item;
 const b=(await f.call('/journeys/'+j.id+'/moments','POST',{text:'后补旧时刻',place:{province:'四川省'},local_date:'2020',time_precision:'year'})).item;
 f.db.raw.prepare("UPDATE moments SET created_at='2026-11-01T00:00:00.000Z' WHERE id=?").run(a.id);f.db.raw.prepare("UPDATE moments SET created_at='2026-11-02T00:00:00.000Z' WHERE id=?").run(b.id);
 const pending=(await f.call('/journeys/'+j.id+'/moments','POST',{text:'待补',location_pending:true})).item;
 await f.call('/journeys/'+j.id+'/moments','POST',{text:'他人的行政区',place:{province:'广东省'},location_pending:false,visibility:'members'},'other');
 const ownPending=(await f.call('/journeys/'+j.id+'/moments','POST',{text:'他人的待补',location_pending:true},'other')).item;
 let context=await f.call('/journey-capture-context');assert.equal(context.last_location.moment_id,b.id);assert.equal(context.pending_count,1);assert.equal(context.pending[0].id,pending.id);
 assert.equal((await f.call('/moments?location_pending=1')).items[0].id,pending.id);
 f.db.raw.prepare("UPDATE journey_members SET status='left',version=version+1 WHERE id=?").run(member.id);
 context=await f.call('/journey-capture-context','GET',{},'other');assert.equal(context.last_location,null);assert.equal(context.pending_count,0);assert.equal((await f.call('/moments/'+ownPending.id,'GET',{},'other')).item.id,ownPending.id);
 await f.call('/journeys/'+j.id,'DELETE',{version:j.version});context=await f.call('/journey-capture-context');assert.equal(context.last_location,null);assert.equal(context.pending_count,0);
 }finally{f.close();}});
test('pending location survives sync and content edits; repair preserves time/media/original and requires version',async()=>{const f=fixture();try{
 const j=(await f.call('/journeys','POST',{})).item,op=uid(),body={op_id:op,action:'moment.create',journey_id:j.id,payload:{client_id:'pending1',text:'  原文\n',location_pending:true,occurred_at:'2026-10-01T08:00:00Z',timezone:'Asia/Shanghai'}};
 const m=(await f.call('/journeys/sync','POST',body,'traveler',200,op)).item;assert.equal(m.location_pending,true);
 assert.equal((await f.call('/journeys/sync','POST',body,'traveler',200,op)).item.id,m.id);
 const edited=(await f.call('/moments/'+m.id,'PATCH',{version:m.version,text:'补充说明'})).item;assert.equal(edited.location_pending,true);
 const repaired=(await f.call('/moments/'+m.id,'PATCH',{version:edited.version,place:location,location_pending:false})).item;
 for(const field of ['occurred_at','local_date','timezone','time_precision','created_at','original_text'])assert.equal(repaired[field],m[field]);assert.deepEqual(repaired.media_ids,m.media_ids);assert.equal(repaired.location_pending,false);
 await f.call('/moments/'+m.id,'PATCH',{version:edited.version,place:{city:'大理'}},'traveler',409);await f.call('/moments/'+m.id,'PATCH',{version:repaired.version,location_pending:true},'other',404);
 const legacy=(await f.call('/journeys/'+j.id+'/moments','POST',{text:'旧客户端没有此字段'})).item;assert.equal(legacy.location_pending,false);
 assert.equal((await f.call('/journey-capture-context')).pending_count,0);
 }finally{f.close();}});
test('treasures are private accessible references, idempotent and versioned; deletion/revocation blocks cached disclosure',async()=>{const f=fixture();try{
 const j=(await f.call('/journeys','POST',{title:'私密旅程'})).item,member=await f.member(j),key=uid(),body={journey_id:j.id};
 const treasure=(await f.call('/journey-treasures','POST',body,'other',200,key)).item;
 assert.equal((await f.call('/journey-treasures','POST',body,'other')).item.id,treasure.id);
 assert.equal((await f.call('/journey-treasures','POST',body,'other',200,key)).item.id,treasure.id);
 assert.equal((await f.call('/journey-profile','GET',{},'other')).treasure_count,1);assert.equal((await f.call('/journey-profile')).treasure_count,0);
 assert.equal((await f.call('/journey-treasures','GET',{},'other')).items[0].journey.id,j.id);
 assert.equal((await f.call('/journey-treasures')).items.length,0);
 await f.call('/journey-treasures','POST',body,'admin',404);await f.call('/journey-treasures/'+treasure.id,'DELETE',{version:treasure.version},'traveler',404);
 await f.call('/journey-treasures/'+treasure.id,'DELETE',{version:99},'other',409);
 f.db.raw.prepare("UPDATE journey_members SET status='removed',version=version+1 WHERE id=?").run(member.id);
 assert.equal((await f.call('/journey-treasures','GET',{},'other')).total,0);assert.equal((await f.call('/journey-profile','GET',{},'other')).treasure_count,0);await f.call('/journey-treasures','POST',body,'other',404,key);
 await f.call('/journey-treasures/'+treasure.id,'DELETE',{version:treasure.version},'other');assert.equal((await f.call('/journeys/'+j.id)).item.version,j.version);
 const own=(await f.call('/journey-treasures','POST',body)).item;await f.call('/journeys/'+j.id,'DELETE',{version:j.version});assert.equal((await f.call('/journey-treasures')).total,0);await f.call('/journey-treasures/'+own.id,'DELETE',{version:own.version});
 assert.equal(f.db.raw.prepare('SELECT count(*) n FROM orders').get().n,0);
 }finally{f.close();}});
