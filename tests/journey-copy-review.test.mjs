import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {SQLiteD1} from '../server/sqlite.js';
import {handleApi} from '../server/api.js';
import {handleJourneySharePage} from '../server/journey-share-http.js';
import {uid} from '../server/core.js';

function fixture(){
 const db=new SQLiteD1();db.migrate(new URL('../drizzle/',import.meta.url));const env={DB:db,AUTH_MODE:'standalone',LOCAL_DEV:'true'};
 const raw=(route,method='GET',body={},persona='traveler',key=uid(),headers={})=>handleApi(new Request('http://copy-review.local/api/v1'+route,{method,headers:{'Content-Type':'application/json','X-Local-Persona':persona,'Idempotency-Key':key,...headers},body:method==='GET'?undefined:JSON.stringify(body)}),env);
 const call=async(route,method='GET',body={},persona='traveler',status=200,key=uid(),headers={})=>{const response=await raw(route,method,body,persona,key,headers),data=await response.json();assert.equal(response.status,status,`${method} ${route}: ${JSON.stringify(data)}`);return data;};
 const publication=async(j,persona='traveler',scope='link')=>{
  const m=(await call(`/journeys/${j.id}/moments`,'POST',{text:'PRIVATE_SOURCE_MOMENT_CANARY',emotion:'PRIVATE_SOURCE_EMOTION_CANARY',companions:['PRIVATE_PERSON_CANARY']},persona)).item;
  const draft=(await call(`/journeys/${j.id}/shares`,'POST',{title:'另行公开的分享标题',scope,selection:[{moment_id:m.id,version:m.version,public_caption:'明确公开的分享文案'}],settings:{confirm_public_caption:true}},persona)).item;
  const preview=await call(`/journey-shares/${draft.id}/preview`,'POST',{version:draft.version},persona);return call(`/journey-shares/${draft.id}/publish`,'POST',{version:preview.item.version,preview_hash:preview.preview_hash},persona);
 };
 const source=async()=>{
  const j=(await call('/journeys','POST',{title:'PRIVATE_JOURNEY_CANARY'})).item;
  const p=(await call(`/journeys/${j.id}/plan`,'PUT',{version:0,plan:{title:'一份明确允许复用的计划',destination:'沿海',start_date:'2026-01-01',end_date:'2026-04-10',duration_days:100,budget_cents:0,party:{adults:2,children:1,seniors:0},interests:['建筑'],pace:'slow',stops:[{key:'PRIVATE_STOP_KEY_CANARY',day:100,title:'沿着海岸走走',note:'明确公开的计划说明',place:{name:'海边步道'}},{key:'not-selected',day:1,title:'PRIVATE_UNSELECTED_STOP_CANARY'}]}})).item;
  return {j,p,share:await publication(j)};
 };
 const planPublication=async(j,persona='traveler')=>{const draft=(await call(`/journeys/${j.id}/plan/shares`,'POST',{title:'这是一份计划，不是已发生的旅行',scope:'link'},persona)).item,preview=await call(`/journey-shares/${draft.id}/preview`,'POST',{version:draft.version},persona);return call(`/journey-shares/${draft.id}/publish`,'POST',{version:preview.item.version,preview_hash:preview.preview_hash},persona);};
 const allow=async(s,persona='traveler')=>{const preview=await call(`/journey-shares/${s.share.item.id}/copy-template/preview`,'POST',{plan_version:s.p.version,selection:{include:['title','destination','dates','timezone','budget_cents','party','interests','pace'],stop_keys:[s.p.plan.stops[0].key]}},persona);return call(`/journey-shares/${s.share.item.id}/copy-template/allow`,'POST',{template_id:preview.item.id,version:preview.item.version,preview_hash:preview.preview_hash,confirm_public_plan:true},persona);};
 const copyPreview=(s,template,persona='other',plan)=>call('/journey-copies/preview','POST',{token:s.share.token,template_version:template.view.template_version,...(plan?{plan}:{})},persona);
 const confirm=(preview,clientId=uid(),persona='other',status=200,key=uid())=>call('/journey-copies/confirm','POST',{preview_id:preview.preview_id,preview_hash:preview.preview_hash,client_id:clientId},persona,status,key);
 return {db,env,raw,call,source,publication,planPublication,allow,copyPreview,confirm,close:()=>db.close()};
}

