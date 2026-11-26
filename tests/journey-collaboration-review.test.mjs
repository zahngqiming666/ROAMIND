import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {SQLiteD1} from '../server/sqlite.js';
import {handleApi} from '../server/api.js';
import {uid} from '../server/core.js';

function fixture(){const db=new SQLiteD1();db.migrate(new URL('../drizzle/',import.meta.url));const objects=new Map(),hooks={},env={DB:db,AUTH_MODE:'standalone',LOCAL_DEV:'true',BUCKET:{async put(key,bytes){objects.set(key,new Uint8Array(bytes))},async get(key){await hooks.get?.(key);return objects.has(key)?{body:objects.get(key)}:null},async delete(key){objects.delete(key)}}};
 const raw=(route,method='GET',body={},persona='traveler',key=uid())=>handleApi(new Request('http://review.local/api/v1'+route,{method,headers:{'Content-Type':'application/json','X-Local-Persona':persona,'Idempotency-Key':key},body:method==='GET'?undefined:JSON.stringify(body)}),env);
 const call=async(route,method='GET',body={},persona='traveler',status=200,key=uid())=>{const response=await raw(route,method,body,persona,key),data=await response.json();assert.equal(response.status,status,`${method} ${route}: ${JSON.stringify(data)}`);return data};
 const join=async(j,memberRole='editor',key=uid())=>{const other=(await call('/me','GET',{},'other')).customer,invite=(await call('/journeys/'+j.id+'/invitations','POST',{target_customer_id:other.id,role:memberRole})).item;return {invite,...await call('/journey-invitations/'+invite.id+'/accept','POST',{version:invite.version},'other',200,key)}};
 return {db,env,raw,call,join,hooks,close:()=>db.close()};
}

test('review: 0000 through 0010 migration bytes still match the pre-Batch5 snapshot',()=>{
 const hashes=JSON.parse(readFileSync(new URL('../docs/next-stage/evidence/batch5-migration-before.json',import.meta.url),'utf8'));assert.equal(hashes.length,11);
 for(const row of hashes){const filename=row.Path.split(/[\\/]/).at(-1),actual=createHash('sha256').update(readFileSync(new URL('../drizzle/'+filename,import.meta.url))).digest('hex').toUpperCase();assert.equal(actual,row.Hash,filename+' must remain immutable');}
});

test('review: applying 0011 to an actual 0010 database preserves live and deleted legacy companions without fabricating consent',async()=>{
 const db=new SQLiteD1();try{
  db.raw.exec('CREATE TABLE _youxin_migrations(name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)');
  for(const file of readdirSync(new URL('../drizzle/',import.meta.url)).filter(x=>/^00(?:0\d|10)_.*\.sql$/.test(x)).sort()){db.raw.exec(readFileSync(new URL('../drizzle/'+file,import.meta.url),'utf8'));db.raw.prepare('INSERT INTO _youxin_migrations VALUES(?,?)').run(file,'2026-11-01T00:00:00Z');}
  const at='2026-11-01T00:00:00Z';for(const id of ['owner','known'])db.raw.prepare('INSERT INTO customers(id,created_at,updated_at,external_id,name) VALUES(?,?,?,?,?)').run(id,at,at,id==='owner'?'local:traveler':'local:other',id);
  db.raw.prepare('INSERT INTO journeys(id,created_at,updated_at,customer_id,title) VALUES(?,?,?,?,?)').run('legacy-journey',at,at,'owner','旧旅程');
  db.raw.prepare('INSERT INTO journey_companions(id,created_at,updated_at,version,journey_id,created_by,name,customer_id,deleted_at) VALUES(?,?,?,?,?,?,?,?,?)').run('legacy-live',at,at,4,'legacy-journey','owner','  旧的同行文字注记  ','known',null);
  db.raw.prepare('INSERT INTO journey_companions(id,created_at,updated_at,version,journey_id,created_by,name,customer_id,deleted_at) VALUES(?,?,?,?,?,?,?,?,?)').run('legacy-deleted',at,at,3,'legacy-journey','owner','旧已删除注记',null,at);
  const before=db.raw.prepare('SELECT * FROM journey_companions ORDER BY id').all();db.migrate(new URL('../drizzle/',import.meta.url));
  const rows=db.raw.prepare('SELECT * FROM journey_companions ORDER BY id').all();assert.equal(rows.length,2);for(let index=0;index<rows.length;index++){for(const [key,value]of Object.entries(before[index]))assert.equal(rows[index][key],value,key);assert.equal(rows[index].status,'unlinked');assert.equal(rows[index].target_customer_id,null);assert.equal(rows[index].accepted_at,null);assert.equal(rows[index].expires_at,null)}
  assert.equal(db.raw.prepare('PRAGMA foreign_keys').get().foreign_keys,1);assert.equal(db.raw.prepare('PRAGMA foreign_key_check').all().length,0);db.migrate(new URL('../drizzle/',import.meta.url));assert.equal(db.raw.prepare('SELECT count(*) n FROM journey_companions').get().n,2);
  const response=await handleApi(new Request('http://review.local/api/v1/journeys/legacy-journey/companions',{headers:{'X-Local-Persona':'traveler'}}),{DB:db,AUTH_MODE:'standalone',LOCAL_DEV:'true'});assert.equal(response.status,200);const data=await response.json();assert.equal(data.items.length,1);assert.equal(data.items[0].name,'  旧的同行文字注记  ');assert.equal(data.items[0].customer_id,null);assert.equal(data.items[0].status,'unlinked');
 }finally{db.close()}
});

