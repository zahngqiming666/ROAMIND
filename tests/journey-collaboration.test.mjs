import {deactivateForTest} from './journey-deactivation-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SQLiteD1} from '../server/sqlite.js';
import {handleApi} from '../server/api.js';
import {Context,uid} from '../server/core.js';

const png=new Uint8Array(readFileSync(new URL('../miniprogram/assets/ui-icons/route.png',import.meta.url)));
function fixture(){const db=new SQLiteD1();db.migrate(new URL('../drizzle/',import.meta.url));const objects=new Map(),env={DB:db,AUTH_MODE:'standalone',LOCAL_DEV:'true',BUCKET:{async put(key,bytes){objects.set(key,new Uint8Array(bytes));},async get(key){return objects.has(key)?{body:objects.get(key)}:null;},async delete(key){objects.delete(key);}}};
 const raw=(route,method='GET',body={},persona='traveler',key=uid(),headers={})=>handleApi(new Request('http://test.local/api/v1'+route,{method,headers:{'Content-Type':'application/json','x-local-persona':persona,'Idempotency-Key':key,...headers},body:method==='GET'?undefined:JSON.stringify(body)}),env);
 const call=async(route,method='GET',body={},persona='traveler',status=200,key=uid(),headers={})=>{const response=await raw(route,method,body,persona,key,headers),data=await response.json();assert.equal(response.status,status,`${method} ${route} (${persona}): ${JSON.stringify(data)}`);return data;};
 const user=async(persona='traveler')=>(await call('/me','GET',{},persona)).customer;
 const journey=async()=> (await call('/journeys','POST',{title:'熟人的共同旅程'})).item;
 const invite=async(j,persona='other',role='editor')=>(await call('/journeys/'+j.id+'/invitations','POST',{target_customer_id:(await user(persona)).id,role})).item;
 const join=async(j,persona='other',role='editor')=>{const invitation=await invite(j,persona,role);return call('/journey-invitations/'+invitation.id+'/accept','POST',{version:invitation.version},persona);};
 const media=async(persona='other')=>{const sha256=Buffer.from(await crypto.subtle.digest('SHA-256',png)).toString('hex'),start=await call('/journey-media/uploads','POST',{name:'original.png',mime:'image/png',size:png.length,sha256,client_id:uid()},persona);await call('/journey-media/uploads/'+start.item.id+'/chunks/0','PUT',{base64:Buffer.from(png).toString('base64')},persona);return (await call('/journey-media/uploads/'+start.item.id+'/complete','POST',{},persona)).item;};
 return {db,env,raw,call,user,journey,invite,join,media,close:()=>db.close()};}
async function seedMember(f,j,persona='other'){const c=new Context(new Request('http://test.local'),f.env);c.user={id:j.customer_id};const row=c.insert('journey_members',{journey_id:j.id,customer_id:(await f.user(persona)).id,role:'editor',status:'active'});await c.commit();return row;}

test('a departed author immediately loses all member-visible read grants including timeline, Day and media',async()=>{
 const f=fixture();try{const j=await f.journey(),member=await seedMember(f,j),asset=await f.media(),m=(await f.call('/journeys/'+j.id+'/moments','POST',{text:'作者的原话',visibility:'members',local_date:'2026-05-01',media_ids:[asset.id]},'other')).item;
  await f.call('/journeys/'+j.id+'/days','POST',{local_date:'2026-05-02',note:'作者共享的日期',visibility:'members'},'other');assert.equal((await f.raw('/journey-media/'+asset.id+'/content')).status,200);
  f.db.raw.prepare("UPDATE journey_members SET status='left',version=version+1 WHERE id=?").run(member.id);
  await f.call('/moments/'+m.id,'GET',{},'traveler',404);assert.equal((await f.call('/journeys/'+j.id+'/moments')).items.length,0);assert.equal((await f.call('/journeys/'+j.id+'/days')).items.length,0);await f.call('/journey-media/'+asset.id,'GET',{},'traveler',404);assert.equal((await f.raw('/journey-media/'+asset.id+'/content')).status,404);
  assert.equal((await f.call('/moments/'+m.id,'GET',{},'other')).item.original_text,'作者的原话');assert.equal((await f.raw('/journey-media/'+asset.id+'/content','GET',{},'other')).status,200);
 }finally{f.close();}
});

