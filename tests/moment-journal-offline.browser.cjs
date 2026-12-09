/* Real staged WebView UI and self-contained file:// editions; model/native
   transport below is synthetic and never uses a person's account or API key. */
const {chromium}=require(process.env.ROAMIND_QA_PLAYWRIGHT||'playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const root=path.resolve(process.env.ROAMIND_QA_ASSETS||'work/qa/assets','client'),out=path.resolve(process.env.ROAMIND_QA_OUT||'work/qa/moment-journal');
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.ttf':'font/ttf','.woff2':'font/woff2','.mp4':'video/mp4','.wav':'audio/wav'};
const server=http.createServer((req,res)=>{const url=new URL(req.url,'http://localhost'),file=path.resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return}res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res)});
function native(){
 window.__ready=false;window.__modelReply=null;window.__modelPending=null;window.__modelCount=0;
 window.AndroidClient={profile:()=>JSON.stringify({base:'',demo:true,demoSigned:true,signed:false,name:'编排测试',fixed:false}),ready(){window.__ready=true},reloadProfile(){},stopAdvice(){if(window.__modelPending){window.roamindResult(window.__modelPending,false,'已停止');window.__modelPending=null}},request(id,action,json){
  const a=JSON.parse(json),ok=value=>setTimeout(()=>window.roamindResult(id,true,value),0);
  if(action==='device-model'&&a[0]==='journal-layout'){window.__modelCount++;window.__modelPending=id;if(window.__modelReply)ok({text:JSON.stringify(window.__modelReply)});return}
  ok(action==='legacy'?{books:[],moments:[]}:action==='device-model'?{has_key:true,provider:'deepseek',memory_consent:false}:action==='reminder-apps'?[]:true);
 }};
}
function wav(){const n=8000,data=Buffer.alloc(44+n*2);data.write('RIFF');data.writeUInt32LE(data.length-8,4);data.write('WAVEfmt ',8);data.writeUInt32LE(16,16);data.writeUInt16LE(1,20);data.writeUInt16LE(1,22);data.writeUInt32LE(8000,24);data.writeUInt32LE(16000,28);data.writeUInt16LE(2,32);data.writeUInt16LE(16,34);data.write('data',36);data.writeUInt32LE(n*2,40);return 'data:audio/wav;base64,'+data.toString('base64')}
(async()=>{
 fs.mkdirSync(out,{recursive:true});await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,executablePath:process.env.ROAMIND_QA_BROWSER,args:['--no-sandbox','--disable-dev-shm-usage']});
 const report={synthetic_native_transport:true,tests:[],pageErrors:[],readingGeometry:[]},context=await browser.newContext({viewport:{width:390,height:844}});await context.addInitScript(native);const page=await context.newPage();page.setDefaultTimeout(20000);page.on('pageerror',e=>report.pageErrors.push(e.message));
 async function run(name,work){try{await work();report.tests.push({name,pass:true});console.log('PASS '+name)}catch(error){report.tests.push({name,pass:false,error:error.stack});console.error('FAIL '+name+': '+error.message);await page.screenshot({path:path.join(out,name+'-FAILED.png')}).catch(()=>{})}}
 let filename;
 try{
  await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.__ready&&!document.documentElement.hasAttribute('data-roamind-boot'));
  await page.evaluate(audio=>{
   mediaArt['journal-test-audio']=audio;
   const sampleCover=Object.keys(mediaArt).find(k=>k==='demo-erhai-boat')||Object.keys(mediaArt).find(k=>k.startsWith('demo-'));
   const rows=Array.from({length:6},(_,i)=>({id:'journal-qa-'+i,trip:'journal-qa',bookId:'journal-qa',title:'第 '+(i+1)+' 处记忆',body:i===0?'雨后走到湖边，很平静。':('古城街角的旧门和小花。'.repeat(i===2?100:3))+' <img src=x onerror=alert(1)>',place:i<3?'洱海':'大理古城',createdAt:Date.parse('2026-12-09T12:00:00Z'),capturedAt:Date.parse('2026-12-0'+(2+i)+'T08:30:00Z'),timezone:'Asia/Shanghai',visibility:'private',type:i===1?'audio':'photo',cover:sampleCover,...(i===1?{clip:'journal-test-audio'}:{})}));
   store.moments.push(...rows);save();window.__journalSources=rows;
   MomentJournal.open({from:'2026-12-02',to:'2026-12-07'});
  },wav());
  await run('date-selection-real-preview-edit-and-atomic-save',async()=>{
   await page.locator('.mj-compile').waitFor();await page.locator('[data-mj-form] [name=title]').fill('QA · 一路的片刻');await page.locator('[data-mj-form] [name=count]').selectOption('3');await page.locator('[data-mj-form] button[type=submit]').click();
   await page.locator('[data-mj-preview]:not([hidden])').waitFor();assert.equal(await page.locator('[data-mj-leaf]').count(),3);
   assert.equal(await page.locator('[data-mj-leaf]').evaluateAll(list=>list.every(c=>c.width===512&&c.height===640)),true);
   assert.equal(await page.evaluate(()=>window.__modelCount),0);await page.locator('[data-mj-title="0"]').fill('雨后，走到湖边');await page.locator('[data-mj-title="0"]').blur();
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:path.join(out,'compilation-preview-390.png')});
   await page.locator('[data-mj-save]').click();await page.locator('.mj-compile').waitFor({state:'detached'});await page.waitForFunction(()=>JourneyBooks.journals().some(b=>b.title==='QA · 一路的片刻'));
   const result=await page.evaluate(()=>{const b=JourneyBooks.journals().find(b=>b.title==='QA · 一路的片刻');return {id:b.id,count:b.pages.length,title:b.pages[0].title,sources:store.moments.filter(m=>m.id.startsWith('journal-qa-')).length,sourceIds:b.compilation.sourceIds}});
   assert.equal(result.count,3);assert.equal(result.title,'雨后，走到湖边');assert.equal(result.sources,6);assert.equal(result.sourceIds.length,6);
   await page.screenshot({path:path.join(out,'saved-journal-390.png')});
  });
  await run('standalone-embeds-every-page-full-text-and-audio-with-hashed-runtime',async()=>{
   const result=await page.evaluate(async()=>{const b=JourneyBooks.journals().find(b=>b.title==='QA · 一路的片刻');const e=await JourneyShare.edition(b);return {html:await FolioStandalone.html(e),pages:e.pages.length,audio:e.pages.filter(p=>p.audio).length}});
   assert.equal(result.pages,3);assert.ok(result.audio>=1);assert.equal((result.html.match(/class="folio-static-page"/g)||[]).length,3);assert.ok(result.html.includes('古城街角的旧门和小花。'.repeat(100)));assert.ok(result.html.includes('&lt;img src=x onerror=alert(1)&gt;'));
   const runtime=result.html.match(/<script>([\s\S]*?)<\/script>/)[1],hash=crypto.createHash('sha256').update(runtime).digest('base64');assert.ok(result.html.includes("script-src 'sha256-"+hash+"'"));
   filename=path.join(out,'journal-offline-full.html');fs.writeFileSync(filename,result.html);report.offlineBytes=Buffer.byteLength(result.html);
  });
  await run('offline-file-without-javascript-still-shows-all-pages-and-native-audio',async()=>{
   assert.ok(filename);const ctx=await browser.newContext({javaScriptEnabled:false,viewport:{width:320,height:568}}),p=await ctx.newPage();await p.goto('file://'+filename);assert.equal(await p.locator('.folio-static-page').count(),3);assert.ok(await p.locator('audio[controls]').count());await p.locator('.folio-static-page').last().scrollIntoViewIfNeeded();await p.screenshot({path:path.join(out,'offline-no-js-320.png')});assert.equal(await p.locator('#folioOpen').isVisible(),false);await ctx.close();
  });
  await run('offline-book-opens-at-full-page-scale-and-inline-sound-survives-navigation',async()=>{
   assert.ok(filename);const ctx=await browser.newContext({viewport:{width:390,height:844}}),p=await ctx.newPage();p.on('pageerror',e=>report.pageErrors.push('offline: '+e.message));await p.goto('file://'+filename);await p.locator('#folioOpen').click();await p.locator('[data-wxf-open]').click();await p.waitForFunction(()=>Number(document.querySelector('#wxfReader')?.dataset.currentPage)>0);
   await p.waitForTimeout(500);const image=p.locator('.wxf-slide[aria-hidden=false] .wxf-paper');const bounds=await image.boundingBox();assert.ok(bounds.width>=330,'mobile reading should use most of the width');assert.ok(bounds.y>=0&&bounds.y+bounds.height<=844);
   assert.equal(await p.locator('.wxf-leaf .wxf-sound').count(),1);await p.screenshot({path:path.join(out,'offline-immersive-390.png')});
   await p.locator('.wxf-leaf .wxf-sound button').click();await p.waitForFunction(()=>!document.querySelector('.wxf-leaf .wxf-sound audio').paused);await p.locator('.wxf-leaf .wxf-sound button').click();
   await p.mouse.click(15,160);await p.waitForFunction(()=>document.querySelector('#wxfReader').dataset.zen==='false');await p.locator('[data-wxf-prev]').click();await p.waitForFunction(()=>document.querySelector('#wxfReader').dataset.currentPage==='0');assert.equal(await p.locator('.wxf-slide[aria-hidden=false] .is-cover').count(),1);await p.locator('[data-wxf-close]').click();await p.locator('#folioDocument').waitFor({state:'visible'});await ctx.close();
  });
  await run('compiled-audio-page-app-and-offline-fit-at-320-390-and-landscape',async()=>{
   const source=await page.evaluate(()=>{const b=JourneyBooks.journals().find(b=>b.title==='QA · 一路的片刻'),p=b.pages[0];return {id:b.id,title:p.title,audio:!!p.compilationLayout?.audio,geometry:JournalStudio.compilationGeometry(p,true),width:JournalStudio.W,height:JournalStudio.H}});
   assert.equal(source.audio,true,'the same compiled photo/audio page must be checked in both readers');
   const painted=p=>p.waitForFunction(()=>document.querySelector('.rr-page canvas')?.dataset.ready==='true'&&!document.documentElement.dataset.rrTravel&&!document.querySelector('.rr-opening,.rpt-overlay'));
   async function capture(p,surface,viewport){
    const dims=await p.evaluate(({surface,source})=>{
     const box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height}};
     const paper=document.querySelector(surface==='app'?'.rr-page canvas':'.wxf-slide[aria-hidden=false] .wxf-paper'),player=document.querySelector(surface==='app'?'.rr-page .rec-device':'.wxf-slide[aria-hidden=false] .rec-device'),r=box(paper),sx=r.width/source.width,sy=r.height/source.height;
     const scaled=b=>({x:r.x+b.x*sx,y:r.y+b.y*sy,right:r.x+(b.x+b.w)*sx,bottom:r.y+(b.y+b.h)*sy,width:b.w*sx,height:b.h*sy});
     return {paper:r,player:box(player),play:box(player.querySelector('.rec-play')),title:scaled(source.geometry.title),body:scaled(source.geometry.body),reservedAudio:scaled(source.geometry.audio),overflow:document.documentElement.scrollWidth-innerWidth,playerOverflow:player.scrollWidth-player.clientWidth};
    },{surface,source});
    report.readingGeometry.push({surface,viewport,...dims});
    assert.ok(Math.abs(dims.paper.width/dims.paper.height-.8)<.01,surface+' keeps the page aspect ratio');
    assert.ok(dims.paper.y>=-1&&dims.paper.bottom<=viewport.height+1,surface+' keeps the whole paper visible');
    assert.ok(dims.paper.x>=-1&&dims.paper.right<=viewport.width+1,surface+' keeps the paper inside the viewport');
    assert.ok(dims.player.y>=Math.max(dims.title.bottom,dims.body.bottom)+4,surface+' player clears title and body');
    assert.ok(dims.player.y>=dims.reservedAudio.y-1&&dims.player.bottom<=dims.paper.bottom+1,surface+' player stays in its reserved band');
    assert.ok(dims.player.x>=dims.paper.x&&dims.player.right<=dims.paper.right,surface+' player stays inside the paper');
    assert.ok(dims.play.width>=44&&dims.play.height>=44,surface+' play control retains its touch target');
    assert.ok(dims.overflow<=1&&dims.playerOverflow<=1,surface+' has no horizontal overflow');
    await p.screenshot({path:path.join(out,'compiled-'+surface+'-'+viewport.width+'x'+viewport.height+'.png')});
    return dims;
   }
   await page.locator('#ltTabs :is([data-view=books],[data-rm-scope=book])').click();await page.locator('.jr-volume[data-jr-open-book="'+source.id+'"]').click();await painted(page);
   assert.equal(await page.locator('.rr-page canvas').getAttribute('aria-label'),source.title);await page.locator('.rr-page [data-recorder-play]').click();await page.waitForFunction(()=>document.querySelector('.rr-page .rec-device audio')?.paused===false);await page.locator('.rr-page [data-recorder-play]').click();assert.equal(await page.locator('.rr-room').getAttribute('data-zen'),'true');assert.equal(await page.locator('.rr-page').getAttribute('data-rr-page'),'0');
   const offline=await browser.newContext({viewport:{width:390,height:844}}),p=await offline.newPage();p.on('pageerror',e=>report.pageErrors.push('matrix offline: '+e.message));await p.goto('file://'+filename);await p.locator('#folioOpen').click();await p.locator('[data-wxf-open]').click();await p.waitForFunction(()=>document.querySelector('#wxfReader')?.dataset.currentPage==='1');await p.waitForTimeout(500);
   try{
    assert.equal(await p.locator('.wxf-slide[aria-hidden=false] .wxf-paper').getAttribute('alt'),source.title);
    for(const viewport of [{width:320,height:568},{width:390,height:844},{width:780,height:360}]){
     await page.setViewportSize(viewport);await painted(page);await p.setViewportSize(viewport);await p.waitForTimeout(250);
     const app=await capture(page,'app',viewport),html=await capture(p,'offline',viewport);
     assert.ok(Math.abs(app.paper.height-html.paper.height)/Math.max(app.paper.height,html.paper.height)<.15,'app and offline page scale stays comparable');
    }
    await page.locator('[data-rr-zen-exit]').click();await page.locator('[data-rr-step="-1"]').click();await painted(page);assert.equal(await page.locator('.rr-room').getAttribute('data-cover'),'true');await page.locator('[data-rr-step="1"]').click();await painted(page);assert.equal(await page.locator('.rr-room').getAttribute('data-cover'),'false');
    await p.mouse.click(3,120);await p.waitForFunction(()=>document.querySelector('#wxfReader').dataset.zen==='false');await p.locator('[data-wxf-prev]').click();await p.waitForFunction(()=>document.querySelector('#wxfReader').dataset.currentPage==='0');await p.locator('[data-wxf-next]').click();await p.waitForFunction(()=>document.querySelector('#wxfReader').dataset.currentPage==='1');assert.equal(await p.locator('.wxf-slide[aria-hidden=false] .wxf-sound').count(),1);
   }finally{await offline.close();await page.setViewportSize({width:390,height:844});if(await page.locator('.rr-room').count()){if(await page.locator('.rr-room').getAttribute('data-zen')==='true')await page.locator('[data-rr-zen-exit]').click();await page.locator('[data-jr="shelf"]').click();}}
  });
  await run('late-model-result-cannot-save-after-editor-is-closed',async()=>{
   await page.evaluate(()=>MomentJournal.open({from:'2026-12-02',to:'2026-12-07'}));await page.locator('[data-mj-form] [name=ai]').check();await page.locator('[data-mj-form] button[type=submit]').click();await page.waitForFunction(()=>window.__modelPending!=null);const before=await page.evaluate(()=>JourneyBooks.journals().length);await page.locator('#ltClose').click();await page.locator('.mj-compile').waitFor({state:'detached'});
   await page.evaluate(()=>{if(window.__modelPending)window.roamindResult(window.__modelPending,true,{text:'{"pages":[]}'});});assert.equal(await page.evaluate(()=>JourneyBooks.journals().length),before);
  });
 }finally{await browser.close();await new Promise(r=>server.close(r));fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({passed:report.tests.filter(x=>x.pass).length,total:report.tests.length,pageErrors:report.pageErrors}));if(report.tests.some(x=>!x.pass)||report.pageErrors.length)process.exitCode=1}
})().catch(error=>{console.error(error);server.close();process.exitCode=1});
