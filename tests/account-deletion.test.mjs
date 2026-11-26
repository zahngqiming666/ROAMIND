import test from 'node:test';
import assert from 'node:assert/strict';
import {Context,uid,sha} from '../server/core.js';
import {SQLiteD1} from '../server/sqlite.js';
import {handleApi} from '../server/api.js';
import {runAccountDeletionMaintenance} from '../server/account-deletion.js';
import {serviceFixture} from './service-fixture.mjs';
import {fixture as tourFixture} from './v12-fixture.mjs';
function fixture(){const db=new SQLiteD1();db.migrate(new URL('../drizzle/',import.meta.url));const objects=new Map(),env={DB:db,AUTH_MODE:'standalone',LOCAL_DEV:'true',BUCKET:{async put(key,value){objects.set(key,value);},async get(key){return objects.has(key)?{body:objects.get(key)}:null;},async delete(key){objects.delete(key);}}};
 const call=async(url,method='GET',body={},persona='traveler',status=200,key=uid(),headers={})=>{const r=await handleApi(new Request('http://test.local/api/v1'+url,{method,headers:{'Content-Type':'application/json','x-local-persona':persona,'Idempotency-Key':key,...headers},body:method==='GET'?undefined:JSON.stringify(body)}),env),data=await r.json();assert.equal(r.status,status,url+' '+JSON.stringify(data));return data;};return {db,env,objects,call,close:()=>db.close()};}
const schedule=f=>f.call('/me/deletion','POST',{confirm:'注销账号',reason:'skip'});
test('15 day schedule is private, optional reason, cancellable by exact version and never immediately deactivates',async()=>{const f=fixture();try{
 const me=(await f.call('/me')).customer;assert.equal((await f.call('/me/deletion')).request,null);
 const scheduled=await schedule(f),row=scheduled.request;assert.equal(Date.parse(row.delete_after)-Date.parse(row.requested_at),15*86400000);assert.equal(scheduled.can_cancel,true);assert.equal(scheduled.support_phone,'');assert.equal((await f.call('/me')).customer.id,me.id);
 assert.equal((await f.call('/me/deactivate','POST',{confirm:'注销账号'})).request.id,row.id);assert.equal((await f.call('/me')).customer.id,me.id);
 assert.equal((await schedule(f)).request.id,row.id);assert.equal((await f.call('/me/deletion','GET',{},'other')).request,null);
 await f.call('/me/deletion','POST',{confirm:'注销账号'},'other',401,uid(),{'x-journey-owner':me.id});await f.call('/me/deletion/cancel','POST',{version:99},'traveler',409);
 const cancelled=await f.call('/me/deletion/cancel','POST',{version:row.version});assert.equal(cancelled.request.status,'cancelled');assert.equal(cancelled.can_cancel,false);
 const after=await runAccountDeletionMaintenance(f.env,{at:new Date(Date.parse(row.delete_after)+1000).toISOString()});assert.equal(after.completed,0);assert.equal((await f.call('/me')).customer.id,me.id);
 }finally{f.close();}});
