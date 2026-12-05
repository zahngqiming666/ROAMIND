import test from 'node:test';
import assert from 'node:assert/strict';
import {serviceFixture} from './service-fixture.mjs';
import {fixture as tourFixture} from './v12-fixture.mjs';
import {catalogMiniProgramUrl} from '../server/catalog-links.js';

const base='/admin/catalog-maintenance';
const details={image_url:'/images/v13/shaxi-old-town.jpg',image_source:'TEST-已核对图片来源',cancellation_policy:'TEST-取消前人工核对',safety_notes:'TEST-注意事项',audience:'TEST-适用人群',booking_requirements:'TEST-至少提前一天咨询'};
const read=(f,id)=>f.call(base+'/services/'+id);
async function complete(f,id){
 const current=await read(f,id);
 await f.call(base+'/services/'+id,'PATCH',{version:current.row.version,metadata_version:current.metadata.version,details,reason:'TEST-完善服务资料'});
 return read(f,id);
}

test('服务维护真实串联缺项、编辑、发布、过期后停用，保持记录身份和其他详情',async()=>{
 const f=await serviceFixture({providers:1});
 try{
  const id=f.suppliers[0].sku_id;
  const initial=await read(f,id);assert.ok(initial.summary.issue_count>0);
  await f.call(base+'/services/'+id+'/status','POST',{version:initial.row.version,metadata_version:0,action:'publish',status:'bookable',expires_at:f.until,reason:'TEST-缺项不能发布'},'test-admin',422);
  const edited=await complete(f,id);assert.equal(edited.summary.state,'ready');assert.equal(JSON.parse(edited.row.details).service_type,'photo');
  await f.call(base+'/services/'+id,'PATCH',{version:initial.row.version,metadata_version:0,title:'STALE',reason:'TEST-过期编辑'},'test-admin',409);
  await f.call(base+'/services/'+id+'/status','POST',{version:edited.row.version,metadata_version:edited.metadata.version,action:'publish',status:'consultation',expires_at:f.until,reason:'TEST-人工核验发布'});
  let current=await read(f,id);assert.equal(current.summary.state,'published');assert.equal((await f.call('/experiences/'+id)).item.id,id);
  f.db.raw.prepare("UPDATE suppliers SET verification_expires_at='2001-01-01T00:00:00.000Z' WHERE id=?").run(f.suppliers[0].id);
  current=await read(f,id);assert.equal(current.summary.attention_required,true);
  await f.call(base+'/services/'+id+'/status','POST',{version:current.row.version,metadata_version:current.metadata.version,action:'disable',reason:'TEST-过期也能安全下架'});
  const final=await read(f,id);assert.equal(final.summary.state,'disabled');assert.equal(final.row.id,id);
  assert.equal(f.db.raw.prepare('SELECT count(*) n FROM service_skus WHERE id=?').get(id).n,1);
  assert.ok(final.audit.some(x=>x.action==='catalog.service_disable'&&x.reason.includes('安全下架')));
 }finally{f.close()}
});

test('资源来源和负责人可维护，版本冲突不会覆盖，也不会触碰发布状态',async()=>{
 const f=await serviceFixture({providers:1});
 try{
  const id=f.suppliers[0].sku_id,initial=await read(f,id),body={version:initial.row.version,metadata_version:0,owner_id:f.admin.staff.id,source:'TEST-运营原始资料编号A',reason:'TEST-登记责任与来源'};
  await f.call(base+'/services/'+id+'/metadata','PUT',body);
  const current=await read(f,id);assert.equal(current.summary.source,body.source);assert.equal(current.summary.owner_id,f.admin.staff.id);assert.equal(current.row.status,initial.row.status);
  await f.call(base+'/services/'+id+'/metadata','PUT',{...body,source:'stale'},'test-admin',409);
  assert.equal((await read(f,id)).summary.source,body.source);
  await f.call(base+'/services/'+id+'/metadata','PUT',{...body,metadata_version:1,owner_id:'nonexistent'},'test-admin',404);
  const list=await f.call(base+'?kind=services&q='+id);assert.equal(list.items.length,1);assert.equal(list.items[0].source,body.source);
 }finally{f.close()}
});

