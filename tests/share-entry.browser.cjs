const {chromium}=require(process.env.ROAMIND_QA_PLAYWRIGHT||process.env.ROAMIND_PLAYWRIGHT||'playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const assets=path.resolve(process.env.ROAMIND_QA_ASSETS||path.join(__dirname,'../work/qa/assets'));
const out=path.resolve(process.env.ROAMIND_SHARE_ENTRY_QA_OUT||path.join(__dirname,'../work/qa/share-entry'));
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.ttf':'font/ttf','.mp4':'video/mp4','.wav':'audio/wav','.m4a':'audio/mp4'};
const results=[],measurements=[],pageErrors=[];
const server=http.createServer((req,res)=>{try{const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname),base=pathname.startsWith('/journal/')?assets:path.join(assets,'client'),file=path.resolve(base,'.'+(pathname==='/'?'/index.html':pathname));if(!file.startsWith(base+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return}res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(fs.readFileSync(file))}catch{res.writeHead(500).end()}});

// Only the OS/account transport is synthetic. Navigation, forms, share preparation,
// canvas exports, reading state and local persistence execute the actual app bundle.
function bridge({signed=true,capturePng=false}={}){
 window.__ready=false;window.__shareTexts=[];window.__exports=[];window.__exportFiles={};window.__brandDraws=[];window.__summaryTexts=[];
 const draw=CanvasRenderingContext2D.prototype.drawImage;
 CanvasRenderingContext2D.prototype.drawImage=function(image,...args){if(String(image?.currentSrc||image?.src||'').endsWith('/art/brand-mark.webp'))window.__brandDraws.push({canvasWidth:this.canvas.width,canvasHeight:this.canvas.height,args});return draw.call(this,image,...args)};
 const fill=CanvasRenderingContext2D.prototype.fillText;
 CanvasRenderingContext2D.prototype.fillText=function(text,...args){if(this.canvas.width===1536&&this.canvas.height===2304)window.__summaryTexts.push(String(text));return fill.call(this,text,...args)};
 window.AndroidClient={profile:()=>JSON.stringify({base:'',demo:true,demoSigned:signed,signed:false,name:'分享入口测试',fixed:false}),ready(){window.__ready=true},reloadProfile(){},stopAdvice(){},request(id,action,args){
  const data=JSON.parse(args),done=value=>queueMicrotask(()=>window.roamindResult(id,true,value));
  if(action==='legacy'){done({books:[],moments:[]});return}
  if(action==='device-model'&&data[0]==='settings'){done({provider:'deepseek',model:'fixture-model',has_key:true,memory_consent:false});return}
  if(action==='share-text'){window.__shareTexts.push(data[0]);done({shared:true});return}
  if(action==='moment-start'){const key='export-'+Object.keys(window.__exportFiles).length;window.__exportFiles[key]={name:data[0],mime:data[1],bytes:0,writes:0,head:'',chunks:data[1]==='text/html'||capturePng&&data[1]==='image/png'?[]:null};done(key);return}
  if(action==='moment-write'){const file=window.__exportFiles[data[0]],bytes=atob(data[1]);if(!file){queueMicrotask(()=>window.roamindResult(id,false,'Unknown test export'));return}file.bytes+=bytes.length;file.writes++;if(file.head.length<65536)file.head=(file.head+bytes).slice(0,65536);if(file.chunks)file.chunks.push(bytes);done(true);return}
  if(action==='moment-share'||action==='moment-save'){const keys=action==='moment-share'?data[0]:[data[0]];window.__exports.push({action,files:keys.map(key=>({...window.__exportFiles[key]})),title:data[1]||''});done({shared:action==='moment-share',saved:action==='moment-save'});return}
  if(action==='moment-cancel'){delete window.__exportFiles[data[0]];done(true);return}
  queueMicrotask(()=>window.roamindResult(id,false,'本测试不调用原生功能：'+action));
 }};
}
const stable=async page=>{await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(160)};
const shot=async(page,name)=>{await stable(page);await page.screenshot({path:path.join(out,name+'.png')})};
async function plans(page){await page.locator('#ltTabs :is([data-view=itinerary],[data-rm-scope=trip])').click();await page.locator('.pi-index').waitFor()}
async function book(page){await page.locator('#ltTabs :is([data-view=books],[data-rm-scope=book])').click();await page.locator('[data-jr-open-book=dianxi]').click();await page.locator('.rr-room').waitFor();await page.waitForFunction(()=>document.querySelector('.rr-page canvas')?.dataset.ready==='true'&&!document.documentElement.dataset.rrTravel&&!document.querySelector('.rr-opening'))}
async function dialogClosed(page){await page.waitForFunction(()=>!document.querySelector('#ltDialog').open)}
async function sharePreview(page){await page.waitForFunction(()=>{const image=document.querySelector('[data-card-preview]');return image&&!image.hidden&&image.complete&&image.naturalWidth>0},{},{timeout:60000})}
async function fileShare(page,kind){
 const before=await page.evaluate(()=>__exports.length);await page.locator('[data-share-file]').click();await page.waitForFunction(count=>__exports.length===count+1,before,{timeout:90000});
 const value=await page.evaluate(({index,kind})=>{
  const entry=__exports[index],file=entry.files[0],html=new TextDecoder().decode(Uint8Array.from((file.chunks||[]).join(''),c=>c.charCodeAt(0)));
  const match=html.match(/FolioReceiver\.reader\("offline-[^"]+",(\{[\s\S]*\}),0,"book",\{readOnly:true\b/),edition=match?JSON.parse(match[1]):null;
  return {action:entry.action,count:entry.files.length,mime:file.mime,bytes:file.bytes,writes:file.writes,doctype:/<!doctype html>/i.test(html),title:html.includes(kind==='book'?'游心手账':'旅行分享'),offline:html.includes('data-folio-offline="true"'),pages:edition?.pages.length||0,cover:edition?.cover.startsWith('data:image/'),audio:edition?.pages.filter(p=>p.audio?.startsWith('data:audio/')).length||0,motion:edition?.pages.filter(p=>p.motion?.src.startsWith('data:video/')).length||0,planDays:edition?.plan.itinerary?.days.length||0,embeddedBrand:/data:image\//.test(html)};
 },{index:before,kind});
 assert.equal(value.action,'moment-share');assert.equal(value.count,1);assert.equal(value.mime,'text/html');assert.ok(value.bytes>10000&&value.writes>0&&value.doctype&&value.title&&value.embeddedBrand);if(kind==='book')assert.ok(value.offline&&value.pages>=3&&value.cover&&value.audio>0&&value.motion>0);
 measurements.push({label:kind+'-file-export',...value});await page.locator('[data-share-file]').waitFor({state:'visible'});await page.waitForFunction(()=>!document.querySelector('[data-share-file]').disabled);
}
async function pictureShare(page,kind){
 const before=await page.evaluate(()=>__exports.length);await page.locator('[data-share-poster]').click();await page.waitForFunction(count=>__exports.length===count+1,before,{timeout:90000});
 const value=await page.evaluate(index=>{const entry=__exports[index];return {action:entry.action,files:entry.files.map(file=>({mime:file.mime,bytes:file.bytes,writes:file.writes,png:file.head.startsWith('\x89PNG\r\n\x1a\n'),width:new DataView(Uint8Array.from(file.head.slice(0,32),c=>c.charCodeAt(0)).buffer).getUint32(16),height:new DataView(Uint8Array.from(file.head.slice(0,32),c=>c.charCodeAt(0)).buffer).getUint32(20)}))}},before);
 assert.equal(value.action,'moment-share');assert.ok(value.files.length>1);for(const file of value.files)assert.ok(file.mime==='image/png'&&file.png&&file.bytes>1000&&file.writes>0&&file.width===1000&&file.height===1500);
 if(kind==='journey'&&process.env.ROAMIND_SHARE_ENTRY_SAMPLE){const chunks=await page.evaluate(index=>(__exports[index].files[0].chunks||[]).map(chunk=>btoa(chunk)),before),sample=path.resolve(process.env.ROAMIND_SHARE_ENTRY_SAMPLE);assert.ok(chunks.length);fs.mkdirSync(path.dirname(sample),{recursive:true});fs.writeFileSync(sample,Buffer.concat(chunks.map(chunk=>Buffer.from(chunk,'base64'))));value.sample=sample;}
 measurements.push({label:kind+'-picture-export',...value});await page.waitForFunction(()=>!document.querySelector('[data-share-poster]').disabled);
}
async function actionGeometry(page,selector,peers,label){
 const m=await page.evaluate(({selector,peers})=>{const rect=el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height}},target=rect(document.querySelector(selector));return {width:innerWidth,height:innerHeight,target,peers:[...document.querySelectorAll(peers)].map(rect).filter(r=>r.width&&r.height),overflow:document.documentElement.scrollWidth-innerWidth}},{selector,peers});
 measurements.push({label,...m});assert.ok(m.target.width>=44&&m.target.height>=44);assert.ok(m.target.x>=0&&m.target.right<=m.width+.5&&m.target.bottom<=m.height+.5);assert.ok(m.overflow<=1);
 for(const p of m.peers)assert.ok(m.target.right<=p.x+.5||p.right<=m.target.x+.5||m.target.bottom<=p.y+.5||p.bottom<=m.target.y+.5,'Share action overlaps a title or return control');
}
async function main(){
 fs.mkdirSync(out,{recursive:true});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({executablePath:process.env.ROAMIND_QA_BROWSER,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 async function run(name,fn,{width=360,height=780,signed=true}={}){
  if(process.env.ROAMIND_SHARE_ENTRY_QA_ONLY&&!name.startsWith(process.env.ROAMIND_SHARE_ENTRY_QA_ONLY))return;
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:true,reducedMotion:'reduce',acceptDownloads:true});await context.addInitScript(bridge,{signed,capturePng:Boolean(process.env.ROAMIND_SHARE_ENTRY_SAMPLE)});const page=await context.newPage();page.setDefaultTimeout(15000);page.on('pageerror',error=>pageErrors.push({name,message:error.message}));
  try{await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.__ready);if(await page.locator('#roamindIntro[open]').count())await page.locator('#roamindIntro .ra-intro-actions [data-intro-browse]').click();await fn(page);results.push({name,pass:true});console.log('PASS '+name)}catch(error){results.push({name,pass:false,error:error.message});console.log('FAIL '+name+': '+error.message);await page.screenshot({path:path.join(out,name+'-FAILED.png')}).catch(()=>{})}finally{await context.close()}
 }
 try{
  for(const size of [{width:360,height:780},{width:320,height:450}]){
   await run('journey-from-home-'+size.width,async page=>{
    await plans(page);await page.locator('[data-pi-plan=dianxi]').click();await page.locator('.it-plan').waitFor();
    const root=await page.locator('.it-plan').elementHandle(),title=await page.locator('.it-title-open span').textContent();const days=page.locator('[data-it-day]');if(await days.count()>1)await days.nth(1).click();
    const current=await page.locator('[data-it-day][aria-current=true]').getAttribute('data-it-day');await page.locator('.it-pane').evaluate(el=>el.scrollTop=60);const top=await page.locator('.it-pane').evaluate(el=>el.scrollTop);
    assert.equal((await page.locator('[data-it-share]').textContent()).trim(),'分享行程');await actionGeometry(page,'[data-it-share]','[data-it-back],.it-nav>strong','journey-'+size.width);await shot(page,'journey-share-entry-'+size.width);
    await page.locator('[data-it-share]').click();await page.locator('.rs-share').waitFor();assert.equal(await page.locator('#ltSheetTitle').textContent(),'分享行程');assert.match(await page.locator('.rs-summary').textContent(),new RegExp(title));assert.equal(await page.evaluate(()=>__shareTexts.length+__exports.length),0);await sharePreview(page);await shot(page,'journey-share-panel-'+size.width);if(size.width===360){await fileShare(page,'journey');await pictureShare(page,'journey')}
    await page.locator('[data-share-link]').click();await page.waitForFunction(()=>__shareTexts.length===1);const shared=await page.evaluate(()=>__shareTexts[0]);assert.ok(shared.includes(title)&&shared.includes('roamind://share?data='));
    await page.locator('#sheetBack').click();await dialogClosed(page);assert.ok(await root.evaluate(el=>el.isConnected));assert.equal(await page.locator('[data-it-day][aria-current=true]').getAttribute('data-it-day'),current);assert.equal(await page.locator('.it-pane').evaluate(el=>el.scrollTop),top);
    await page.locator('[data-it-share]').click();await page.locator('#ltClose').click();await dialogClosed(page);assert.ok(await root.evaluate(el=>el.isConnected));
   },size);
   await run('book-from-home-'+size.width,async page=>{
    await book(page);const beforeTurn=await page.locator('.rr-pagekeys output').textContent();await page.locator('[data-rr-step="1"]').click();await page.waitForFunction(before=>document.querySelector('.rr-pages')?.dataset.pageTurn==='idle'&&!document.querySelector('.rpt-overlay')&&document.querySelector('.rr-pagekeys output')?.textContent!==before&&document.querySelector('.rr-page canvas')?.dataset.ready==='true',beforeTurn);
    const room=await page.locator('.rr-room').elementHandle(),count=await page.locator('.rr-pagekeys output').textContent(),mode=await page.locator('.rr-room').getAttribute('data-mode');await page.locator('.rr-viewport').evaluate(el=>el.scrollTop=60);const top=await page.locator('.rr-viewport').evaluate(el=>el.scrollTop);
    assert.equal(await page.locator('.rr-head [data-jr=share-book]').count(),1);assert.equal((await page.locator('.rr-head [data-jr=share-book]').textContent()).trim(),'分享手账');await actionGeometry(page,'.rr-head [data-jr=share-book]','.rr-back,.rr-title,.rr-more','book-'+size.width);await shot(page,'book-share-entry-'+size.width);
    await page.locator('.rr-head [data-jr=share-book]').click();await page.locator('.rs-share').waitFor();assert.equal(await page.locator('#ltSheetTitle').textContent(),'分享手账');assert.ok(await page.locator('[data-share-file]').isVisible());assert.equal(await page.evaluate(()=>__shareTexts.length+__exports.length),0);await sharePreview(page);await shot(page,'book-share-panel-'+size.width);
    if(size.width===360){await fileShare(page,'book');await pictureShare(page,'book')}
    await page.locator('#sheetBack').click();await dialogClosed(page);assert.ok(await room.evaluate(el=>el.isConnected));assert.equal(await page.locator('.rr-pagekeys output').textContent(),count);assert.equal(await page.locator('.rr-room').getAttribute('data-mode'),mode);assert.equal(await page.locator('.rr-viewport').evaluate(el=>el.scrollTop),top);
    await page.locator('[data-rr-menu]').click();assert.ok(await page.locator('.rr-menu').isVisible());await page.locator('.rr-head [data-jr=share-book]').click();await page.locator('.rs-share').waitFor();await page.keyboard.press('Escape');await dialogClosed(page);assert.ok(await room.evaluate(el=>el.isConnected));assert.equal(await page.locator('.rr-menu').isVisible(),false);assert.equal(await page.locator('.rr-pagekeys output').textContent(),count);
   },size);
  }
  await run('journey-list-action-keeps-scroll',async page=>{
   await plans(page);const button=page.locator('[data-pi-share=dianxi]');await button.scrollIntoViewIfNeeded();assert.equal((await button.textContent()).trim(),'分享行程');const main=await page.locator('#ltMain').elementHandle(),top=await main.evaluate(el=>el.scrollTop);await actionGeometry(page,'[data-pi-share=dianxi]','[data-pi-remind=dianxi]','list-320');await shot(page,'list-share-entry-320');await button.click();await page.locator('.rs-share').waitFor();await page.locator('#sheetBack').click();await dialogClosed(page);assert.ok(await main.evaluate(el=>el.isConnected));assert.equal(await main.evaluate(el=>el.scrollTop),top);assert.equal(await page.evaluate(()=>__shareTexts.length+__exports.length),0);
  },{width:320,height:450});
  await run('long-journey-title-does-not-hide-share',async page=>{
   await plans(page);await page.locator('[data-pi-create]').click();const title='走过山与海之后仍想慢慢记下的这一程，和同行的人一起看风景';await page.locator('.pi-create [name=title]').fill(title);await page.locator('.pi-create [name=places]').fill('大理、沙溪');await page.locator('.pi-create [type=submit]').click();await page.locator('[data-pi-open]').click();await dialogClosed(page);await page.locator('.it-plan').waitFor();assert.equal(await page.locator('.it-title-open span').textContent(),title);await actionGeometry(page,'[data-it-share]','[data-it-back],.it-nav>strong','long-title-landscape');await page.locator('[data-it-share]').click();await page.locator('.rs-share').waitFor();assert.ok((await page.locator('.rs-summary').textContent()).includes(title));await shot(page,'long-title-share-landscape');
  },{width:640,height:360});
  await run('book-share-respects-cover-exit-and-draft',async page=>{
   await book(page);const original=await page.locator('.rr-title strong').textContent(),draft='这份未保存的手账标题要先收好';await page.locator('[data-rr-menu]').click();await page.locator('.rr-menu [data-jr=cover]').click();await page.locator('.jr-coverform [name=name]').fill(draft);assert.equal(await page.locator('[data-jr=share-book]').count(),0);await page.locator('[data-jr=cancel]').click();await page.locator('.jr-leave-dialog').waitFor();await page.locator('.jr-leave-dialog [data-exit=cancel]').click();assert.equal(await page.locator('.jr-coverform [name=name]').inputValue(),draft);await page.locator('[data-jr=cancel]').click();await page.locator('.jr-leave-dialog [data-exit=draft]').click();await page.locator('.rr-room').waitFor();await page.locator('.rr-head [data-jr=share-book]').click();await page.locator('.rs-share').waitFor();assert.ok((await page.locator('.rs-summary').textContent()).includes(original));assert.ok(!(await page.locator('.rs-summary').textContent()).includes(draft));await page.locator('#sheetBack').click();await dialogClosed(page);await page.locator('[data-rr-menu]').click();await page.locator('.rr-menu [data-jr=cover]').click();assert.equal(await page.locator('.jr-coverform [name=name]').inputValue(),draft);await shot(page,'share-keeps-unpublished-cover-draft');
  },{width:320,height:450});
  await run('visitor-share-keeps-existing-account-gate',async page=>{
   await book(page);await page.locator('.rr-head [data-jr=share-book]').click();await page.locator('#roamindLogin[open]').waitFor();assert.equal(await page.locator('.rs-share').count(),0);assert.equal(await page.evaluate(()=>__shareTexts.length+__exports.length),0);await shot(page,'visitor-share-login-gate');
  },{width:320,height:450,signed:false});
  await run('legacy-card-exports-selected-page-note-and-brand',async page=>{
   await book(page);await page.locator('[data-rr-menu]').click();await page.locator('.rr-menu [data-jr=summary]').click();await page.locator('.jr-shareproof canvas').waitFor();const note='把晚风和笑声一起带回去。';await page.locator('[data-jr-shareimage]').nth(2).click();await page.locator('[name=jrSummary]').fill(note);const selected=await page.locator('[data-jr-shareimage][aria-pressed=true]').getAttribute('data-jr-shareimage');const download=page.waitForEvent('download');await page.locator('[data-jr=export]').click();const file=await download;await file.saveAs(path.join(out,'legacy-book-card.png'));assert.equal(await page.locator('[data-jr-shareimage][aria-pressed=true]').getAttribute('data-jr-shareimage'),selected);assert.ok(await page.evaluate(()=>__brandDraws.some(row=>row.canvasWidth===1536&&row.canvasHeight===2304)));assert.ok(await page.evaluate(value=>__summaryTexts.includes(value),note));await shot(page,'legacy-card-preview');
  });
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({assets,results,measurements,pageErrors,limits:'Real daily UI navigation and generated files; Android account, sharing and save transports are synthetic. No external recipient or system share destination was contacted.'},null,2));console.log(JSON.stringify({passed:results.filter(r=>r.pass).length,total:results.length,pageErrors}));if(results.some(r=>!r.pass)||pageErrors.length)process.exitCode=1;}
}
main().catch(error=>{console.error(error);server.close();process.exitCode=1});
