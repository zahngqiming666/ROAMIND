import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readdirSync,readFileSync,existsSync,unlinkSync,rmdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {SQLiteD1} from '../server/sqlite.js';
import {handleApi} from '../server/api.js';
import {Context,uid} from '../server/core.js';
import {normalizeMomentContent} from '../web/journey-model.js';

function fixture(filename=':memory:'){
 const db=new SQLiteD1(filename);db.migrate(new URL('../drizzle/',import.meta.url));
 const env={DB:db,AUTH_MODE:'standalone',LOCAL_DEV:'true'};
 const call=async(url,method='GET',body={},persona='traveler',status=200,key=uid())=>{
  const r=await handleApi(new Request('http://test.local/api/v1'+url,{method,headers:{'Content-Type':'application/json','x-local-persona':persona,'Idempotency-Key':key},body:method==='GET'?undefined:JSON.stringify(body)}),env);
  const data=await r.json();assert.equal(r.status,status,method+' '+url+' '+JSON.stringify(data));return data;
 };
 return {db,env,call,close:()=>db.close()};
}
async function member(f,journey,persona='other',role='editor'){
 const user=(await f.call('/me','GET',{},persona)).customer;
 const c=new Context(new Request('http://test.local'),f.env);c.user={id:journey.customer_id};
 const item=c.insert('journey_members',{journey_id:journey.id,customer_id:user.id,role,status:'active'});await c.commit();return item;
}

test('Journey is independent, defaults private and rejects admin/cross-user access',async()=>{
 const f=fixture();try{
  const j=(await f.call('/journeys','POST',{})).item;
  assert.equal(j.visibility,'private');assert.equal(j.color,'paper');assert.equal(j.start_date,null);
  assert.equal(f.db.raw.prepare('SELECT count(*) AS n FROM orders').get().n,0);
  assert.equal((await f.call('/journeys')).items.length,1);
  for(const who of ['other','admin']){
   await f.call('/journeys/'+j.id,'GET',{},who,404);
   await f.call('/journeys/'+j.id,'PATCH',{version:j.version,title:'越权'},who,404);
   assert.equal((await f.call('/journeys','GET',{},who)).items.length,0);
  }
 }finally{f.close();}
});

test('Journey client ids and request idempotency never create duplicates or replace content',async()=>{
 const f=fixture();try{
  const body={title:'自己的旅程',client_id:'offline-j1'},key=uid();
  const a=(await f.call('/journeys','POST',body,'traveler',200,key)).item;
  const b=(await f.call('/journeys','POST',body,'traveler',200,key)).item;
  const c=(await f.call('/journeys','POST',body)).item;assert.equal(a.id,b.id);assert.equal(a.id,c.id);
  await f.call('/journeys','POST',{...body,title:'内容不同'},'traveler',409);
  assert.equal(f.db.raw.prepare('SELECT count(*) AS n FROM journeys').get().n,1);
 }finally{f.close();}
});

test('Days are lazy and paginated, with no 60-day Journey limit',async()=>{
 const f=fixture();try{
  const j=(await f.call('/journeys','POST',{start_date:'2020-01-01',end_date:'2030-12-31',timezone:'Pacific/Auckland'})).item;
  assert.equal((await f.call('/journeys/'+j.id+'/days')).items.length,0);
  for(const local_date of ['2020-01-01','2025-06-01','2030-12-31'])await f.call('/journeys/'+j.id+'/days','POST',{local_date,intentional_blank:true});
  const first=await f.call('/journeys/'+j.id+'/days?limit=2');assert.equal(first.items.length,2);assert.ok(first.next_cursor);
  const last=await f.call('/journeys/'+j.id+'/days?limit=2&cursor='+encodeURIComponent(first.next_cursor));assert.equal(last.items[0].local_date,'2030-12-31');assert.equal(last.next_cursor,null);
 }finally{f.close();}
});