test('due cleanup hard deletes personal prose/media/caches, preserves foreign authored records and can repeat safely',async()=>{const f=fixture();try{
 const mine=(await f.call('/me')).customer,other=(await f.call('/me','GET',{},'other')).customer,j=(await f.call('/journeys','POST',{title:'DELETE_SECRET_TITLE'})).item;
 const c=new Context(new Request('http://seed'),f.env);c.user=mine;c.insert('journey_members',{journey_id:j.id,customer_id:other.id,role:'editor',status:'active'});const media=c.insert('journey_media',{customer_id:mine.id,journey_id:j.id,name:'DELETE_SECRET_MEDIA',mime:'image/png',size:3,status:'ready',storage_key:'private/mine'});await c.env.BUCKET.put('private/mine',new Uint8Array([1,2,3]));await c.commit();
 const own=(await f.call('/journeys/'+j.id+'/moments','POST',{text:'DELETE_SECRET_PROSE',media_ids:[media.id],visibility:'members'})).item,foreign=(await f.call('/journeys/'+j.id+'/moments','POST',{text:'KEEP_FOREIGN_PROSE',visibility:'members'},'other')).item;
 const shared=new Context(new Request('http://seed'),f.env);shared.user=other;const share=shared.insert('journey_shares',{journey_id:j.id,customer_id:other.id,status:'published',scope:'link',public_token:uid(),selection:JSON.stringify([{moment_id:own.id},{moment_id:foreign.id}]),snapshot:JSON.stringify([{moment_id:own.id,author_id:mine.id,view:{text:'DELETE_SECRET_PROSE'}},{moment_id:foreign.id,author_id:other.id,view:{text:'KEEP_FOREIGN_PROSE'}}])});await shared.commit();
 const row=(await schedule(f)).request,result=await runAccountDeletionMaintenance(f.env,{at:row.delete_after});assert.equal(result.completed,1,JSON.stringify(f.db.raw.prepare('SELECT * FROM account_deletions').all()));
 assert.equal(f.objects.size,0);assert.equal(f.db.raw.prepare('SELECT count(*) n FROM moments WHERE author_id=?').get(mine.id).n,0);assert.equal(f.db.raw.prepare('SELECT count(*) n FROM moment_revisions WHERE author_id=?').get(mine.id).n,0);assert.equal(f.db.raw.prepare('SELECT count(*) n FROM journey_media WHERE customer_id=?').get(mine.id).n,0);
 assert.equal((await f.call('/moments/'+foreign.id,'GET',{},'other')).item.original_text,'KEEP_FOREIGN_PROSE');assert.equal(f.db.raw.prepare('SELECT title FROM journeys WHERE id=?').get(j.id).title,'');assert.equal(f.db.raw.prepare('SELECT snapshot FROM journey_shares WHERE id=?').get(share.id).snapshot.includes('DELETE_SECRET'),false);
 for(const table of ['idempotency','integration_events','integration_inbox','audit_log'])assert.equal(JSON.stringify(f.db.raw.prepare('SELECT * FROM '+table).all()).includes('DELETE_SECRET'),false,table);
 assert.equal(f.db.raw.prepare('PRAGMA foreign_key_check').all().length,0);assert.equal((await runAccountDeletionMaintenance(f.env,{at:row.delete_after})).completed,0);
 const recreated=(await f.call('/me')).customer;assert.notEqual(recreated.id,mine.id);assert.equal((await f.call('/moments')).items.length,0);
 }finally{f.close();}});
test('storage failure retains cleanup metadata for retry while the expired account is unreadable',async()=>{const f=fixture();try{
 const user=(await f.call('/me')).customer,c=new Context(new Request('http://seed'),f.env);c.user=user;c.insert('files',{customer_id:user.id,name:'DELETE_SECRET_FILE',mime:'text/plain',size:3,storage_key:'legacy/file'});await c.env.BUCKET.put('legacy/file',new Uint8Array([1,2,3]));await c.commit();const row=(await schedule(f)).request,original=f.env.BUCKET.delete;f.env.BUCKET.delete=async()=>{throw Error('storage offline');};
 const first=await runAccountDeletionMaintenance(f.env,{at:row.delete_after});assert.equal(first.retrying,1);assert.equal(f.objects.size,1);assert.equal(f.db.raw.prepare('SELECT status FROM account_deletions').get().status,'processing');await f.call('/me','GET',{},'traveler',403);
 f.env.BUCKET.delete=original;const next=await runAccountDeletionMaintenance(f.env,{at:new Date(Date.parse(row.delete_after)+60001).toISOString()});assert.equal(next.completed,1);assert.equal(f.objects.size,0);assert.equal(f.db.raw.prepare('SELECT count(*) n FROM files').get().n,0);
 }finally{f.close();}});
test('an in-flight late put cannot leave an orphan after deletion or resurrect media',async()=>{const f=fixture();try{
 const user=(await f.call('/me')).customer,row=(await schedule(f)).request;let release;const wait=new Promise(resolve=>{release=resolve;});f.env.BUCKET.put=async(key,value)=>{await wait;f.objects.set(key,value);};const c=new Context(new Request('http://late'),f.env);c.user=user;const writing=c.env.BUCKET.put('late/object',new Uint8Array([4]));await new Promise(resolve=>setImmediate(resolve));
 const first=await runAccountDeletionMaintenance(f.env,{at:row.delete_after});assert.equal(first.completed,1);release();await assert.rejects(writing,/注销/);assert.equal(f.objects.size,0);assert.equal(f.db.raw.prepare('PRAGMA foreign_key_check').all().length,0);
 }finally{f.close();}});