test('review: 0011 snapshot columns, indexes, foreign keys and checks match the migrated database',()=>{
 const snapshot=JSON.parse(readFileSync(new URL('../drizzle/meta/0011_snapshot.json',import.meta.url),'utf8')),prior=JSON.parse(readFileSync(new URL('../drizzle/meta/0010_snapshot.json',import.meta.url),'utf8')),journal=JSON.parse(readFileSync(new URL('../drizzle/meta/_journal.json',import.meta.url),'utf8'));assert.equal(snapshot.prevId,prior.id);assert.equal(journal.entries.find(entry=>entry.idx===11).tag,'0011_journey_collaboration');assert.equal(journal.entries.find(entry=>entry.idx===11).idx,11);
 const f=fixture();try{for(const name of ['journey_invitations','journey_companions']){const spec=snapshot.tables[name],columns=f.db.raw.prepare('PRAGMA table_info('+name+')').all();assert.deepEqual(columns.map(x=>x.name).sort(),Object.keys(spec.columns).sort());for(const column of columns){const expected=spec.columns[column.name];assert.equal(column.type.toLowerCase(),expected.type.toLowerCase());assert.equal(!!column.notnull,expected.notNull);assert.equal(!!column.pk,expected.primaryKey);assert.equal(column.dflt_value,expected.default===undefined?null:String(expected.default))}
  const indexes=f.db.raw.prepare('PRAGMA index_list('+name+')').all().filter(x=>x.origin!=='pk');assert.deepEqual(indexes.map(x=>x.name).sort(),Object.keys(spec.indexes).sort());for(const index of indexes){assert.equal(!!index.unique,spec.indexes[index.name].isUnique);assert.deepEqual(f.db.raw.prepare('PRAGMA index_info('+index.name+')').all().map(x=>x.name),spec.indexes[index.name].columns)}
  const expected=Object.values(spec.foreignKeys).map(x=>[x.tableTo,x.columnsFrom[0],x.columnsTo[0],x.onDelete.toUpperCase(),x.onUpdate.toUpperCase()].join('|')).sort(),actual=f.db.raw.prepare('PRAGMA foreign_key_list('+name+')').all().map(x=>[x.table,x.from,x.to,x.on_delete,x.on_update].join('|')).sort();assert.deepEqual(actual,expected);const sql=f.db.raw.prepare("SELECT sql FROM sqlite_master WHERE name=?").get(name).sql.replaceAll('`','"');for(const check of Object.values(spec.checkConstraints)){assert(sql.includes(check.name));assert(sql.includes(check.value),'Missing '+check.value)}
 }}finally{f.close()}
});

