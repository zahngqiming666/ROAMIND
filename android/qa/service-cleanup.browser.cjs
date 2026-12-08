// Real staged Android client; synthetic native transport. No live orders or model calls.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require(process.env.ROAMIND_QA_PLAYWRIGHT||process.env.ROAMIND_PLAYWRIGHT||'playwright');
const assets=path.resolve(process.env.ROAMIND_QA_ASSETS||'android/app/build/generated/roamindCommonArtwork');
const output=path.resolve(process.env.ROAMIND_QA_OUT||'work/qa-service-cleanup');
fs.mkdirSync(output,{recursive:true});
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.ttf':'font/ttf'};
const server=http.createServer((request,response)=>{
 try{const pathname=decodeURIComponent(new URL(request.url,'http://localhost').pathname),root=path.join(assets,'client'),file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));if(!file.startsWith(root+path.sep))throw Error('not found');const bytes=fs.readFileSync(file);response.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});response.end(bytes)}catch{response.writeHead(404);response.end()}
});
function bridge(){
 window.__ready=false;window.__calls=[];window.__profile={base:'',demo:true,demoSigned:true,signed:false,name:'TEST-清理验收',fixed:false};
 window.AndroidClient={profile:()=>JSON.stringify(window.__profile),ready(){window.__ready=true},reloadProfile(){},stopAdvice(){},request(id,action,args){
  const values=JSON.parse(args);window.__calls.push({id,action,args:values});const done=value=>setTimeout(()=>window.roamindResult(id,true,value),0);
  if(action==='legacy')return done({books:[],moments:[]});
  if(action==='device-model'&&values[0]==='settings')return done({has_key:false,memory_consent:false});
  if(action==='api')return done(values[0]==='/service-demands'?{message:'TEST-询价请求已由测试桥接收'}:{items:[]});
  setTimeout(()=>window.roamindResult(id,false,'测试桥未模拟 '+action),0);
 }};
}
const checks=[],pageErrors=[];let browser;
async function close(page){await page.evaluate(()=>closeSheet());await page.waitForFunction(()=>!document.getElementById('ltDialog').open)}
async function layout(page){
 const result=await page.evaluate(()=>{const d=document.getElementById('ltDialog'),r=d.getBoundingClientRect(),form=d.querySelector('form');return {viewport:innerWidth,left:r.left,right:r.right,pageWidth:document.documentElement.scrollWidth,formWidth:form?.clientWidth,formScrollWidth:form?.scrollWidth}});
 assert.ok(result.left>=-1&&result.right<=result.viewport+1,JSON.stringify(result));assert.ok(result.pageWidth<=result.viewport+1,JSON.stringify(result));if(result.formWidth)assert.ok(result.formScrollWidth<=result.formWidth+1,JSON.stringify(result));return result;
}
(async()=>{
 assert.ok(!fs.readFileSync(path.join(assets,'client/client.js'),'utf8').includes('customWizard'),'obsolete wizard remains in staged payload');
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 browser=await chromium.launch({executablePath:process.env.ROAMIND_QA_BROWSER,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 for(const width of [320,390]){
  const context=await browser.newContext({viewport:{width,height:820},locale:'zh-CN'});await context.addInitScript(bridge);const page=await context.newPage();page.setDefaultTimeout(8000);page.on('pageerror',error=>pageErrors.push({width,message:error.message}));
  await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.__ready&&window.RoamindAccount?.authenticated);
  await page.evaluate(()=>selectSection('service'));await page.locator('#ltTabs').getByRole('button',{name:'行程 DIY',exact:true}).click();
  for(const mode of ['day','full']){
   await page.locator('[data-svc-mode='+mode+']').click();await page.locator('.aj-diy-form').waitFor();
   const form=page.locator('.aj-diy-form');
   assert.equal(await form.getByRole('heading').innerText(),mode==='day'?'规划一天':'规划多日行程');
   assert.equal(await form.locator('[name=brief]').inputValue(),'');
   assert.equal(await page.locator('.tr-custom,.mf-steps').count(),0);const bounds=await layout(page);
   if(mode==='day')await page.screenshot({path:path.join(output,'new-diy-'+width+'.png')});
   checks.push({name:'新DIY入口',width,mode,passed:true,bounds});await close(page);
  }
  await page.evaluate(()=>{window.__profile.signed=true;const offer=CommerceService.catalog().find(item=>item.type==='guide');if(!offer)throw Error('missing fixture guide');CommerceService.openItem(offer.id)});
  await page.locator('[data-svc-action=inquire]').click();const form=page.locator('.svc-form');await form.waitFor();await form.locator('[name=specific]').fill('TEST-清理后正常询价');const bounds=await layout(page);
  await page.screenshot({path:path.join(output,'service-form-'+width+'.png')});await form.locator('[data-svc-submit]').click();await form.getByText('TEST-询价请求已由测试桥接收',{exact:true}).waitFor();
  const calls=await page.evaluate(()=>window.__calls.filter(call=>call.action==='api'&&call.args[0]==='/service-demands'));assert.equal(calls.length,1);assert.match(JSON.stringify(calls[0]),/TEST-清理后正常询价/);checks.push({name:'普通服务表单与询价提交',width,passed:true,bounds});await close(page);
  await page.evaluate(()=>{
   window.__profile.signed=false;
   store.serviceCommerce={favorites:[],plans:[],requests:['full','day'].map(mode=>({id:'TEST-legacy-'+mode,offerId:mode==='day'?'custom-day':'custom-trip',mode,group:'custom',city:'dianxi',title:'TEST-旧行程-'+mode,stage:'new',origin:'昆明',arrival:'大理',stops:'喜洲',date:'2030-04-03',end:mode==='day'?'2030-04-03':'2030-04-06',people:2,extra:'TEST-已订酒店',notes:'TEST-旧需求原文',advice:'TEST-旧建议',created:1})),drafts:{'full/custom-trip':{origin:'TEST-未提交出发地',formStep:1},'edit-TEST-legacy-day':{notes:'TEST-未提交旧草稿'}}};
   if(!save())throw Error('fixture save failed');window.__legacySnapshot=JSON.stringify({serviceCommerce:store.serviceCommerce,requests:store.requests});
  });
  for(const mode of ['full','day']){
   await page.evaluate(mode=>{const match=CommerceService.search('TEST-旧行程-'+mode).find(result=>result.title==='TEST-旧行程-'+mode);if(!match)throw Error('old request not discoverable');match.open()},mode);
   await page.getByText('历史记录 · 只读保留',{exact:true}).waitFor();assert.equal(await page.locator('#ltSheetBody form,#ltSheetBody input,#ltSheetBody textarea,[data-svc-action=edit],[data-svc-action=quote]').count(),0);
   assert.match(await page.locator('#ltSheetBody').innerText(),/TEST-旧需求原文/);assert.equal(await page.evaluate(()=>JSON.stringify({serviceCommerce:store.serviceCommerce,requests:store.requests})),await page.evaluate(()=>window.__legacySnapshot));
   await layout(page);if(mode==='full')await page.screenshot({path:path.join(output,'legacy-receipt-'+width+'.png')});await close(page);
   assert.equal(await page.evaluate(()=>JSON.stringify({serviceCommerce:store.serviceCommerce,requests:store.requests})),await page.evaluate(()=>window.__legacySnapshot));checks.push({name:'旧需求与草稿只读兼容',width,mode,passed:true});
  }
  await page.evaluate(()=>{selectSection('tour');CommerceTours.select('secondary','location')});await page.locator('.tr-filter').waitFor();await page.locator('.tr-filter [data-tr-place]').first().click();await layout(page);await page.screenshot({path:path.join(output,'route-filter-'+width+'.png')});await page.locator('.tr-filter [type=submit]').click();await page.waitForFunction(()=>!document.getElementById('ltDialog').open);await page.locator('.ct-filter-summary').waitFor();checks.push({name:'路线位置筛选仍可选择与应用',width,passed:true});
  await context.close();
 }
 assert.deepEqual(pageErrors,[]);fs.writeFileSync(path.join(output,'checks.json'),JSON.stringify({scope:'Actual staged Android client in Chromium; synthetic native bridge and service response; no real model or order transaction.',checks,pageErrors},null,2));console.log(JSON.stringify({passed:checks.length,pageErrors,report:path.join(output,'checks.json')},null,2));
})().catch(async error=>{if(browser){const page=browser.contexts().flatMap(c=>c.pages())[0];if(page){await page.screenshot({path:path.join(output,'failure.png')}).catch(()=>{});fs.writeFileSync(path.join(output,'failure.txt'),await page.locator('body').innerText())}}console.error(error);process.exitCode=1}).finally(async()=>{await browser?.close();server.close()});
