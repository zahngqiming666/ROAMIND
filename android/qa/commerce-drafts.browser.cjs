/* Three additional submission checks on actual staged/APK assets; synthetic API only. */
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require(process.env.ROAMIND_PLAYWRIGHT||'playwright');
const assets=path.resolve(process.env.ROAMIND_QA_ASSETS||'android/app/build/generated/roamindCommonArtwork');
const output=path.resolve(process.env.ROAMIND_QA_OUT||'work/qa-commerce-drafts');fs.mkdirSync(output,{recursive:true});
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.ttf':'font/ttf'};
const server=http.createServer((req,res)=>{try{const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname),base=name.startsWith('/journal/')?assets:path.join(assets,'client'),file=path.resolve(base,'.'+(name==='/'?'/index.html':name));if(!file.startsWith(base+path.sep))throw Error('path');res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});res.end(fs.readFileSync(file))}catch{res.writeHead(404);res.end()}});
function bridge(){
 window.__ready=false;window.__calls=[];window.__mode='ok';
 window.AndroidClient={profile:()=>JSON.stringify({base:'https://catalog.invalid',demo:true,demoSigned:true,signed:true,name:'合成预订验证',fixed:false}),ready(){window.__ready=true},reloadProfile(){},stopAdvice(){},request(id,action,args){
  const a=JSON.parse(args);window.__calls.push({action,args:a});const ok=value=>setTimeout(()=>window.roamindResult(id,true,value),0);
  if(action==='legacy')return ok({books:[],moments:[]});
  if(action==='device-model'&&a[0]==='settings')return ok({has_key:false,memory_consent:false});
  if(action==='api'){
   if(a[0]==='/travel/featured-journal')return ok({item:null,revision:'fixture'});
   if(a[0]==='/tours')return ok({items:[{id:'fixture-route',title:'测试古镇慢行',destination:'喜洲',theme:'古镇',description:'合成目录，仅用于验证。',agency:{name:'测试旅行社'},itinerary:[{title:'古镇慢行',destination:'喜洲',description:'合成路线'}],departures:[{id:'fixture-departure',start_date:'2030-05-10',end_date:'2030-05-10',price_cents:12000,available_seats:8,min_people:2}]}]});
   if(a[0]==='/tour-bookings'){
    if(window.__mode==='fail')return setTimeout(()=>window.roamindResult(id,false,'测试拒绝：请重试'),0);
    const success=()=>ok({id:'fixture-application',message:'测试申请已收到'});if(window.__mode==='hold'){window.__finishBooking=success;return}return success();
   }
   return ok({items:[]});
  }
  setTimeout(()=>window.roamindResult(id,false,'测试未模拟 '+action),0);
 }};
}
const results=[],pageErrors=[];let browser;
async function open(page){await page.evaluate(()=>{selectSection('tour');CommerceTours.openItem('fixture-route')});await page.locator('[data-ct-current] [data-route-action=book]').click();}
async function close(page){await page.evaluate(()=>closeSheet());await page.waitForFunction(()=>!document.querySelector('#ltDialog').open);}
async function fill(page,notes='已提交的备注',count='3'){await page.locator('.ct-form [name=count]').selectOption(count);await page.locator('.ct-form [name=notes]').fill(notes);}
async function submit(page){await page.locator('.ct-form [type=submit]').click();}
async function received(page){await page.getByText('测试申请已收到',{exact:true}).waitFor();}
async function run(name,check){
 const context=await browser.newContext({viewport:{width:360,height:780},locale:'zh-CN'});await context.addInitScript(bridge);const page=await context.newPage();page.setDefaultTimeout(9000);page.on('pageerror',error=>pageErrors.push({name,message:error.message}));
 try{await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.__ready&&TourCatalog.apply([]).some(p=>p.id==='fixture-route'));await open(page);const evidence=await check(page);await page.screenshot({path:path.join(output,name+'.png')});results.push({name,passed:true,evidence});console.log('PASS '+name)}
 catch(error){results.push({name,passed:false,error:error.stack});await page.screenshot({path:path.join(output,name+'-failed.png')}).catch(()=>{});console.error('FAIL '+name+' '+error.message)}finally{await context.close()}
}
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));browser=await chromium.launch({headless:true,executablePath:process.env.ROAMIND_CHROME,args:['--no-sandbox','--disable-dev-shm-usage']});
 await run('success-clears-only-submitted-draft',async page=>{
  await fill(page);await submit(page);await received(page);assert.equal(await page.evaluate(()=>store.tourChannelDrafts['fixture-route']),undefined);assert.equal(await page.locator('.ct-form [type=submit]').isDisabled(),true);
  await close(page);await open(page);assert.equal(await page.locator('.ct-form [name=notes]').inputValue(),'');assert.equal(await page.locator('.ct-form [name=count]').inputValue(),'1');return {submittedDraftRemoved:true,reopenedFresh:true};
 });
 await run('failure-keeps-draft-and-retry-idempotency',async page=>{
  await fill(page,'失败时保留的备注','4');await page.evaluate(()=>window.__mode='fail');await submit(page);await page.getByText('测试拒绝：请重试',{exact:true}).waitFor();
  const draft=await page.evaluate(()=>store.tourChannelDrafts['fixture-route']);assert.equal(draft.notes,'失败时保留的备注');assert.equal(draft.count,4);
  await page.evaluate(()=>window.__mode='ok');await submit(page);await received(page);const calls=await page.evaluate(()=>window.__calls.filter(c=>c.action==='api'&&c.args[0]==='/tour-bookings'));assert.equal(calls.length,2);assert.equal(calls[0].args[2],calls[1].args[2]);assert.equal(await page.evaluate(()=>store.tourChannelDrafts['fixture-route']),undefined);return {failedDraftPreserved:true,sameRetryKey:true};
 });
 await run('edits-made-during-request-are-not-erased',async page=>{
  await fill(page,'已经发出的第一份备注','3');await page.evaluate(()=>window.__mode='hold');await submit(page);await page.waitForFunction(()=>typeof window.__finishBooking==='function');
  await fill(page,'等待时新修改的草稿','2');await page.evaluate(()=>window.__finishBooking());await received(page);
  const draft=await page.evaluate(()=>store.tourChannelDrafts['fixture-route']);assert.equal(draft.notes,'等待时新修改的草稿');assert.equal(draft.count,2);
  const sent=await page.evaluate(()=>window.__calls.find(c=>c.action==='api'&&c.args[0]==='/tour-bookings').args[1]);assert.equal(sent.notes,'已经发出的第一份备注');assert.equal(sent.people,3);
  await close(page);await open(page);assert.equal(await page.locator('.ct-form [name=notes]').inputValue(),'等待时新修改的草稿');return {newDraftPreserved:true,submittedPayloadUnchanged:true};
 });
 await browser.close();server.close();const report={assets,scope:'Actual client assets in Chrome; synthetic API responses, no external order created.',passed:results.filter(r=>r.passed).length,total:results.length,pageErrors,results};fs.writeFileSync(path.join(output,'commerce-drafts-results.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({passed:report.passed,total:report.total,pageErrors:pageErrors.length}));if(report.passed!==report.total||pageErrors.length)process.exitCode=1;
})().catch(async error=>{console.error(error);await browser?.close();server.close();process.exitCode=1});
