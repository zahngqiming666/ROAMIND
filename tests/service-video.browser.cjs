/* Real shared pages and local video files. The Android account bridge is synthetic. */
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require(process.env.ROAMIND_QA_PLAYWRIGHT||process.env.ROAMIND_PLAYWRIGHT||'playwright');
const assets=path.resolve(process.env.ROAMIND_QA_ASSETS||'android/app/build/generated/roamindCommonArtwork');
const out=path.resolve(process.env.ROAMIND_QA_OUT||'work/qa-service-video');fs.mkdirSync(out,{recursive:true});
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.ttf':'font/ttf','.mp4':'video/mp4','.wav':'audio/wav'};
const server=http.createServer((req,res)=>{try{
 const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname),base=name.startsWith('/journal/')?assets:path.join(assets,'client'),file=path.resolve(base,'.'+(name==='/'?'/index.html':name));
 if(!file.startsWith(base+path.sep))throw Error('path');const data=fs.readFileSync(file);
 res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);
}catch{res.writeHead(404);res.end()}});
function bridge(){
 window.__ready=false;window.__mediaPlays=[];
 const play=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){window.__mediaPlays.push(this);return play.call(this)};
 window.AndroidClient={profile:()=>JSON.stringify({base:'',demo:true,demoSigned:true,signed:false,name:'影像交互验证',fixed:false}),ready(){window.__ready=true},reloadProfile(){},stopAdvice(){},request(id,action,args){
  const done=value=>setTimeout(()=>window.roamindResult(id,true,value),0),a=JSON.parse(args);
  if(action==='legacy')return done({books:[],moments:[]});
  if(action==='device-model'&&a[0]==='settings')return done({has_key:false,memory_consent:false});
  setTimeout(()=>window.roamindResult(id,false,'本测试未调用 '+action),0);
 }};
}
let browser;const results=[],measurements=[],pageErrors=[];
const settle=page=>page.evaluate(async()=>{await document.fonts.ready;await Promise.allSettled(document.getAnimations().filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished))});
async function shot(page,name){await settle(page);await page.screenshot({path:path.join(out,name+'.png')})}
async function openService(page,id='shaxi-film'){await page.locator('[data-area=service]').click();await page.evaluate(id=>CommerceService.openItem(id),id);await page.locator('[data-svc-player]').waitFor();await settle(page)}
async function close(page){await page.locator('#ltClose').click();await page.waitForFunction(()=>!document.querySelector('#ltDialog').open)}
async function centered(cue,frameSelector,label){
 const box=await cue.evaluate((el,frameSelector)=>{const r=e=>{const b=e.getBoundingClientRect();return {x:b.x,y:b.y,width:b.width,height:b.height,right:b.right,bottom:b.bottom,cx:b.x+b.width/2,cy:b.y+b.height/2}},frame=el.closest(frameSelector),hit=document.elementFromPoint(r(el).cx,r(el).cy);return {cue:r(el),frame:r(frame),hitWithinFrame:frame.contains(hit),viewportWidth:innerWidth,scrollWidth:document.documentElement.scrollWidth}},frameSelector);
 assert.ok(Math.abs(box.cue.cx-box.frame.cx)<1&&Math.abs(box.cue.cy-box.frame.cy)<1,label+' must be centered on its media frame');
 assert.ok(box.cue.x>=box.frame.x-1&&box.cue.right<=box.frame.right+1&&box.cue.y>=box.frame.y-1&&box.cue.bottom<=box.frame.bottom+1,label+' must stay inside its media frame');
 assert.ok(box.hitWithinFrame,label+' center must be actionable inside the same media frame');assert.ok(box.scrollWidth<=box.viewportWidth+1);
 measurements.push({label,...box});return box;
}
async function playing(page){await page.waitForFunction(()=>{const v=document.querySelector('[data-svc-player]');return v&&!v.paused&&v.readyState>=2&&!document.querySelector('[data-svc-play]').matches(':not([hidden])')})}
async function openBook(page){await page.locator('#ltTabs :is([data-view=books],[data-rm-scope=book])').click();await page.locator('[data-jr-open-book=dianxi]').click();await page.locator('.rr-room').waitFor();await page.waitForFunction(()=>document.querySelector('.rr-page canvas')?.dataset.ready==='true'&&!document.documentElement.dataset.rrTravel&&!document.querySelector('.rr-opening'))}
async function run(name,fn,options={}){
 const context=await browser.newContext({viewport:{width:360,height:780},locale:'zh-CN',...options});await context.addInitScript(bridge);const page=await context.newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>pageErrors.push({name,message:e.message}));
 try{await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.__ready&&RoamindAccount.authenticated);await fn(page);results.push({name,pass:true});console.log('PASS '+name)}
 catch(error){results.push({name,pass:false,error:error.stack});console.log('FAIL '+name+': '+error.message);await page.screenshot({path:path.join(out,name+'-FAILED.png')}).catch(()=>{})}
 finally{await context.close()}
}
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));browser=await chromium.launch({executablePath:process.env.ROAMIND_QA_BROWSER,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  for(const width of [320,360,390])await run('service-video-centered-before-play-'+width,async page=>{
   await openService(page);const box=await centered(page.locator('[data-svc-play]'),'.svc-media','service-'+width);assert.ok(box.cue.width>=44&&box.cue.height>=44);
   assert.equal(await page.evaluate(()=>window.__mediaPlays.length),0);assert.equal(await page.locator('[data-svc-player]').evaluate(v=>v.controls),false);
   assert.match(await page.locator('figure[data-svc-media=video] figcaption').innerText(),/动态分镜样片/);await shot(page,'service-initial-'+width);
  },{viewport:{width,height:width===320?568:780}});
  await run('service-video-real-play-pause-end-slide-and-close',async page=>{
   await openService(page);const height=await page.locator('.svc-media').first().evaluate(e=>e.getBoundingClientRect().height);await page.locator('[data-svc-play]').click();await playing(page);
   assert.equal(await page.locator('[data-svc-player]').evaluate(v=>v.controls),true);assert.ok(Math.abs(await page.locator('.svc-media').first().evaluate(e=>e.getBoundingClientRect().height)-height)<1);await shot(page,'service-playing');
   await page.locator('[data-svc-player]').evaluate(v=>v.pause());await page.locator('[data-svc-play]').waitFor();await centered(page.locator('[data-svc-play]'),'.svc-media','service-paused');await page.locator('[data-svc-play]').click();await playing(page);
   await page.locator('[data-svc-player]').evaluate(v=>v.currentTime=Math.max(0,v.duration-.05));await page.waitForFunction(()=>document.querySelector('[data-svc-player]').ended);await page.locator('[data-svc-play]').waitFor();await page.locator('[data-svc-play]').click();await playing(page);
   await page.locator('[data-svc-frame="1"]').click();await page.waitForFunction(()=>document.querySelector('[data-svc-frame="1"]').getAttribute('aria-pressed')==='true'&&document.querySelector('[data-svc-player]').paused);assert.equal(await page.locator('[data-svc-player]').evaluate(v=>v.controls),false);
   await page.locator('[data-svc-frame="0"]').click();await page.waitForFunction(()=>document.querySelector('[data-svc-frame="0"]').getAttribute('aria-pressed')==='true');await page.locator('[data-svc-play]').click();await playing(page);
   const video=await page.locator('[data-svc-player]').elementHandle();await close(page);assert.equal(await video.evaluate(v=>v.paused&&!v.isConnected),true);await video.dispose();
  });
  await run('expanded-gallery-playback-failure-retry-and-return',async page=>{
   await openService(page,'shaxi-photo');await page.locator('[data-svc-expand="0"]').click();await page.locator('.svc-gallery.is-expanded').waitFor();await page.locator('[data-svc-frame="1"]').click();await page.waitForFunction(()=>document.querySelector('[data-svc-frame="1"]').getAttribute('aria-pressed')==='true');
   await centered(page.locator('[data-svc-play]'),'.svc-media','expanded-service');const original=await page.locator('[data-svc-player]').evaluate(v=>v.src);await page.locator('[data-svc-player]').evaluate(v=>v.src='/expected-missing-video.mp4');await page.locator('[data-svc-play]').click();await page.waitForFunction(()=>document.querySelector('[data-svc-player]').error&&!document.querySelector('[data-svc-play]').disabled);await page.locator('[data-svc-play]').waitFor();assert.match(await page.locator('#ltToast').textContent(),/暂时无法播放/);
   await page.locator('[data-svc-player]').evaluate((v,src)=>{v.src=src;v.load()},original);await page.locator('[data-svc-play]').click();await playing(page);await shot(page,'expanded-service-playing');
   await page.locator('#sheetBack').click();await page.locator('.svc-dossier').waitFor();await page.waitForFunction(()=>document.querySelector('[data-svc-frame="1"]').getAttribute('aria-pressed')==='true');assert.equal(await page.locator('[data-svc-player]').evaluate(v=>v.paused),true);await centered(page.locator('[data-svc-play]'),'.svc-media','returned-service');
  });
  await run('closing-pending-video-cannot-start-late-audio',async page=>{
   let held;await page.route('**/*.mp4',route=>{held=route});await openService(page);await page.locator('[data-svc-play]').click();await page.waitForFunction(()=>document.querySelector('[data-svc-play]')?.getAttribute('aria-busy')==='true');
   const video=await page.locator('[data-svc-player]').elementHandle();await close(page);assert.equal(await video.evaluate(v=>v.paused&&!v.isConnected),true);
   if(held){const file=path.join(assets,'client',new URL(held.request().url()).pathname);await held.fulfill({path:file,contentType:'video/mp4'}).catch(()=>{})}
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));assert.equal(await video.evaluate(v=>v.paused&&!v.controls),true);await video.dispose();
  });
  await run('memory-and-book-video-cues-follow-the-media-frame',async page=>{
   await page.evaluate(()=>switchTo('memory','latest','all'));const memory=page.locator('.cine-run:visible').first();await memory.scrollIntoViewIfNeeded();await centered(memory,'.cine-projection,.rm-filmface','memory-film');
   await openBook(page);const local=page.locator('.rr-page [data-jr-play=video] .jr-film-badge');await local.waitFor();await local.scrollIntoViewIfNeeded();await centered(local,'.jr-motion-keys','local-book-video');await shot(page,'local-book-video');
   await page.locator('.rr-page [data-jr-play=video]').click();await page.waitForFunction(()=>document.querySelector('.rr-page .jr-motion')?.dataset.state==='playing');await page.locator('[data-rr-step="1"]').click();await page.waitForFunction(()=>!document.querySelector('.rr-turn'));assert.ok(await page.evaluate(()=>__mediaPlays.every(v=>v.paused)));
  });
  await run('shared-book-video-cue-is-centered-with-page-turn-cleanup',async page=>{
   await openBook(page);await page.locator('[data-rr-menu]').click();await page.locator('[data-client-edition]').click();await page.locator('#wxfReader').waitFor();await page.locator('[data-wxf-open]').click();await page.waitForFunction(()=>document.querySelector('.wxf-pager output')?.textContent.startsWith('01 / ')&&!document.querySelector('.wxf-unfold'));
   const button=page.locator('.wxf-slide[data-wxf-index="1"] [data-wxf-play=video]');await centered(button.locator('span'),'[data-wxf-play=video]','shared-book-video');await shot(page,'shared-book-video');
   await button.click();await page.waitForFunction(()=>document.querySelector('.wxf-slide[data-wxf-index="1"] [data-wxf-play=video]')?.classList.contains('is-playing'));await page.locator('[data-wxf-next]').click();await page.waitForFunction(()=>document.querySelector('.wxf-pager output')?.textContent.startsWith('02 / '));assert.ok(await page.evaluate(()=>__mediaPlays.every(v=>v.paused)));
  });
 }finally{await browser.close();server.close();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({assets,scope:'Actual staged shared pages and real local video playback in Chromium; synthetic Android identity, no Android device runtime claimed.',results,measurements,pageErrors},null,2)+'\n')}
 if(results.some(r=>!r.pass)||pageErrors.length)process.exitCode=1;
})().catch(async error=>{console.error(error);await browser?.close();server.close();process.exitCode=1});