test('a late put with failed immediate removal reopens cleanup and preserves its storage key until retry',async()=>{const f=fixture();try{
 const user=(await f.call('/me')).customer,row=(await schedule(f)).request;let release;const wait=new Promise(resolve=>{release=resolve;});f.env.BUCKET.put=async(key,value)=>{await wait;f.objects.set(key,value);};
 const originalDelete=f.env.BUCKET.delete;let failDelete=false;f.env.BUCKET.delete=async key=>{if(failDelete)throw Error('storage delete offline');return originalDelete(key);};
 const c=new Context(new Request('http://late'),f.env);c.user=user;const writing=c.env.BUCKET.put('late/retry',new Uint8Array([5]));await new Promise(resolve=>setImmediate(resolve));
 assert.equal((await runAccountDeletionMaintenance(f.env,{at:row.delete_after})).completed,1);failDelete=true;release();await assert.rejects(writing,/storage delete offline/);
 assert.equal(f.objects.size,1);assert.equal(f.db.raw.prepare('SELECT status FROM account_deletions').get().status,'processing');assert.equal(f.db.raw.prepare('SELECT storage_key FROM account_media_writes').get().storage_key,'late/retry');
 failDelete=false;assert.equal((await runAccountDeletionMaintenance(f.env,{at:row.delete_after})).completed,1);assert.equal(f.objects.size,0);assert.equal(f.db.raw.prepare('SELECT count(*) n FROM account_media_writes').get().n,0);
 }finally{f.close();}});
test('real active service and work identities block scheduling; completed financial rows are retained with prose minimized',async()=>{const f=await serviceFixture({providers:1});try{
 await f.call('/me/deletion','POST',{confirm:'注销账号'},'test-admin',409);await f.call('/me/deletion','POST',{confirm:'注销账号'},f.suppliers[0].persona,409);
 await f.register(f.suppliers[0]);const demand=await f.demand();await f.accept(demand);const booking=await f.verify(demand);await f.call('/me/deletion','POST',{confirm:'注销账号'},'customer',409);
 f.db.raw.prepare("UPDATE service_bookings SET status='completed',terms='DELETE_FINANCIAL_PROSE' WHERE id=?").run(booking.id);f.db.raw.prepare("UPDATE service_demands SET status='completed' WHERE id=?").run(demand.id);
 const row=(await f.call('/me/deletion','POST',{confirm:'注销账号'},'customer')).request,result=await runAccountDeletionMaintenance(f.env,{at:row.delete_after});assert.equal(result.completed,1,JSON.stringify(f.db.raw.prepare('SELECT * FROM account_deletions').all()));
 const kept=f.db.raw.prepare('SELECT * FROM service_bookings WHERE id=?').get(booking.id);assert.equal(kept.total_cents,booking.total_cents);assert.equal(kept.terms,'');assert.equal(f.db.raw.prepare('SELECT contact_phone FROM service_demands WHERE id=?').get(demand.id).contact_phone,null);assert.equal(f.db.raw.prepare('PRAGMA foreign_key_check').all().length,0);assert.equal(f.db.raw.prepare('SELECT name FROM suppliers WHERE id=?').get(f.suppliers[0].id).name,f.suppliers[0].name);
 }finally{f.close();}});
test('pending deletion blocks new commercial data and an external late obligation cancels deletion without locking the account',async()=>{const f=fixture();try{
 const user=(await f.call('/me')).customer,row=(await schedule(f)).request;
 await f.call('/service-demands','POST',{service_type:'photo',description:'新服务'},'traveler',409);
 // Simulate a legacy integration bypassing the API after the request was made.
 f.db.raw.prepare("INSERT INTO service_demands(id,created_at,updated_at,customer_id,service_type,place_type,description,status) VALUES(?,?,?,?,?,?,?,?)").run('late-obligation',new Date().toISOString(),new Date().toISOString(),user.id,'photo','custom','尚需处理','needs_info');
 f.db.raw.prepare("UPDATE account_deletions SET delete_after='2000-01-01T00:00:00.000Z' WHERE id=?").run(row.id);
 assert.equal((await f.call('/me')).customer.id,user.id);assert.equal((await f.call('/me/deletion')).request.status,'cancelled');assert.equal(f.db.raw.prepare('SELECT status FROM customers WHERE id=?').get(user.id).status,'active');assert.match((await f.call('/me/notifications')).items[0].title,/自动撤回/);
 }finally{f.close();}});
