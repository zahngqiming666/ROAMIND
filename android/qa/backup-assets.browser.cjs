// Run against the real staged client or assets extracted from an APK.
// Android is a synthetic bridge; archive bytes and the restore UI are real.
const {chromium}=require(process.env.ROAMIND_PLAYWRIGHT||'playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const root=path.resolve(process.env.ROAMIND_QA_ASSETS||'android/app/build/generated/roamindCommonArtwork');
const out=path.resolve(process.env.ROAMIND_QA_OUT||'work/qa-backup-assets');
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webp':'image/webp','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.ttf':'font/ttf','.mp4':'video/mp4','.webm':'video/webm','.wav':'audio/wav','.m4a':'audio/mp4','.mp3':'audio/mpeg'};
fs.mkdirSync(out,{recursive:true});
const report={results:[],errors:[],assets:root,synthetic_android_bridge:true};
const server=http.createServer((req,res)=>{
 try{
  const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
  const base=pathname.startsWith('/journal/')?root:path.join(root,'client');
  const file=path.resolve(base,'.'+(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(base+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(fs.readFileSync(file));
 }catch(error){res.writeHead(500);res.end(error.message);}
});
const bridge=()=>{
 window.__ready=false;
 window.AndroidClient={
  profile:()=>JSON.stringify({base:'',demo:true,signed:false,demoSigned:true,name:'备份验收',fixed:false}),
  ready(){window.__ready=true;},reloadProfile(){},stopAdvice(){},
  request(id,action,args){
   const data=JSON.parse(args);
   setTimeout(()=>{
    if(action==='legacy')window.roamindResult(id,true,{books:[],moments:[]});
    else if(action==='device-model'&&data[0]==='settings')window.roamindResult(id,true,{provider:'deepseek',model:'deepseek-flash',has_key:false,memory_consent:false});
    else window.roamindResult(id,false,'备份测试没有模拟此原生操作：'+action);
   },0);
  }
 };
};
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({executablePath:process.env.ROAMIND_QA_BROWSER,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  const context=await browser.newContext({viewport:{width:360,height:780}});
  await context.addInitScript(bridge);
  const page=await context.newPage();page.setDefaultTimeout(15000);
  page.on('pageerror',error=>report.errors.push(error.message));
  await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.__ready);
  report.archive=await page.evaluate(async()=>{
   const blob=await JournalStorage.archive(()=>{});window.__backupBlob=blob;
   const signature='ROAMIND-JOURNAL/1\n',headerSize=signature.length+8;
   const head=new Uint8Array(await blob.slice(0,headerSize).arrayBuffer());
   if(new TextDecoder().decode(head.slice(0,signature.length))!==signature)throw Error('archive signature mismatch');
   const end=headerSize+new DataView(head.buffer).getUint32(signature.length);
   const manifest=JSON.parse(await blob.slice(headerSize,end).text());let offset=end;
   const files=[];
   for(const entry of manifest.files){
    const bytes=await blob.slice(offset,offset+entry.size).arrayBuffer();offset+=entry.size;
    const sha256=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(v=>v.toString(16).padStart(2,'0')).join('');
    files.push({...entry,source:mediaArt[entry.key]||'',sha256});
   }
   if(offset!==blob.size)throw Error('archive byte layout mismatch');
   return {bytes:blob.size,books:manifest.books.length,moments:manifest.moments.length,files};
  });
  assert.ok(report.archive.books>=3&&report.archive.moments>0);
  assert.ok(report.archive.files.length>0);
  for(const kind of ['image/','audio/','video/'])assert.ok(report.archive.files.some(file=>file.type.startsWith(kind)),kind+' absent from actual demo archive');
  for(const file of report.archive.files){
   assert.equal(file.kind,'asset');assert.match(file.source,/^\/art\/[^/]+$/);
   const bytes=fs.readFileSync(path.join(root,'client',file.source.slice(1)));
   assert.equal(file.size,bytes.length,file.key+' size');assert.ok(file.size>0);
   assert.equal(file.sha256,createHash('sha256').update(bytes).digest('hex'),file.key+' original bytes');
  }
  report.results.push({name:'bundled-photo-audio-video-archive-preserves-original-bytes',pass:true});
  console.log('PASS bundled-photo-audio-video-archive-preserves-original-bytes');
  const before=await page.evaluate(()=>JSON.stringify({books:JourneyBooks.list(),moments:store.moments}));
  await page.evaluate(()=>{
   JournalStorage.settings();
   const transfer=new DataTransfer();transfer.items.add(new File([window.__backupBlob],'demo-backup.roamind',{type:'application/octet-stream'}));
   const input=document.querySelector('[data-js-file]');input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));
  });
  await page.waitForFunction(()=>/文件校验通过/.test(document.querySelector('[data-js-status]').textContent));
  assert.equal(await page.locator('[data-js-titles] > li').count(),report.archive.books);
  await page.screenshot({path:path.join(out,'backup-preview-360.png')});
  await page.locator('[data-js-confirm]').click();
  await page.waitForFunction(()=>/^已恢复/.test(document.querySelector('[data-js-status]').textContent));
  assert.match(await page.locator('[data-js-status]').textContent(),/^已恢复 0 册，跳过 \d+ 册相同内容/);
  assert.equal(await page.evaluate(()=>JSON.stringify({books:JourneyBooks.list(),moments:store.moments})),before);
  await page.screenshot({path:path.join(out,'backup-restored-360.png')});
  report.results.push({name:'archive-restores-through-real-ui-without-duplicating-or-changing-current-data',pass:true});
  console.log('PASS archive-restores-through-real-ui-without-duplicating-or-changing-current-data');
  assert.deepEqual(report.errors,[]);
  await context.close();
 }catch(error){report.results.push({name:'backup-assets',pass:false,error:error.stack});process.exitCode=1;console.error(error);}
 finally{
  await browser.close();server.close();
  fs.writeFileSync(path.join(out,'backup-assets-results.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({passed:report.results.filter(item=>item.pass).length,total:report.results.length,page_errors:report.errors.length}));
 }
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
