// Real staged Android UI, IndexedDB and reloads. Account/upload/model transport
// is synthetic; these checks make no requests to user services or AI providers.
const {chromium}=require(process.env.ROAMIND_QA_PLAYWRIGHT||'playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const assets=path.resolve(process.env.ROAMIND_QA_ASSETS||'work/qa/assets'),out=path.resolve(process.env.ROAMIND_QA_OUT||'work/qa/moment-sync'),root=path.join(assets,'client');
const report={synthetic_native_transport:true,synthetic_digest_transport:true,results:[],pageErrors:[]};
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png','.ttf':'font/ttf','.woff2':'font/woff2','.mp4':'video/mp4'};
const server=http.createServer((req,res)=>{const name=new URL(req.url,'http://localhost').pathname,file=path.resolve(root,'.'+(name==='/'?'/index.html':decodeURIComponent(name)));if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return}res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res)});
function bridge(){
 window.__ready=false;window.__online=sessionStorage.getItem('qa.online')!=='false';Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>window.__online});
 window.__profile=JSON.parse(sessionStorage.getItem('qa.profile')||'{"base":"https://signed.example","owner":"owner-a","signed":true,"demo":false,"demoSigned":false,"preview":false,"name":"同步测试"}');
 window.__nativeCalls=[];window.__files=new Map();window.__setOnline=value=>{window.__online=value;sessionStorage.setItem('qa.online',String(value));window.dispatchEvent(new Event(value?'online':'offline'))};
 const read=()=>JSON.parse(sessionStorage.getItem('qa.cloud')||'{"entities":{},"ops":{},"counter":0}'),write=state=>sessionStorage.setItem('qa.cloud',JSON.stringify(state));
 window.AndroidClient={profile:()=>JSON.stringify(window.__profile),ready(){window.__ready=true},reloadProfile(){},request(id,action,json){
  const args=JSON.parse(json),ok=value=>setTimeout(()=>window.roamindResult(id,true,value),0),bad=value=>setTimeout(()=>window.roamindResult(id,false,value),0);
  window.__nativeCalls.push({action,args:action==='backup-write'?[args[0],'<original bytes>']:args});
  if(action==='api'){
   const [route,body,key]=args;
   if(['/me','/journeys/sync'].includes(route)&&!window.__online){bad('网络未连接');return}
   if(route==='/me'){ok({customer:{id:window.__profile.owner}});return}
   if(route==='/journey-media/quota'){ok({storage_configured:true,quota:{used_bytes:0,limit_bytes:1073741824}});return}
   if(route==='/journeys/sync'){
    const state=read();if(state.ops[key]){ok(state.ops[key]);return}
    const prior=state.entities[body.entity_id],item={...prior,...body.payload,id:body.entity_id||'cloud-'+(++state.counter),version:(prior?.version||0)+1,customer_id:window.__profile.owner,author_id:window.__profile.owner,journey_id:body.journey_id||prior?.journey_id||null,original_text:prior?.original_text??body.payload.text??''};
    const result={status:'applied',item};state.entities[item.id]=item;state.ops[key]=result;write(state);ok(result);return;
   }
   if(/^\/(journeys|moments)\//.test(route)){const item=read().entities[route.split('/').at(-1)];if(item)ok({item,role:'owner'});else bad('HTTP 404 · 记录不存在');return}
   ok({items:[],item:null,revision:0});return;
  }
  if(action==='backup-start'){const key=crypto.randomUUID();window.__files.set(key,[]);ok(key);return}
  if(action==='backup-write'){window.__files.get(args[0]).push(args[1]);ok(true);return}
  if(action==='backup-cancel'){window.__files.delete(args[0]);ok(true);return}
  if(action==='backup-upload'){
   const ids=JSON.parse(sessionStorage.getItem('qa.uploadIds')||'[]');ids.push(args[2]);sessionStorage.setItem('qa.uploadIds',JSON.stringify(ids));
   if(sessionStorage.getItem('qa.failUpload')==='true'){bad('HTTP 503 · 合成上传中断');return}ok('journey-media-'+args[2]);return;
  }
  if(action==='legacy'){ok({books:[],moments:[]});return}
  if(action==='reminder-apps'){ok([]);return}
  if(action==='device-model'||action==='companion-api'){ok({memory_consent:false,has_key:true,provider:'deepseek'});return}
  ok(true);
 }};
}
async function ready(page){await page.waitForFunction(()=>window.__ready&&!document.documentElement.hasAttribute('data-roamind-boot'));await page.evaluate(()=>{window.__digestCalls=[];window.__digestHold=false;window.MomentJournal={digest:async clusters=>{window.__digestCalls.push(clusters);if(window.__digestHold)await new Promise(resolve=>window.__digestRelease=resolve);if(window.__missingKey)throw Error('请先在本机直连设置里保存 API Key');return clusters.map(row=>({cluster_id:row.id,caption:row.text.slice(0,8),place:row.place,weather:'',emotion:''}))}}})}
async function settings(page){await page.evaluate(()=>JournalStorage.settings());await page.locator('.ms-settings').waitFor({state:'visible'});await page.waitForTimeout(60)}
async function toggle(page,lane,value){await page.locator('[data-ms-'+lane+']').click();await page.waitForFunction(async({lane,value})=>(await ClientMomentSync.status()).preferences[lane]===value,{lane,value})}
async function capture(page,{id='captured-1',body='湖边坐了很久，想把风也记下来。',audio=false}={}){
 await page.evaluate(async({id,body,audio})=>{
  const value={id,body,title:'不能发送的自动标题',type:audio?'audio':'text',createdAt:'2026-12-10T01:00:00.000Z',place:'湖边',date:'12月10日 09:00',visibility:'private',attachments:[]};
  if(audio){await writeFile(id+'-file',new Blob(['original audio bytes'],{type:'audio/webm'}));value.attachments=[{kind:'audio',mime:'audio/webm',file:id+'-file',transcript:''}]}
  store.moments.unshift(value);if(save()!==true)throw Error('local save failed');window.dispatchEvent(new CustomEvent('roamind:moment-saved',{detail:{id,record:value}}));
 },{id,body,audio});await page.waitForFunction(async id=>!!await ClientMomentSync.get(id),id);
}
async function detail(page,id){await page.evaluate(id=>{JournalStorage.close();openSheet('片刻记录','<div class="qa-moment"></div>',host=>ClientMomentSync.attach(host,id))},id);await page.locator('.ms-moment').waitFor({state:'visible'});await page.waitForFunction(()=>!!document.querySelector('.ms-moment [data-ms-status]')?.textContent)}
async function done(page,id,field,value){await page.waitForFunction(async({id,field,value})=>(await ClientMomentSync.get(id))?.[field]===value,{id,field,value})}
(async()=>{
 fs.mkdirSync(out,{recursive:true});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const browser=await chromium.launch({headless:true,executablePath:process.env.ROAMIND_QA_BROWSER,args:['--no-sandbox','--disable-dev-shm-usage']});
 async function run(name,work){const context=await browser.newContext({viewport:{width:390,height:844}});await context.addInitScript(bridge);const page=await context.newPage();page.setDefaultTimeout(12000);page.on('pageerror',error=>report.pageErrors.push({name,message:error.message}));try{await page.goto('http://127.0.0.1:'+server.address().port);await ready(page);await work(page);report.results.push({name,pass:true});console.log('PASS '+name)}catch(error){report.results.push({name,pass:false,error:error.stack});console.error('FAIL '+name+': '+error.message);await page.screenshot({path:path.join(out,name+'-FAILED.png')}).catch(()=>{})}finally{await context.close()}}
 try{
  await run('local-default-and-explicit-per-record-authorization',async page=>{
   await capture(page);await settings(page);assert.equal(await page.locator('[data-ms-cloud]').getAttribute('aria-checked'),'false');assert.equal(await page.locator('[data-ms-ai]').getAttribute('aria-checked'),'false');
   assert.equal(await page.evaluate(()=>window.__nativeCalls.filter(call=>call.args[0]==='/journeys/sync'||call.action==='backup-upload').length),0);
   await toggle(page,'cloud',true);await toggle(page,'ai',true);await page.waitForTimeout(250);assert.equal((await page.evaluate(()=>ClientMomentSync.get('captured-1'))).cloudStatus,'local');
   await detail(page,'captured-1');await page.locator('[data-ms-backup]').click();await done(page,'captured-1','cloudStatus','synced');assert.equal(await page.evaluate(()=>window.__digestCalls.length),0);
   await page.locator('[data-ms-digest]').click();await done(page,'captured-1','aiStatus','ready');await page.waitForFunction(()=>document.querySelector('.ms-moment [data-ms-status]')?.textContent.includes('已备份')&&!document.querySelector('[data-ms-summary]')?.hidden);assert.equal(await page.evaluate(()=>store.moments[0].body),'湖边坐了很久，想把风也记下来。');await page.screenshot({path:path.join(out,'moment-synced-summary.png')});
  });
  await run('offline-reload-media-failure-and-manual-retry',async page=>{
   await settings(page);await toggle(page,'cloud',true);await page.evaluate(()=>{window.__setOnline(false);sessionStorage.setItem('qa.failUpload','true')});await capture(page,{id:'audio-1',audio:true});await page.reload();await ready(page);assert.equal((await page.evaluate(()=>ClientMomentSync.get('audio-1'))).cloudStatus,'pending');
   await detail(page,'audio-1');await page.evaluate(()=>window.__setOnline(true));await done(page,'audio-1','cloudStatus','attachments');await page.waitForFunction(()=>document.querySelector('.ms-error')?.textContent.includes('上传中断'));await page.screenshot({path:path.join(out,'moment-attachment-retry.png')});
   await page.evaluate(()=>sessionStorage.setItem('qa.failUpload','false'));await page.locator('.ms-moment [data-ms-retry]').click();await done(page,'audio-1','cloudStatus','synced');assert.equal(await page.evaluate(()=>new Set(JSON.parse(sessionStorage.getItem('qa.uploadIds'))).size),1);assert.equal(await page.evaluate(async()=>{const database=await db();return new Promise(resolve=>{const request=database.transaction('clips').objectStore('clips').get('audio-1-file');request.onsuccess=()=>resolve(request.result instanceof Blob)})}),true);
  });
  await run('ai-pause-and-old-account-result-cannot-leak',async page=>{
   await settings(page);await toggle(page,'ai',true);await page.evaluate(()=>window.__digestHold=true);await capture(page,{id:'one'});await page.waitForFunction(()=>window.__digestCalls.length===1);await capture(page,{id:'two'});await toggle(page,'ai',false);await page.evaluate(()=>window.__digestRelease());await done(page,'two','aiStatus','paused');assert.equal(await page.evaluate(()=>window.__digestCalls.length),1);
   await toggle(page,'ai',true);await page.waitForFunction(()=>window.__digestCalls.length===2);await page.evaluate(()=>{window.__profile.owner='owner-b';window.dispatchEvent(new Event('roamind:signed-in'));window.__digestRelease()});await page.waitForFunction(async()=>(await ClientMomentSync.status()).jobs.length===0);assert.equal((await page.evaluate(()=>ClientMomentSync.status())).preferences.ai,false);
   await page.evaluate(()=>{window.__profile.owner='owner-a';window.dispatchEvent(new Event('roamind:signed-in'));window.__setOnline(false)});assert.equal((await page.evaluate(()=>ClientMomentSync.get('two'))).aiSummary,null);
  });
  await run('demo-model-without-cloud-and-missing-key-is-retryable',async page=>{
   await page.evaluate(()=>sessionStorage.setItem('qa.profile',JSON.stringify({base:'',owner:'',signed:false,demo:true,demoSigned:true,preview:false,name:'本机账号'})));await page.reload();await ready(page);await settings(page);await toggle(page,'ai',true);await page.evaluate(()=>window.__missingKey=true);await capture(page,{id:'demo-ai'});await done(page,'demo-ai','aiStatus','needs-model');await detail(page,'demo-ai');await page.waitForFunction(()=>document.querySelector('[data-ms-ai-status]')?.textContent.includes('等待模型配置'));assert.equal(await page.evaluate(()=>window.__nativeCalls.some(call=>call.args[0]==='/me'||call.args[0]==='/journeys/sync'||call.action==='backup-upload')),false);
   await page.evaluate(()=>window.__missingKey=false);await page.locator('.ms-moment [data-ms-retry]').click();await done(page,'demo-ai','aiStatus','ready');
  });
  await run('settings-remain-readable-and-touchable-on-small-screen',async page=>{
   await page.setViewportSize({width:320,height:640});await settings(page);await page.locator('.ms-settings').scrollIntoViewIfNeeded();const metrics=await page.locator('.ms-settings').evaluate(host=>({overflow:host.scrollWidth>host.clientWidth,buttons:[...host.querySelectorAll('button')].map(button=>{const r=button.getBoundingClientRect();return {width:r.width,height:r.height}})}));assert.equal(metrics.overflow,false);assert.ok(metrics.buttons.every(button=>button.width>=44&&button.height>=44));await page.screenshot({path:path.join(out,'sync-settings-320.png')});report.small=metrics;
  });
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({passed:report.results.filter(result=>result.pass).length,total:report.results.length,pageErrors:report.pageErrors}));if(report.results.some(result=>!result.pass)||report.pageErrors.length)process.exitCode=1}
})();