test('deactivated authors withdraw references and a deactivated container owner closes the shared container',async()=>{
 const f=fixture();try{const j=await f.journey();await seedMember(f,j);const m=(await f.call('/journeys/'+j.id+'/moments','POST',{text:'注销前的原始内容',visibility:'members'},'other')).item;
  await deactivateForTest(f,'other');await f.call('/moments/'+m.id,'GET',{},'traveler',404);assert.equal((await f.call('/journeys/'+j.id+'/moments')).items.length,0);await f.call('/moments/'+m.id,'GET',{},'other',403);assert.equal(f.db.raw.prepare('SELECT original_text FROM moments WHERE id=?').get(m.id).original_text,'注销前的原始内容');
 }finally{f.close();}
 const g=fixture();try{const j=await g.journey();await seedMember(g,j);const m=(await g.call('/journeys/'+j.id+'/moments','POST',{text:'成员自己的档案',visibility:'members'},'other')).item;await deactivateForTest(g);await g.call('/journeys/'+j.id,'GET',{},'other',404);assert.equal((await g.call('/journeys','GET',{},'other')).items.length,0);assert.equal((await g.call('/moments/'+m.id,'GET',{},'other')).item.original_text,'成员自己的档案');}finally{g.close();}
});

test('editors can write their own Moments but only the owner can edit the container',async()=>{
 const f=fixture();try{const j=await f.journey();await seedMember(f,j);await f.call('/journeys/'+j.id,'PATCH',{version:j.version,title:'编辑者不管理容器'},'other',404);const a=(await f.call('/journeys/'+j.id+'/moments','POST',{text:'自己的原文'},'other')).item;await f.call('/moments/'+a.id,'PATCH',{version:a.version,text:'容器主人代改'},'traveler',404);await f.call('/moments/'+a.id,'DELETE',{version:a.version},'traveler',404);}finally{f.close();}
});

test('direct invitations disclose no target profile, require their exact target, and expose no anonymous bearer access',async()=>{
 const f=fixture();try{const j=await f.journey(),target=await f.user('other'),created=await f.call('/journeys/'+j.id+'/invitations','POST',{target_customer_id:target.id,role:'editor',expires_in_hours:24}),inv=created.item;
  assert.equal(inv.status,'pending');assert.equal(inv.target_customer_id,target.id);assert.ok(inv.invite_url.endsWith('/'+inv.id));assert.equal(inv.target_name,undefined);assert.equal((await f.call('/journey-invitations','GET',{},'other')).items[0].id,inv.id);
  await f.call('/journey-invitations/'+inv.id,'GET',{},'admin',404);await f.call('/journey-invitations/'+inv.id+'/accept','POST',{version:inv.version},'admin',404);await f.call('/journeys/'+j.id,'GET',{},'other',404);await f.call('/journey-invitations/'+inv.id,'GET',{},'unlogged',401);
  const accepted=await f.call('/journey-invitations/'+inv.id+'/accept','POST',{version:inv.version},'other');assert.equal(accepted.item.status,'accepted');assert.equal(accepted.member.role,'editor');assert.equal((await f.call('/journeys','GET',{},'other')).items[0].role,'editor');
  const members=await f.call('/journeys/'+j.id+'/members?limit=1','GET',{},'other');assert.equal(members.self_role,'editor');assert.equal(members.self_member.customer_id,target.id);assert.equal(members.owner_id,j.customer_id);assert.ok(members.next_cursor);assert.ok(members.items.every(x=>typeof x.display_name==='string'));
 }finally{f.close();}
});

test('invitations validate known targets, finite roles and lifetime, and prevent pending duplicates',async()=>{
 const f=fixture();try{const j=await f.journey(),target=await f.user('other');for(const body of [{target_customer_id:j.customer_id,role:'editor'},{target_customer_id:target.id,role:'owner'},{target_customer_id:target.id,role:'editor',expires_in_hours:0},{target_customer_id:target.id,role:'viewer',expires_in_hours:721}])await f.call('/journeys/'+j.id+'/invitations','POST',body,'traveler',422);
  await f.call('/journeys/'+j.id+'/invitations','POST',{target_customer_id:'unknown-account',role:'viewer'},'traveler',404);await f.invite(j);await f.call('/journeys/'+j.id+'/invitations','POST',{target_customer_id:target.id,role:'viewer'},'traveler',409);assert.equal(f.db.raw.prepare('SELECT count(*) n FROM journey_invitations').get().n,1);
 }finally{f.close();}
});