test('Moments preserve original text and exact local dates; edits require current versions',async()=>{
 const f=fixture();try{
  const j=(await f.call('/journeys','POST',{timezone:'America/Los_Angeles'})).item;
  const original='  风吹过来\n没有想写完整的故事。  ';
  const m=(await f.call('/journeys/'+j.id+'/moments','POST',{text:original,occurred_at:'2026-11-05T02:00:00Z',timezone:'America/Los_Angeles',time_precision:'exact'})).item;
  assert.equal(m.original_text,original);assert.equal(m.local_date,'2026-11-04');assert.equal(m.occurred_at,'2026-11-05T02:00:00.000Z');assert.equal(m.visibility,'private');
  const edited=(await f.call('/moments/'+m.id,'PATCH',{version:m.version,text:'稍后补了一句'})).item;
  assert.equal(edited.original_text,original);assert.equal(edited.text,'稍后补了一句');
  const detail=await f.call('/moments/'+m.id);assert.equal(detail.revisions.length,2);assert.equal(detail.revisions[0].text,original);
  await f.call('/moments/'+m.id,'PATCH',{version:m.version,text:'过时编辑'},'traveler',409);
  await f.call('/moments/'+m.id,'PATCH',{version:edited.version,original_text:'覆盖原文'},'traveler',422);
  await f.call('/journeys/'+j.id+'/moments','POST',{text:'错误时区',timezone:'Not/AZone'},'traveler',422);
  await f.call('/journeys/'+j.id+'/moments','POST',{text:'日期不符',occurred_at:'2026-11-05T02:00:00Z',local_date:'2026-11-05',timezone:'America/Los_Angeles'},'traveler',422);
 }finally{f.close();}
});

test('Unknown/month/year precision and non-text Moments do not fabricate exact times',async()=>{
 const f=fixture();try{
  const j=(await f.call('/journeys','POST',{})).item;
  for(const input of [{emotion:'安静'},{place:{name:'楼下的小路'}},{intentional_blank:true},{text:'大约六月',local_date:'2026-06',time_precision:'month'},{text:'某一年',local_date:'2020',time_precision:'year'}]){
   const m=(await f.call('/journeys/'+j.id+'/moments','POST',input)).item;assert.equal(m.occurred_at,null);
   if(!input.local_date){assert.equal(m.local_date,null);assert.equal(m.time_precision,'unknown');}
  }
  await f.call('/journeys/'+j.id+'/moments','POST',{},'traveler',422);
  await f.call('/journeys/'+j.id+'/moments','POST',{text:'不详',time_precision:'unknown',occurred_at:'2026-11-05T00:00:00Z'},'traveler',422);
  await f.call('/journeys/'+j.id+'/moments','POST',{place:{name:'错误坐标',latitude:91,longitude:0}},'traveler',422);
 }finally{f.close();}
});

test('Active members can contribute but cannot edit others or read private Moments',async()=>{
 const f=fixture();try{
  const j=(await f.call('/journeys','POST',{})).item;const membership=await member(f,j);
  const privateMoment=(await f.call('/journeys/'+j.id+'/moments','POST',{text:'私人的话'})).item;
  const shared=(await f.call('/journeys/'+j.id+'/moments','POST',{text:'一起看见的',visibility:'members'})).item;
  assert.equal((await f.call('/journeys/'+j.id+'/moments','GET',{},'other')).items.length,1);
  await f.call('/moments/'+privateMoment.id,'GET',{},'other',404);
  await f.call('/moments/'+shared.id,'PATCH',{version:shared.version,text:'他人改写'},'other',404);
  const mine=(await f.call('/journeys/'+j.id+'/moments','POST',{text:'同行者自己的记录'},'other')).item;
  await f.call('/moments/'+mine.id,'GET',{},'traveler',404);
  f.db.raw.prepare("UPDATE journey_members SET status='left',version=version+1 WHERE id=?").run(membership.id);
  await f.call('/journeys/'+j.id,'GET',{},'other',404);
  await f.call('/moments/'+shared.id,'GET',{},'other',404);
  assert.equal((await f.call('/moments?owned=1','GET',{},'other')).items[0].id,mine.id);
 }finally{f.close();}
});

