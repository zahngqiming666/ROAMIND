/* Staged App + its exact exported HTML; fixtures remain local to the browser. */
const {chromium}=require(process.env.ROAMIND_QA_PLAYWRIGHT||'playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const assets=path.resolve(process.env.ROAMIND_QA_ASSETS||'work/qa/assets'),out=path.resolve(process.env.ROAMIND_QA_OUT||'work/qa/postcards');
const results=[],pageErrors=[],mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.ttf':'font/ttf','.woff2':'font/woff2','.wav':'audio/wav','.m4a':'audio/mp4','.mp4':'video/mp4'};
const server=http.createServer((req,res)=>{try{const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname),base=name.startsWith('/journal/')?assets:path.join(assets,'client'),file=path.resolve(base,'.'+(name==='/'?'/index.html':name));if(!file.startsWith(base+path.sep)||!fs.existsSync(file))throw Error('missing');res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});res.end(fs.readFileSync(file));}catch{res.writeHead(404).end();}});
function bridge(){
 window.__ready=false;window.AndroidClient={profile:()=>JSON.stringify({base:'https://fixture.invalid',demo:true,demoSigned:false,signed:true,name:'Postcard fixture',fixed:false}),ready(){window.__ready=true},reloadProfile(){},request(id,action,json){const done=value=>setTimeout(()=>window.roamindResult(id,true,value),0);if(action==='legacy')return done({books:[],moments:[]});if(action==='device-model')return done({has_key:false,memory_consent:false});return done({items:[]})}};
}
function bounds(){
 const stage=document.querySelector('.hv-stage')||document.querySelector('#stage'),card=stage.querySelector('.hv-card,.card'),vp=stage.querySelector('.postcard-viewport'),r=card.getBoundingClientRect(),v=vp.getBoundingClientRect();
 const faces=[...card.querySelectorAll('.hv-face,.face')].map(f=>({name:f.className,w:f.clientWidth,sw:f.scrollWidth,h:f.clientHeight,sh:f.scrollHeight,overflow:getComputedStyle(f).overflow}));
 return {width:r.width,height:r.height,fit:r.left>=v.left-1&&r.right<=v.right+1&&r.top>=v.top-1&&r.bottom<=v.bottom+1,faces,media:[...card.querySelectorAll('.hv-media>img,.hv-media>video,.media-wrap>img,.media-wrap>video')].map(m=>getComputedStyle(m).objectFit),viewport:[innerWidth,innerHeight],docOverflow:document.documentElement.scrollWidth>innerWidth};
}
(async()=>{
 fs.mkdirSync(out,{recursive:true});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({executablePath:process.env.ROAMIND_QA_BROWSER,headless:true});
 const context=await browser.newContext({viewport:{width:360,height:780},reducedMotion:'reduce'});await context.addInitScript(bridge);const page=await context.newPage();page.setDefaultTimeout(10000);page.on('pageerror',e=>pageErrors.push(e.message));
 const check=async(name,fn)=>{try{await fn();results.push({name,pass:true});console.log('PASS '+name)}catch(error){results.push({name,pass:false,error:error.stack});console.log('FAIL '+name+' '+error.message);await page.screenshot({path:path.join(out,name+'-failed.png')}).catch(()=>{})}};
 try{
  await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>__ready&&window.RoamindVault&&store.moments.length);
  await check('ten-layouts-two-orientations-and-persistence',async()=>{
   await page.evaluate(()=>{const m=store.moments.find(m=>m.type==='photo');window.__moment=m;RoamindVault.openForMoment(m)});await page.locator('[data-hv-front-media] img').waitFor();
   const buttons=page.locator('[data-hv-layout]');assert.equal(await buttons.count(),10);
   const layouts=await buttons.evaluateAll(rows=>rows.map(b=>b.dataset.hvLayout));
   const metrics=[];
   for(const orientation of ['portrait','landscape']){
    await page.locator('[data-hv-orient='+orientation+']').click();
    for(const layout of layouts){await page.locator('[data-hv-layout='+layout+']').click();await page.locator('[data-hv-drawer-toggle]').click();await page.waitForTimeout(40);const b=await page.evaluate(bounds);metrics.push({orientation,layout,...b});assert.ok(b.fit&&!b.docOverflow,JSON.stringify(b));assert.ok(b.faces.every(f=>f.sh<=f.h+1&&f.sw<=f.w+1),layout+' overflowing face '+JSON.stringify(b.faces));assert.ok(b.media.every(v=>v==='cover'));await page.locator('[data-hv-drawer-toggle]').click()}
   }
   await page.locator('[data-hv-layout=arch]').click();await page.locator('[data-hv-stock=pearl]').click();await page.locator('[data-hv-save]').click();
   assert.equal(await page.evaluate(()=>RoamindVault.list().find(c=>c.momentId===__moment.id&&!c.demo).layout),'arch');
   assert.equal(await page.evaluate(()=>RoamindVault.list().find(c=>c.momentId===__moment.id&&!c.demo).stock),'pearl');
   await page.locator('.hv-studio-scroll').evaluate(el=>el.scrollTop=0);await page.screenshot({path:path.join(out,'moment-layouts-360.png')});await page.locator('[data-hv-drawer-toggle]').click();await page.locator('[data-hv-flip]').click();await page.screenshot({path:path.join(out,'postcard-back-immersive.png')});
   await page.locator('[data-hv-full]').click();assert.equal(await page.locator('[data-hv-complete]').evaluate(d=>d.open),true);
   fs.writeFileSync(path.join(out,'layout-bounds.json'),JSON.stringify(metrics,null,2));
   await page.reload();await page.waitForFunction(()=>__ready);await page.evaluate(()=>{const card=RoamindVault.list().find(c=>c.layout==='arch'&&!c.demo);RoamindVault.openStudio(card,{existing:true})});assert.equal(await page.locator('[data-hv-layout=arch]').getAttribute('aria-pressed'),'true');
  });
  await check('small-landscape-and-reduced-motion',async()=>{
   await page.setViewportSize({width:780,height:360});await page.locator('[data-hv-drawer-toggle]').click();await page.waitForTimeout(60);const b=await page.evaluate(bounds);assert.ok(b.fit&&!b.docOverflow,JSON.stringify(b));assert.equal(await page.locator('.postcard-float').evaluate(el=>getComputedStyle(el).animationName),'none');await page.screenshot({path:path.join(out,'floating-landscape-780.png')});
   await page.locator('[data-hv-drawer-toggle]').click();await page.setViewportSize({width:320,height:640});await page.waitForTimeout(60);assert.equal((await page.evaluate(bounds)).docOverflow,false);await page.screenshot({path:path.join(out,'studio-320.png')});
  });
  await check('journal-page-keeps-layout-and-removes-binding',async()=>{
   await page.setViewportSize({width:360,height:780});
   const proof=await page.evaluate(async()=>{const b=JourneyBooks.list().find(b=>b.pages?.length),p=b.pages[0],original=structuredClone(p),left=document.createElement('canvas'),right=document.createElement('canvas');await XYBook.drawLeaf(left,b,structuredClone(p),0,384);await XYBook.drawLeaf(right,b,{...structuredClone(p),postcard:true},0,384);const a=left.getContext('2d').getImageData(0,0,384,480).data,z=right.getContext('2d').getImageData(0,0,384,480).data;let edgeDiff=0,interiorDiff=0;for(let y=0;y<480;y++)for(let x=0;x<384;x++)for(let c=0;c<3;c++){const i=(y*384+x)*4+c;if(a[i]!==z[i]){if(x<22)edgeDiff++;else interiorDiff++}}window.__book=b;RoamindVault.openForBookPage(b,0);return {unchanged:JSON.stringify(p)===JSON.stringify(original),edgeDiff,interiorDiff}});
   assert.ok(proof.unchanged&&proof.edgeDiff>0,'binding removed without changing source: '+JSON.stringify(proof));assert.equal(proof.interiorDiff,0,'interior composition stays identical');
   await page.locator('[data-hv-front-media] img').waitFor();assert.equal(await page.locator('[data-hv-layout]').count(),0);assert.equal(await page.locator('[data-hv-orient]').count(),0);assert.equal(await page.locator('[data-hv-stage]').getAttribute('data-layout'),'page');await page.locator('[data-hv-drawer-toggle]').click();const mediaButton=page.locator('[data-hv-media-ctl=page-video]');if(await mediaButton.count()){assert.equal(await mediaButton.evaluate(button=>{const b=button.getBoundingClientRect(),m=button.closest('.hv-media').getBoundingClientRect();return b.top>=m.top&&b.bottom<=m.bottom&&b.left>=m.left&&b.right<=m.right}),true,'the page video control stays inside the visible image');}await page.screenshot({path:path.join(out,'journal-page-postcard.png')});
   fs.writeFileSync(path.join(out,'binding-proof.json'),JSON.stringify(proof,null,2));
  });
  await check('visible-recording-control-and-exact-offline-export',async()=>{
   await page.evaluate(()=>{const m=store.moments.find(m=>m.type==='audio');window.__audioMoment={...m,id:'qa-audio-postcard',title:'风经过的时候',body:('完整寄语：保留所有文字与现场录音。\n').repeat(30)};store.moments.unshift(__audioMoment);RoamindVault.openForMoment(__audioMoment)});
   const play=page.locator('[data-hv-front-media] [data-hv-media-ctl=audio]');await play.waitFor();await play.click();await page.waitForFunction(()=>document.querySelector('[data-hv-back-media] audio')?.currentTime>0);await play.click();
   await page.locator('[data-hv-layout=headline]').click();await page.locator('[data-hv-stock=pearl]').click();await page.locator('[data-hv-orient=portrait]').click();
   await page.evaluate(()=>{RoamindShare.exportFiles=async files=>{window.__export=await files[0].blob.text()}});await page.locator('[data-hv-html]').click();await page.waitForFunction(()=>window.__export);const html=await page.evaluate(()=>__export);assert.match(html,/data-layout="headline"/);assert.match(html,/data-stock="pearl"/);assert.ok(html.includes('完整寄语：保留所有文字与现场录音。'));assert.doesNotMatch(html,/大屏赏卡|细纹水彩/);
   const target=path.join(out,'recording-postcard.html');fs.writeFileSync(target,html);const offline=await browser.newContext({viewport:{width:360,height:780},reducedMotion:'reduce'});await offline.setOffline(true);const tab=await offline.newPage();tab.on('pageerror',e=>pageErrors.push('offline: '+e.message));await tab.goto(pathToFileURL(target).href);await tab.locator('#hvWaxBtn').click();await tab.waitForFunction(()=>!document.body.classList.contains('is-sealed'));
   await tab.locator('[data-pc-audio]').click();await tab.waitForFunction(()=>document.getElementById('hvAud').currentTime>0);await tab.locator('[data-pc-audio]').click();
   await tab.locator('#immerseBtn').click();assert.ok((await tab.evaluate(bounds)).fit);await tab.locator('#flipBtn').click();await tab.locator('#pcFull').click();assert.equal(await tab.locator('#hvComplete').evaluate(el=>el.open),true);assert.equal((await tab.locator('#hvComplete p').innerText()).split('完整寄语').length,31);
   await tab.setViewportSize({width:780,height:360});await tab.locator('#immerseBtn').click();await tab.waitForTimeout(40);assert.ok((await tab.evaluate(bounds)).fit);await tab.screenshot({path:path.join(out,'offline-floating-landscape.png')});await offline.close();
   const plain=await browser.newContext({viewport:{width:320,height:640},javaScriptEnabled:false});await plain.setOffline(true);const nojs=await plain.newPage();await nojs.goto(pathToFileURL(target).href);assert.ok(await nojs.locator('.back-media audio').isVisible());assert.equal((await nojs.locator('.back-msg').innerText()).split('完整寄语').length,31);await nojs.screenshot({path:path.join(out,'offline-nojs-complete.png'),fullPage:true});await plain.close();
  });
  await check('route-four-character-entry-reopens-saved-card',async()=>{
   await page.setViewportSize({width:360,height:780});await page.evaluate(()=>{closeSheet();switchTo('tour','browse','all');CommerceTours.openItem('lake-story')});const entry=page.locator('[data-ct-current] [data-route-action=promo-card]');await entry.click();await page.locator('[data-hv-save]').click();await page.locator('#sheetBack').click();await entry.waitFor();assert.equal(await entry.locator('span').textContent(),'旅途影笺');assert.equal(await entry.getAttribute('aria-pressed'),'true');await entry.click();assert.equal(await page.locator('[data-hv-save]').textContent(),'保存修改');
  });
 }finally{await context.close();await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({results,pageErrors,scope:'Actual staged App and exact standalone export; local fixture account only, no signing, uploads or external invites.'},null,2));}
 if(results.some(r=>!r.pass)||pageErrors.length)process.exitCode=1;
})().catch(error=>{console.error(error);server.close();process.exitCode=1});
