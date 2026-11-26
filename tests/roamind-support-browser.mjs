import assert from 'node:assert/strict';
import path from 'node:path';
import {browserFixture} from './journey-browser-fixture.mjs';

const f=await browserFixture('support-access',4367,{viewport:{width:390,height:844}});
try {
 const owner=f.page;
 const staff=await f.identityContext('admin');
 const outsider=await f.identityContext('other');
 const local=await f.context.request.post(f.base+'/dev/session',{data:{persona:'traveler'}});
 assert.equal(local.status(),200);
 const create=async(route,body)=>(await(await f.api(route,{method:'POST',body})).json()).item;
 const j=await create('/journeys',{title:'洱海手账'});
 await create('/journeys/'+j.id+'/moments',{text:'在木栈道边听到第一声鸟鸣。',emotion:'仅自己知道的心情',place:{name:'仅自己知道的地点',latitude:22,longitude:114}});
 await create('/tickets',{category:'记录支持',description:'检查手账文字换行。'});
 const shot=async (p,name)=>{const filename=path.join(f.directory,name+'.png');await p.screenshot({path:filename});f.report.screenshots.push(path.relative(f.root,filename).replaceAll('\\','/'));};
 await f.step('受理人没有默认授权，另一位旅客不能进入工作人员查阅',async()=>{
  await staff.page.goto(f.base+'/support.html?desk=1');
  await staff.page.getByText('目前没有可查阅的授权。').waitFor();
  await outsider.page.goto(f.base+'/support.html?desk=1');
  await outsider.page.getByRole('status').filter({hasText:'没有此操作的权限'}).waitFor();
 });
 await f.step('主人选择一条片刻和一个可见字段，在手机宽度预览并确认',async()=>{
  await owner.goto(f.base+'/support.html');
  await owner.getByRole('button',{name:'预览授权内容'}).waitFor();
  const checkboxes=owner.getByRole('checkbox');
  for(const cb of await checkboxes.all()) assert.equal(await cb.isChecked(),false);
  await owner.getByRole('checkbox',{name:'当前文字'}).check();
  await owner.getByRole('button',{name:'预览授权内容'}).click();
  const dialog=owner.locator('dialog[open]');
  await dialog.getByText('在木栈道边听到第一声鸟鸣。').waitFor();
  assert.equal(await dialog.getByText('仅自己知道的心情').count(),0);
  assert.equal(await owner.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await shot(owner,'01-owner-field-preview');
  await dialog.getByRole('button',{name:'确认授权'}).click();
  await owner.getByRole('status').filter({hasText:'授权已保存'}).waitFor();
 });
 await f.step('工作人员只能打开指定字段，主人查得到本次读取记录',async()=>{
  const p=staff.page;await p.getByRole('button',{name:'刷新我的授权'}).click();
  const read=p.getByRole('button',{name:'查阅授权字段'});await read.click();
  const dialog=p.locator('dialog[open]');await dialog.getByText('在木栈道边听到第一声鸟鸣。').waitFor();
  assert.equal(await dialog.locator('dd').count(),1);
  assert.doesNotMatch(await dialog.innerText(),/仅自己知道/);await shot(p,'02-staff-field-read');
  await owner.getByRole('button',{name:'查阅记录'}).click();
  await owner.locator('dialog[open]').getByText('读取授权字段',{exact:false}).waitFor();
  await shot(owner,'03-owner-read-audit');
  await owner.getByRole('button',{name:'关闭'}).click();
 });
 await f.step('主人撤权，已打开页面自动收起原文，刷新后列表清空',async()=>{
  await owner.getByRole('button',{name:'立即撤销'}).click();
  await owner.getByRole('status').filter({hasText:'授权已撤销'}).waitFor();
  await staff.page.locator('dialog[open]').waitFor({state:'hidden'});
  await staff.page.getByRole('button',{name:'刷新我的授权'}).click();
  await staff.page.getByText('目前没有可查阅的授权。').waitFor();
  assert.equal(await staff.page.getByText('在木栈道边听到第一声鸟鸣。').count(),0);
 });
 await f.finish();
}finally{await f.close()}