test('小程序入口只保存真实格式的受限 HTTPS 链接，显式默认端口也拒绝，可撤回',async()=>{
 for(const url of ['https://wxaurl.cn/TEST_token','https://wxmpurl.cn/TEST-token','https://mp.weixin.qq.com/s/TEST-token'])assert.equal(catalogMiniProgramUrl(url),url);
 for(const url of ['http://wxaurl.cn/TEST','https://wxaurl.cn:443/TEST','https://wxaurl.cn:8443/TEST','https://u:p@wxaurl.cn/TEST','https://wxaurl.cn.evil.example/TEST','https://evil.example/TEST','https://wxaurl.cn/','https://wxmpurl.cn/a/b','https://mp.weixin.qq.com/','javascript:alert(1)','https://wxaurl.cn/TE\nST'])assert.equal(catalogMiniProgramUrl(url),'',url);
 const f=await serviceFixture({providers:1});
 try{
  const id=f.suppliers[0].sku_id,path=base+'/services/'+id+'/metadata',body={version:1,metadata_version:0,owner_id:f.admin.staff.id,source:'TEST-来源',reason:'TEST-真实链接格式边界'};
  await f.call(path,'PUT',{...body,mini_program_url:'https://wxaurl.cn:443/TEST'},'test-admin',422);
  await f.call(path,'PUT',{...body,mini_program_url:'https://wxaurl.cn/TEST_token'});
  assert.equal((await read(f,id)).metadata.mini_program_url,'https://wxaurl.cn/TEST_token');
  await f.call(path,'PUT',{...body,metadata_version:1,mini_program_url:''});
  assert.equal((await read(f,id)).metadata.mini_program_url,'');
 }finally{f.close()}
});

test('线路完整性沿用真实授权与班期；重复建议不自动下架、合并或删除',async()=>{
 const f=await serviceFixture({providers:0});
 try{
  const t=await tourFixture(f.call),original=await f.call(base+'/tours/'+t.product.id);assert.equal(original.summary.state,'published');assert.equal(original.summary.issue_count,0);
  const copied=(await f.call('/admin/tours/'+t.product.id+'/copy','POST',{title:'  '+t.product.title+'  ',reason:'TEST-重复资料待核对'})).item;
  const draft=await f.call(base+'/tours/'+copied.id);assert.equal(draft.summary.state,'incomplete');assert.ok(draft.summary.checks.find(x=>x.id==='departures'&&!x.ok));
  const duplicates=await f.call(base+'/duplicates');assert.ok(duplicates.groups.some(g=>g.items.some(x=>x.id===copied.id)&&g.items.some(x=>x.id===t.product.id)));
  const before=f.db.raw.prepare('SELECT id,status,revision FROM tour_products ORDER BY id').all();
  await f.call(base+'/duplicate-reviews','POST',{ids:[t.product.id,copied.id],decision:'recommend_merge',reason:'TEST-只建议合并资料，保留订单主体'});
  assert.deepEqual(f.db.raw.prepare('SELECT id,status,revision FROM tour_products ORDER BY id').all(),before);
  assert.equal((await f.call(base+'/duplicates')).reviews[0].decision,'recommend_merge');
  assert.equal((await f.call('/tours/'+t.product.id)).item.id,t.product.id);
  assert.ok((await f.call(base+'/tours/'+copied.id)).audit.some(x=>x.action==='catalog.duplicate_review'));
  await f.call(base+'/duplicate-reviews','POST',{ids:[copied.id],decision:'recommend_merge',reason:'TEST'},'test-admin',422);
 }finally{f.close()}
});