test('commit-time guard rejects a slow write after its owner was purged',async()=>{const f=fixture();try{
 const user=(await f.call('/me')).customer,c=new Context(new Request('http://slow'),f.env);c.user=user;c.insert('journeys',{customer_id:user.id,title:'MUST_NOT_REAPPEAR'});const row=(await schedule(f)).request;assert.equal((await runAccountDeletionMaintenance(f.env,{at:row.delete_after})).completed,1);
 await assert.rejects(c.commit(),/constraint/i);assert.equal(f.db.raw.prepare("SELECT count(*) n FROM journeys WHERE title='MUST_NOT_REAPPEAR'").get().n,0);
 }finally{f.close();}});
test('WeChat public login cannot create a session after deletion wins its delayed commit',async()=>{const f=fixture(),originalFetch=globalThis.fetch;try{
 const user=(await f.call('/me')).customer;f.db.raw.prepare('UPDATE customers SET external_id=? WHERE id=?').run('wechat:fake-openid',user.id);Object.assign(f.env,{WECHAT_APP_ID:'TEST',WECHAT_APP_SECRET:'TEST'});globalThis.fetch=async()=>new Response(JSON.stringify({openid:'fake-openid'}));
 const at=new Date().toISOString(),row=new Context(new Request('http://seed'),f.env);row.user=user;const request=row.insert('account_deletions',{customer_id:user.id,reason:'skip',requested_at:at,delete_after:new Date(Date.now()+15*86400000).toISOString(),status:'pending'});await row.commit();
 const originalBatch=f.db.batch.bind(f.db);let intercepted=false;f.db.batch=async statements=>{if(!intercepted&&statements.some(x=>x.sql.startsWith('INSERT INTO sessions'))){intercepted=true;assert.equal((await runAccountDeletionMaintenance(f.env,{at:request.delete_after})).completed,1);}return originalBatch(statements);};
 await f.call('/auth/wechat','POST',{code:'TEST'},'unlogged',409);assert.equal(intercepted,true);assert.equal(f.db.raw.prepare('SELECT count(*) n FROM sessions WHERE customer_id=?').get(user.id).n,0);
 }finally{globalThis.fetch=originalFetch;f.close();}});