test('Deleting Journey preserves each author personal archive; Moment tombstones obey versions',async()=>{
 const f=fixture();try{
  const j=(await f.call('/journeys','POST',{})).item;await member(f,j);
  const m=(await f.call('/journeys/'+j.id+'/moments','POST',{text:'仍然属于我'},'other')).item;
  await f.call('/journeys/'+j.id,'DELETE',{version:j.version},'other',404);
  await f.call('/journeys/'+j.id,'DELETE',{version:j.version});
  await f.call('/journeys/'+j.id,'GET',{},'traveler',404);
  assert.equal((await f.call('/moments/'+m.id,'GET',{},'other')).item.text,'仍然属于我');
  assert.equal((await f.call('/moments?owned=1','GET',{},'other')).items.length,1);
  await f.call('/moments/'+m.id,'DELETE',{version:999},'other',409);
  await f.call('/moments/'+m.id,'DELETE',{version:m.version},'other');
  await f.call('/moments/'+m.id,'GET',{},'other',404);
  assert.ok(f.db.raw.prepare('SELECT deleted_at FROM moments WHERE id=?').get(m.id).deleted_at);
 }finally{f.close();}
});

test('Legacy dry-run and stable conversion preserve service plans without invented Moments',async()=>{
 const f=fixture();try{
  await f.call('/me','GET',{},'admin');
  const source=(await f.call('/trip-requests','POST',{destination:'大理',start_date:'2026-12-01'})).item;
  const body={source_type:'request',source_id:source.id};
  const preview=await f.call('/journeys/from-source','POST',{...body,dry_run:true});assert.equal(preview.dry_run,true);
  assert.equal(f.db.raw.prepare('SELECT count(*) AS n FROM journeys').get().n,0);
  const a=(await f.call('/journeys/from-source','POST',body)).item;
  const b=(await f.call('/journeys/from-source','POST',body)).item;assert.equal(a.id,b.id);
  assert.equal((await f.call('/journeys/'+a.id+'/moments')).items.length,0);
  assert.equal((await f.call('/me/trip-requests')).items[0].id,source.id);
  await f.call('/journeys/from-source','POST',body,'other',404);
  const ctx=(await f.call('/trip-contexts','POST',{destination:'京都'})).item;
  const linked=(await f.call('/journeys/from-source','POST',{source_type:'travel_context',source_id:ctx.id})).item;assert.equal(linked.destination,'京都');
 }finally{f.close();}
});

test('Moment paging has no duplicates and hides other authors private records',async()=>{
 const f=fixture();try{
  const j=(await f.call('/journeys','POST',{})).item;
  for(let i=0;i<5;i++)await f.call('/journeys/'+j.id+'/moments','POST',{text:'片刻 '+i,client_id:'moment-'+i});
  let cursor='',ids=[];do{const page=await f.call('/journeys/'+j.id+'/moments?limit=2'+(cursor?'&cursor='+encodeURIComponent(cursor):''));ids.push(...page.items.map(x=>x.id));cursor=page.next_cursor;}while(cursor);
  assert.equal(ids.length,5);assert.equal(new Set(ids).size,5);
  await f.call('/journeys/'+j.id+'/moments','POST',{text:'不同的内容',client_id:'moment-0'},'traveler',409);
 }finally{f.close();}
});

test('Journey migration survives database reopen and repeated migrate without losing history',async()=>{
 const directory=mkdtempSync(path.join(tmpdir(),'youxin-journey-test-')),filename=path.join(directory,'journey.sqlite');let f=fixture(filename);
 try{
  const j=(await f.call('/journeys','POST',{title:'持久保存'})).item;
  const m=(await f.call('/journeys/'+j.id+'/moments','POST',{text:'重启前的文字'})).item;f.close();f=fixture(filename);
  assert.equal((await f.call('/journeys/'+j.id)).item.title,'持久保存');assert.equal((await f.call('/moments/'+m.id)).item.original_text,'重启前的文字');
  assert.equal(f.db.raw.prepare('SELECT count(*) AS n FROM journeys').get().n,1);
  assert.equal(f.db.raw.prepare('SELECT count(*) AS n FROM _youxin_migrations WHERE name=?').get('0009_journey.sql').n,1);
 }finally{f.close();for(const name of readdirSync(directory)){const target=path.resolve(directory,name);assert.equal(path.dirname(target),path.resolve(directory));unlinkSync(target);}rmdirSync(directory);}
});

