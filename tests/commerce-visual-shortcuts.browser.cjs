/* Real client rendering; local native/catalog fixtures. No orders or messages leave this test. */
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require(process.env.ROAMIND_PLAYWRIGHT||'playwright');
const assets=path.resolve(process.env.ROAMIND_QA_ASSETS||'android/app/build/generated/roamindCommonArtwork');
const out=path.resolve(process.env.ROAMIND_QA_OUT||'work/qa-commerce-presentation');fs.mkdirSync(out,{recursive:true});
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.ttf':'font/ttf','.mp4':'video/mp4','.m4a':'audio/mp4','.wav':'audio/wav'};
const server=http.createServer((req,res)=>{try{
 const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname),base=name.startsWith('/journal/')?assets:path.join(assets,'client');
 const file=name.startsWith('/remote-media/')?path.join(base,'art/tour-poster-lake.webp'):path.resolve(base,'.'+(name==='/'?'/index.html':name));
 if(!file.startsWith(base+path.sep))throw Error('path');res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(fs.readFileSync(file));
}catch{res.writeHead(404);res.end()}});
function bridge({live}){
 window.__ready=false;window.__calls=[];
 window.AndroidClient={profile:()=>JSON.stringify({base:live?'https://catalog.invalid':'',demo:true,demoSigned:true,signed:false,name:'展示验证',fixed:false}),ready(){window.__ready=true},reloadProfile(){},stopAdvice(){},request(id,action,args){
  const a=JSON.parse(args);window.__calls.push({action,args:a});const ok=value=>setTimeout(()=>window.roamindResult(id,true,value),0);
  if(action==='legacy')return ok({books:[],moments:[]});
  if(action==='device-model'&&a[0]==='settings')return ok({has_key:false,memory_consent:false});
  if(action==='share-text'||action==='moment-cancel'||action==='moment-write')return ok(true);
  if(action==='moment-start')return ok('presentation-'+crypto.randomUUID());
  if(action==='moment-share')return ok({destination:'share'});
  if(action==='api'){
   if(a[0]==='/tours')return ok({items:[0,1].map(i=>({id:'fixture-poster-'+i,title:i?'下一条测试路线':'喜洲白族古镇建筑文化田园风光与洱海湖岸慢行摄影深度体验路线',destination:'喜洲',theme:'古镇与文化',description:'浏览器本地目录，仅验证排版与完整海报。',cover_url:'https://catalog.invalid/fixture-cover.webp',agency:{name:'大理白族自治州喜洲古镇在地文化旅行服务有限公司'},itinerary:[{title:'古镇慢行',description:'测试行程'}],departures:[{id:'fixture-date-'+i,start_date:'2030-05-10',end_date:'2030-05-10',price_cents:126000,available_seats:8,min_people:2}]}))});
   if(a[0]==='/travel/featured-journal')return ok({item:null,revision:'fixture'});
   return ok({items:[]});
  }
  setTimeout(()=>window.roamindResult(id,false,'测试未执行 '+action),0);
 }};
}
const results=[],pageErrors=[];let browser,contrastRatio;
const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom}};
async function settle(page){await page.evaluate(async()=>{await document.fonts.ready;await Promise.allSettled(document.getAnimations().filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished))})}
async function shot(page,name){await settle(page);await page.screenshot({path:path.join(out,name+'.png')})}
async function close(page){await page.locator('#ltClose').click();await page.waitForFunction(()=>!document.querySelector('#ltDialog').open)}
async function run(name,fn,{width=360,height=780,live=false}={}){
 const context=await browser.newContext({viewport:{width,height},locale:'zh-CN'});await context.addInitScript(bridge,{live});const page=await context.newPage();page.setDefaultTimeout(8000);page.on('pageerror',e=>pageErrors.push({name,message:e.message}));
 try{await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.__ready);await page.evaluate(()=>document.fonts.ready);const evidence=await fn(page);results.push({name,passed:true,evidence});console.log('PASS '+name)}
 catch(error){results.push({name,passed:false,error:error.stack});console.error('FAIL '+name+' '+error.message);await shot(page,name+'-failed').catch(()=>{})}
 finally{await context.close()}
}
(async()=>{
 ({contrastRatio}=await import('../design/color-checks.js'));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));browser=await chromium.launch({executablePath:process.env.ROAMIND_QA_BROWSER,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 for(const viewport of [{width:360,height:780},{width:360,height:640},{width:320,height:568}])await run('route-first-screen-'+viewport.width+'x'+viewport.height,async page=>{
  await page.locator('[data-area=tour]').click();await page.locator('.to-feature').waitFor();await settle(page);
  const geometry=await page.evaluate(()=>{const r=e=>{const b=e.getBoundingClientRect();return {x:b.x,y:b.y,width:b.width,height:b.height,right:b.right,bottom:b.bottom}};return {hero:r(document.querySelector('.to-feature')),shelf:r(document.querySelector('.to-shelf')),firstCard:r(document.querySelector('.to-rack article')),title:r(document.querySelector('.to-lead .to-cover-name')),price:r(document.querySelector('.to-lead .to-price')),poster:r(document.querySelector('.to-lead')),bottomBar:r(document.querySelector('#liteDock')),viewport:innerWidth,scrollWidth:document.documentElement.scrollWidth}});
  assert.ok(Math.abs(geometry.hero.width-geometry.shelf.width)<2,'Hero keeps the shelf width');assert.ok(geometry.firstCard.y<geometry.bottomBar.y-55,'Next choices must be visible before the bottom bar');assert.ok(geometry.title.bottom<=geometry.price.y+1,'Poster title and price must not overlap');assert.ok(geometry.title.x>=geometry.poster.x&&geometry.title.right<=geometry.poster.right+1);assert.ok(geometry.scrollWidth<=geometry.viewport+1);
  await shot(page,'home-'+viewport.width+'x'+viewport.height);await page.locator('.to-feature-open').click();await page.locator('[data-ct-current] .ct-route-actions').waitFor();await settle(page);
  const share=page.locator('[data-ct-current] [data-route-action=share]'),shareBounds=await share.evaluate(rect),sheet=await page.locator('#ltSheetBody').evaluate(rect);
  assert.equal(await page.locator('[data-ct-current] [data-route-action=share]').count(),1);assert.equal(await page.locator('[data-ct-current] [data-route-action=keep]').count(),1);assert.ok(shareBounds.height>=44);assert.ok(shareBounds.y>=sheet.y&&shareBounds.bottom<=sheet.bottom,'Sharing is visible before any scroll');
  const initialProduct=await page.locator('[data-ct-current]').getAttribute('data-ct-product');await shot(page,'detail-'+viewport.width+'x'+viewport.height);await share.click();assert.match(await page.locator('#ltSheetTitle').innerText(),/分享精选路线/);assert.match(await page.locator('.rs-summary').innerText(),/湖水里的倒影/);await shot(page,'share-'+viewport.width+'x'+viewport.height);
  await page.locator('[data-share-link]').click();await page.waitForFunction(()=>window.__calls.some(c=>c.action==='share-text'));await page.waitForFunction(()=>document.querySelector('.rs-status')?.dataset.tone==='pending');
  const handoff=await page.evaluate(()=>window.__calls.filter(c=>c.action==='share-text').map(c=>c.args[0]));assert.equal(handoff.length,1);assert.match(handoff[0],/湖水里的倒影\nroamind:\/\/share\?data=/);
  await page.locator('#sheetBack').click();await page.locator('[data-ct-current]').waitFor();assert.equal(await page.locator('[data-ct-current]').getAttribute('data-ct-product'),initialProduct);
  await page.locator('[data-ct-current] [data-route-action=enlarge]').click();await page.locator('.to-proof').waitFor();const full=await page.locator('.to-proof .to-print').evaluate(rect);assert.ok(Math.abs(full.width/full.height-2/3)<.01);assert.equal(await page.locator('.to-proof img').evaluate(e=>getComputedStyle(e).objectFit),'contain');await shot(page,'full-poster-'+viewport.width+'x'+viewport.height);
  await page.locator('#sheetBack').click();await page.locator('[data-ct-current]').waitFor();assert.equal(await page.locator('[data-ct-current]').getAttribute('data-ct-product'),initialProduct);
  return {viewport,geometry,share:shareBounds,sharePath:{tapsFromHomeToSyntheticHandoff:3,detailScrollBeforeSharing:0},selectedRouteRestored:true,fullPosterPreserved:true};
 },viewport);
 await run('service-inquiry-label-contrast',async page=>{
  await page.locator('[data-area=service]').click();const offers=await page.evaluate(()=>CommerceService.catalog().filter(o=>o.type!=='custom').map(o=>({id:o.id,type:o.type,title:o.title}))),checked=[];
  const hex=rgb=>'#'+rgb.match(/\d+/g).slice(0,3).map(x=>Number(x).toString(16).padStart(2,'0')).join('');
  for(const offer of offers){
   await page.evaluate(id=>CommerceService.openItem(id),offer.id);const button=page.locator('[data-svc-action=inquire]');await button.waitFor();
   const computed=await button.evaluate(e=>{const s=getComputedStyle(e),label=e.querySelector('span'),c=getComputedStyle(label);return {label:label.textContent,color:c.color,buttonColor:s.color,background:s.backgroundImage,width:e.clientWidth,scrollWidth:e.scrollWidth,disabled:e.disabled}});
   assert.equal(computed.color,computed.buttonColor,offer.id+' label inherits the button ink');const colors=[...computed.background.matchAll(/rgb\([^)]*\)/g)].map(m=>hex(m[0]));assert.ok(colors.length>=2);const ratios=colors.map(bg=>contrastRatio(hex(computed.color),bg));assert.ok(Math.min(...ratios)>=4.5,offer.id+' contrast '+JSON.stringify(ratios));assert.ok(computed.scrollWidth<=computed.width+1);
   checked.push({...offer,...computed,gradientStops:colors,contrast:ratios});if(['shaxi-stay','shaxi-photo','shaxi-guide'].includes(offer.id))await shot(page,'service-'+offer.type+'-360');await close(page);
  }
  assert.ok(new Set(checked.map(x=>x.type)).size>=8,'All normal service categories are covered');await page.setViewportSize({width:320,height:568});const stay=offers.find(o=>o.type==='stay');await page.evaluate(id=>CommerceService.openItem(id),stay.id);await shot(page,'service-inquiry-320x568');await page.locator('[data-svc-action=inquire]').click();assert.ok(await page.locator('.svc-form').count());await shot(page,'service-inquiry-form-320x568');return {offers:checked.length,types:[...new Set(checked.map(x=>x.type))],checked};
 });
 await run('supplied-poster-keeps-complete-image',async page=>{
  await page.waitForFunction(()=>TourCatalog.apply([]).some(p=>p.id==='fixture-poster-0'));await page.locator('[data-area=tour]').click();await page.locator('.to-lead.to-supplied img').waitFor();await page.locator('.to-lead img').evaluate(e=>e.decode());
  for(const selector of ['.to-lead.to-supplied img','.to-rack .to-supplied img'])assert.equal(await page.locator(selector).first().evaluate(e=>getComputedStyle(e).objectFit),'contain');
  const fit=await page.locator('.to-options').evaluate(e=>({client:e.clientWidth,scroll:e.scrollWidth}));assert.ok(fit.scroll<=fit.client+1);await shot(page,'supplied-poster-home-320x568');
  await page.locator('.to-feature-open').click();assert.match(await page.locator('[data-ct-current] .to-detail-caption>strong').innerText(),/摄影深度体验路线$/);await page.locator('[data-ct-current] [data-route-action=enlarge]').click();assert.equal(await page.locator('.to-proof img').evaluate(e=>getComputedStyle(e).objectFit),'contain');await shot(page,'supplied-full-poster-320x568');return {fit,source:'Synthetic published catalog with a local image',homeAndShelfContain:true,fullTitleInDetail:true,fullPosterContain:true};
 },{width:320,height:568,live:true});
 await browser.close();server.close();const report={assets,scope:'Real Chrome client; synthetic native/catalog bridge, no Android chooser or external message delivery claimed.',passed:results.filter(r=>r.passed).length,total:results.length,pageErrors,results};fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({passed:report.passed,total:report.total,pageErrors:pageErrors.length,report:path.join(out,'results.json')}));if(report.passed!==report.total||pageErrors.length)process.exitCode=1;
})().catch(async error=>{console.error(error);await browser?.close();server.close();process.exitCode=1});
