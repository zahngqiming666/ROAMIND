/* Browser integration checks for the shipped Android WebView bundle.
   Viewport resizing approximates keyboard layout; media permission/recording
   callbacks are synthetic. Native device permission dialogs remain a device QA. */
const {chromium}=require(process.env.ROAMIND_QA_PLAYWRIGHT||'playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const assets=path.resolve(process.env.ROAMIND_QA_ASSETS||path.join(__dirname,'../work/qa/assets'));
const out=path.resolve(process.env.ROAMIND_READING_UI_QA_OUT||path.join(__dirname,'../work/qa/reading-ui'));
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.woff2':'font/woff2','.ttf':'font/ttf','.json':'application/json','.mp4':'video/mp4','.wav':'audio/wav'};
const results=[],pageErrors=[],measurements=[];
const server=http.createServer((req,res)=>{try{const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname),base=pathname.startsWith('/journal/')?assets:path.join(assets,'client'),file=path.resolve(base,'.'+(pathname==='/'?'/index.html':pathname));if(!file.startsWith(base+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return}res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(fs.readFileSync(file))}catch{res.writeHead(500).end()}});

function bridge(){
 window.__ready=false;window.__played=[];const play=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){__played.push(this);return play.call(this)};
 window.AndroidClient={profile:()=>JSON.stringify({base:'',demo:true,demoSigned:true,signed:false,name:'阅读测试',fixed:false}),ready(){window.__ready=true},reloadProfile(){},readerSpread(){},stopAdvice(){},request(id,action,args){
  const data=JSON.parse(args),done=value=>window.roamindResult(id,true,value);
  if(action==='legacy'){setTimeout(()=>done({books:[],moments:[]}),0);return}
  if(action==='device-model'&&data[0]==='settings'){setTimeout(()=>done({provider:'deepseek',model:'deepseek-flash',has_key:true,memory_consent:false}),0);return}
  setTimeout(()=>window.roamindResult(id,false,'本测试不调用原生功能：'+action),0);
 }};
}
const ready=page=>page.waitForFunction(()=>__ready&&RoamindAccount.authenticated&&!document.documentElement.hasAttribute('data-roamind-boot'));
const counter=page=>page.locator('.rr-pagekeys output').textContent();
const painted=page=>page.waitForFunction(()=>document.querySelector('.rr-page canvas')?.dataset.ready==='true'&&!document.documentElement.dataset.rrTravel&&!document.querySelector('.rr-opening,.rpt-overlay'));
async function menuVisible(page){if(await page.locator('.rr-room').getAttribute('data-zen')==='true')await page.locator('[data-rr-zen-exit]').click();}
async function openBook(page,id='dianxi'){await page.locator('#ltTabs :is([data-view=books],[data-rm-scope=book])').click();await page.locator('.jr-volume[data-jr-open-book="'+id+'"]').click();await painted(page);}
async function blank(page){const r=await page.locator('.rr-room').boundingBox();await page.mouse.click(r.x+2,r.y+120);await page.waitForTimeout(250);}
async function step(page,n=1){await menuVisible(page);const before=await counter(page);await page.locator('[data-rr-step="'+n+'"]').click();await page.waitForFunction(old=>document.querySelector('.rr-pagekeys output').textContent!==old,before);await painted(page);}
async function jump(page,index){await menuVisible(page);await page.locator('.rr-reading-modes [data-rr-directory]').click();await page.locator('[data-rr-jump="'+index+'"]').click();await painted(page);}
async function main(){
 fs.mkdirSync(out,{recursive:true});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({executablePath:process.env.ROAMIND_QA_BROWSER,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 async function run(name,fn,options={}){
  if(process.env.ROAMIND_READING_UI_QA_ONLY&&!name.includes(process.env.ROAMIND_READING_UI_QA_ONLY))return;
  const context=await browser.newContext({viewport:{width:360,height:780},deviceScaleFactor:1,hasTouch:true,timezoneId:'Asia/Shanghai',...options});await context.addInitScript(bridge);const page=await context.newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>pageErrors.push({name,message:e.message}));
  try{await page.goto('http://127.0.0.1:'+server.address().port);await ready(page);await fn(page);results.push({name,pass:true});console.log('PASS '+name)}catch(error){results.push({name,pass:false,error:error.stack});console.log('FAIL '+name+': '+error.message);await page.screenshot({path:path.join(out,name+'-FAILED.png')}).catch(()=>{})}finally{await context.close()}
 }
 try{
  await run('bundled-eight-page-books-and-preserved-user-edits',async page=>{
   const books=await page.evaluate(()=>JourneyBooks.list().map(b=>({id:b.id,title:b.title,pages:b.pages.length,layouts:[...new Set(b.pages.map(p=>p.layout))],audio:b.pages.filter(p=>XYBook.leafAudio(p)).length,video:b.pages.filter(p=>['live','video'].includes(p.sourceMoment?.type)).length,source:b.pages.every(p=>p.sampleSource&&p.sourceMoment&&XYBook.leafCredit(p))})));
   assert.equal(books.length,3);for(const b of books){assert.equal(b.pages,8);assert.ok(b.layouts.length>=6);assert.ok(b.audio>=1&&b.video>=1);assert.equal(b.source,true)}
   measurements.push({books});
   await page.evaluate(async()=>{const wall=document.createElement('div');wall.id='qaSamples';wall.style.cssText='position:relative;z-index:9999;display:grid;grid-template-columns:repeat(3,240px);gap:12px;background:#d9d1be;padding:20px;width:776px';document.body.append(wall);for(let i=0;i<8;i++)for(const b of JourneyBooks.list()){const item=document.createElement('div'),label=document.createElement('p'),canvas=document.createElement('canvas');label.textContent=b.title+' · '+(i+1)+' · '+b.pages[i].layout;label.style.cssText='color:#20362c;font:12px sans-serif;margin:0 0 6px';canvas.style.cssText='width:240px;height:300px';item.append(label,canvas);wall.append(item);await XYBook.drawLeaf(canvas,b,b.pages[i],i,480)}window.__sampleHashes=[...wall.querySelectorAll('canvas')].map(c=>c.toDataURL());});
   assert.equal(await page.evaluate(()=>new Set(__sampleHashes).size),24);await page.locator('#qaSamples').screenshot({path:path.join(out,'sample-books-contact-sheet.png')});await page.evaluate(()=>document.querySelector('#qaSamples').remove());
   const saved=await page.evaluate(()=>{const b=structuredClone(JourneyBooks.get('dianxi'));b.title='我改过的书';b.pages=b.pages.slice(0,2);b.pages[0].text='这段个人文字必须保留';localStorage.setItem('roamind.journal-studio.v1.dianxi',JSON.stringify(b));localStorage.setItem('roamind.journal-studio.v1.deleted',JSON.stringify(['snow']));return b});
   await page.reload();await ready(page);assert.deepEqual(await page.evaluate(()=>JourneyBooks.get('dianxi')),saved);assert.equal(await page.evaluate(()=>JourneyBooks.get('snow')),null);
  });
  await run('reader-blank-menu-cover-and-lights',async page=>{
   await openBook(page);assert.equal(await counter(page),'01 / 08');assert.equal(await page.locator('.rr-room').getAttribute('data-zen'),'true');
   await blank(page);assert.equal(await page.locator('.rr-room').getAttribute('data-zen'),'false');await page.locator('[data-rr-menu]').click();assert.equal(await page.locator('.rr-menu [data-jr="delete-book"]').isVisible(),false);
   await page.locator('.rr-menu-manage summary').click();assert.equal(await page.locator('.rr-menu [data-jr="delete-book"]').isVisible(),true);await page.locator('.rr-menu-manage summary').click();await page.locator('[data-rr-lights]').click();assert.equal(await page.locator('.rr-room').getAttribute('data-lights-off'),'true');assert.equal(await page.locator('.rr-room').getAttribute('data-zen'),'true');
   await blank(page);await step(page,-1);assert.match(await counter(page),/^封面/);assert.equal(await page.locator('[data-rr-step="-1"]').getAttribute('aria-disabled'),'true');await page.screenshot({path:path.join(out,'reader-cover-menu.png')});
   await step(page,1);assert.equal(await counter(page),'01 / 08');await step(page,1);assert.equal(await counter(page),'02 / 08');
   await page.locator('[data-rr-menu]').click();await page.locator('.rr-menu button[data-rr-cover]').click();await painted(page);assert.match(await counter(page),/^封面/);
   const r=await page.locator('.rr-page').boundingBox();await page.mouse.move(r.x+r.width*.85,r.y+r.height*.5);await page.mouse.down();await page.mouse.move(r.x+r.width*.15,r.y+r.height*.5,{steps:8});await page.mouse.up();await painted(page);assert.equal(await counter(page),'01 / 08');
   await page.waitForTimeout(550);assert.equal(await page.locator('.rr-room').evaluate(e=>Math.round(e.getBoundingClientRect().left)),0);await blank(page);assert.equal(await page.locator('.rr-room').getAttribute('data-zen'),'true');await page.screenshot({path:path.join(out,'reader-lights-off.png')});
  });
  await run('page-inline-audio-does-not-toggle-or-turn',async page=>{
   await openBook(page);await jump(page,2);const before=await counter(page),zen=await page.locator('.rr-room').getAttribute('data-zen');
   for(const width of [360,320]){await page.setViewportSize({width,height:780});await painted(page);const dims=await page.evaluate(()=>{const box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height}};return {page:box(document.querySelector('.rr-page')),player:box(document.querySelector('.rr-page .rec-device')),button:box(document.querySelector('.rr-page .rec-play')),bank:document.querySelector('.rr-audio-bank').textContent,overflow:document.documentElement.scrollWidth-innerWidth}});measurements.push({width,audio:dims});assert.ok(dims.player.y>=dims.page.y&&dims.player.bottom<=dims.page.bottom);assert.ok(dims.player.height<=62);assert.ok(dims.button.width>=44&&dims.button.height>=44);assert.equal(dims.bank,'');assert.ok(dims.overflow<=1);await page.screenshot({path:path.join(out,'reader-inline-audio-'+width+'.png')})}
   await page.locator('.rr-page [data-recorder-play]').click();await page.waitForFunction(()=>__played.some(a=>!a.paused));assert.equal(await counter(page),before);assert.equal(await page.locator('.rr-room').getAttribute('data-zen'),zen);
   await page.locator('.rr-page [data-rec-seek]').focus();await page.keyboard.press('ArrowRight');assert.equal(await counter(page),before);await step(page);assert.ok(await page.evaluate(()=>__played.every(a=>a.paused)));
   await jump(page,2);await page.setViewportSize({width:780,height:360});await page.locator('[data-rr-spread-shortcut]').click();await painted(page);assert.equal(await page.locator('.rr-room').getAttribute('data-mode'),'spread');const overflow=await page.locator('.rec-device').evaluate(e=>e.scrollWidth-e.clientWidth);assert.ok(overflow<=1);
   const layout=await page.evaluate(()=>{const box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height}};return {pages:box(document.querySelector('.rr-pages')),controls:[...document.querySelectorAll('.rr-head,.rr-reading-modes,.rr-foot')].map(box),overflow:document.documentElement.scrollWidth-innerWidth}});measurements.push({landscapeSpread:layout});
   for(const control of layout.controls){assert.ok(control.right<=layout.pages.x+1||control.x>=layout.pages.right-1,'landscape reading controls must stay beside the pages');assert.ok(control.y>=-1&&control.bottom<=361,'landscape controls must stay in the viewport')}
   assert.ok(layout.overflow<=1);await page.screenshot({path:path.join(out,'reader-audio-spread.png')});
  });
  await run('fixed-carousel-autoplay-and-touch-pause',async page=>{
   const reel=page.locator('.cine-reel');await reel.waitFor();await reel.scrollIntoViewIfNeeded();const before=await reel.locator('output').textContent();
   const sizes=await reel.locator('.cine-card').evaluateAll(cards=>cards.map(c=>{const p=c.querySelector('.cine-projection'),im=c.querySelector('img'),rect=c.getBoundingClientRect();return {height:rect.height,projection:p.getBoundingClientRect().height,width:p.getBoundingClientRect().width,fit:getComputedStyle(im).objectFit}}));assert.ok(Math.max(...sizes.map(s=>s.height))-Math.min(...sizes.map(s=>s.height))<1);assert.ok(sizes.every(s=>s.fit==='cover'&&Math.abs(s.width/s.projection-4/3)<.01));
   await page.waitForFunction(text=>document.querySelector('.cine-reel output').textContent!==text,before,{timeout:7500});await reel.locator('[data-cine-step="1"]').click();await page.waitForTimeout(600);assert.equal(await reel.getAttribute('data-autoplay'),'false');const paused=await reel.locator('output').textContent();await page.waitForTimeout(5200);assert.equal(await reel.locator('output').textContent(),paused);
   await reel.locator('[data-cine-auto]').click();await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'))});await page.waitForTimeout(5200);assert.equal(await reel.locator('output').textContent(),paused);await page.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))});
   const plus=await page.locator('#liteAdd').boundingBox(),tray=await page.locator('#liteDock .lt-tray').boundingBox();assert.ok(plus.width<=56&&Math.abs(plus.height-tray.height)<=3);await page.screenshot({path:path.join(out,'fixed-carousel-and-balanced-dock.png')});
  });
  await run('reduced-motion-carousel-is-opt-in',async page=>{const reel=page.locator('.cine-reel');await reel.waitFor();assert.equal(await reel.getAttribute('data-autoplay'),'false');await openBook(page);await step(page,-1);assert.match(await counter(page),/^封面/);await step(page,1);assert.equal(await counter(page),'01 / 08');assert.equal(await page.locator('.rpt-overlay').count(),0)},{reducedMotion:'reduce'});
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({assets,results,measurements,pageErrors,notes:'Synthetic Android bridge and visibility event; actual DOM, canvas rendering, media playback, storage and pointer events.'},null,2));}
 if(results.some(r=>!r.pass)||pageErrors.length)process.exitCode=1;
 console.log(JSON.stringify({passed:results.filter(r=>r.pass).length,total:results.length,pageErrors}));
}
main().catch(error=>{console.error(error);process.exitCode=1;server.close()});