test('Idempotency replay rechecks revoked membership and deleted records',async()=>{
 const f=fixture();try{
  const createKey=uid(),j=(await f.call('/journeys','POST',{},'traveler',200,createKey)).item,join=await member(f,j);
  const body={text:'创建时可访问'},momentKey=uid(),m=(await f.call('/journeys/'+j.id+'/moments','POST',body,'other',200,momentKey)).item;
  f.db.raw.prepare("UPDATE journey_members SET status='removed',version=version+1 WHERE id=?").run(join.id);
  await f.call('/journeys/'+j.id+'/moments','POST',body,'other',404,momentKey);
  assert.equal((await f.call('/moments/'+m.id,'GET',{},'other')).item.id,m.id);
  await f.call('/journeys/'+j.id,'DELETE',{version:j.version});
  await f.call('/journeys','POST',{},'traveler',404,createKey);
 }finally{f.close();}
});

test('Journey timeline orders backdated Moments by happened date across pages',async()=>{
 const f=fixture();try{
  const j=(await f.call('/journeys','POST',{})).item;
  for(const local_date of ['2026-06-01','2026-01-01','2026-03-01'])await f.call('/journeys/'+j.id+'/moments','POST',{text:local_date,local_date});
  await f.call('/journeys/'+j.id+'/moments','POST',{text:'不知道是哪一天'});
  const first=await f.call('/journeys/'+j.id+'/moments?limit=2');assert.deepEqual(first.items.map(m=>m.local_date),['2026-01-01','2026-03-01']);
  const last=await f.call('/journeys/'+j.id+'/moments?limit=2&cursor='+encodeURIComponent(first.next_cursor));assert.deepEqual(last.items.map(m=>m.local_date),['2026-06-01',null]);
 }finally{f.close();}
});

test('Journey dates reject year zero and shared normalized content is accepted by the API',async()=>{
 const f=fixture();try{
  await f.call('/journeys','POST',{start_date:'0000-01-01'},'traveler',422);
  const j=(await f.call('/journeys','POST',{})).item;
  await f.call('/journeys/'+j.id+'/days','POST',{local_date:'0000-01-01'},'traveler',422);
  const content=normalizeMomentContent({text:' 原始内容 ',companions:['妈妈'],place:{label:'小路',address:'记得的街道'}});
  const row=(await f.call('/journeys/'+j.id+'/moments','POST',content)).item;assert.equal(row.original_text,' 原始内容 ');assert.deepEqual(row.companions,['妈妈']);assert.equal(row.place.address,'记得的街道');
  const optionalEmotion=(await f.call('/journeys/'+j.id+'/moments','POST',normalizeMomentContent({text:'保留原话',emotion:'  '}))).item;assert.equal(optionalEmotion.emotion,null);
 }finally{f.close();}
});

test('Viewer roles and old business admin privileges cannot create or expose personal records',async()=>{
 const f=fixture();try{
  const j=(await f.call('/journeys','POST',{})).item;await member(f,j,'other','viewer');
  const m=(await f.call('/journeys/'+j.id+'/moments','POST',{text:'private'})).item;
  await f.call('/journeys/'+j.id+'/moments','POST',{text:'viewer cannot write'},'other',404);
  await f.call('/moments/'+m.id,'GET',{},'admin',404);
  await f.call('/moments/'+m.id,'DELETE',{version:m.version},'admin',404);
  await f.call('/journeys/'+j.id+'/moments','POST',{text:'unowned media',media_ids:['arbitrary-old-file-id']},'traveler',404);
 }finally{f.close();}
});

