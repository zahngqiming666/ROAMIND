import assert from 'node:assert/strict';
import path from 'node:path';
import net from 'node:net';
import {mkdtemp, mkdir, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {fixture} from '../../tests/v12-fixture.mjs';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=fileURLToPath(new URL('../../',import.meta.url));
const browserLabel=process.env.OPERATIONS_BROWSER_LABEL||'chrome';
if(!['chrome','edge'].includes(browserLabel))throw Error('Unsupported browser label');
const artifact=path.join(root,'deliverables','screenshots','operations-2.0.4',...(browserLabel==='chrome'?[]:['edge']));
const scratch=path.resolve(process.env.OPERATIONS_TEST_DIR||path.join(root,'work','desk-browser'));
await mkdir(scratch,{recursive:true});await mkdir(artifact,{recursive:true});
const temp=await mkdtemp(path.join(scratch,'run-'));
const probe=net.createServer();await new Promise(resolve=>probe.listen(Number(process.env.OPERATIONS_TEST_PORT||47855),'127.0.0.1',resolve));
const port=probe.address().port;
await new Promise(resolve=>probe.close(resolve));
const base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['server/local.mjs'],{cwd:root,env:{...process.env,PORT:String(port),DATABASE_PATH:path.join(temp,'test.sqlite'),PRIVATE_STORAGE_PATH:path.join(temp,'media')},windowsHide:true,stdio:['ignore','pipe','pipe']});
let log='';server.stdout.on('data',d=>log+=d);server.stderr.on('data',d=>log+=d);
async function call(endpoint,method='GET',body,persona='admin',expected=200){
 const res=await fetch(base+'/api/v1'+endpoint,{method,headers:{Cookie:'yx_local='+persona,'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID()},body:method==='GET'?undefined:JSON.stringify(body||{})});const data=await res.json();
 assert.equal(res.status,expected,JSON.stringify(data));return data;
}
let browser;
try{
 for(let i=0;i<90;i++){if(server.exitCode!=null)throw Error(log);try{if((await fetch(base+'/api/v1/health')).ok)break}catch{}await new Promise(r=>setTimeout(r,100))}
 const tour=await fixture(call),id=tour.supplier.id;
 const catalog=await call('/admin/tours');
 assert.equal(catalog.items.find(item=>item.id===tour.product.id)?.cover_url,tour.asset.url);
 await call('/admin/supplier-members/'+tour.membership.id+'/service-role','POST',{role:'manager',reason:'明确隔离项目资料维护角色'});
 const coverFile=path.join(root,'public/images/v13/shaxi-old-town.jpg');
 const credit='Matthieu Lelievre · Wikimedia Commons · CC BY-SA 2.0';
 const coverRuns=[];
 const src={version:0,name:'演示 · 沙溪慢行',destination:'大理 · 剑川',hours:'周三至周日 09:00–18:00',address:'沙溪演示接待点',overview:'隔离验收数据。走访古镇街巷，由向导介绍当地建筑与集市生活。',experiences:'半日步行导览、手工体验',transport:'到访前与服务商核对集合时间。'};
 await call('/desk/'+id+'/profile','PUT',src);
 await call('/desk/'+id+'/departures/'+tour.departure.id,'PUT',{version:0,capacity:12,evidence:'演示配额单'});
 await call('/tour-bookings','POST',{departure_id:tour.departure.id,people:2},'traveler');
 browser=await chromium.launch({headless:true,...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{}),args:['--disable-gpu']});
 const recorded=[];
 async function journey(width,height,mobile){
  const context=await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile,locale:'zh-CN',acceptDownloads:true});
  const page=await context.newPage();page.on('pageerror',e=>recorded.push(e.message));page.setDefaultTimeout(6000);
  await context.addCookies([{name:'yx_local',value:'admin',url:base}]);await page.goto(base+'/ops/');
  await page.getByRole('heading',{name:'业务明细'}).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.screenshot({path:path.join(artifact,(mobile?'mobile':'desktop')+'-desk.png'),fullPage:true});
  await page.getByRole('button',{name:'团期与名额',exact:true}).click();await page.locator('[data-row]').first().click();
  await page.locator('#capacityForm').waitFor();
  assert.equal(await page.locator('.seat-ledger strong').count(),3);
  assert.equal(await page.locator('.record-reference').getAttribute('open'),null);
  await page.getByLabel('旅行社核准的平台名额').fill(mobile?'15':'14');
  await page.getByLabel('配额确认依据').fill('演示配额复核');
  await page.screenshot({path:path.join(artifact,(mobile?'mobile':'desktop')+'-allocation.png')});
  await page.getByRole('button',{name:'保存名额'}).click();await page.getByText('已保存平台配额。').waitFor();
  let apiResult=await call('/tours/'+tour.product.id);assert.equal(apiResult.item.departures[0].available_seats,mobile?15:14);
  await page.getByRole('button',{name:'批量维护名额'}).click();
  const template=await call('/desk/'+id+'/allocations');
  const data={rows:template.rows.map(row=>({...row,capacity:16,evidence:'演示批量配额单'}))};
  await page.locator('#batchFile').setInputFiles({name:'配额.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
  await page.getByRole('button',{name:'确认导入配额'}).click();await page.getByText('已更新 1 个班期的名额。').waitFor();
  apiResult=await call('/tours/'+tour.product.id);assert.equal(apiResult.item.departures[0].available_seats,16);
  await page.getByRole('button',{name:'保存筛选'}).click();await page.getByRole('button',{name:'恢复筛选'}).click();
  const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'导出 CSV'}).click()]);
  assert.match(download.suggestedFilename(),/\.csv$/);
  const prefix=mobile?'mobile':'desktop';
  const projectManager=await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile,locale:'zh-CN'});
  const customer=await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile,locale:'zh-CN'});
  await projectManager.addCookies([{name:'yx_local',value:'parttime',url:base}]);
  await customer.addCookies([{name:'yx_local',value:'traveler',url:base}]);
  const editor=await projectManager.newPage(),visitor=await customer.newPage();
  for(const tab of [editor,visitor]){tab.setDefaultTimeout(10000);tab.on('pageerror',e=>recorded.push(e.message))}
  await editor.goto(base+'/ops/');
  await editor.getByRole('button',{name:'项目资料',exact:true}).click();
  const previous=(await call('/desk/'+id+'/profile')).item.draft.name;
  await editor.getByLabel('项目名称').fill('未保存的旅客预览');
  await editor.getByRole('button',{name:'旅客视图预览'}).click();
  await editor.locator('#guest-preview').getByRole('heading',{name:'未保存的旅客预览'}).waitFor();
  assert.equal((await call('/desk/'+id+'/profile')).item.draft.name,previous);
  await editor.getByRole('button',{name:'项目档案'}).click();
  assert.equal(await editor.getByLabel('项目名称').inputValue(),'未保存的旅客预览');
  await editor.getByLabel('项目名称').fill(src.name);
  const preview=editor.getByAltText('草稿封面预览'),rights=editor.getByLabel('已获授权在项目介绍中公开此图');
  if(await preview.isVisible())await editor.getByRole('button',{name:'清除上传封面'}).click();
  await editor.getByLabel('上传项目封面').setInputFiles(coverFile);
  await preview.waitFor({state:'visible'});
  await preview.evaluate(img=>img.decode());assert.ok(await preview.evaluate(img=>img.naturalWidth>0));
  await editor.getByLabel('摄影者或授权来源').fill(credit);
  assert.equal(await rights.isChecked(),false);assert.equal(await rights.evaluate(el=>el.validity.valueMissing),true);
  await editor.getByRole('button',{name:'保存草稿'}).click();
  assert.equal(await rights.evaluate(el=>el.validity.valueMissing),true);
  await rights.check();
  assert.equal(await editor.locator('#profile').evaluate(form=>form.checkValidity()),true);
  const commit=editor.waitForResponse(r=>r.request().method()==='PUT'&&r.url().endsWith('/desk/'+id+'/profile'));
  await editor.getByRole('button',{name:'保存草稿'}).click();
  const committed=await commit;const result=await committed.json();
  if(!committed.ok()){
   const wire=Buffer.from(committed.request().postDataJSON().cover.base64,'base64'),chunks=[];
   for(let at=12;at+8<=wire.length;){const size=wire.readUInt32LE(at+4);chunks.push([wire.toString('ascii',at,at+4),size]);at+=8+size+(size%2)}
   assert.fail('封面保存 '+committed.status()+' '+JSON.stringify({error:result.error,bytes:wire.length,riff_size:wire.readUInt32LE(4),chunks}));
  }
  await editor.getByText('已保存项目草稿。').waitFor();
  const saved=(await call('/desk/'+id+'/profile','GET',null,'parttime')).item;
  assert.equal(saved.draft.cover.credit,credit);
  const coverPath='/api/v1/travel/projects/'+saved.id+'/cover/'+saved.draft.cover.digest;
  const unlisted=await customer.request.get(base+coverPath);assert.equal(unlisted.status(),404);
  assert.equal((await call('/travel/projects','GET',null,'visitor')).items.some(p=>p.id===saved.id),false);
  await editor.getByRole('button',{name:'送审已保存资料',exact:true}).click();
  await editor.getByRole('button',{name:'确认送审已保存资料'}).click();
  await editor.getByRole('heading',{name:'待审核',exact:true}).waitFor();
  assert.equal(await editor.getByRole('button',{name:'审核发布',exact:true}).count(),0);
  await editor.screenshot({path:path.join(artifact,prefix+'-cover-review.png'),fullPage:true});

  await page.getByRole('button',{name:'项目资料',exact:true}).click();
  await page.getByRole('button',{name:'审核发布',exact:true}).click();
  await page.getByLabel('处理依据').fill('隔离测试已核对项目资料、图源及授权');await page.getByRole('button',{name:'确认审核发布'}).click();
  await page.getByText('有已审核的公开版本。').waitFor();
  const publicItem=(await call('/travel/projects','GET',null,'visitor')).items.find(x=>x.id===saved.id);
  assert.equal(publicItem.image,coverPath);assert.equal(publicItem.image_credit,credit);assert.equal(publicItem.cover,undefined);
  await page.screenshot({path:path.join(artifact,prefix+'-project.png'),fullPage:true});

  await visitor.goto(base+'/#services');
  const project=visitor.locator('details').filter({has:visitor.locator('summary').filter({hasText:src.name})}).last();
  await project.locator(':scope > summary').click();
  const visibleCredit=project.getByText('摄影或来源 · '+credit,{exact:true});
  await visibleCredit.waitFor();const image=project.getByRole('img',{name:src.name});
  await image.scrollIntoViewIfNeeded();await image.evaluate(img=>img.decode());
  const dimensions=await image.evaluate(img=>({width:img.naturalWidth,height:img.naturalHeight,pathname:new URL(img.currentSrc).pathname}));
  assert.ok(dimensions.width>0&&dimensions.height>0);assert.equal(dimensions.pathname,coverPath);
  const published=await customer.request.get(base+coverPath);assert.equal(published.status(),200);
  assert.equal(published.headers()['content-type'],'image/webp');assert.match(published.headers()['cache-control'],/no-store/);
  const publishedBytes=await published.body();assert.equal(publishedBytes.toString('ascii',8,12),'WEBP');
  assert.ok(publishedBytes.equals(Buffer.from(saved.draft.cover.base64,'base64')));
  assert.ok(await visitor.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await project.screenshot({path:path.join(artifact,prefix+'-public-cover.png')});

  await page.getByRole('button',{name:'撤下公开版本',exact:true}).click();
  await page.getByLabel('处理依据').fill('隔离验收结束，回收公开展示');
  await page.getByRole('button',{name:'确认撤下公开版本'}).click();
  await page.getByText('暂未对外展示。').waitFor();
  const oldResponse=await customer.request.get(base+coverPath);
  assert.equal(oldResponse.status(),404);assert.equal((await oldResponse.json()).error.code,'COVER_UNAVAILABLE');
  const listing=visitor.waitForResponse(r=>r.url().includes('/api/v1/travel/projects')&&r.request().method()==='GET');
  await visitor.reload();const refreshed=await listing;
  assert.equal((await refreshed.json()).items.some(p=>p.id===saved.id),false);
  await visitor.waitForFunction(()=>{const app=document.querySelector('#youxin-root');return app?.dataset.route==='#services'&&app.getAttribute('aria-busy')!=='true'});
  assert.equal(await visitor.getByRole('img',{name:src.name}).count(),0);
  coverRuns.push({viewport:width+'x'+height,manager_confirmed_rights:true,draft_cover_status:unlisted.status(),reviewer_published:true,public_credit:credit,webp_bytes:publishedBytes.length,decoded_width:dimensions.width,decoded_height:dimensions.height,withdrawn_old_url_status:oldResponse.status(),withdrawn_removed_from_customer_page:true});
  await projectManager.close();await customer.close();
  await page.getByRole('button',{name:'切换主题'}).click();await page.getByRole('button',{name:'切换主题'}).click();
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
  await page.getByRole('button',{name:'业务工作台'}).click();await page.getByRole('heading',{name:'业务明细'}).waitFor();
  await page.screenshot({path:path.join(artifact,(mobile?'mobile':'desktop')+'-dark.png'),fullPage:true});
  await context.close();
 }
 await journey(1440,960,false);await journey(390,844,true);
 assert.deepEqual(recorded,[]);await writeFile(path.join(artifact,'checks.json'),JSON.stringify({browser:browserLabel,version:browser.version(),viewports:['1440x960','390x844'],checks:['工作台展示','可写余位','批量配额','筛选保存恢复','CSV 下载','经理选择本地照片、填写署名与勾选授权','未公布草稿图片拒取','经理送审、管理员独立会话发布','顾客在地项目页实际解码 WebP 并显示摄影署名','管理员撤下后旧地址404且顾客刷新列表下架','深色显示','无页面级横溢','无脚本异常'],cover_runs:coverRuns,fixture:'临时隔离数据库与独立项目经理、管理员和旅客会话。全部供给仅用于测试，照片取自已有的 public/images/v13/shaxi-old-town.jpg 和 photo-credits.json。'},null,2));
 console.log('Passed desktop and mobile operations flows; screenshots:',artifact);
}finally{await browser?.close();server.kill()}

