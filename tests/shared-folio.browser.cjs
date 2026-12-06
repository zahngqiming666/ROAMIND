/* Final-reader behavior on actual staged code and actual file:// offline exports. */
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.ROAMIND_QA_PLAYWRIGHT||'playwright');
const repo=path.resolve(__dirname,'..'),assets=path.resolve(process.env.ROAMIND_QA_ASSETS||'android/app/build/generated/roamindCommonArtwork');
const out=path.resolve(process.env.ROAMIND_QA_OUT||'work/qa-shared-folio');fs.mkdirSync(out,{recursive:true});
const results=[],pageErrors=[],requests=[],measurements=[];
const mime={'.html':'text/html;charset=utf-8','.js':'application/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.ttf':'font/ttf','.mp4':'video/mp4','.wav':'audio/wav','.m4a':'audio/mp4'};
const token='shared-folio-browser-012345678901234567890';
const privateCanary='PRIVATE_UNARRANGED_MOMENT_218_DO_NOT_SHARE';
let browser,server,origin,edition,publicView,publicLegacy,serverHtml,handleShare,renderPage,renderUnavailable;
const mediaMap=new Map();
function bridge(){
 window.__ready=false;window.__mediaPlays=[];const play=HTMLMediaElement.prototype.play;
 HTMLMediaElement.prototype.play=function(){window.__mediaPlays.push(this);return play.call(this)};
 window.AndroidClient={profile:()=>JSON.stringify({base:'',demo:true,demoSigned:true,signed:false,name:'分享阅读验证',fixed:false}),ready(){window.__ready=true},reloadProfile(){},stopAdvice(){},request(id,action,args){
  const a=JSON.parse(args),done=value=>setTimeout(()=>window.roamindResult(id,true,value),0);
  if(action==='legacy')return done({books:[],moments:[]});
  if(action==='device-model'&&a[0]==='settings')return done({has_key:false,memory_consent:false});
  setTimeout(()=>window.roamindResult(id,false,'本测试不调用 '+action),0);
 }};
}
async function run(name,fn){try{await fn();results.push({name,pass:true});console.log('PASS '+name)}catch(error){results.push({name,pass:false,error:error.stack});console.log('FAIL '+name+': '+error.message)}}
async function pageFor(name,{offline=false,width=360,height=780,reducedMotion='no-preference',app=false,url}={}){
 const context=await browser.newContext({viewport:{width,height},locale:'zh-CN',reducedMotion});if(app)await context.addInitScript(bridge);if(offline)await context.setOffline(true);
 const page=await context.newPage();page.setDefaultTimeout(15000);page.on('pageerror',error=>pageErrors.push({name,message:error.message}));
 if(offline)page.on('request',req=>{if(/^https?:/.test(req.url()))requests.push({name,url:req.url()})});
 await page.goto(url||origin);return {page,context};
}
async function snapshot(page,name){await page.screenshot({path:path.join(out,name+'.png')})}
async function current(page,index){await page.waitForFunction(index=>document.querySelector('#wxfReader')?.dataset.currentPage===String(index)&&document.querySelector('.wxf-track')?.dataset.pageTurn==='idle',index)}
async function leaf(page,index){const now=Number(await page.locator('#wxfReader').getAttribute('data-current-page'));for(let i=now;i!==index;i+=index>i?1:-1){await page.locator(index>i?'[data-wxf-next]':'[data-wxf-prev]').click();await current(page,i+(index>i?1:-1))}}
async function offlineReader(name,options={}){const result=await pageFor(name,{offline:true,url:pathToFileURL(path.join(out,'complete-folio.html')).href,...options});await result.page.locator('#wxfReader').waitFor();await current(result.page,0);return result}
async function publicReader(name,{legacy=false,offline=false,...options}={}){const result=await pageFor(name,{url:offline?pathToFileURL(path.join(out,'published-offline.html')).href:origin+'/s/'+token+(legacy?'?legacy=1':''),offline,...options});await result.page.locator('[data-jsv-mode=book]').waitFor();return result}
function toBytes(value){const match=/^data:([^;,]+);base64,(.*)$/s.exec(value);assert.ok(match,'embedded media must be data URL');return {mime:match[1],bytes:Buffer.from(match[2],'base64')}}
function publishedFixture(){
 const items=[],assets=[];
 const add=(value,kind)=>{const key='asset-'+mediaMap.size,raw=toBytes(value);mediaMap.set(key,raw);assets.push({key,mime:raw.mime,size:raw.bytes.length});return {key,kind,content_url:'/api/v1/published-journeys/'+token+'/media/'+key}};
 items.push({public_caption:'原手账封面',folio_role:'cover',media:[add(edition.cover,'image')]});
 for(const p of edition.pages){const media=[add(p.image,'image')];if(p.motion)media.push(add(p.motion.src,'video'));if(p.audio)media.push(add(p.audio,'audio'));items.push({public_caption:p.title||'旅行书页',folio_role:'page',media})}
 items.push({public_caption:'保留长文与特殊字符 <script>window.__injected=true</script>',text:'这一页是作者选择的长文。\n'.repeat(55),media:[]});
 publicView={title:edition.plan.title,scope:'link',items};publicLegacy={...publicView,items:items.map(({folio_role,...item})=>item)};
 return assets;
}
(async()=>{
 const api=await import(pathToFileURL(path.join(repo,'server/journey-share-http.js')).href),renderer=await import(pathToFileURL(path.join(repo,'server/journey-share-page.js')).href),htmlBuilder=await import(pathToFileURL(path.join(repo,'server/journey-share-html.js')).href);
 handleShare=api.handleJourneySharePage;renderPage=renderer.renderJourneySharePage;renderUnavailable=renderer.renderJourneyShareUnavailable;
 server=http.createServer(async(req,res)=>{try{
  const u=new URL(req.url,origin||'http://localhost');
  if(u.pathname==='/s/'+token){const response=await handleShare(new Request(u,{method:req.method}),{}, {readShare:async()=>u.searchParams.has('legacy')?publicLegacy:publicView,renderPage,renderUnavailable});res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));return}
  if(u.pathname.startsWith('/api/v1/published-journeys/'+token+'/media/')){const data=mediaMap.get(u.pathname.split('/').pop());if(!data){res.writeHead(404).end();return}res.writeHead(200,{'Content-Type':data.mime,'Content-Length':data.bytes.length});res.end(data.bytes);return}
  const published=['/journey-share.css','/journey-share.js','/folio-page-turn.css','/folio-page-turn.js'].includes(u.pathname)||u.pathname.startsWith('/brand/');
  const base=published?path.join(repo,'public'):u.pathname.startsWith('/journal/')?assets:path.join(assets,'client');
  const file=path.resolve(base,'.'+(u.pathname==='/'?'/index.html':decodeURIComponent(u.pathname)));if(!file.startsWith(base+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return}
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(fs.readFileSync(file));
 }catch(error){res.writeHead(500).end(String(error))}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.ROAMIND_QA_BROWSER,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  const {page:app,context}=await pageFor('export',{app:true});await app.waitForFunction(()=>window.__ready&&window.FolioStandalone&&RoamindAccount.authenticated);
  await run('complete-edition-export-preserves-cover-pages-media-and-excludes-unarranged-private-moment',async()=>{
   const value=await app.evaluate(async privateCanary=>{
    store.moments.push({id:'private-unarranged-218',type:'text',title:privateCanary,body:privateCanary,trip:'dianxi'});
    const book=JourneyBooks.get('dianxi'),before=JSON.stringify(book),edition=await JourneyShare.edition(book);
    window.__folioEdition=edition;
    const html=await FolioStandalone.html({...edition,unselectedMoments:[{body:privateCanary}]});
    return {edition,html,unchanged:before===JSON.stringify(JourneyBooks.get('dianxi'))};
   },privateCanary);
   edition=value.edition;assert.ok(edition.pages.length>=3);assert.ok(edition.pages.some(p=>p.motion));assert.ok(edition.pages.some(p=>p.audio));assert.ok(value.unchanged);assert.ok(!value.html.includes(privateCanary));
   assert.ok(value.html.includes(edition.cover));assert.equal([...value.html.matchAll(/<script>/g)].length,1);assert.doesNotMatch(value.html,/<script\s+src=|<link/);
   const runtime=value.html.match(/<script>([\s\S]*)<\/script>/)[1],hash=crypto.createHash('sha256').update(runtime).digest('base64');assert.ok(value.html.includes("script-src 'sha256-"+hash+"'"));
   fs.writeFileSync(path.join(out,'complete-folio.html'),value.html);
  });
  if(!edition)throw Error('Cannot test a missing complete export');
  await run('cancel-before-or-during-embedding-never-produces-partial-html',async()=>{
   assert.equal(await app.evaluate(async()=>{const c=new AbortController();c.abort();try{await FolioStandalone.html(window.__folioEdition,{signal:c.signal});return 'bad'}catch(e){return e.name}}),'AbortError');
   let held;await app.route('**/blocked-export.png',route=>{held=route});const blocked=app.waitForRequest('**/blocked-export.png');
   await app.evaluate(()=>{window.__exportController=new AbortController();window.__cancelResult=null;const e=structuredClone(window.__folioEdition);e.pages[0].image='/blocked-export.png';FolioStandalone.html(e,{signal:__exportController.signal}).then(()=>__cancelResult='unexpected-html',e=>__cancelResult=e.name)});
   await blocked;await app.evaluate(()=>__exportController.abort());await app.waitForFunction(()=>__cancelResult!==null);assert.equal(await app.evaluate(()=>__cancelResult),'AbortError');if(held)await held.abort().catch(()=>{});await app.unroute('**/blocked-export.png');
  });
  await run('missing-selected-media-fails-whole-export-without-silent-omission',async()=>{
   const result=await app.evaluate(async()=>{const e=structuredClone(window.__folioEdition);e.pages[0].audio='/expected-missing-audio.m4a';try{await FolioStandalone.html(e);return 'unexpected-html'}catch(e){return e.message}});assert.match(result,/没有省略|不完整/);
  });
  await context.close();
  const projected=publishedFixture();serverHtml=await htmlBuilder.buildJourneyShareHtml(publicView,projected,async asset=>mediaMap.get(asset.key).bytes);fs.writeFileSync(path.join(out,'published-offline.html'),serverHtml.html);
  await run('file-offline-opens-without-app-account-network-and-retains-all-pages',async()=>{
   const {page,context}=await offlineReader('offline-all');try{
    assert.equal(await page.evaluate(()=>typeof window.AndroidClient),'undefined');assert.equal(await page.locator('[data-wxf-copy]').count(),0);assert.equal(await page.locator('.wxf-slide').count(),edition.pages.length+1);
    await page.waitForFunction(()=>document.querySelector('.wxf-mark img')?.naturalWidth>0);assert.equal(await page.locator('.wxf-slide[data-wxf-index="0"] .wxf-paper').getAttribute('src'),edition.cover);
    for(let i=0;i<=edition.pages.length;i++){await leaf(page,i);assert.equal(await page.locator('.wxf-slide[data-wxf-index="'+i+'"] .wxf-paper').evaluate(img=>img.complete&&img.naturalWidth>0),true)}
    assert.equal(await page.locator('[data-wxf-next]').isDisabled(),true);await leaf(page,0);assert.equal(await page.locator('[data-wxf-prev]').isDisabled(),true);const credited=edition.pages.findIndex(p=>['demo-erhai','demo-xizhou','demo-sound','demo-yunnan-birds'].includes(p.credit));if(credited>=0){await leaf(page,credited+1);await page.locator('.wxf-credit').click();await page.locator('.wxf-offline-credits').waitFor();assert.ok((await page.locator('.wxf-offline-credits').innerText()).length>500);await page.locator('.wxf-offline-credits button').click();await page.locator('.wxf-offline-credits').waitFor({state:'detached'});assert.equal(await page.locator('.wxf-offline-credits').count(),0)}
   }finally{await context.close()}
  });
  await run('recipient-mode-switch-retains-page-and-native-page-browse',async()=>{
   const {page,context}=await offlineReader('mode-position');try{await leaf(page,2);await page.locator('[data-wxf-mode=pages]').click();assert.equal(await page.locator('#wxfReader').getAttribute('data-current-page'),'2');await page.locator('[data-wxf-next]').click();await current(page,3);await page.locator('[data-wxf-mode=book]').click();await current(page,3);assert.equal(await page.locator('[data-wxf-mode=book]').getAttribute('aria-pressed'),'true');await snapshot(page,'offline-book-360')}finally{await context.close()}
  });
  await run('soft-page-drag-cancels-or-commits-and-mode-switch-cancels-pending-turn',async()=>{
   const {page,context}=await offlineReader('soft-drag');try{
    await leaf(page,2);let r=await page.locator('.wxf-slide[data-wxf-index="2"] .wxf-paper').boundingBox();
    await page.mouse.move(r.x+r.width*.9,r.y+r.height*.3);await page.mouse.down();await page.mouse.move(r.x+r.width*.84,r.y+r.height*.3,{steps:4});await page.mouse.up();await current(page,2);
    await page.mouse.move(r.x+r.width*.92,r.y+r.height*.3);await page.mouse.down();await page.mouse.move(r.x+r.width*.45,r.y+r.height*.33,{steps:10});await page.waitForFunction(()=>document.querySelector('.rpt-overlay'));await snapshot(page,'offline-soft-curl');await page.mouse.up();await current(page,3);
    await page.locator('[data-wxf-next]').click();await page.locator('[data-wxf-mode=pages]').click();await current(page,3);assert.equal(await page.locator('.rpt-overlay').count(),0);
   }finally{await context.close()}
  });
  await run('offline-real-video-audio-and-live-stop-when-page-or-mode-changes',async()=>{
   const {page,context}=await offlineReader('offline-media');try{
    for(const kind of ['video','live']){const index=edition.pages.findIndex(p=>p.motion?.kind===kind);if(index<0)continue;await leaf(page,index+1);const button=page.locator('.wxf-slide[data-wxf-index="'+(index+1)+'"] [data-wxf-play]');await button.click();await page.waitForFunction(()=>Array.from(document.querySelectorAll('video')).some(v=>!v.paused&&v.readyState>=2));await page.locator('[data-wxf-mode=pages]').click();assert.equal(await page.evaluate(()=>Array.from(document.querySelectorAll('video')).every(v=>v.paused)),true);await page.locator('[data-wxf-mode=book]').click()}
    const sound=edition.pages.findIndex(p=>p.audio)+1;await leaf(page,sound);await page.locator('.wxf-slide[data-wxf-index="'+sound+'"] [data-wxf-sound]').click();await page.waitForFunction(()=>Array.from(document.querySelectorAll('audio')).some(a=>!a.paused&&a.currentTime>0));await page.locator('[data-wxf-prev]').click();await current(page,sound-1);assert.equal(await page.evaluate(()=>Array.from(document.querySelectorAll('audio,video')).every(v=>v.paused)),true);
   }finally{await context.close()}
  });
  await run('late-play-result-after-navigation-cannot-restart-hidden-media',async()=>{
   const {page,context}=await offlineReader('late-media');try{const index=edition.pages.findIndex(p=>p.motion?.kind==='video')+1;await leaf(page,index);await page.locator('.wxf-slide[data-wxf-index="'+index+'"] video').evaluate(v=>{v.play=()=>new Promise(resolve=>window.__releasePlay=resolve)});await page.locator('.wxf-slide[data-wxf-index="'+index+'"] [data-wxf-play]').click();await page.locator('[data-wxf-next]').click();await current(page,index+1);await page.evaluate(()=>__releasePlay());await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));assert.equal(await page.evaluate(()=>Array.from(document.querySelectorAll('video')).every(v=>v.paused&&v.hidden)),true)}finally{await context.close()}
  });
  for(const width of [320,390])await run('offline-layout-and-keyboard-'+width,async()=>{
   const {page,context}=await offlineReader('layout-'+width,{width,height:width===320?568:780});try{await page.locator('.wxf-track').focus();await page.keyboard.press('ArrowRight');await current(page,1);const value=await page.evaluate(()=>{const r=e=>{const b=e.getBoundingClientRect();return {x:b.x,y:b.y,width:b.width,height:b.height,right:b.right,bottom:b.bottom}};return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,modeButtons:Array.from(document.querySelectorAll('[data-wxf-mode]'),r),page:r(document.querySelector('.wxf-slide[data-wxf-index="1"] .wxf-paper')),next:r(document.querySelector('[data-wxf-next]'))}});assert.ok(value.scrollWidth<=width);assert.ok(value.modeButtons.every(r=>r.height>=44&&r.width>=44));assert.ok(value.page.width>100&&value.page.x>=0&&value.page.right<=width);assert.ok(value.next.bottom<= (width===320?568:780));measurements.push(value);await snapshot(page,'offline-book-'+width)}finally{await context.close()}
  });
  await run('reduced-motion-keeps-navigation-without-animation-layer',async()=>{
   const {page,context}=await offlineReader('reduced',{reducedMotion:'reduce'});try{await page.locator('[data-wxf-next]').click();await current(page,1);assert.equal(await page.locator('.rpt-overlay').count(),0);await page.locator('[data-wxf-mode=pages]').click();assert.equal(await page.locator('#wxfReader').getAttribute('data-current-page'),'1')}finally{await context.close()}
  });
  await run('public-link-has-two-modes-and-explicit-cover-without-login',async()=>{
   const {page,context}=await publicReader('public');try{assert.equal(await page.locator('.jsv-entry').count(),publicView.items.length);assert.equal(await page.locator('.jsv-entry[data-folio-role=cover]').count(),1);assert.equal(await page.locator('[data-jsv-mode=book]').getAttribute('aria-pressed'),'true');await page.locator('[data-jsv-next]').click();await page.waitForFunction(()=>document.querySelector('.jsv-publication').dataset.currentPage==='1'&&document.querySelector('.jsv-book-stage').dataset.pageTurn==='idle');await page.locator('[data-jsv-mode=pages]').click();assert.equal(await page.locator('.jsv-publication').getAttribute('data-current-page'),'1');await page.locator('[data-jsv-mode=book]').click();assert.equal(await page.locator('.jsv-publication').getAttribute('data-current-page'),'1');assert.equal(await page.evaluate(()=>window.__injected),undefined);await snapshot(page,'public-book-360')}finally{await context.close()}
  });
  await run('legacy-public-edition-retains-first-item-and-complete-long-text',async()=>{
   const {page,context}=await publicReader('legacy',{legacy:true});try{assert.equal(await page.locator('.jsv-entry[data-folio-role]').count(),0);assert.equal(await page.locator('.jsv-entry').count(),publicView.items.length);assert.match(await page.locator('.jsv-entry').first().innerText(),/原手账封面/);await page.locator('[data-jsv-mode=pages]').click();await page.locator('.jsv-entry').last().scrollIntoViewIfNeeded();assert.equal(await page.locator('.jsv-entry .jsv-original').last().textContent(),'这一页是作者选择的长文。\n'.repeat(55));await page.locator('[data-jsv-mode=book]').click();assert.equal(await page.locator('.jsv-entry:not([hidden]) .jsv-original').textContent(),'这一页是作者选择的长文。\n'.repeat(55));assert.equal(await page.evaluate(()=>window.__injected),undefined);await snapshot(page,'public-long-text')}finally{await context.close()}
  });
  await run('server-export-file-opens-offline-with-local-media-and-both-modes',async()=>{
   const {page,context}=await publicReader('server-offline',{offline:true,width:320,height:568});try{assert.equal(await page.locator('.jsv-entry').count(),publicView.items.length);await page.locator('[data-jsv-mode=pages]').click();const video=page.locator('video').first();await video.scrollIntoViewIfNeeded();await video.evaluate(v=>v.play());await page.waitForFunction(()=>Array.from(document.querySelectorAll('video')).some(v=>!v.paused&&v.readyState>=2));await page.locator('[data-jsv-mode=book]').click();assert.equal(await page.evaluate(()=>Array.from(document.querySelectorAll('audio,video')).every(v=>v.paused)),true);await snapshot(page,'server-offline-320')}finally{await context.close()}
  });
 }finally{
  await browser?.close();server?.close();
  const bundle={};for(const name of ['client.js','client.css']){const p=path.join(assets,'client',name);if(fs.existsSync(p))bundle[name]=crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')}
  const exports=['complete-folio.html','published-offline.html'].filter(name=>fs.existsSync(path.join(out,name))).map(name=>{const file=path.join(out,name),bytes=fs.readFileSync(file);return {path:file,bytes:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex')}});
  fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({assets,bundle_sha256:bundle,exports,scope:'Actual staged full-book export and real file:// documents opened with the browser offline. Public pages use the production isolated HTTP handler and projected fixture data; native device, live publication service and account login are not simulated claims.',results,measurements,pageErrors,offlineNetworkRequests:requests},null,2)+'\n');
 }
 if(results.some(x=>!x.pass)||pageErrors.length||requests.length)process.exitCode=1;
})().catch(async error=>{console.error(error);await browser?.close();server?.close();process.exitCode=1});
