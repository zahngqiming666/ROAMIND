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
const artifact=path.join(root,'deliverables','screenshots','operations',...(browserLabel==='chrome'?[]:['edge']));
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
  await page.getByRole('button',{name:'项目资料',exact:true}).click();
  await page.getByLabel('项目名称').fill(src.name);await page.getByRole('button',{name:'保存草稿'}).click();
  await page.getByText('已保存项目草稿。').waitFor();
  await page.getByRole('button',{name:'送审已保存资料',exact:true}).click();await page.getByRole('button',{name:'确认送审已保存资料'}).click();
  await page.getByRole('button',{name:'审核发布',exact:true}).click();await page.getByLabel('处理依据').fill('隔离测试已核对经营资料');await page.getByRole('button',{name:'确认审核发布'}).click();
  await page.getByText('有已审核的公开版本。').waitFor();
  assert.ok((await call('/travel/projects')).items.some(x=>x.name===src.name));
  await page.screenshot({path:path.join(artifact,(mobile?'mobile':'desktop')+'-project.png'),fullPage:true});
  await page.getByRole('button',{name:'切换主题'}).click();await page.getByRole('button',{name:'切换主题'}).click();
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
  await page.getByRole('button',{name:'业务工作台'}).click();await page.getByRole('heading',{name:'业务明细'}).waitFor();
  await page.screenshot({path:path.join(artifact,(mobile?'mobile':'desktop')+'-dark.png'),fullPage:true});
  await context.close();
 }
 await journey(1440,960,false);await journey(390,844,true);
 assert.deepEqual(recorded,[]);await writeFile(path.join(artifact,'checks.json'),JSON.stringify({browser:browserLabel,version:browser.version(),viewports:['1440x960','390x844'],checks:['工作台展示','可写余位','批量配额','筛选保存恢复','CSV 下载','编辑-送审-发布','公开目录读取','深色显示','无页面级横溢','无脚本异常'],fixture:'临时隔离数据库，全部供给仅用于测试'},null,2));
 console.log('Passed desktop and mobile operations flows; screenshots:',artifact);
}finally{await browser?.close();server.kill()}