test('用户维护只修改允许资料，业务手机号始终未核验，授权与其他偏好原样保留',async()=>{
 const f=await serviceFixture({providers:1});
 try{
  const id=f.customer.customer.id;
  f.db.raw.prepare('UPDATE customers SET preferences=? WHERE id=?').run(JSON.stringify({history_enabled:false,notification_consent:{wechat:false,sms:false},private_marker:'KEEP',destination:'云南'}),id);
  await f.demand({contact_phone:'13800138000',contact_consent:true});
  const path='/admin/customer-maintenance/'+id,current=await f.call(path);
  assert.equal(current.item.phone.binding_status,'unbound');assert.equal(current.item.phone.contact_status,'unverified');assert.equal(current.item.phone.masked_contact,'138****8000');
  assert.ok(!JSON.stringify(current).includes('private_marker'));assert.ok(!JSON.stringify(current).includes('external_id'));
  await f.call(path,'PATCH',{version:current.item.version,name:'TEST-维护后的昵称',preferences:{destination:'大理',interests:['自然','人文','自然']},reason:'TEST-用户确认旅行资料'});
  const after=await f.call(path);assert.equal(after.item.name,'TEST-维护后的昵称');assert.deepEqual(after.item.preferences.interests,['自然','人文']);
  const stored=JSON.parse(f.db.raw.prepare('SELECT preferences FROM customers WHERE id=?').get(id).preferences);
  assert.equal(stored.private_marker,'KEEP');assert.equal(stored.history_enabled,false);assert.deepEqual(stored.notification_consent,{wechat:false,sms:false});
  await f.call(path,'PATCH',{version:after.item.version,preferences:{history_enabled:true},reason:'TEST-不得代授权'},'test-admin',422);
  await f.call(path,'PATCH',{version:after.item.version,phone_verified:true,reason:'TEST-不得伪造绑定'},'test-admin',422);
  await f.call(path,'PATCH',{version:current.item.version,name:'STALE',reason:'TEST-冲突'},'test-admin',409);
  assert.ok(after.audit.some(x=>x.action==='admin.customer_profile_updated'&&x.reason.includes('用户确认')));
 }finally{f.close()}
});

test('用户暂停实际阻止登录访问，恢复不改授权，工作人员和注销流程不能被越过',async()=>{
 const f=await serviceFixture({providers:0});
 try{
  const id=f.customer.customer.id,path='/admin/customer-maintenance/'+id,current=await f.call(path);
  await f.call(path,'PATCH',{version:current.item.version,status:'suspended',reason:'TEST-明确暂停'});
  await f.call('/me','GET',{},'customer',403);
  const paused=await f.call(path);await f.call(path,'PATCH',{version:paused.item.version,status:'active',reason:'TEST-人工复核恢复'});
  await f.call('/me','GET',{},'customer');
  const adminPath='/admin/customer-maintenance/'+f.admin.customer.id,admin=await f.call(adminPath);
  await f.call(adminPath,'PATCH',{version:admin.item.version,status:'suspended',reason:'TEST-不能从资料页停用工作人员'},'test-admin',409);
  f.db.raw.prepare("UPDATE customers SET status='deactivated',version=version+1 WHERE id=?").run(id);
  const deactivated=await f.call(path);assert.equal(deactivated.item.editable,false);
  await f.call(path,'PATCH',{version:deactivated.item.version,status:'active',reason:'TEST-不能绕过用户停用流程'},'test-admin',409);
 }finally{f.close()}
});

test('维护接口不向普通用户开放，缓存重放也重新检查管理员权限',async()=>{
 const f=await serviceFixture({providers:1});
 try{
  const id=f.suppliers[0].sku_id,path=base+'/services/'+id+'/metadata';
  for(const url of [base+'?kind=services',base+'/duplicates','/admin/customer-maintenance','/admin/customer-maintenance/'+f.customer.customer.id])await f.call(url,'GET',{},'outsider',403);
  const body={version:1,metadata_version:0,owner_id:f.admin.staff.id,source:'TEST-权限核验',reason:'TEST-权限核验'};
  await f.call(path,'PUT',body,'outsider',403);
  await f.call(path,'PUT',body,'test-admin',200,'catalog-replay');
  f.db.raw.prepare('UPDATE staff SET active=0 WHERE id=?').run(f.admin.staff.id);
  await f.call(path,'PUT',body,'test-admin',403,'catalog-replay');
 }finally{f.close()}
});
