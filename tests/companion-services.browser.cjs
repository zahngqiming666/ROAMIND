/* Actual staged App UI; native account/API transport is an isolated fixture. */
const {chromium}=require(process.env.ROAMIND_QA_PLAYWRIGHT||'playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const assets=path.resolve(process.env.ROAMIND_QA_ASSETS||'work/qa/assets'),out=path.resolve(process.env.ROAMIND_QA_OUT||'work/qa/companion-services');
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.ttf':'font/ttf','.woff2':'font/woff2','.wav':'audio/wav','.m4a':'audio/mp4','.mp4':'video/mp4'};
const results=[],pageErrors=[];
const server=http.createServer((req,res)=>{try{const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname),base=name.startsWith('/journal/')?assets:path.join(assets,'client'),file=path.resolve(base,'.'+(name==='/'?'/index.html':name));if(!file.startsWith(base+path.sep)||!fs.existsSync(file))throw Error('missing');res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});res.end(fs.readFileSync(file));}catch{res.writeHead(404).end();}});
function bridge({live=false}={}){
 window.__ready=false;window.__apiCalls=[];window.__organized=[];window.__links=[];
 window.__journeys=[{id:'j1',title:'同行湖边',role:'owner'}];
 window.__moments=[{id:'friend-shared',author_id:'friend',author_name:'朋友',text:'MEMBERS_SUNSET',visibility:'members',local_date:'2031-05-01',media_ids:['photo']},{id:'own-shared',author_id:'me',author_name:'我',text:'OWN_MEMBERS',visibility:'members',local_date:'2031-05-01',media_ids:[]},{id:'own-private',author_id:'me',text:'PRIVATE_CANARY_DO_NOT_SHARE',visibility:'private',media_ids:['secret']}];
 window.addEventListener('roamind:folio-link-changed',e=>__links.push(e.detail));
 window.MomentJournal={open:options=>{__organized.push(options)}};
 window.AndroidClient={profile:()=>JSON.stringify({base:'https://fixture.invalid',demo:true,demoSigned:false,signed:true,name:'P3 fixture',fixed:false}),ready(){window.__ready=true},reloadProfile(){},stopAdvice(){},request(id,action,json){
  const args=JSON.parse(json),done=value=>setTimeout(()=>window.roamindResult(id,true,value),0),fail=message=>setTimeout(()=>window.roamindResult(id,false,message),0);
  if(action==='legacy')return done({books:[],moments:[]});
  if(action==='device-model')return done({has_key:false,memory_consent:false});
  if(action!=='api')return done(true);
  const [url,body]=args;__apiCalls.push({url,body});
  if(url==='/catalog/search')return done({items:live?[{id:'qa-photo',title:'已载交付的旅拍',supplier_name:'测试资料服务方',category:'旅拍摄影',destination:'沙溪',duration_minutes:60,min_price_cents:22000,details:{includes:['60 分钟拍摄','3 张精修电子照片'],qualifications:'待核对服务方许可资料',contract_terms:'以本次确认的报价清单为合同附件',disclaimer:'仅限已确认的步行拍摄范围'}}]:[]});
  if(url==='/me')return done({customer:{id:'me',name:'测试成员'}});
  if(url.startsWith('/journeys?'))return done({items:__journeys});
  if(url.startsWith('/journey-invitations?'))return done({items:url.includes('received')?[{id:'invite-2',journey_id:'j2',journey_title:'第二趟同行',status:'pending',version:1}]:[]});
  if(url==='/journey-invitations/invite-2/accept'){__journeys.push({id:'j2',title:'第二趟同行',role:'editor'});return done({item:{id:'invite-2',status:'accepted'}});}
  if(/\/journeys\/j[12]\/moments\?/.test(url))return done({items:structuredClone(__moments)});
  if(/\/journeys\/j[12]\/moments$/.test(url)&&body){const item={id:'new-'+__moments.length,author_id:'me',author_name:'我',...body};__moments.push(item);return done({item});}
  if(/\/journeys\/j[12]\/folios\/me$/.test(url))return done({leaves:[]});
  if(/\/journeys\/j[12]\/members\?/.test(url))return done({items:[{customer_id:'friend',display_name:'朋友'}],self_role:url.includes('/j2/')?'editor':'owner'});
  if(url.endsWith('/folio-grants'))return done({items:[]});
  if(url==='/journey-media/photo')return done({item:{id:'photo',kind:'image',mime:'image/jpeg',status:'ready',content_url:'/api/v1/journey-media/photo/content'}});
  if(url.includes('invitations')&&body)return fail('This test must never send an invitation');
  return done({items:[]});
 }};
}
(async()=>{
 fs.mkdirSync(out,{recursive:true});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({executablePath:process.env.ROAMIND_QA_BROWSER,headless:true});
 async function run(name,fn,options={}){
  const context=await browser.newContext({viewport:{width:360,height:780},reducedMotion:'reduce'});await context.addInitScript(bridge,options);const page=await context.newPage();page.setDefaultTimeout(10000);page.on('pageerror',e=>pageErrors.push({name,message:e.message}));
  try{await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>__ready&&RoamindAccount.authenticated);await fn(page);results.push({name,pass:true});console.log('PASS '+name)}catch(error){results.push({name,pass:false,error:error.stack});console.log('FAIL '+name+': '+error.message);await page.screenshot({path:path.join(out,name+'-failed.png')}).catch(()=>{})}finally{await context.close()}
 }
 try{
  await run('route-sample-first-copy-and-service-replacement',async page=>{
   await page.evaluate(()=>{switchTo('tour','browse','all');CommerceTours.openItem('lake-story')});
   const current=page.locator('.ct-route-page[data-ct-current]');await current.locator('[data-ct-folio]').waitFor();
   assert.equal(await current.locator('.ct-journey').evaluate(el=>el.firstElementChild.hasAttribute('data-ct-folio')),true);
   assert.match(await current.locator('.ct-scout-facts').innerText(),/09:00/);assert.equal(await current.locator('[data-ct-voice] audio').count(),1);
   await current.locator('[data-route-action=clone]').click();await page.locator('[data-cloned-book]').waitFor();const id=await page.locator('[data-cloned-book]').getAttribute('data-cloned-book');
   const state=()=>page.evaluate(id=>{const b=JourneyBooks.get(id);return {days:b.itinerary.days.length,entries:b.itinerary.entries.length,services:b.services.length,kind:b.kind}},id);
   const before=await state();assert.equal(before.days,2);assert.equal(before.services,0);assert.equal(before.kind,'plan');
   const choices=page.locator('[data-clone-service]');assert.ok(await choices.count()>=2);
   await choices.nth(0).check();assert.equal((await state()).services,1);assert.equal((await state()).entries,before.entries+1);
   await choices.nth(0).uncheck();await choices.nth(1).check();assert.equal((await state()).services,1);
   assert.match(await page.locator('[data-clone-summary]').textContent(),new RegExp((before.entries+1)+' 项安排 · 已选 1 项服务'));
   await page.screenshot({path:path.join(out,'route-copy-service-choice.png')});
   await page.locator('[data-clone-open]').click();await page.locator('.it-plan[data-itinerary-view="'+id+'"]').waitFor();
   await page.reload();await page.waitForFunction(()=>__ready);assert.equal((await state()).services,1);
  });
  await run('missing-route-evidence-stays-missing',async page=>{
   await page.evaluate(()=>{switchTo('tour','browse','all');const row=CommerceTours.baseProducts().find(p=>!['lake-story','town-story','ridge-story'].includes(p.id));CommerceTours.openItem(row.id)});
   const current=page.locator('.ct-route-page[data-ct-current]');await current.locator('.ct-scout-missing').waitFor();
   assert.equal(await current.locator('[data-ct-voice]').count(),0);assert.match(await current.locator('.ct-scout-facts').innerText(),/光线时段待补充/);
  });
  await run('declared-service-delivery-and-collapsed-terms',async page=>{
   await page.waitForFunction(()=>CommerceService.catalog().some(o=>o.id==='qa-photo'));await page.evaluate(()=>{switchTo('service','browse','all');CommerceService.openItem('qa-photo')});
   await page.locator('[data-svc-id=qa-photo]').waitFor();const text=await page.locator('.svc-verify-card').innerText();assert.match(text,/3 张精修/);assert.doesNotMatch(text,/9 张|24 小时|20 分钟/);
   await page.locator('[data-svc-action=notes]').click();const folds=page.locator('.svc-terms-fold');assert.equal(await folds.count(),3);assert.equal(await folds.evaluateAll(rows=>rows.every(r=>!r.open)),true);
   await folds.nth(0).locator('summary').click();assert.match(await folds.nth(0).innerText(),/待核对服务方许可/);
   await folds.nth(1).locator('summary').click();assert.match(await folds.nth(1).innerText(),/报价清单/);assert.match(await folds.nth(1).innerText(),/尚未提供退改标准/);await page.screenshot({path:path.join(out,'service-declared-terms.png')});
  },{live:true});
  await run('join-link-private-default-and-members-only-ai',async page=>{
   const bookId=await page.evaluate(()=>JourneyBooks.create({title:'本机同行计划',kind:'plan'}).id);await page.evaluate(()=>ClientFolio.open());await page.locator('[data-inv]').click();await page.locator('[data-link]').click();await page.locator('.cf-create [name=book]').selectOption(bookId);await page.locator('.cf-create button').click();
   assert.equal(await page.evaluate(id=>ClientFolio.linkedJourney(id),bookId),'j2');assert.equal(await page.evaluate(()=>__links.at(-1).journeyId),'j2');
   assert.doesNotMatch(await page.locator('.cf-room').innerText(),/PRIVATE_CANARY/);assert.equal(await page.locator('[name=privateMoment]').isChecked(),true);
   await page.locator('[name=momentBody]').fill('PRIVATE_NEW_MOMENT');await page.locator('[data-post]').click();await page.waitForFunction(()=>__apiCalls.some(c=>c.body?.text==='PRIVATE_NEW_MOMENT'));assert.equal(await page.evaluate(()=>__apiCalls.find(c=>c.body?.text==='PRIVATE_NEW_MOMENT').body.visibility),'private');
   await page.locator('[name=momentBody]').waitFor();await page.locator('[name=privateMoment]').uncheck();await page.locator('[name=momentBody]').fill('MEMBERS_NEW_MOMENT');await page.locator('[data-post]').click();await page.waitForFunction(()=>__moments.some(m=>m.text==='MEMBERS_NEW_MOMENT'));await page.locator('[data-organize]').click();await page.waitForFunction(()=>__organized.length===1);
   const options=await page.evaluate(()=>__organized[0]);assert.equal(options.sharedJourneyId,'j2');assert.equal(options.bookId,bookId);assert.ok(options.moments.every(m=>m.visibility==='members'));assert.ok(options.moments.some(m=>m.text==='MEMBERS_NEW_MOMENT'));assert.equal(options.moments.find(m=>m.id==='friend-shared').media[0].mime,'image/jpeg');
   assert.equal(await page.evaluate(()=>__apiCalls.some(c=>c.url.includes('/journey-media/secret'))),false);assert.equal(await page.evaluate(()=>__apiCalls.some(c=>/\/invitations$/.test(c.url)&&c.body)),false);await page.screenshot({path:path.join(out,'shared-pool-private-isolation.png')});
  });
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({results,pageErrors,scope:'Actual staged UI and local persistence, native authentication and API responses isolated fixtures; no real invitations, orders, signing or model requests.'},null,2));}
 if(results.some(r=>!r.pass)||pageErrors.length)process.exitCode=1;
})().catch(error=>{console.error(error);server.close();process.exitCode=1});
