import test from 'node:test';
import assert from 'node:assert/strict';
import {serviceFixture} from './service-fixture.mjs';

async function fixture(){
 const f=await serviceFixture({providers:0});
 f.env.ADMIN_USER_IDS='test-admin,second-admin';
 const secondary=await f.call('/me','GET',{},'second-admin');
 const j=(await f.call('/journeys','POST',{title:'私人旅行'},'customer')).item;
 const m=(await f.call('/journeys/'+j.id+'/moments','POST',{text:'只授权的正文',emotion:'私人心情',place:{name:'授权地名',latitude:22.22,longitude:114.11},companions:['PRIVATE_COMPANION']},'customer')).item;
 const tk=(await f.call('/tickets','POST',{description:'需要客服协助',category:'记录支持'},'customer')).item;
 assert.equal(tk.owner_id,f.admin.staff.id);
 const body={ticket_id:tk.id,staff_id:tk.owner_id,moment_id:m.id,moment_version:m.version,fields:['text','place_name'],expires_at:new Date(Date.now()+900000).toISOString(),confirm:true};
 const grant=async patch=>(await f.call('/support/grants','POST',{...body,...patch},'customer')).id;
 const read=(id,who='test-admin',code=200)=>f.call('/support/inbox/'+id,'GET',{},who,code);
 return {...f,m,tk,body,secondary,grant,read};
}
test('默认超级管理员无授权；只在本人的进行中工单指定受理人和原始字段，每读留痕',async()=>{
 const f=await fixture();try{
  assert.deepEqual((await f.call('/support/inbox')).items,[]);
  await f.call('/moments/'+f.m.id,'GET',{},'test-admin',404);
  assert.equal((await f.call('/support/options','GET',{},'customer')).items[0].staff_id,f.admin.staff.id);
  assert.deepEqual((await f.call('/support/options','GET',{},'outsider')).items,[]);
  for(const patch of [{fields:[]},{fields:['media_ids']},{fields:['original_text']},{confirm:false},{expires_at:'2000-01-01T00:00:00Z'}])await f.call('/support/grants','POST',{...f.body,...patch},'customer',422);
  await f.call('/support/grants','POST',f.body,'outsider',404);
  const otherJourney=(await f.call('/journeys','POST',{title:'另一位旅客'},'outsider')).item;
  const otherMoment=(await f.call('/journeys/'+otherJourney.id+'/moments','POST',{text:'未同意分享'},'outsider')).item;
  const otherTicket=(await f.call('/tickets','POST',{category:'支持',description:'其他工单'},'outsider')).item;
  await f.call('/support/grants','POST',{...f.body,moment_id:otherMoment.id,moment_version:otherMoment.version},'customer',404);
  await f.call('/support/grants','POST',{...f.body,ticket_id:otherTicket.id},'customer',404);
  await f.call('/support/grants','POST',{...f.body,staff_id:f.secondary.staff.id},'customer',404);
  const id=await f.grant();
  assert.deepEqual((await f.call('/support/inbox','GET',{},'second-admin')).items,[]);
  await f.read(id,'second-admin',404);await f.read(id,'outsider',403);
  for(let i=0;i<2;i++){
   const detail=await f.read(id);assert.deepEqual(detail.fields,{text:'只授权的正文',place_name:'授权地名'});
   assert.doesNotMatch(JSON.stringify(detail),/PRIVATE_COMPANION|22\.22|114\.11|私人心情/);
  }
  const history=(await f.call('/support/grants/'+id+'/history','GET',{},'customer')).items;
  assert.equal(history.filter(e=>e.action==='support.read').length,2);
  assert.doesNotMatch(JSON.stringify(history),/只授权的正文|授权地名|私人心情/);
  await f.call('/support/grants/'+id+'/history','GET',{},'second-admin',404);
  await f.call('/support/grants/'+id+'/revoke','POST',{},'outsider',404);
  await f.call('/support/grants/'+id+'/revoke','POST',{},'customer');
  await f.read(id,'test-admin',404);
 }finally{f.close()}
});
test('授权对版本、撤销、过期、工单状态/负责人、工作人员停用和源删除实时生效',async()=>{
 const f=await fixture();try{
  const id=await f.grant();
  f.db.raw.prepare("UPDATE support_access_grants SET expires_at='2000-01-01T00:00:00Z' WHERE id=?").run(id);
  await f.read(id,'test-admin',404);
  const due=await f.grant();
  const past='2000-01-01T00:00:00.000Z';
  f.db.raw.prepare('INSERT INTO account_deletions(id,created_at,updated_at,customer_id,requested_at,delete_after) VALUES(?,?,?,?,?,?)').run('test-due-support',past,past,f.m.author_id,past,past);
  await f.read(due,'test-admin',404);
  f.db.raw.prepare("UPDATE account_deletions SET status='cancelled' WHERE id='test-due-support'").run();
  const reassigned=await f.grant();
  f.db.raw.prepare('UPDATE service_tickets SET owner_id=? WHERE id=?').run(f.secondary.staff.id,f.tk.id);
  await f.read(reassigned,'test-admin',404);await f.read(reassigned,'second-admin',404);
  f.db.raw.prepare('UPDATE service_tickets SET owner_id=? WHERE id=?').run(f.admin.staff.id,f.tk.id);
  await f.read(reassigned,'test-admin',404);
  const changed=await f.grant();
  const updated=(await f.call('/moments/'+f.m.id,'PATCH',{version:f.m.version,text:'编辑后不在原授权中'},'customer')).item;
  await f.read(changed,'test-admin',404);await f.call('/support/grants','POST',f.body,'customer',404);
  const ticketGrant=await f.grant({moment_version:updated.version});
  f.db.raw.prepare("UPDATE service_tickets SET status='closed' WHERE id=?").run(f.tk.id);
  await f.read(ticketGrant,'test-admin',404);
  f.db.raw.prepare("UPDATE service_tickets SET status='processing' WHERE id=?").run(f.tk.id);
  const inactive=await f.grant({moment_version:updated.version});
  f.db.raw.prepare('UPDATE staff SET active=0 WHERE id=?').run(f.admin.staff.id);await f.read(inactive,'test-admin',403);
  f.db.raw.prepare('UPDATE staff SET active=1 WHERE id=?').run(f.admin.staff.id);await f.read(inactive,'test-admin',404);
  const deleted=await f.grant({moment_version:updated.version});
  await f.call('/moments/'+f.m.id,'DELETE',{version:updated.version},'customer');
  await f.read(deleted,'test-admin',404);assert.deepEqual((await f.call('/support/inbox')).items,[]);
 }finally{f.close()}
});