test('completed custom and tour financial chains retain real amounts without identity, contracts, snapshots or uniqueness collisions',async()=>{const f=await serviceFixture({providers:0});try{
 const tour=await tourFixture(f.call),bookings=[];for(let i=0;i<2;i++)bookings.push((await f.call('/tour-bookings','POST',{departure_id:tour.departure.id,people:1,notes:'DELETE_TOUR_PERSONAL_NOTE'},'customer')).item);
 for(const booking of bookings){await f.call('/admin/tour-bookings/'+booking.id+'/confirm','POST',{status:'agency_confirmed',confirmed_total_cents:12000,expires_at:tour.future(2),evidence:'DELETE_CONFIRM_EVIDENCE',reason:'TEST'});const order=(await f.call('/admin/tour-bookings/'+booking.id+'/order','POST',{contract_text:'DELETE_TOUR_CONTRACT',contract_evidence:'DELETE_TOUR_EVIDENCE',reason:'TEST'})).item;f.db.raw.prepare("UPDATE tour_orders SET status='completed' WHERE id=?").run(order.id);}
 const c=new Context(new Request('http://seed'),f.env);c.user=f.customer.customer;
 for(let i=0;i<2;i++){const request=c.insert('trip_requests',{customer_id:c.user.id,owner_id:f.admin.staff.id,destination:'DELETE_DESTINATION',details:'{"private":"DELETE_DETAILS"}'}),quote=c.insert('quotes',{customer_id:c.user.id,request_id:request.id,revision:1,total_cents:500,expires_at:tour.future(2),terms:'DELETE_QUOTE',payment_mode:'manual_transfer'}),order=c.insert('orders',{customer_id:c.user.id,request_id:request.id,quote_id:quote.id,owner_id:f.admin.staff.id,status:'completed',total_cents:500,payment_mode:'manual_transfer',terms:'DELETE_CUSTOM_CONTRACT'}),intent=c.insert('payment_intents',{customer_id:c.user.id,line:'diy',business_id:order.id,amount_cents:500,currency:'CNY',app_id:'APP',mch_id:'MERCHANT',openid:'DELETE_OPENID',out_trade_no:uid(),status:'succeeded'});c.insert('payment_receipts',{event_id:uid(),digest:uid(),entity_id:intent.id});c.insert('payment_operations',{entity_type:'payment',entity_id:intent.id,kind:'query',status:'done',available_at:tour.future(1)});c.insert('payment_facts',{kind:'payment',provider_id:uid(),intent_id:intent.id,amount_cents:500,ledger_id:uid()});}
 await c.commit();const row=(await f.call('/me/deletion','POST',{confirm:'注销账号'},'customer')).request,result=await runAccountDeletionMaintenance(f.env,{at:row.delete_after});assert.equal(result.completed,1,JSON.stringify(f.db.raw.prepare('SELECT * FROM account_deletions').all()));
 for(const table of ['orders','trip_requests','quotes','tour_orders','tour_bookings','payment_intents','payment_receipts','payment_operations','payment_facts'])assert.equal(JSON.stringify(f.db.raw.prepare('SELECT * FROM '+table).all()).includes('DELETE_'),false,table);
 assert.equal(f.db.raw.prepare('SELECT sum(total_cents) n FROM orders').get().n,1000);assert.equal(f.db.raw.prepare('SELECT sum(total_cents) n FROM tour_orders').get().n,24000);assert.equal(f.db.raw.prepare('SELECT count(*) n FROM payment_receipts').get().n,2);assert.equal(f.db.raw.prepare('PRAGMA foreign_key_check').all().length,0);
 }finally{f.close();}});
test('old native Bearer receives only the deletion code even after normal session expiry; hash receipts expire 30 days after completion',async()=>{const f=fixture();try{
 const user=(await f.call('/me')).customer,tokens=['SECRET_OLD_DEVICE_TOKEN','SECRET_NEW_DEVICE_TOKEN'];
 async function session(token){const c=new Context(new Request('http://session'),f.env);c.user=user;c.insert('sessions',{customer_id:user.id,token_hash:await sha(token),expires_at:new Date(Date.now()+7*86400000).toISOString()});await c.commit();}
 await session(tokens[0]);let row=(await schedule(f)).request;await session(tokens[1]);assert.equal(f.db.raw.prepare('SELECT count(*) n FROM account_deletion_revocations').get().n,2);
 await f.call('/me/deletion/cancel','POST',{version:row.version});assert.equal(f.db.raw.prepare('SELECT count(*) n FROM account_deletion_revocations').get().n,0);row=(await schedule(f)).request;
 // Seven-day sessions can already be gone before the fifteen-day deadline.
 f.db.raw.prepare('DELETE FROM sessions WHERE customer_id=?').run(user.id);await f.call('/me','GET',{},'unlogged',401,uid(),{Authorization:'Bearer '+tokens[0]});
 assert.equal((await runAccountDeletionMaintenance(f.env,{at:row.delete_after})).completed,1);
 for(const token of tokens){const result=await f.call('/me','GET',{},'unlogged',403,uid(),{Authorization:'Bearer '+token});assert.equal(result.error.code,'ACCOUNT_DELETED');}
 const receipts=f.db.raw.prepare('SELECT * FROM account_deletion_revocations').all();assert.equal(JSON.stringify(receipts).includes('SECRET_'),false);assert.equal(Date.parse(receipts[0].expires_at)-Date.parse(receipts[0].terminal_at),30*86400000);assert.equal(f.db.raw.prepare('SELECT count(*) n FROM sessions').get().n,0);
 await runAccountDeletionMaintenance(f.env,{at:new Date(Date.parse(row.delete_after)+30*86400000+1).toISOString()});assert.equal(f.db.raw.prepare('SELECT count(*) n FROM account_deletion_revocations').get().n,0);await f.call('/me','GET',{},'unlogged',401,uid(),{Authorization:'Bearer '+tokens[0]});
 }finally{f.close();}});