test('copy review: all fourteen old migrations and a legacy copy provenance row survive 0014',()=>{
 const baseline=JSON.parse(readFileSync(new URL('../docs/next-stage/evidence/batch8-migration-before.json',import.meta.url),'utf8').replace(/^\uFEFF/,''));assert.equal(baseline.length,14);for(const row of baseline){const name=row.Path.split(/[\\/]/).at(-1);assert.equal(createHash('sha256').update(readFileSync(new URL('../drizzle/'+name,import.meta.url))).digest('hex').toUpperCase(),row.Hash,name);}
 const db=new SQLiteD1();try{db.raw.exec('CREATE TABLE _youxin_migrations(name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)');for(const name of readdirSync(new URL('../drizzle/',import.meta.url)).filter(name=>/^\d{4}_.*\.sql$/.test(name)&&Number(name.slice(0,4))<=13).sort()){db.raw.exec(readFileSync(new URL('../drizzle/'+name,import.meta.url),'utf8'));db.raw.prepare('INSERT INTO _youxin_migrations VALUES(?,?)').run(name,'2026-11-01T00:00:00Z');}
  const at='2026-11-01T00:00:00Z';db.raw.prepare('INSERT INTO customers(id,created_at,updated_at,external_id,name) VALUES(?,?,?,?,?)').run('legacy-copy-owner',at,at,'legacy-owner','旧用户');db.raw.prepare('INSERT INTO journeys(id,created_at,updated_at,customer_id,title) VALUES(?,?,?,?,?)').run('legacy-copy',at,at,'legacy-copy-owner','旧计划');db.raw.prepare('INSERT INTO journey_copy_sources(id,created_at,updated_at,journey_id,source_journey_id,provenance) VALUES(?,?,?,?,?,?)').run('legacy-edge',at,at,'legacy-copy','legacy-root','{"legacy":"不得覆盖"}');const before=db.raw.prepare('SELECT * FROM journey_copy_sources').get();db.migrate(new URL('../drizzle/',import.meta.url));assert.ok(db.raw.prepare("SELECT name FROM _youxin_migrations WHERE name LIKE '0014_%'").get());const after=db.raw.prepare('SELECT * FROM journey_copy_sources WHERE id=?').get(before.id);for(const [key,value]of Object.entries(before))assert.equal(after[key],value,key);db.migrate(new URL('../drizzle/',import.meta.url));assert.equal(db.raw.prepare('SELECT count(*) n FROM journey_copy_sources').get().n,1);assert.deepEqual(db.raw.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{db.close();}
});

test('copy review: public template and HTML cannot recover private records, node identifiers or unselected structure',async()=>{
 const f=fixture();try{const s=await f.source();await f.call(`/published-journeys/${s.share.token}/copy-template`,'GET',{},'unlogged',404);const allowed=await f.allow(s),publicPlan=await f.call(`/published-journeys/${s.share.token}/copy-template`,'GET',{},'unlogged'),shareView=await f.call('/published-journeys/'+s.share.token,'GET',{},'unlogged'),html=await handleJourneySharePage(new Request('http://copy-review.local'+s.share.url),f.env);assert.equal(html.status,200);assert.equal(shareView.view.copy.available,true);assert.equal(publicPlan.view.plan.stops.length,1);assert.equal(publicPlan.view.plan.stops[0].day,100);const serialized=JSON.stringify(publicPlan)+JSON.stringify(shareView)+await html.text();for(const privateValue of ['PRIVATE_',s.j.id,s.p.id,s.j.customer_id,allowed.item.id])assert.ok(!serialized.includes(privateValue),privateValue);await f.call(`/journeys/${s.j.id}/plan`,'GET',{},'other',404);await f.call(`/journeys/${s.j.id}/plan`,'GET',{},'admin',404);}finally{f.close();}
});

test('copy review: repeated confirmation creates one editable private plan and no Moments, days, links, media or orders',async()=>{
 const f=fixture();try{const s=await f.source(),allowed=await f.allow(s),preview=await f.copyPreview(s,allowed);assert.equal(preview.view.plan.start_date,null);assert.equal(preview.view.plan.end_date,null);assert.equal(preview.view.plan.duration_days,100);
  const tables=['moments','journey_days','journey_media','journey_links','orders','bookings','service_bookings','tour_orders'],before=Object.fromEntries(tables.map(table=>[table,f.db.raw.prepare('SELECT count(*) n FROM '+table).get().n]));const clientId=uid(),key=uid(),first=await f.confirm(preview,clientId,'other',200,key),replay=await f.confirm(preview,clientId,'other',200,key);assert.equal(first.item.id,replay.item.id);assert.equal(first.item.visibility,'private');assert.equal(first.item.source_type,'copy');assert.equal(first.plan.plan.stops.length,1);for(const [table,n]of Object.entries(before))assert.equal(f.db.raw.prepare('SELECT count(*) n FROM '+table).get().n,n,table);
  const changed=structuredClone(first.plan.plan);changed.title='这是我修改后的个人计划';changed.budget_cents=120000;const saved=await f.call(`/journeys/${first.item.id}/plan`,'PUT',{version:first.plan.version,plan:changed},'other');assert.equal(saved.item.plan.title,changed.title);assert.equal((await f.call(`/journeys/${s.j.id}/plan`)).item.plan.title,s.p.plan.title);await f.confirm(preview,clientId,'other',409,key);
  const second=await f.confirm(await f.copyPreview(s,allowed),uid());assert.notEqual(second.item.id,first.item.id);const data=await f.call(`/published-journeys/${s.share.token}/copy-template`,'GET',{},'unlogged');assert.equal(data.view.copy_count,2);assert.ok(!JSON.stringify(data).includes('walked'));
 }finally{f.close();}
});

test('copy review: revocation between preview and confirmation prevents creation and old receipts cannot restore source access',async()=>{
 const f=fixture();try{const s=await f.source(),allowed=await f.allow(s),pending=await f.copyPreview(s,allowed),madePreview=await f.copyPreview(s,allowed),clientId=uid(),key=uid(),made=await f.confirm(madePreview,clientId,'other',200,key),before=f.db.raw.prepare('SELECT count(*) n FROM journeys').get().n;
  await f.call(`/journey-shares/${s.share.item.id}/copy-template/revoke`,'POST',{template_id:allowed.item.id,version:allowed.item.version});await f.call(`/published-journeys/${s.share.token}/copy-template`,'GET',{},'unlogged',404);for(const [p,c,k]of [[pending,uid(),uid()],[madePreview,clientId,key]]){const response=await f.raw('/journey-copies/confirm','POST',{preview_id:p.preview_id,preview_hash:p.preview_hash,client_id:c},'other',k);assert.ok([404,409].includes(response.status));}assert.equal(f.db.raw.prepare('SELECT count(*) n FROM journeys').get().n,before);
  const own=await f.call(`/journeys/${made.item.id}/plan`,'GET',{},'other');assert.equal(own.item.plan.title,made.plan.plan.title);assert.deepEqual(own.source,{available:false,label:'来源已不可用',title:null,url:null});
 }finally{f.close();}
});

test('copy review: a second generation has a new direct parent and preserves its original root without public lineage IDs or invented Moments',async()=>{
 const f=fixture();try{const s=await f.source(),allowed=await f.allow(s),second=await f.confirm(await f.copyPreview(s,allowed)),before=f.db.raw.prepare('SELECT count(*) n FROM moments').get().n;const share=await f.planPublication(second.item,'other'),next={j:second.item,p:second.plan,share},nextAllowed=await f.allow(next,'other'),third=await f.confirm(await f.copyPreview(next,nextAllowed,'admin'),uid(),'admin');assert.equal(third.source.lineage.root_journey_id,s.j.id);assert.equal(third.source.lineage.parent_journey_id,second.item.id);assert.equal(third.source.lineage.parent_share_id,share.item.id);assert.equal(f.db.raw.prepare('SELECT count(*) n FROM moments').get().n,before);assert.equal((await f.call('/published-journeys/'+share.token,'GET',{},'unlogged')).view.items.length,0);
  const publicData=await f.call(`/published-journeys/${share.token}/copy-template`,'GET',{},'unlogged');for(const id of [s.j.id,second.item.id,third.item.id])assert.ok(!JSON.stringify(publicData).includes(id));
 }finally{f.close();}
});

test('copy review: revocation while a public template is being projected blocks the late response',async()=>{
 const f=fixture();let release;try{const s=await f.source(),allowed=await f.allow(s);let enter,intercepted=false;const entered=new Promise(resolve=>enter=resolve),gate=new Promise(resolve=>release=resolve),prepare=f.db.prepare.bind(f.db);
  f.db.prepare=sql=>{const statement=prepare(sql);if(sql==='SELECT count(*) n FROM journey_copy_sources WHERE source_share_id=?'&&!intercepted){intercepted=true;return {bind(...args){const bound=statement.bind(...args);return {async first(){const result=await bound.first();enter();await gate;return result;}};}};}return statement;};
  const pending=f.raw(`/published-journeys/${s.share.token}/copy-template`,'GET',{},'unlogged');await entered;await f.call(`/journey-shares/${s.share.item.id}/copy-template/revoke`,'POST',{template_id:allowed.item.id,version:allowed.item.version});release();assert.equal((await pending).status,404);
 }finally{release?.();f.close();}
});

test('copy review: adding the Copy summary never allows an in-flight revoked publication to return its old content',async()=>{
 const f=fixture();let release;try{const s=await f.source();await f.allow(s);let enter,intercepted=false;const entered=new Promise(resolve=>enter=resolve),gate=new Promise(resolve=>release=resolve),prepare=f.db.prepare.bind(f.db);
  f.db.prepare=sql=>{const statement=prepare(sql);if(sql==='SELECT count(*) n FROM journey_copy_sources WHERE source_share_id=?'&&!intercepted){intercepted=true;return {bind(...args){const bound=statement.bind(...args);return {async first(){const result=await bound.first();enter();await gate;return result;}};}};}return statement;};
  const pending=f.raw('/published-journeys/'+s.share.token,'GET',{},'unlogged');await entered;await f.call(`/journey-shares/${s.share.item.id}/revoke`,'POST',{version:s.share.item.version});release();assert.equal((await pending).status,404);
 }finally{release?.();f.close();}
});