test('Private Moments do not leak dates or private Day notes to Journey members',async()=>{
 const f=fixture();try{
  const j=(await f.call('/journeys','POST',{})).item;await member(f,j);
  const date='1999-12-31';await f.call('/journeys/'+j.id+'/days','POST',{local_date:date,note:'私人备注',intentional_blank:true});
  await f.call('/journeys/'+j.id+'/moments','POST',{text:'private date',local_date:date});
  assert.deepEqual((await f.call('/journeys/'+j.id+'/days','GET',{},'other')).items,[]);
  const otherDay=(await f.call('/journeys/'+j.id+'/days','POST',{local_date:date,note:'同行者自己的备注'},'other')).item;
  assert.equal(otherDay.note,'同行者自己的备注');
  const memberDays=await f.call('/journeys/'+j.id+'/days','GET',{},'other');assert.equal(memberDays.items.length,1);assert.equal(memberDays.items[0].note,'同行者自己的备注');
  await f.call('/journeys/'+j.id+'/moments','POST',{text:'可见日期',local_date:'2001-01-02',visibility:'members'});
  const visibleDays=(await f.call('/journeys/'+j.id+'/days','GET',{},'other')).items;
  const sharedDay=visibleDays.find(d=>d.local_date==='2001-01-02');assert.ok(sharedDay);assert.equal(sharedDay.created_by,undefined);assert.equal(sharedDay.created_at,undefined);
 }finally{f.close();}
});

test('Legacy source kind rejects prototype keys and coercible non-string values',async()=>{
 const f=fixture();try{for(const source_type of ['constructor','toString',['request'],{},null])await f.call('/journeys/from-source','POST',{source_type,source_id:'unused'},'traveler',422);}finally{f.close();}
});

test('Appended Drizzle snapshot and SQL agree on all new columns, indexes and constraints',()=>{
 const f=fixture();try{
  assert.ok(existsSync(new URL('../drizzle/meta/0009_snapshot.json',import.meta.url)),'new migration metadata must accompany the SQL');
  const snapshot=JSON.parse(readFileSync(new URL('../drizzle/meta/0009_snapshot.json',import.meta.url),'utf8'));
  const previous=JSON.parse(readFileSync(new URL('../drizzle/meta/0008_snapshot.json',import.meta.url),'utf8'));
  const journal=JSON.parse(readFileSync(new URL('../drizzle/meta/_journal.json',import.meta.url),'utf8'));
  assert.equal(snapshot.prevId,previous.id);assert.equal(journal.entries.find(x=>x.idx===9).tag,'0009_journey');
  const newNames=Object.keys(snapshot.tables).filter(name=>!previous.tables[name]);assert.equal(newNames.length,12);
  const current=JSON.parse(readFileSync(new URL('../drizzle/meta/'+String(journal.entries.at(-1).idx).padStart(4,'0')+'_snapshot.json',import.meta.url),'utf8'));
  for(const name of newNames){const table=current.tables[name];const actual=f.db.raw.prepare('PRAGMA table_info("'+name+'")').all();assert.deepEqual(actual.map(x=>x.name),Object.keys(table.columns));
   for(const column of actual){const expected=table.columns[column.name];assert.equal(column.type.toLowerCase(),expected.type.toLowerCase(),name+'.'+column.name);assert.equal(!!column.notnull,expected.notNull);assert.equal(!!column.pk,expected.primaryKey);}
   const indexes=f.db.raw.prepare('PRAGMA index_list("'+name+'")').all();for(const expected of Object.values(table.indexes)){assert.ok(indexes.some(x=>x.name===expected.name&&!!x.unique===expected.isUnique));assert.deepEqual(f.db.raw.prepare('PRAGMA index_info("'+expected.name+'")').all().map(x=>x.name),expected.columns);}
   const sql=f.db.raw.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name=?").get(name).sql;for(const check of Object.values(table.checkConstraints||{}))assert.ok(sql.includes(check.name));
   assert.equal(f.db.raw.prepare('PRAGMA foreign_key_list("'+name+'")').all().length,Object.values(table.foreignKeys).reduce((n,x)=>n+x.columnsFrom.length,0));
  }
 }finally{f.close();}
});