test('expired, declined and revoked invitations cannot grant membership or replay pending previews',async()=>{
 const f=fixture();try{const j=await f.journey(),target=await f.user('other'),body={target_customer_id:target.id,role:'viewer'},key=uid(),inv=(await f.call('/journeys/'+j.id+'/invitations','POST',body,'traveler',200,key)).item;
  const revoked=(await f.call('/journey-invitations/'+inv.id+'/revoke','POST',{version:inv.version})).item;assert.equal(revoked.status,'revoked');await f.call('/journey-invitations/'+inv.id+'/accept','POST',{version:revoked.version},'other',409);await f.call('/journeys/'+j.id+'/invitations','POST',body,'traveler',409,key);assert.equal((await f.call('/journey-invitations/'+inv.id,'GET',{},'other')).item.journey_title,null);
  const second=await f.invite(j,'other','viewer');const declined=(await f.call('/journey-invitations/'+second.id+'/decline','POST',{version:second.version},'other')).item;assert.equal(declined.status,'declined');
  const third=await f.invite(j);f.db.raw.prepare("UPDATE journey_invitations SET expires_at='2000-01-01T00:00:00Z' WHERE id=?").run(third.id);assert.equal((await f.call('/journey-invitations/'+third.id,'GET',{},'other')).item.status,'expired');await f.call('/journey-invitations/'+third.id+'/accept','POST',{version:third.version},'other',409);
  assert.equal(f.db.raw.prepare("SELECT count(*) n FROM journey_members WHERE role<>'owner'").get().n,0);assert.equal((await f.invite(j)).status,'pending');
 }finally{f.close();}
});

test('concurrent accepted replay creates one membership and later removal invalidates that old receipt',async()=>{
 const f=fixture();try{const j=await f.journey(),inv=await f.invite(j),key=uid(),body={version:inv.version},route='/journey-invitations/'+inv.id+'/accept';const [a,b]=await Promise.all([f.call(route,'POST',body,'other',200,key),f.call(route,'POST',body,'other',200,key)]);assert.equal(a.member.id,b.member.id);assert.equal(f.db.raw.prepare('SELECT count(*) n FROM journey_members').get().n,2);
  await f.call('/journeys/'+j.id+'/members/'+a.member.id,'DELETE',{version:a.member.version});await f.call(route,'POST',body,'other',404,key);await f.call('/journeys/'+j.id,'GET',{},'other',404);
 }finally{f.close();}
});

test('role changes are owner-managed and viewers cannot add records while authors retain their own edits',async()=>{
 const f=fixture();try{const j=await f.journey(),joined=await f.join(j),m=(await f.call('/journeys/'+j.id+'/moments','POST',{text:'编辑者留下的记录'},'other')).item;
  await f.call('/journeys/'+j.id+'/members/'+joined.member.id,'PATCH',{version:joined.member.version,role:'viewer'},'other',404);const viewer=(await f.call('/journeys/'+j.id+'/members/'+joined.member.id,'PATCH',{version:joined.member.version,role:'viewer'})).item;assert.equal(viewer.role,'viewer');await f.call('/journeys/'+j.id+'/moments','POST',{text:'查看者不能新增'},'other',404);
  assert.equal((await f.call('/moments/'+m.id,'PATCH',{version:m.version,text:'自己的旧记录仍归本人'},'other')).item.text,'自己的旧记录仍归本人');await f.call('/journeys/'+j.id+'/members/'+viewer.id,'PATCH',{version:joined.member.version,role:'editor'},'traveler',409);
  const owner=(await f.call('/journeys/'+j.id+'/members')).self_member;await f.call('/journeys/'+j.id+'/leave','POST',{version:owner.version},'traveler',409);await f.call('/journeys/'+j.id+'/members/'+owner.id,'DELETE',{version:owner.version},'traveler',409);
 }finally{f.close();}
});

test('leave withdraws prior sharing with versioned history and rejoining does not silently share it again',async()=>{
 const f=fixture();try{const j=await f.journey(),joined=await f.join(j),asset=await f.media(),key=uid(),body={text:'不可由关系变化销毁的原文',local_date:'2026-06-01',visibility:'members',media_ids:[asset.id],client_id:'leave-original'},m=(await f.call('/journeys/'+j.id+'/moments','POST',body,'other',200,key)).item;
  await f.call('/journeys/'+j.id+'/leave','POST',{version:joined.member.version},'other');const own=await f.call('/moments/'+m.id,'GET',{},'other');assert.equal(own.item.visibility,'private');assert.equal(own.item.original_text,m.original_text);assert.equal(own.item.version,m.version+1);assert.ok(own.revisions.some(r=>r.kind==='collaboration_revoked'));
  await f.call('/moments/'+m.id,'GET',{},'traveler',404);assert.equal((await f.raw('/journey-media/'+asset.id+'/content')).status,404);await f.call('/journeys/'+j.id+'/moments','POST',body,'other',404,key);
  await f.join(j);assert.equal((await f.call('/journeys/'+j.id+'/moments')).items.length,0);assert.equal((await f.call('/moments/'+m.id,'GET',{},'other')).item.visibility,'private');
  const shared=(await f.call('/moments/'+m.id,'PATCH',{version:own.item.version,visibility:'members'},'other')).item;assert.equal((await f.call('/moments/'+m.id)).item.author_name,(await f.user('other')).name);assert.equal((await f.call('/moments/'+m.id)).item.original_text,undefined);assert.equal(shared.original_text,m.original_text);
 }finally{f.close();}
});

