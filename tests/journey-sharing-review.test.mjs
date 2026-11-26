import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {SQLiteD1} from '../server/sqlite.js';
import {handleApi} from '../server/api.js';
import {handleJourneySharePage} from '../server/journey-share-http.js';
import {uid} from '../server/core.js';

function fixture(){
 const db=new SQLiteD1();db.migrate(new URL('../drizzle/',import.meta.url));const objects=new Map(),hooks={};
 const env={DB:db,AUTH_MODE:'standalone',LOCAL_DEV:'true',BUCKET:{async put(key,bytes){objects.set(key,new Uint8Array(bytes));},async get(key){await hooks.get?.(key);return objects.has(key)?{body:objects.get(key)}:null;},async delete(key){objects.delete(key);}}};
 const raw=(route,method='GET',body={},persona='traveler',key=uid(),extra={})=>handleApi(new Request('http://review.local/api/v1'+route,{method,headers:{'Content-Type':'application/json','X-Local-Persona':persona,'Idempotency-Key':key,...extra},body:method==='GET'?undefined:JSON.stringify(body)}),env);
 const call=async(route,method='GET',body={},persona='traveler',status=200,key=uid(),extra={})=>{const response=await raw(route,method,body,persona,key,extra),result=await response.json();assert.equal(response.status,status,method+' '+route+': '+JSON.stringify(result));return result;};
 const moment=async(j,text='私密原话 canary',persona='traveler',extra={})=>(await call('/journeys/'+j.id+'/moments','POST',{text,...extra},persona)).item;
 const create=async(j,m,{scope='link',settings={},selection={},persona='traveler',title='另行确认的标题'}={})=>(await call('/journeys/'+j.id+'/shares','POST',{title,scope,expires_in_hours:168,selection:[{moment_id:m.id,version:m.version,public_caption:'明确公开的一句话',...selection}],settings:{confirm_public_caption:true,...settings}},persona)).item;
 const publish=async(item,persona='traveler')=>{const preview=await call('/journey-shares/'+item.id+'/preview','POST',{version:item.version},persona);return call('/journey-shares/'+item.id+'/publish','POST',{version:preview.item.version,preview_hash:preview.preview_hash},persona);};
 const upload=async(persona='traveler')=>{const bytes=readFileSync(new URL('../miniprogram/assets/ui-icons/route.png',import.meta.url)),start=(await call('/journey-media/uploads','POST',{name:'PRIVATE_FILE_NAME_CANARY.png',mime:'image/png',size:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),client_id:uid()},persona)).item;await call('/journey-media/uploads/'+start.id+'/chunks/0','PUT',{base64:bytes.toString('base64')},persona);await call('/journey-media/uploads/'+start.id+'/complete','POST',{},persona);return {id:start.id,bytes};};
 const join=async j=>{const user=(await call('/me','GET',{},'other')).customer,invite=(await call('/journeys/'+j.id+'/invitations','POST',{target_customer_id:user.id,role:'editor'})).item;return {user,...await call('/journey-invitations/'+invite.id+'/accept','POST',{version:invite.version},'other')};};
 return {db,env,hooks,raw,call,moment,create,publish,upload,join,close:()=>db.close()};
}
const original={location:'full',hide_people:false,hide_time:false,hide_prices:false,hide_hotels:false,include_original_text:true,include_media:true,confirm_original_unredacted:true};

