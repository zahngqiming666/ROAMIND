import test from 'node:test';
import assert from 'node:assert/strict';
import {SQLiteD1} from '../server/sqlite.js';
import {handleApi} from '../server/api.js';
import {Context, uid} from '../server/core.js';

test('confirmed signed moments form separate books, explicit editing rights expire, private edits keep authorship',async()=>{
 const db=new SQLiteD1();db.migrate(new URL('../drizzle/',import.meta.url));const env={DB:db,AUTH_MODE:'standalone',LOCAL_DEV:'true'};
 const call=async(path,body=null,user='traveler',status=200)=>{
  const response=await handleApi(new Request('http://test.local/api/v1'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-Local-Persona':user,'Idempotency-Key':uid()},body:body?JSON.stringify(body):undefined}),env);
  const value=await response.json();assert.equal(response.status,status,JSON.stringify(value));return value;
 };
 try{
  const me=(await call('/me')).customer.id,friend=(await call('/me',null,'other')).customer.id;
  const j=(await call('/journeys',{title:'同行'})).item.id,path='/journeys/'+j;
  const invitation=(await call(path+'/invitations',{target_customer_id:friend,role:'editor'})).item;
  await call('/journey-invitations/'+invitation.id+'/accept',{version:invitation.version},'other');
  const m=(await call(path+'/moments',{text:'日落',visibility:'members'},'other')).item;
  const secret=(await call(path+'/moments',{text:'私人的话'},'other')).item;
  await call('/moments/'+m.id+'/annotations',{remark:'私人的注解',annotation:'读完又想起了那一刻'});await call('/moments/'+m.id+'/annotations',{remark:''});
  assert.equal((await call('/moments/'+m.id+'/annotations')).items.filter(x=>x.kind==='annotation').length,1);
  assert.deepEqual((await call('/moments/'+m.id+'/annotations',null,'other')).items,[]);
  const folio=path+'/folios/'+me;
  assert.deepEqual((await call(folio)).leaves,[]);
  await call(folio+'/accept',{moment_ids:[m.id,secret.id]},'traveler',404);
  assert.deepEqual((await call(folio)).leaves,[]);
  await call(folio+'/accept',{moment_ids:[m.id]});await call(folio+'/accept',{moment_ids:[m.id]});
  const leaf=(await call(folio)).leaves[0];assert.equal(leaf.author_id,friend);assert.equal(leaf.source_text,'日落');assert.equal((await call(folio)).leaves.length,1);
  await call(folio,null,'other',404);
  await call(path+'/folio-grants',{editor_id:friend,active:true});
  await call(folio+'/edit',{leaf_id:leaf.id,version:leaf.version,title:'光落在湖面',note:'写在书页边缘',sticker:'✦',layout:'grid'},'other');
  const edited=(await call(folio)).leaves[0];assert.equal(edited.note,'写在书页边缘');assert.equal(edited.source_text,'日落');assert.equal(edited.author_id,friend);
  await call(path+'/folio-grants',{editor_id:friend,active:false});await call(folio,null,'other',404);
  await call(path+'/moments',{text:'太久前',capture_time_adjusted:true,time_precision:'exact',occurred_at:new Date(Date.now()-8*86400000).toISOString()},'traveler',422);
  await call(path+'/moments',{text:'上周的片刻',capture_time_adjusted:true,time_precision:'exact',occurred_at:new Date(Date.now()-6*86400000).toISOString()});
  const c=new Context(new Request('http://test.local'),env);c.user={id:friend};
  const row=await c.one('SELECT * FROM moments WHERE id=?',m.id);c.update('moments',row,{visibility:'private'});await c.commit();assert.equal((await call(folio)).leaves.length,0);
 }finally{db.close()}
});