test('removing an author revokes shared days and linked media while keeping personal originals',async()=>{
 const f=fixture();try{const j=await f.journey(),joined=await f.join(j),asset=await f.media(),m=(await f.call('/journeys/'+j.id+'/moments','POST',{text:'被移除作者的原文',visibility:'members',local_date:'2026-08-04',media_ids:[asset.id]},'other')).item;
  await f.call('/journeys/'+j.id+'/days','POST',{local_date:'2026-08-05',note:'曾经共享的日期',visibility:'members'},'other');await f.call('/journeys/'+j.id+'/members/'+joined.member.id,'DELETE',{version:joined.member.version});assert.equal((await f.call('/journeys/'+j.id+'/days')).items.length,0);await f.call('/journey-media/'+asset.id,'GET',{},'traveler',404);assert.equal((await f.call('/moments/'+m.id,'GET',{},'other')).item.original_text,m.original_text);
 }finally{f.close();}
});

test('companion labels remain private, and an account link is created only by the target accepting',async()=>{
 const f=fixture();try{const j=await f.journey(),joined=await f.join(j);await f.join(j,'admin','viewer');const target=await f.user('other');
  const label=(await f.call('/journeys/'+j.id+'/companions','POST',{name:'妈妈'})).item;assert.equal(label.status,'unlinked');assert.equal(label.customer_id,null);assert.equal((await f.call('/journeys/'+j.id+'/companions','GET',{},'other')).items.length,0);
  const pending=(await f.call('/journey-companions/'+label.id+'/request','POST',{version:label.version,target_customer_id:target.id})).item;assert.equal(pending.status,'pending');assert.equal(pending.customer_id,null);await f.call('/journey-companions/'+pending.id+'/accept','POST',{version:pending.version},'traveler',404);await f.call('/journey-companions/'+pending.id,'GET',{},'admin',404);
  assert.equal((await f.call('/journey-companions?direction=received','GET',{},'other')).items[0].id,label.id);const accepted=(await f.call('/journey-companions/'+label.id+'/accept','POST',{version:pending.version},'other')).item;assert.equal(accepted.customer_id,target.id);assert.equal(accepted.status,'accepted');assert.equal((await f.call('/journeys/'+j.id+'/companions','GET',{},'admin')).items.length,0);
  await f.call('/journeys/'+j.id+'/leave','POST',{version:joined.member.version},'other');const revoked=(await f.call('/journey-companions/'+label.id)).item;assert.equal(revoked.status,'revoked');assert.equal(revoked.customer_id,null);
 }finally{f.close();}
});

test('companion requests cannot add strangers or grant content access and either consenting party can revoke',async()=>{
 const f=fixture();try{const j=await f.journey(),other=await f.user('other');await f.call('/journeys/'+j.id+'/companions','POST',{name:'已知账号但未入群',target_customer_id:other.id},'traveler',404);await f.join(j);const privateMoment=(await f.call('/journeys/'+j.id+'/moments','POST',{text:'关联不等于分享'})).item;
  const pending=(await f.call('/journeys/'+j.id+'/companions','POST',{name:'同行名字',target_customer_id:other.id})).item,accepted=(await f.call('/journey-companions/'+pending.id+'/accept','POST',{version:pending.version},'other')).item;await f.call('/moments/'+privateMoment.id,'GET',{},'other',404);
  const revoked=(await f.call('/journey-companions/'+pending.id+'/revoke','POST',{version:accepted.version},'other')).item;assert.equal(revoked.status,'revoked');assert.equal(revoked.customer_id,null);const again=(await f.call('/journey-companions/'+pending.id+'/request','POST',{version:revoked.version,target_customer_id:other.id})).item;
  f.db.raw.prepare("UPDATE journey_companions SET expires_at='2000-01-01T00:00:00Z' WHERE id=?").run(again.id);await f.call('/journey-companions/'+again.id+'/accept','POST',{version:again.version},'other',409);
 }finally{f.close();}
});

