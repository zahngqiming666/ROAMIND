const {chromium}=require(process.env.ROAMIND_QA_PLAYWRIGHT||process.env.ROAMIND_PLAYWRIGHT||'playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const assets=path.resolve(process.env.ROAMIND_QA_ASSETS||path.join(__dirname,'../work/qa/assets'));
const out=path.resolve(process.env.ROAMIND_READING_QA_OUT||path.join(__dirname,'../work/qa/journal-reading'));
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.ttf':'font/ttf','.mp4':'video/mp4','.wav':'audio/wav','.m4a':'audio/mp4'};
const results=[],measurements=[],pageErrors=[];
const server=http.createServer((req,res)=>{try{const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname),base=pathname.startsWith('/journal/')?assets:path.join(assets,'client'),file=path.resolve(base,'.'+(pathname==='/'?'/index.html':pathname));if(!file.startsWith(base+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return}res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(fs.readFileSync(file))}catch{res.writeHead(500).end()}});
// Native calls are synthetic. All form input, source selection, canvas previews,
// IndexedDB media, persistence failures and exit guards run the actual bundle.
function bridge(){
 window.__ready=false;window.__plays=0;const play=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){window.__plays++;return play.call(this)};
 window.__played=[];const mediaPlay=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){window.__played.push(this);return mediaPlay.call(this)};
 // Observe visible material layers, independent of the retired travel/fade animation.
 window.__readingAnimations=[];new MutationObserver(records=>{for(const r of records)for(const node of r.addedNodes){if(node.nodeType!==1)continue;const layers=node.matches('.rpt-overlay')?[node]:[...node.querySelectorAll('.rpt-overlay')];for(const layer of layers)window.__readingAnimations.push({material:layer.dataset.material,action:layer.dataset.coverAction,board:!!layer.querySelector('.rpt-rigid-board'),lining:!!layer.querySelector('.rpt-rigid-lining'),edges:layer.querySelectorAll('.rpt-rigid-edge').length});}}).observe(document,{subtree:true,childList:true});
 window.AndroidClient={profile:()=>JSON.stringify({base:'',demo:true,demoSigned:true,signed:false,name:'界面测试',fixed:false}),ready(){window.__ready=true},reloadProfile(){},stopAdvice(){},request(id,action,args){
  const data=JSON.parse(args),done=value=>window.roamindResult(id,true,value);
  if(action==='legacy'){setTimeout(()=>done({books:[],moments:[]}),0);return}
  if(action==='device-model'&&data[0]==='settings'){setTimeout(()=>done({provider:'deepseek',model:'deepseek-flash',has_key:true,memory_consent:false}),0);return}
  setTimeout(()=>window.roamindResult(id,false,'本测试不调用原生功能：'+action),0);
 }};
}
const stable=async page=>{await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(160)};
const shot=async(page,name)=>{await stable(page);await page.screenshot({path:path.join(out,name+'.png')})};
const counter=page=>page.locator('.rr-pagekeys output').textContent();
async function openBook(page){
 await page.locator('#ltTabs :is([data-view=books],[data-rm-scope=book])').click();
 await page.locator('[data-jr-open-book=dianxi]').click();await page.locator('.rr-room').waitFor();
 await page.waitForFunction(()=>document.querySelector('.rr-page canvas')?.dataset.ready==='true'&&!document.documentElement.dataset.rrTravel&&!document.querySelector('.rr-opening'));
}
async function next(page,step=1){const before=await counter(page);await page.locator('[data-rr-step="'+step+'"]').click();await page.waitForFunction(before=>document.querySelector('.rr-pages')?.dataset.pageTurn==='idle'&&!document.querySelector('.rpt-overlay')&&document.querySelector('.rr-page canvas')?.dataset.ready==='true'&&document.querySelector('.rr-pagekeys output').textContent!==before,before)}
async function readingMode(page,mode){await page.locator('[data-rr-menu]').click();await page.locator('.rr-menu [data-rr-mode='+mode+']').click();await stable(page)}
async function openShared(page){
 await openBook(page);await page.locator('[data-rr-menu]').click();await page.locator('[data-client-edition]').click();await page.locator('#wxfReader').waitFor();
 await page.waitForFunction(()=>document.querySelector('.is-cover .wxf-paper')?.complete);await stable(page);
}
async function sharedNext(page,step=1){const before=Number((await page.locator('.wxf-pager output').textContent()).split(' / ')[0])||0;await page.locator(step>0?'[data-wxf-next]':'[data-wxf-prev]').click();await page.waitForFunction(at=>{const text=document.querySelector('.wxf-pager output').textContent;return (at?text.startsWith(String(at).padStart(2,'0')+' / '):text.startsWith('共 '))&&document.querySelector('.wxf-track')?.dataset.pageTurn==='idle'&&!document.querySelector('#wxfReader .rpt-overlay')},before+step);await stable(page)}
async function geometry(page,label,shared=false){
 const measure=await page.evaluate(shared=>{
  const rect=e=>{const b=e.getBoundingClientRect();return {left:b.left,right:b.right,top:b.top,bottom:b.bottom,width:b.width,height:b.height}};
  const buttons=[...document.querySelectorAll(shared?'.wxf-return,.wxf-pager button,.wxf-switch button,.wxf-primary':'.rr-back,.rr-more,.rr-pagekeys button,.rr-add,.rr-share-trip')].filter(e=>!e.hidden).map(e=>({label:e.getAttribute('aria-label')||e.textContent.trim(),...rect(e)}));
  const a=rect(document.querySelector(shared?'.wxf-context':'.rr-title')),b=rect(document.querySelector(shared?'.wxf-return':'.rr-more'));
  const footer=rect(document.querySelector(shared?'.wxf-foot':'.rr-foot')),dock=shared?null:rect(document.querySelector('#liteDock'));
  return {width:innerWidth,height:innerHeight,buttons,title:a,action:b,overlap:Math.min(a.right,b.right)>Math.max(a.left,b.left)&&Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top),footer,dock,overflow:document.documentElement.scrollWidth-innerWidth};
 },shared);measurements.push({label,...measure});assert.equal(measure.overlap,false);assert.ok(measure.buttons.every(b=>b.width>=44&&b.height>=44),JSON.stringify(measure.buttons));assert.ok(measure.overflow<=1);assert.ok(measure.footer.bottom<=measure.height+1);if(measure.dock)assert.ok(measure.footer.bottom<=measure.dock.top+1);return measure;
}
async function main(){
 fs.mkdirSync(out,{recursive:true});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({executablePath:process.env.ROAMIND_QA_BROWSER,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 async function run(name,fn,options={}){
  if(process.env.ROAMIND_READING_QA_ONLY&&!name.startsWith(process.env.ROAMIND_READING_QA_ONLY))return;
  const context=await browser.newContext({viewport:{width:360,height:780},deviceScaleFactor:1,hasTouch:true,...options});await context.addInitScript(bridge);const page=await context.newPage();page.setDefaultTimeout(15000);page.on('pageerror',error=>pageErrors.push({name,message:error.message}));
  try{await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.__ready&&RoamindAccount.authenticated);await page.evaluate(()=>document.fonts.ready);await fn(page);results.push({name,pass:true});console.log('PASS '+name)}catch(error){results.push({name,pass:false,error:error.message});console.log('FAIL '+name+': '+error.message);await page.screenshot({path:path.join(out,name+'-FAILED.png')}).catch(()=>{})}finally{await context.close()}
 }
 try{
  await run('local-default-page-cover-and-bookmark',async page=>{
   const before=await page.evaluate(()=>JSON.stringify(JourneyBooks.list()));await openBook(page);
   assert.equal(await page.locator('.rr-room').getAttribute('data-mode'),'page');assert.equal(await page.locator('.rr-page').count(),1);assert.equal(await counter(page),'01 / 05');assert.equal(await page.evaluate(()=>window.__plays),0);
   assert.ok(await page.evaluate(()=>__readingAnimations.some(a=>a.material==='cover'&&a.action==='open'&&a.board&&a.lining&&a.edges===4)),'Opening uses a rigid board with its own lining and four edges');await geometry(page,'local-360');await shot(page,'local-reading-360');
   await next(page);assert.equal(await counter(page),'02 / 05');assert.ok(await page.evaluate(()=>__readingAnimations.some(a=>a.material==='paper')),'Inner pages still use flexible paper');await shot(page,'local-second-page-360');
   await page.locator('[data-jr=shelf]').click();await page.locator('[data-jr-open-book=dianxi]').waitFor();await page.locator('[data-jr-open-book=dianxi]').click();await page.locator('.rr-room').waitFor();await page.waitForFunction(()=>!document.documentElement.dataset.rrTravel);assert.equal(await counter(page),'02 / 05');
   assert.equal(await page.evaluate(()=>JSON.stringify(JourneyBooks.list())),before);await page.reload();await page.waitForFunction(()=>__ready&&RoamindAccount.authenticated);await openBook(page);assert.equal(await counter(page),'02 / 05');
  });
  await run('local-modes-directory-and-keyboard',async page=>{
   await openBook(page);await page.locator('[data-rr-menu]').click();await shot(page,'local-reading-options');await page.locator('[data-rr-directory]').click();assert.equal(await page.locator('.rr-pages').isVisible(),false);await page.locator('[data-rr-jump="3"]').click();assert.equal(await counter(page),'04 / 05');assert.equal(await page.locator('.rr-page').count(),1);
   await readingMode(page,'flat');assert.equal(await page.locator('.rr-page').count(),5);assert.equal(await counter(page),'04 / 05');await readingMode(page,'spread');assert.equal(await page.locator('.rr-page').count(),2);assert.equal(await counter(page),'03–04 / 05');await readingMode(page,'page');assert.equal(await counter(page),'04 / 05');
   await page.locator('.rr-viewport').focus();await page.keyboard.press('ArrowRight');await page.waitForFunction(()=>document.querySelector('.rr-pages')?.dataset.pageTurn==='idle'&&!document.querySelector('.rpt-overlay'));assert.equal(await counter(page),'05 / 05');assert.equal(await page.locator('[data-rr-step="1"]').isDisabled(),true);await page.keyboard.press('ArrowLeft');await page.waitForFunction(()=>document.querySelector('.rr-pages')?.dataset.pageTurn==='idle'&&!document.querySelector('.rpt-overlay'));assert.equal(await counter(page),'04 / 05');
  });
  await run('local-long-text-short-screen-scroll',async page=>{
   await page.evaluate(()=>{const book=JourneyBooks.get('dianxi');book.title='和家人慢慢走过滇西山水与村落的一本很长标题的旅行手账';book.pages[0].title='离开湖边之前，还想把每一句话认真记下来';book.pages[0].text='我们慢慢走过湖边，把那些没来得及说的话写下来。\n'.repeat(70)+'这一页的最后一句也完整保留。';});
   const before=await page.evaluate(()=>JSON.stringify(JourneyBooks.get('dianxi')));await openBook(page);await geometry(page,'local-320x450');await shot(page,'local-reading-320x450');await page.locator('.rr-transcript summary').click();assert.equal(await page.locator('.rr-transcript p').first().textContent(),await page.evaluate(()=>JourneyBooks.get('dianxi').pages[0].text));
   await page.locator('.rr-viewport').evaluate(el=>el.scrollTop=el.scrollHeight);await stable(page);assert.equal(await counter(page),'01 / 05');assert.equal(await page.locator('#ltDialog').getAttribute('open'),null);assert.equal(await page.evaluate(()=>JSON.stringify(JourneyBooks.get('dianxi'))),before);await shot(page,'local-long-text-last-line-320x450');
  },{viewport:{width:320,height:450}});
  await run('local-explicit-edit-and-unsaved-return',async page=>{
   await openBook(page);await next(page);const original=await page.evaluate(()=>JourneyBooks.get('dianxi').pages[1].text);await page.locator('[data-rr-edit="1"]').click();await page.locator('[data-jr-tool=words]').click();await page.locator('[name=jrText]').fill(original+'\n只在当前草稿中的补记。');await page.locator('#ltClose').click();await page.locator('[data-exit=cancel]').click();assert.equal(await page.locator('[name=jrText]').inputValue(),original+'\n只在当前草稿中的补记。');
   await page.locator('#ltClose').click();await page.locator('[data-exit=discard]').click();await page.waitForFunction(()=>!document.querySelector('#ltDialog').open);assert.equal(await counter(page),'02 / 05');assert.equal(await page.evaluate(()=>JourneyBooks.get('dianxi').pages[1].text),original);assert.equal(await page.locator('.rr-page').count(),1);await shot(page,'local-edit-return-keeps-page');
  });
  await run('local-media-and-touch-dont-trigger-edit',async page=>{
   await openBook(page);await next(page);await page.locator('.rr-room .rec-display').scrollIntoViewIfNeeded();const display=await page.locator('.rr-room .rec-display').boundingBox();await page.mouse.click(display.x+display.width/2,display.y+display.height/2);assert.equal(await page.evaluate(()=>window.__plays),0);await page.locator('.rr-room [data-recorder-play]').click();await page.waitForFunction(()=>__played.some(media=>!media.paused));assert.equal(await page.evaluate(()=>window.__plays),1);
   await next(page);assert.ok(await page.evaluate(()=>__played.every(media=>media.paused)));const scroller=await page.locator('.rr-viewport').boundingBox();await page.mouse.move(scroller.x+scroller.width-50,scroller.y+80);await page.mouse.down();await page.mouse.move(scroller.x+50,scroller.y+82,{steps:8});await page.mouse.up();await page.waitForFunction(()=>document.querySelector('.rr-pages')?.dataset.pageTurn==='idle'&&!document.querySelector('.rpt-overlay'));assert.equal(await counter(page),'04 / 05');assert.equal(await page.locator('#ltDialog').getAttribute('open'),null);
   await page.mouse.move(scroller.x+120,scroller.y+80);await page.mouse.wheel(0,240);await stable(page);assert.equal(await counter(page),'04 / 05');await shot(page,'local-touch-turned-one-page');
  });
  await run('shared-header-responsive-and-return',async page=>{
   for(const viewport of [{width:360,height:780},{width:320,height:450},{width:390,height:780}]){
    await page.setViewportSize(viewport);await openShared(page);await geometry(page,'shared-'+viewport.width+'x'+viewport.height,true);assert.equal(await page.locator('.client-receiver-close').count(),0);if(viewport.height<500){const visible=await page.locator('[data-wxf-open]').evaluate(button=>{const r=button.getBoundingClientRect(),track=button.closest('.wxf-track').getBoundingClientRect();return r.top>=track.top&&r.bottom<=track.bottom});assert.ok(visible,'The whole cover and opening button fit the short reading viewport')};assert.equal(await page.evaluate(()=>window.__plays),0);await shot(page,'shared-cover-'+viewport.width+'x'+viewport.height);await page.locator('[data-wxf-close]').click();assert.equal(await page.locator('#wxfReader').count(),0);assert.equal(await page.locator('#liteApp').evaluate(el=>el.inert),false);await page.locator('[data-jr=shelf]').click();await page.waitForFunction(()=>!document.querySelector('.rr-room'));
   }
  });
  await run('shared-cover-page-turn-and-vertical-reading',async page=>{
   const before=await page.evaluate(()=>JSON.stringify(JourneyBooks.list()));await openShared(page);await page.evaluate(()=>{__readingAnimations.length=0});await page.locator('[data-wxf-open]').click();await page.waitForFunction(()=>document.querySelector('.wxf-pager output').textContent==='01 / 05'&&document.querySelector('.wxf-track')?.dataset.pageTurn==='idle'&&!document.querySelector('#wxfReader .rpt-overlay'));assert.ok(await page.evaluate(()=>__readingAnimations.some(a=>a.material==='cover'&&a.action==='open'&&a.board&&a.lining&&a.edges===4)),'Shared opening uses a rigid board instead of fading a single image');
   await sharedNext(page);assert.equal(await page.locator('.wxf-pager output').textContent(),'02 / 05');assert.equal(await page.locator('.wxf-slide:not([aria-hidden=true])').count(),1);await page.locator('.wxf-slide[data-wxf-index="2"]').evaluate(el=>el.scrollTop=el.scrollHeight);await stable(page);assert.equal(await page.locator('.wxf-pager output').textContent(),'02 / 05');await shot(page,'shared-reading-320x450');
   await sharedNext(page,-1);assert.equal(await page.locator('.wxf-pager output').textContent(),'01 / 05');await sharedNext(page,-1);assert.equal(await page.locator('[data-wxf-prev]').isDisabled(),true);assert.match(await page.locator('[data-wxf-open]').textContent(),/继续读第 1 页/);assert.equal(await page.evaluate(()=>JSON.stringify(JourneyBooks.list())),before);
  },{viewport:{width:320,height:450}});
  await run('shared-audio-controls-copy-and-cleanup',async page=>{
   const before=await page.evaluate(()=>JourneyBooks.list().map(book=>({id:book.id,pages:JSON.stringify(book.pages)})));await openShared(page);await page.locator('[data-wxf-open]').click();await page.waitForFunction(()=>!document.querySelector('#wxfReader .rpt-overlay')&&document.querySelector('.wxf-pager output').textContent==='01 / 05');await sharedNext(page);
   const bar=page.locator('.wxf-slide[data-wxf-index="2"] .wxf-sound');await bar.locator('b').click();assert.equal(await page.evaluate(()=>window.__plays),0);await bar.locator('[data-wxf-sound]').click();await page.waitForFunction(()=>__played.some(media=>!media.paused));await bar.locator('input').focus();await page.keyboard.press('ArrowRight');assert.equal(await page.locator('.wxf-pager output').textContent(),'02 / 05');
   await page.locator('[data-wxf-tab=plan]').click();assert.ok(await page.evaluate(()=>__played.every(media=>media.paused)));assert.equal(await page.evaluate(()=>JourneyBooks.list().length),before.length);await page.locator('[data-wxf-copy]').click();await page.locator('.wxf-success').waitFor();assert.equal(await page.evaluate(()=>JourneyBooks.list().length),before.length+1);assert.ok(await page.evaluate(()=>JourneyBooks.list().filter(book=>book.sourcePlan?.startsWith('shared:')).every(book=>book.pages.length===0&&!book.startDate)));assert.deepEqual(await page.evaluate(ids=>ids.map(id=>({id,pages:JSON.stringify(JourneyBooks.get(id).pages)})),before.map(book=>book.id)),before);await shot(page,'shared-copy-confirmed-plan-only');
   await page.locator('[data-wxf-read-again]').click();assert.match(await page.locator('[data-wxf-copy]').textContent(),/打开我的行程安排/);await page.locator('[data-wxf-close]').click();assert.equal(await page.locator('#wxfReader,.rpt-overlay').count(),0);assert.ok(await page.evaluate(()=>__played.every(media=>media.paused)));assert.equal(await page.locator('#liteApp').evaluate(el=>el.inert),false);
  });
  await run('rapid-turn-close-and-landscape',async page=>{
   await openBook(page);await page.locator('[data-rr-step="1"]').click();await page.locator('[data-rr-step="1"]').click();await page.locator('[data-jr=shelf]').click();await page.waitForFunction(()=>!document.querySelector('.rr-room,.rr-travel-actor,.rpt-overlay,.rr-opening'));await page.locator('[data-jr-open-book=dianxi]').click();await page.waitForFunction(()=>!document.documentElement.dataset.rrTravel);assert.equal(await counter(page),'01 / 05');await page.setViewportSize({width:780,height:360});await geometry(page,'local-landscape');await shot(page,'local-reading-landscape');
   await readingMode(page,'spread');await page.locator('[data-rr-menu]').click();await page.locator('[data-rr-directory]').click();await page.locator('[data-rr-jump="1"]').click();assert.equal(await counter(page),'01–02 / 05');assert.equal(await page.locator('.rr-page').count(),2);await page.locator('[data-jr=shelf]').click();await page.waitForFunction(()=>!document.querySelector('.rr-room'));await openShared(page);await page.locator('[data-wxf-open]').click();await page.locator('[data-wxf-close]').click();await page.waitForTimeout(650);assert.equal(await page.locator('#wxfReader,.rpt-overlay').count(),0);assert.equal(await page.locator('#liteApp').evaluate(el=>el.inert),false);
  });
  await run('reduced-motion-keeps-reading-controls',async page=>{
   await openBook(page);await next(page);assert.equal(await counter(page),'02 / 05');assert.equal(await page.locator('.rr-opening,.rpt-overlay').count(),0);await page.locator('[data-jr=shelf]').click();await page.waitForFunction(()=>!document.querySelector('.rr-room'));await openShared(page);await page.locator('[data-wxf-open]').click();assert.equal(await page.locator('.wxf-pager output').textContent(),'01 / 05');await sharedNext(page);assert.equal(await page.locator('.wxf-pager output').textContent(),'02 / 05');assert.equal(await page.evaluate(()=>__readingAnimations.length),0);await shot(page,'reduced-motion-reading');
  },{reducedMotion:'reduce'});
 }finally{
  await browser.close();server.close();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({assets,results,measurements,pageErrors,bridge:'Synthetic Android profile and legacy-import bridge; real browser DOM, canvases, media playback, local storage, guards and page animations.'},null,2));
 }
 if(results.some(result=>!result.pass)||pageErrors.length)process.exitCode=1;
}
main().catch(error=>{console.error(error);process.exitCode=1;server.close()});