test('review: old migration bytes and existing archive/share rows survive the sharing migration and its repeat',()=>{
 const baseline=JSON.parse(readFileSync(new URL('../docs/next-stage/evidence/batch6-migration-before.json',import.meta.url),'utf8').replace(/^\uFEFF/,''));assert.equal(baseline.length,12);
 for(const row of baseline){const name=row.Path.split(/[\\/]/).at(-1);assert.equal(createHash('sha256').update(readFileSync(new URL('../drizzle/'+name,import.meta.url))).digest('hex').toUpperCase(),row.Hash,name);}
 const db=new SQLiteD1();try{
  db.raw.exec('CREATE TABLE _youxin_migrations(name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)');
  for(const name of readdirSync(new URL('../drizzle/',import.meta.url)).filter(name=>/^\d{4}_.*\.sql$/.test(name)&&Number(name.slice(0,4))<=11).sort()){db.raw.exec(readFileSync(new URL('../drizzle/'+name,import.meta.url),'utf8'));db.raw.prepare('INSERT INTO _youxin_migrations VALUES(?,?)').run(name,'2026-11-01T00:00:00Z');}
  const at='2026-11-01T00:00:00Z';db.raw.prepare('INSERT INTO customers(id,created_at,updated_at,external_id,name) VALUES(?,?,?,?,?)').run('legacy-author',at,at,'legacy-owner','旧用户');
  db.raw.prepare('INSERT INTO journeys(id,created_at,updated_at,customer_id,title) VALUES(?,?,?,?,?)').run('legacy-trip',at,at,'legacy-author','不得覆盖的旧旅程');
  db.raw.prepare('INSERT INTO moments(id,created_at,updated_at,journey_id,author_id,text,original_text) VALUES(?,?,?,?,?,?,?)').run('legacy-moment',at,at,'legacy-trip','legacy-author','  原文仍在\n第二行  ','  原文仍在\n第二行  ');
  db.raw.prepare('INSERT INTO journey_shares(id,created_at,updated_at,journey_id,customer_id,settings) VALUES(?,?,?,?,?,?)').run('legacy-share',at,at,'legacy-trip','legacy-author','{"legacy_note":"旧的私人设置"}');
  const before=Object.fromEntries(['journeys','moments','journey_shares'].map(table=>[table,db.raw.prepare('SELECT * FROM '+table).get()]));db.migrate(new URL('../drizzle/',import.meta.url));assert.ok(db.raw.prepare("SELECT name FROM _youxin_migrations WHERE name LIKE '0012_%'").get());
  for(const [table,row]of Object.entries(before)){const current=db.raw.prepare('SELECT * FROM '+table+' WHERE id=?').get(row.id);for(const [key,value]of Object.entries(row))assert.equal(current[key],value,table+'.'+key);}
  db.migrate(new URL('../drizzle/',import.meta.url));assert.equal(db.raw.prepare('SELECT count(*) n FROM moments').get().n,1);assert.equal(db.raw.prepare('SELECT count(*) n FROM journey_shares').get().n,1);assert.deepEqual(db.raw.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{db.close();}
});

test('review: strict sharing HTML and JSON cannot recover private fields, and new or edited records never expand the snapshot',async()=>{
 const f=fixture();try{
  const j=(await f.call('/journeys','POST',{title:'PRIVATE_JOURNEY_CANARY',destination:'PRIVATE_DESTINATION_CANARY'})).item,asset=await f.upload();
  const m=await f.moment(j,'PRIVATE_TEXT_CANARY','traveler',{emotion:'PRIVATE_EMOTION_CANARY',companions:['PRIVATE_PERSON_CANARY'],local_date:'2025-04-09',place:{name:'PRIVATE_HOTEL_CANARY',latitude:25.12345,longitude:100.12345},media_ids:[asset.id]});
  const share=await f.publish(await f.create(j,m));const path='/published-journeys/'+share.token;
  const publicData=await f.call(path,'GET',{},'unlogged');assert.equal(publicData.view.items.length,1);assert.equal(publicData.view.items[0].public_caption,'明确公开的一句话');
  const html=await handleJourneySharePage(new Request('http://review.local/s/'+share.token),f.env);assert.equal(html.status,200);const all=JSON.stringify(publicData)+await html.text();
  for(const hidden of ['PRIVATE_',j.id,m.id,asset.id,m.author_id,'25.12345','2025-04-09','original_text','storage_key','sha256'])assert.ok(!all.includes(hidden),'Hidden information leaked: '+hidden);
  await f.moment(j,'NEW_PRIVATE_AFTER_PUBLICATION');await f.call('/moments/'+m.id,'PATCH',{version:m.version,text:'EDIT_AFTER_PUBLICATION'});
  const after=await f.call(path,'GET',{},'unlogged');assert.deepEqual(after.view,publicData.view);
  await f.call('/journey-shares/'+share.item.id+'/revoke','POST',{version:share.item.version});await f.call(path,'GET',{},'unlogged',404);
  assert.equal((await handleJourneySharePage(new Request('http://review.local/s/'+share.token),f.env)).status,404);
 }finally{f.close();}
});

test('review: preview changes require a fresh hash and cannot switch identity before publication',async()=>{
 const f=fixture();try{
  const owner=(await f.call('/me')).customer,j=(await f.call('/journeys','POST',{})).item,m=await f.moment(j),draft=await f.create(j,m);
  const preview=await f.call('/journey-shares/'+draft.id+'/preview','POST',{version:draft.version});
  const changed=await f.call('/journey-shares/'+draft.id,'PATCH',{version:preview.item.version,title:'新的公开标题'});
  await f.call('/journey-shares/'+draft.id+'/publish','POST',{version:changed.item.version,preview_hash:preview.preview_hash},'traveler',409);
  await f.call('/journey-shares/'+draft.id+'/preview','POST',{version:changed.item.version},'other',401,uid(),{'X-Journey-Owner':owner.id});
  assert.equal((await f.call('/journey-shares/'+draft.id)).item.status,'draft');
 }finally{f.close();}
});

test('review: authenticated report submissions cannot silently switch their captured owner to a different session',async()=>{
 const f=fixture();try{const me=(await f.call('/me')).customer,j=(await f.call('/journeys','POST',{})).item,m=await f.moment(j),shared=await f.publish(await f.create(j,m));await f.call('/published-journeys/'+shared.token+'/reports','POST',{reason:'属于原账号尚未提交的说明',client_id:uid()},'other',401,uid(),{'X-Journey-Owner':me.id});assert.equal(f.db.raw.prepare('SELECT count(*) n FROM journey_share_reports').get().n,0);}finally{f.close();}
});

test('review: private and members sharing remain unavailable to anonymous users and operational admins',async()=>{
 const f=fixture();try{
  const j=(await f.call('/journeys','POST',{})).item,joined=await f.join(j),m=await f.moment(j);
  for(const scope of ['private','members']){const shared=await f.publish(await f.create(j,m,{scope})),path='/published-journeys/'+shared.token;
   await f.call(path,'GET',{},'unlogged',404);await f.call(path,'GET',{},'admin',404);await f.call(path);await f.call(path,'GET',{},'other',scope==='members'?200:404);
   const response=await handleJourneySharePage(new Request('http://review.local/s/'+shared.token,{headers:{'x-local-persona':'admin'}}),f.env);assert.equal(response.status,404);
   if(scope==='members'){await f.call('/journeys/'+j.id+'/leave','POST',{version:joined.member.version},'other');await f.call(path,'GET',{},'other',404);}
  }
 }finally{f.close();}
});

test('review: sharing media uses random scoped keys and a revocation during storage access prevents the bytes leaving',{timeout:15000},async()=>{
 const f=fixture();try{
  const j=(await f.call('/journeys','POST',{})).item,asset=await f.upload(),m=await f.moment(j,'我明确允许的原文','traveler',{media_ids:[asset.id]}),shared=await f.publish(await f.create(j,m,{settings:original}));
  const published=await f.call('/published-journeys/'+shared.token,'GET',{},'unlogged'),media=published.view.items[0].media[0],route=media.content_url.replace('/api/v1','');
  assert.ok(!media.content_url.includes(asset.id));assert.ok(!JSON.stringify(media).includes('PRIVATE_FILE_NAME_CANARY'));
  const bytes=await f.raw(route,'GET',{},'unlogged',uid(),{Range:'bytes=0-7'});assert.equal(bytes.status,206);assert.deepEqual(Buffer.from(await bytes.arrayBuffer()),asset.bytes.subarray(0,8));assert.match(bytes.headers.get('cache-control'),/no-store/);
  await f.call('/journey-media/'+asset.id,'GET',{},'unlogged',401);
  let signal,release;const entered=new Promise(resolve=>signal=resolve),gate=new Promise(resolve=>release=resolve);f.hooks.get=async()=>{signal();await gate;};
  const inFlight=f.raw(route,'GET',{},'unlogged');await entered;await f.call('/journey-shares/'+shared.item.id+'/revoke','POST',{version:shared.item.version});release();assert.equal((await inFlight).status,404);delete f.hooks.get;
  await f.call(route,'GET',{},'unlogged',404);assert.equal((await f.raw('/journey-media/'+asset.id+'/content')).status,200);
 }finally{f.close();}
});
