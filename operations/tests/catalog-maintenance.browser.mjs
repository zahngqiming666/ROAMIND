import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {serviceFixture} from '../../tests/service-fixture.mjs';
import {fixture as tourFixture} from '../../tests/v12-fixture.mjs';
import {handleApi} from '../../server/api.js';
import {staticFile} from '../../server/static-path.js';

// Real operations UI and real API/SQLite; every identity/product is an isolated test fixture.
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.ROAMIND_QA_PLAYWRIGHT||'playwright');
const root=fileURLToPath(new URL('../../',import.meta.url));
const output=process.env.ROAMIND_OPS_QA_OUTPUT||path.join(root,'work','catalog-maintenance-browser');
await mkdir(output,{recursive:true});
const fixture=await serviceFixture({providers:1});
const tour=await tourFixture(fixture.call);
const copied=(await fixture.call('/admin/tours/'+tour.product.id+'/copy','POST',{title:tour.product.title,reason:'TEST-浏览器重复目录核验'})).item;
const customerId=fixture.customer.customer.id;
fixture.db.raw.prepare('UPDATE customers SET name=?,preferences=? WHERE id=?').run('TEST-用户资料验收',JSON.stringify({history_enabled:false,notification_consent:{wechat:false,sms:false},private_marker:'KEEP'}),customerId);
await fixture.demand({contact_phone:'13800138000',contact_consent:true});
const apiErrors=[],pageErrors=[],checks=[],screenshots=[];
const server=http.createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname.startsWith('/api/v1/')){
   const chunks=[];for await(const chunk of req)chunks.push(chunk);
   const headers=new Headers(req.headers);headers.set('oai-authenticated-user-id','test-admin');
   const response=await handleApi(new Request('http://'+req.headers.host+req.url,{method:req.method,headers,body:['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(chunks)}),fixture.env);
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));return;
  }
  const file=staticFile(root,url.pathname);if(!file){res.writeHead(404);res.end();return}
  const bytes=await readFile(file),type={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png','.woff2':'font/woff2'}[path.extname(file)]||'application/octet-stream';
  res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'});res.end(bytes);
 }catch(error){res.writeHead(500,{'Content-Type':'text/plain'});res.end(error.message)}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.ROAMIND_QA_BROWSER,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 for(const width of [1440,1024,390]){
  const context=await browser.newContext({viewport:{width,height:900},locale:'zh-CN',timezoneId:'Asia/Shanghai',isMobile:width===390,hasTouch:width===390});
  const page=await context.newPage();page.setDefaultTimeout(10000);page.on('pageerror',error=>pageErrors.push(error.message));page.on('response',response=>{if(response.url().includes('/api/v1/')&&response.status()>=500)apiErrors.push(response.url()+':'+response.status())});page.on('dialog',dialog=>dialog.accept());
  await page.goto(base+'/ops/');await page.getByRole('button',{name:'资源维护',exact:true}).waitFor();await page.getByRole('button',{name:'资源维护',exact:true}).click();
  await page.getByRole('heading',{name:'服务资料',exact:true}).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal overflow at '+width);
  const rects=await page.locator('.cm-directory,.cm-detail').evaluateAll(nodes=>nodes.map(n=>{const b=n.getBoundingClientRect();return {left:b.left,right:b.right,top:b.top,bottom:b.bottom}}));
  assert.ok(width===390?rects[1].top>=rects[0].bottom:rects[1].left>=rects[0].right,'directory/detail overlap');
  const shot=path.join(output,'ops-catalog-'+width+'.png');await page.screenshot({path:shot,fullPage:false});screenshots.push(shot);checks.push({name:'资源队列与详情布局',width,passed:true});
  if(width===1440){
   const meta=page.locator('.cm-form').filter({has:page.getByRole('heading',{name:'来源与负责人',exact:true})});
   const service=page.locator('.cm-form').filter({has:page.getByRole('heading',{name:'服务资料',exact:true})});
   const publish=page.locator('.cm-form').filter({has:page.getByRole('heading',{name:'发布与停用',exact:true})});
   await service.getByLabel('服务名称',{exact:true}).fill('TEST-完整在地服务');
   await meta.getByLabel('来源资料或核对凭据').fill('TEST-已核对的服务原始资料');
   await meta.getByLabel('该项目已发布的小程序链接').fill('https://wxaurl.cn/TEST_browser');
   await meta.getByLabel('本次维护依据').fill('TEST-登记已生成链接');
   const formHandle=await service.elementHandle();await meta.getByRole('button',{name:'保存来源与负责人'}).click();await meta.getByText('来源、负责人和小程序链接已保存；发布状态保持原样。').waitFor();
   assert.equal(await formHandle.evaluate(node=>node.isConnected),true,'save should retain other form');
   await publish.getByLabel('本次发布或停用依据').fill('TEST-发布资料确认');await publish.getByRole('button',{name:'核验并发布',exact:true}).click();await publish.getByText('请先保存当前资料，再执行发布。').waitFor();
   for(const [label,value] of [['图片来源与授权依据','TEST-图片授权'],['安全说明','TEST-步行注意事项'],['预约要求','TEST-提前核对']])await service.getByLabel(label,{exact:true}).fill(value);
   await service.getByLabel('本次编辑依据').fill('TEST-补齐实际缺项');await service.getByRole('button',{name:'保存服务资料',exact:true}).click();await service.getByText('服务资料已保存，请核对发布前检查后再发布。').waitFor();
   await publish.getByRole('button',{name:'核验并发布',exact:true}).click();await publish.getByText('已完成核验并发布。').waitFor();
   let saved=await fixture.call('/admin/catalog-maintenance/services/'+fixture.suppliers[0].sku_id);assert.equal(saved.summary.state,'published');assert.equal(saved.row.title,'TEST-完整在地服务');assert.equal(saved.metadata.mini_program_url,'https://wxaurl.cn/TEST_browser');
   await publish.getByRole('button',{name:'停用服务',exact:true}).click();await publish.getByText('服务已停用，原记录与历史业务均已保留。').waitFor();saved=await fixture.call('/admin/catalog-maintenance/services/'+fixture.suppliers[0].sku_id);assert.equal(saved.summary.state,'disabled');checks.push({name:'来源链接、未保存表单保护、真实编辑发布停用',passed:true});
  }
  await page.locator('select[name=kind]').selectOption('tours');await page.getByRole('heading',{name:'精选路线目录',exact:true}).waitFor();await page.getByRole('button',{name:'重复线路检查',exact:true}).click();await page.getByRole('heading',{name:'重复线路人工核对',exact:true}).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'duplicate overflow at '+width);
  const group=page.locator('.cm-duplicate-group').first();
  if(width===1440){await group.getByLabel('人工核对结论').selectOption('recommend_merge');await group.getByLabel('核对依据').fill('TEST-人工建议，只登记不合并原记录');await group.getByRole('button',{name:'记录核对建议'}).click();await group.getByText('建议已记录；原线路、班期和订单均未改变。').waitFor();assert.equal((await fixture.call('/tours/'+tour.product.id)).item.id,tour.product.id);assert.equal((await fixture.call('/admin/tours/'+copied.id)).item.status,'draft');checks.push({name:'重复检查只写建议，原发布和草稿保留',passed:true})}
  const targetId=(await fixture.call('/admin/catalog-maintenance/duplicates')).groups[0].items[0].id;
  await group.getByRole('button',{name:'维护这条',exact:true}).first().click();await page.getByRole('button',{name:'进入这条线路的编辑与发布',exact:true}).waitFor();
  const targetRequest=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/v1/admin/tours/'+targetId);
  await page.getByRole('button',{name:'进入这条线路的编辑与发布',exact:true}).click();assert.equal((await targetRequest).status(),200);await page.getByLabel('线路名称',{exact:true}).waitFor();checks.push({name:'维护目录打开所选线路编辑',width,passed:true});
  await page.getByRole('button',{name:'用户资料维护',exact:true}).click();await page.getByLabel('用户姓名或编号').fill(customerId);await Promise.all([page.waitForResponse(response=>response.url().includes('/admin/customer-maintenance?')&&new URL(response.url()).searchParams.get('q')===customerId),page.locator('.cm-toolbar').getByRole('button',{name:'查询',exact:true}).click()]);await page.locator('.cm-directory .cm-record').filter({hasText:'TEST-用户资料'}).click();await page.getByRole('heading',{name:width===1440?'TEST-用户资料验收':'TEST-用户资料已维护',exact:true}).waitFor();
  await page.getByText('138****8000 · 未核验',{exact:true}).waitFor();assert.equal(await page.locator('.cm-consent input,.cm-consent select,.cm-consent button').count(),0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'customer overflow at '+width);
  const userShot=path.join(output,'ops-customers-'+width+'.png');await page.locator('.cm-detail').scrollIntoViewIfNeeded();await page.screenshot({path:userShot,fullPage:false});screenshots.push(userShot);
  if(width===1440){const form=page.locator('.cm-form');await form.getByLabel('姓名或昵称').fill('TEST-用户资料已维护');await form.getByLabel('常用目的地').fill('大理');await form.getByLabel('旅行兴趣（以顿号或逗号分隔）').fill('人文、自然、人文');await form.getByLabel('本次维护依据').fill('TEST-确认旅行偏好');const handle=await form.elementHandle();await form.getByRole('button',{name:'保存用户资料'}).click();await form.getByText('用户资料已保存；授权与手机号绑定状态未改变。').waitFor();await page.getByRole('heading',{name:'TEST-用户资料已维护',exact:true}).waitFor();assert.equal(await handle.evaluate(node=>node.isConnected),true);const stored=(await fixture.call('/admin/customer-maintenance/'+customerId));assert.deepEqual(stored.item.preferences.interests,['人文','自然']);assert.equal(stored.item.consent.history,false);assert.equal(stored.item.phone.binding_status,'unbound');await page.locator('.cm-audit summary').click();await page.locator('.cm-audit').getByText('维护用户资料',{exact:true}).waitFor();checks.push({name:'原位保存用户资料，标题审计刷新，授权与手机号状态保留',passed:true})}
  checks.push({name:'用户资料与只读授权布局',width,passed:true});await context.close();
 }
 assert.deepEqual(pageErrors,[]);assert.deepEqual(apiErrors,[]);
 const report={browser:browser.version(),fixture:'isolated SQLite; synthetic users and products, real application API and DOM',checks,pageErrors,apiErrors,screenshots};await writeFile(path.join(output,'checks.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({passed:checks.length,pageErrors,screenshots,report:path.join(output,'checks.json')},null,2));
}catch(error){if(browser){const pages=browser.contexts().flatMap(c=>c.pages());if(pages[0]){await pages[0].screenshot({path:path.join(output,'failure.png'),fullPage:false});await writeFile(path.join(output,'failure.txt'),await pages[0].locator('body').innerText());await writeFile(path.join(output,'failure-overflow.json'),JSON.stringify(await pages[0].evaluate(()=>[...document.querySelectorAll('body *')].map(n=>({tag:n.tagName,cls:n.className,name:n.getAttribute('name'),right:n.getBoundingClientRect().right,width:n.getBoundingClientRect().width})).filter(n=>n.right>innerWidth+1)),null,2))}}throw error}
finally{await browser?.close();await new Promise(resolve=>server.close(resolve));fixture.close()}