test('review: a removal receipt cannot claim the member is removed after that member rejoined',async()=>{
 const f=fixture();try{const j=(await f.call('/journeys','POST',{})).item,first=await f.join(j),key=uid(),route='/journeys/'+j.id+'/members/'+first.member.id,body={version:first.member.version};await f.call(route,'DELETE',body,'traveler',200,key);const second=await f.join(j,'viewer');assert.equal(second.member.id,first.member.id);await f.call(route,'DELETE',body,'traveler',409,key);assert.equal((await f.call('/journeys/'+j.id,'GET',{},'other')).role,'viewer');}finally{f.close()}
});

test('review: old accepted receipt must not return its stale editor membership after downgrade',async()=>{
 const f=fixture();try{const j=(await f.call('/journeys','POST',{})).item,key=uid(),joined=await f.join(j,'editor',key);await f.call('/journeys/'+j.id+'/members/'+joined.member.id,'PATCH',{version:joined.member.version,role:'viewer'});await f.call('/journey-invitations/'+joined.invite.id+'/accept','POST',{version:joined.invite.version},'other',409,key);await f.call('/journeys/'+j.id+'/moments','POST',{text:'不能借旧回执重新写入'},'other',404);}finally{f.close()}
});

test('review: leave revokes an in-flight media read and rejoin as viewer does not restore old sharing or creation rights',async()=>{
 const f=fixture();try{
  const j=(await f.call('/journeys','POST',{title:'真正调用退出接口的审查'})).item,joined=await f.join(j),bytes=readFileSync(new URL('../miniprogram/assets/ui-icons/route.png',import.meta.url)),sha256=createHash('sha256').update(bytes).digest('hex');
  const start=(await f.call('/journey-media/uploads','POST',{name:'original.png',mime:'image/png',size:bytes.length,sha256,client_id:uid()},'other')).item;await f.call('/journey-media/uploads/'+start.id+'/chunks/0','PUT',{base64:bytes.toString('base64')},'other');await f.call('/journey-media/uploads/'+start.id+'/complete','POST',{},'other');
  const key=uid(),operation={op_id:key,action:'moment.create',journey_id:j.id,payload:{client_id:uid(),text:'  本人的第一句话\n不因退出被重写。  ',visibility:'members',media_ids:[start.id]}},m=(await f.call('/journeys/sync','POST',operation,'other',200,key)).item;
  let entered,release;const blocked=new Promise(resolve=>entered=resolve),gate=new Promise(resolve=>release=resolve);f.hooks.get=async path=>{if(path.includes('/original/')){entered();await gate}};
  const reading=f.raw('/journey-media/'+start.id+'/content');await blocked;await f.call('/journeys/'+j.id+'/leave','POST',{version:joined.member.version},'other');release();assert.equal((await reading).status,404);delete f.hooks.get;
  const own=(await f.call('/moments/'+m.id,'GET',{},'other')).item;assert.equal(own.original_text,operation.payload.text);assert.equal(own.text,operation.payload.text);assert.equal(own.visibility,'private');await f.call('/moments/'+m.id,'GET',{},'traveler',404);await f.call('/journey-media/'+start.id,'GET',{},'traveler',404);assert.equal((await f.raw('/journey-media/'+start.id+'/content','GET',{},'other')).status,200);
  await f.join(j,'viewer');await f.call('/moments/'+m.id,'GET',{},'traveler',404);assert.equal((await f.call('/journeys/'+j.id+'/moments')).items.length,0);await f.call('/journeys/sync','POST',operation,'other',404,key);await f.call('/journeys/'+j.id+'/moments','POST',{text:'查看者不能新建'},'other',404);
  const edited=(await f.call('/moments/'+m.id,'PATCH',{version:own.version,text:'补记自己的经历'},'other')).item;assert.equal(edited.original_text,operation.payload.text);assert.equal(edited.visibility,'private');await f.call('/moments/'+m.id,'PATCH',{version:edited.version,text:'容器创建者不能改他人原文'},'traveler',404);
 }finally{f.close()}
});