test('deleting a container cancels outstanding invitations and withdraws shared personal content',async()=>{
 const f=fixture();try{const j=await f.journey();await f.join(j);const inv=await f.invite(j,'admin','viewer'),m=(await f.call('/journeys/'+j.id+'/moments','POST',{text:'容器删除仍保留',visibility:'members'},'other')).item;await f.call('/journeys/'+j.id,'DELETE',{version:j.version});await f.call('/journey-invitations/'+inv.id,'GET',{},'admin',404);const own=(await f.call('/moments/'+m.id,'GET',{},'other')).item;assert.equal(own.visibility,'private');assert.equal(own.original_text,'容器删除仍保留');}finally{f.close();}
});

test('new invitation and companion routes enforce expected account before any private projection',async()=>{
 const f=fixture();try{const owner=(await f.user()).id;for(const route of ['/journey-invitations','/journey-invitations/unknown','/journey-companions','/journey-companions/unknown'])await f.call(route,'GET',{},'other',401,uid(),{'X-Journey-Owner':owner});}finally{f.close();}
});

test('old accept and removal receipts cannot describe a later membership generation',async()=>{
 const f=fixture();try{const j=await f.journey(),inv=await f.invite(j),key=uid(),route='/journey-invitations/'+inv.id+'/accept',joined=await f.call(route,'POST',{version:inv.version},'other',200,key),removeKey=uid(),removeRoute='/journeys/'+j.id+'/members/'+joined.member.id;
  await f.call(removeRoute,'DELETE',{version:joined.member.version},'traveler',200,removeKey);await f.join(j,'other','viewer');await f.call(route,'POST',{version:inv.version},'other',409,key);await f.call(removeRoute,'DELETE',{version:joined.member.version},'traveler',409,removeKey);
 }finally{f.close();}
});

test('departure committed while a Moment write is in flight prevents that write from restoring sharing',async()=>{
 const f=fixture();try{const j=await f.journey(),joined=await f.join(j);let reached,release;const blocked=new Promise(r=>reached=r),resume=new Promise(r=>release=r),batch=f.db.batch.bind(f.db);let pause=true;
  f.db.batch=async statements=>{if(pause&&statements.some(s=>s.sql.startsWith('INSERT INTO moments '))){pause=false;reached();await resume;}return batch(statements);};
  const pending=f.raw('/journeys/'+j.id+'/moments','POST',{text:'迟到的分享',visibility:'members'},'other');await blocked;await f.call('/journeys/'+j.id+'/leave','POST',{version:joined.member.version},'other');release();assert.equal((await pending).status,409);assert.equal((await f.call('/moments','GET',{},'other')).items.length,0);
 }finally{f.close();}
});

test('container deletion committed during invitation acceptance cannot create a late membership',async()=>{
 const f=fixture();try{const j=await f.journey(),inv=await f.invite(j);let reached,release;const blocked=new Promise(r=>reached=r),resume=new Promise(r=>release=r),batch=f.db.batch.bind(f.db);let pause=true;
  f.db.batch=async statements=>{if(pause&&statements.some(s=>s.sql.startsWith('INSERT INTO journey_members '))){pause=false;reached();await resume;}return batch(statements);};
  const pending=f.raw('/journey-invitations/'+inv.id+'/accept','POST',{version:inv.version},'other');await blocked;await f.call('/journeys/'+j.id,'DELETE',{version:j.version});release();assert.equal((await pending).status,409);assert.equal(f.db.raw.prepare("SELECT count(*) n FROM journey_members WHERE role<>'owner'").get().n,0);
 }finally{f.close();}
});

test('disabling the owner closes shared reads without locking another authors archive edits',async()=>{
 const f=fixture();try{const j=await f.journey();await f.join(j);const m=(await f.call('/journeys/'+j.id+'/moments','POST',{text:'自己的原话',visibility:'members'},'other')).item;f.db.raw.prepare("UPDATE customers SET status='disabled' WHERE id=?").run(j.customer_id);
  await f.call('/journeys/'+j.id,'GET',{},'other',404);const edited=(await f.call('/moments/'+m.id,'PATCH',{version:m.version,text:'仍能修改个人档案'},'other')).item;assert.equal(edited.visibility,'private');assert.equal(edited.original_text,m.original_text);await f.call('/moments/'+m.id,'PATCH',{version:edited.version,visibility:'members'},'other',404);
 }finally{f.close();}
});
