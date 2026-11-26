import assert from 'node:assert/strict';
import path from 'node:path';
import {mkdir,writeFile} from 'node:fs/promises';
import {browserFixture} from './journey-browser-fixture.mjs';
import {clickControl,waitForApplication} from './application-browser-controls.mjs';

const f=await browserFixture('private-gpx',4373,{viewport:{width:390,height:844}});
const p=f.page;
try{
 await f.context.request.post(f.base+'/dev/session',{data:{persona:'traveler'}});
 const other=await f.identityContext('other');
 const j=(await(await f.api('/journeys',{method:'POST',body:{title:'沙溪轨迹'}})).json()).item;
 const k=(await(await f.api('/journeys',{method:'POST',body:{title:'另一段旅程'}})).json()).item;
 const traveler=(await(await f.api('/me')).json()).customer;
 const recipient=(await(await other.api('/me')).json()).customer;
 const invitation=(await(await f.api('/journeys/'+j.id+'/invitations',{method:'POST',body:{target_customer_id:recipient.id,role:'viewer'}})).json()).item;
 await other.api('/journey-invitations/'+invitation.id+'/accept',{method:'POST',body:{version:invitation.version}});
 await f.api('/journeys/'+j.id+'/moments',{method:'POST',body:{text:'手动地点',place:{name:'手动沙溪点',latitude:25.10,longitude:99.86}}});
 const origin=Date.UTC(2024,5,1,0,0,0),time=t=>new Date(origin+t*1000).toISOString();
 const point=(lat,lon,t)=>'<trkpt lat="'+lat+'" lon="'+lon+'">'+(t==null?'':'<time>'+time(t)+'</time>')+'</trkpt>';
 const wrap=body=>'<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1"><trk>'+body+'</trk></gpx>';
 const seg=points=>'<trkseg>'+points.join('')+'</trkseg>';
 const sample=wrap(seg([point(25.1112345,99.86,0),point(25.1122345,99.86,60),point(28.7,105,3600)])+seg([point(10,110,8000)]));
 const blocked=[];p.on('request',req=>{if((req.postData()||'').includes('25.1112345')||req.url().includes('25.1112345'))blocked.push(req.method())});
 async function show(page,id){
  const route='journey/'+id;await page.goto(f.base+'/#'+route);await waitForApplication(page,route);
  const btn=page.locator('[data-action="jx-view-map"]');await clickControl(btn);
  await page.locator('[data-gpx-editor][data-bound="1"]').waitFor();
 }
 const file=async(xml)=>p.locator('[data-gpx-file]').setInputFiles({name:'private.gpx',mimeType:'application/gpx+xml',buffer:Buffer.from(xml)});
 const active=p.locator('[data-gpx-active]'),preview=p.locator('[data-gpx-preview]'),status=p.locator('[data-gpx-status]');
 await f.step('手动点独立显示，无文件时不显示轨迹里程；核对分段后才显示轨迹',async()=>{
  await show(p,j.id);assert.ok(await p.getByText('手动沙溪点',{exact:true}).isVisible());assert.equal(await active.isVisible(),false);
  await file(sample);await preview.waitFor();assert.match(await preview.innerText(),/4 个测点 · 3 段/);assert.match(await preview.innerText(),/约 111 米/);
  assert.equal(await active.isVisible(),false);
  await p.getByRole('button',{name:'取消导入'}).click();assert.equal(await preview.isVisible(),false);assert.equal(await active.isVisible(),false);
  await file(sample);await p.getByRole('button',{name:'确认在本页显示'}).click();await active.waitFor();
  assert.equal(await active.locator('polyline').count(),1);assert.equal(await active.locator('circle[fill="none"]').count(),0);
  await p.locator('[data-gpx-overlay]').check();assert.equal(await active.locator('circle[fill="none"]').count(),1);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 });
 await f.step('超限、缺时间、无轨迹或错误地理数据均拒绝，原有已确认轨迹保留',async()=>{
  for(const [input,message]of [
   [wrap(seg([point(25,99,null)])),'带时区'],[wrap(seg([point(91,100,12)])),'超出范围'],
   [wrap(seg([point(25,99,15),point(25,99.1,14)])),'递增'],
   ['<gpx><rte><rtept lat="25" lon="99"/></rte></gpx>','没有带时间'],
   [wrap(seg(Array.from({length:5001},(_,i)=>point(25,99,i)))),'5,000'],[' '.repeat(1536*1024+1),'1.5 MiB']]){
    await file(input);await status.filter({hasText:message}).waitFor();assert.equal(await preview.isVisible(),false);assert.match(await active.innerText(),/约 111 米/);
  }
 });
 await f.step('同旅程其他成员和本账号其他旅程均无轨迹，原标签页内返回后保留',async()=>{
  await show(other.page,j.id);assert.equal(await other.page.locator('[data-gpx-active]').isVisible(),false);
  await show(p,k.id);assert.equal(await active.isVisible(),false);
  await show(p,j.id);await active.waitFor();assert.equal(blocked.length,0);
 });
 await f.step('单点没有里程，主动清除、刷新及账号退出后不保留原轨迹',async()=>{
  await file(wrap(seg([point(25.12,99.88,90)])));await p.getByRole('button',{name:'确认在本页显示'}).click();
  assert.match(await active.innerText(),/缺少连续测点，无法估算距离/);
  await p.getByRole('button',{name:'清除此旅程的轨迹'}).click();assert.equal(await active.isVisible(),false);
  await file(sample);await p.getByRole('button',{name:'确认在本页显示'}).click();
  await p.reload();await show(p,j.id);assert.equal(await active.isVisible(),false);
  await file(sample);await p.getByRole('button',{name:'确认在本页显示'}).click();
  // Refresh application identity in the same JS document as a real account change.
  await f.context.request.post(f.base+'/dev/session',{data:{persona:'other'}});
  await p.goto(f.base+'/#profile');await waitForApplication(p,'profile');
  await p.evaluate(()=>window.dispatchEvent(new Event('online')));
  await p.goto(f.base+'/#admin');await waitForApplication(p,'admin');
  await p.goto(f.base+'/#profile-settings');await waitForApplication(p,'profile-settings');
  const signOut=p.locator('[data-action="logout"]');await clickControl(signOut);
  await p.waitForFunction(()=>!document.querySelector('[data-gpx-editor]'));
  await f.context.request.post(f.base+'/dev/session',{data:{persona:'traveler'}});
  await p.reload();await show(p,j.id);assert.equal(await active.isVisible(),false);assert.equal(blocked.length,0);
 });
 await f.step('明确勾选后同账号刷新可恢复，同一浏览器另一账号和另一旅程看不到。清除单条后刷新不再恢复',async()=>{
  const save=p.getByRole('checkbox',{name:'保存在此设备'});
  await file(sample);await preview.waitFor();assert.equal(await save.isChecked(),false);await save.check();
  await p.getByRole('button',{name:'确认在本页显示'}).click();
  await p.reload();await show(p,j.id);await active.waitFor();assert.match(await active.innerText(),/已保存在此设备/);
  await show(p,k.id);assert.equal(await active.isVisible(),false);
  await f.context.request.post(f.base+'/dev/session',{data:{persona:'other'}});await p.reload();await show(p,j.id);
  assert.equal(await active.isVisible(),false);
  await file(wrap(seg([point(-8,70,0)])));try{await preview.waitFor({timeout:3500})}catch{throw Error('成员预览未出现 '+await p.locator('[data-gpx-editor]').innerText())}await save.check();await p.getByRole('button',{name:'确认在本页显示'}).click();
  await f.context.request.post(f.base+'/dev/session',{data:{persona:'traveler'}});await p.reload();await show(p,j.id);
  assert.match(await active.innerText(),/4 个测点/);
  await p.getByRole('button',{name:'清除此旅程的轨迹'}).click();await p.reload();await show(p,j.id);assert.equal(await active.isVisible(),false);
  await file(sample);await save.check();await p.getByRole('button',{name:'确认在本页显示'}).click();
  const clear=await p.evaluate(async owner=>(await import('/account-local-cleanup.js')).clearLocalAccountData(owner),traveler.id);
  assert.equal(clear.complete,true);assert.ok(clear.stores.localStorage.deleted>=1);
  await p.reload();await show(p,j.id);assert.equal(await active.isVisible(),false);
  await f.context.request.post(f.base+'/dev/session',{data:{persona:'other'}});await p.reload();await show(p,j.id);assert.match(await active.innerText(),/1 个测点/);
  await p.getByRole('button',{name:'清除此旅程的轨迹'}).click();assert.equal(blocked.length,0);
 });
 await f.step('浏览器拒绝本机保存时保留预览并显示原因，取消勾选仍可仅本页使用',async()=>{
  await p.evaluate(()=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key.includes(':gpx-track:'))throw new DOMException('Storage unavailable','QuotaExceededError');return original.call(this,key,value)}});
  await file(sample);await p.getByRole('checkbox',{name:'保存在此设备'}).check();await p.getByRole('button',{name:'确认在本页显示'}).click();
  await status.filter({hasText:'本机保存失败'}).waitFor();assert.equal(await preview.isVisible(),true);
  await p.getByRole('checkbox',{name:'保存在此设备'}).uncheck();await p.getByRole('button',{name:'确认在本页显示'}).click();
  assert.match(await active.innerText(),/仅本页可见/);assert.equal(blocked.length,0);
 });
 assert.ok(traveler.id!==recipient.id);await f.finish();
 await mkdir(path.join(f.root,'deliverables/reports'),{recursive:true});
 await writeFile(path.join(f.root,'deliverables/reports/gpx-browser.json'),JSON.stringify({passed:true,engine:'Chrome',width:390,height:844,checks:f.report.checks,issues:f.report.page_errors,storage:'默认仅本页内存；主动勾选才进入既有当前账号本机存储分区。跨账号及跨旅程隔离、显式清除与既有账号删除清理函数均在浏览器中实测。未观察到含导入坐标的请求。',scope:'合成 GPX 数据、独立 SQLite 与开发身份；没有定位权限请求或现场路测。'},null,2)+'\n');
}finally{await f.close()}

