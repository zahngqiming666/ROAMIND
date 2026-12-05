// Real staged frontend, two independent browser origins, and an explicit synthetic native bridge.
// Native authentication/network/permission behavior is covered separately by the Android gate tests.
// ROAMIND_QA_ASSETS, ROAMIND_QA_BROWSER, ROAMIND_QA_PLAYWRIGHT, ROAMIND_QA_OUT, ROAMIND_QA_ONLY.
const {chromium}=require(process.env.ROAMIND_QA_PLAYWRIGHT||'playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const assets=path.resolve(process.env.ROAMIND_QA_ASSETS||path.join(__dirname,'../work/qa/assets'));
const out=path.resolve(process.env.ROAMIND_QA_OUT||path.join(__dirname,'../work/qa/guest-entry'));
const webFile=path.resolve(process.env.ROAMIND_QA_WEB||path.join(__dirname,'../mobile-review/build/游心手机审稿.html'));
const report={created:new Date().toISOString(),assets,synthetic_native_transport:true,results:[],pageErrors:[],measurements:[]};
let state,privateOrigin,previewOrigin,browser,context,page;
let webSource;
function webReview(){
 if(webSource)return webSource;if(fs.existsSync(webFile))return webSource=fs.readFileSync(webFile,'utf8');
 const source=path.join(__dirname,'../mobile-review'),read=p=>fs.readFileSync(path.join(source,p),'utf8'),build=read('build.mjs');
 const bundle=name=>[...build.match(new RegExp('const '+name+' = bundle\\(\\[([\\s\\S]*?)\\]\\);'))[1].matchAll(/'([^']+)'/g)].map(m=>read(m[1])).join('\n');
 const art=Object.fromEntries(Object.entries(JSON.parse(read('art/manifest.json'))).map(([key,file])=>[key,'/art/'+file]));
 report.web_assembly='Actual build.mjs CSS/JS lists; only the optional presentation deck is empty in this local QA fixture.';
 return webSource=read('index.html').replace('__STYLE__',()=>bundle('css')).replace('__SCRIPT__',()=>bundle('scripts')).replace('__ART__',()=>JSON.stringify(art)).replace('__DECK__','[]');
}
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.ttf':'font/ttf','.mp4':'video/mp4','.wav':'audio/wav','.m4a':'audio/mp4'};
function serve(preview){return http.createServer((req,res)=>{
 try{
  const name=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
  if(name==='/blank'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>QA setup</title>');return;}
  if(name==='/web-preview'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(webReview());return;}
  if(!preview&&!state.signed&&name==='/'){res.writeHead(302,{Location:previewOrigin});res.end();return;}
  const base=name.startsWith('/journal/')?assets:path.join(assets,'client'),file=path.resolve(base,'.'+(name==='/'?'/index.html':name));
  if(!file.startsWith(base+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
  if(name==='/'){
   const profile={demo:true,demoSigned:!preview&&state.signed,signed:false,preview,visitor:preview,base:'',fixed:false,name:preview?'示例浏览':'访客回归账号',hasIncoming:!!state.nextIncoming};
   res.end(fs.readFileSync(file,'utf8').replace('<head>','<head><script>window.__qaProfile='+JSON.stringify(profile)+';</script>'));
  }else fs.createReadStream(file).pipe(res);
 }catch(error){res.writeHead(500);res.end(error.message);}
});}
const privateServer=serve(false),previewServer=serve(true);
function bridge(){
 window.__ready=false;window.__readyCount=0;
 window.AndroidClient={
  profile:()=>JSON.stringify(window.__qaProfile||{}),
  ready(){window.__ready=true;window.__readyCount++;},
  reloadProfile(){window.qaNative('reload',[]).then(result=>{if(result.error)window.dispatchEvent(new CustomEvent('roamind:auth-commit-error',{detail:{message:result.error}}));else location.replace(result.url)});},
  incomingReady(){window.qaNative('incoming',[]).then(value=>{if(typeof value==='string')window.dispatchEvent(new CustomEvent('roamind:incoming',{detail:{url:value}}));else if(value?.revision)window.dispatchEvent(new CustomEvent('roamind:shared',{detail:{revision:value.revision}}));});},
  stopAdvice(){},
  request(id,action,args){window.qaNative(action,JSON.parse(args)).then(value=>window.roamindResult(id,true,value),error=>window.roamindResult(id,false,error.message));}
 };
}
async function nativeCall({frame},action,args){
 const preview=new URL(frame.url()).origin===previewOrigin;
 state.calls.push({action,args:structuredClone(args),preview});
 if(action==='reload'){
  if(state.commitFail){state.commitFail=false;state.staged=null;return {error:'测试：登录状态保存失败'};}
  if(state.staged){state.signed=true;state.resume=state.staged;state.staged=null;const sourceId=typeof state.currentIncoming==='string'?'snapshot:'+createHash('sha256').update(state.currentIncoming).digest('hex'):state.currentIncoming?.revision?'featured-'+state.currentIncoming.revision:'';if(state.resume.action==='copy-shared-plan'&&state.resume.id===sourceId){state.nextIncoming=state.currentIncoming;state.resume.incoming=true;}}
  state.reloads++;return {url:state.signed?privateOrigin:previewOrigin};
 }
 if(action==='incoming'){const url=state.nextIncoming;state.nextIncoming=null;if(url)state.currentIncoming=url;return url;}
 if(action==='auth-cancel'){state.generation++;state.staged=null;state.resume=null;return true;}
 if(['demo-login','login','register'].includes(action)){
  const generation=++state.generation,intent=args[action==='demo-login'?0:3]||null;state.loginAttempts++;
  if(state.holdLogin)await new Promise(resolve=>state.release.push(resolve));
  if(generation!==state.generation)throw Error('登录已取消');
  if(state.failLogin){state.failLogin=false;throw Error('测试：本次登录未连接成功');}
  state.staged=structuredClone(intent);return true;
 }
 if(action==='logout'){state.signed=false;state.staged=null;state.resume=null;state.currentIncoming=null;state.nextIncoming=null;state.generation++;return true;}
 if(action==='auth-resume'){assert.equal(preview,false);const value=state.resume;state.resume=null;if(value)state.consumed.push(value);return value;}
 if(preview&&action==='api'&&args[0].startsWith('/travel/featured-journal'))return {item:null};
 if(preview){state.denied.push(action);throw Error('测试桥：访客不能访问本机私人能力');}
 if(action==='legacy')return {books:[],moments:[]};
 if(action==='device-model'&&args[0]==='settings')return {provider:'deepseek',model:'deepseek-flash',has_key:true,memory_consent:false};
 if(action==='reminder-apps')return [];
 if(action==='api')return {items:[]};
 throw Error('测试桥未实现 '+action);
}
async function fresh(options={}){
 if(context)await context.close();
 state={signed:false,generation:0,staged:null,resume:null,nextIncoming:null,currentIncoming:null,calls:[],denied:[],release:[],holdLogin:false,failLogin:false,commitFail:false,loginAttempts:0,reloads:0,consumed:[],...options};
 context=await browser.newContext({viewport:{width:360,height:780}});await context.exposeBinding('qaNative',nativeCall);await context.addInitScript(bridge);page=await context.newPage();page.setDefaultTimeout(10000);page.on('pageerror',e=>report.pageErrors.push(e.message));return page;
}
async function ready(url=previewOrigin){await page.goto(url);await page.waitForFunction(()=>window.__ready);await page.evaluate(()=>document.fonts.ready);}
async function browse(){if(await page.locator('#roamindIntro[open]').count())await page.locator('.ra-intro-actions [data-intro-browse]').click();}
async function login(){await page.locator('#roamindLogin [data-demo-login]').click();await page.waitForURL(privateOrigin+'/');await page.waitForFunction(()=>window.__ready);}
async function shot(name){await page.waitForTimeout(220);await page.screenshot({path:path.join(out,name+'.png')});}
function snapshotURL(){const value={v:1,kind:'journey',plan:{title:'朋友的公开待出发行程',startDate:'2030-05-10',destinations:['喜洲'],template:'lake',routes:[],services:[],itinerary:{version:1,days:[{id:'public-day',title:'慢慢走'}],entries:[{id:'public-entry',dayId:'public-day',kind:'activity',refId:'',title:'湖边散步',time:'09:00',place:'喜洲',note:'公开行程说明'}]}}};return 'roamind://share?data='+Buffer.from(JSON.stringify(value)).toString('base64url');}
async function run(name,work){const only=(process.env.ROAMIND_QA_ONLY||'').split(',').filter(Boolean);if(only.length&&!only.some(s=>name.includes(s)))return;try{await work();report.results.push({name,pass:true});console.log('PASS '+name)}catch(error){report.results.push({name,pass:false,error:error.stack});console.error('FAIL '+name+': '+error.message);await shot(name+'-failed').catch(()=>{});}}
async function main(){
 fs.mkdirSync(out,{recursive:true});await Promise.all([new Promise(r=>privateServer.listen(0,'127.0.0.1',r)),new Promise(r=>previewServer.listen(0,'127.0.0.1',r))]);privateOrigin='http://127.0.0.1:'+privateServer.address().port;previewOrigin='http://127.0.0.1:'+previewServer.address().port;
 browser=await chromium.launch({executablePath:process.env.ROAMIND_QA_BROWSER,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  await run('cold-start-introduces-product-without-login-or-private-capabilities',async()=>{
   await fresh();await ready();assert.equal(await page.locator('#roamindLogin[open]').count(),0);assert.equal(await page.locator('#roamindIntro[open]').count(),1);assert.equal(await page.evaluate(()=>RoamindAccount.authenticated),false);assert.equal(state.calls.length,0);await shot('01-intro-360');
   await page.setViewportSize({width:320,height:450});const m=await page.locator('.ra-intro-actions [data-intro-browse]').evaluate(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,bottom:r.bottom,width:r.width,height:r.height,viewport:innerHeight,overflow:document.documentElement.scrollWidth>innerWidth}});assert.ok(m.height>=44&&m.bottom<=450);assert.equal(m.overflow,false);report.measurements.push({name:'intro-320x450',...m});await shot('01-intro-320');
   await browse();assert.equal(await page.locator('#roamindIntro[open]').count(),0);assert.match(await page.locator('[data-rail-label]').textContent(),/示例/);assert.equal(state.denied.length,0);
  });
  await run('guest-can-browse-examples-and-return-without-login',async()=>{
   await fresh();await ready();await browse();await page.locator('#ltTabs [data-rm-scope=book]').click();await page.locator('[data-jr-open-book]').first().click();await page.locator('.rr-room').waitFor();assert.equal(await page.locator('#roamindLogin[open]').count(),0);assert.equal(await page.evaluate(()=>window.clientBack()),true);
   await page.locator('#liteDock [data-area=service]').click();await page.waitForFunction(()=>document.querySelector('#liteApp').dataset.view==='service-browse');await page.locator('#liteDock [data-area=tour]').click();await page.locator('.to-feature').waitFor();assert.equal(await page.locator('#roamindLogin[open]').count(),0);assert.equal(state.denied.length,0);await shot('02-guest-tours-360');
  });
  await run('record-login-cancel-and-system-back-preserve-browsing',async()=>{
   await fresh();await ready();await browse();await page.locator('#liteAdd').click();await page.locator('#roamindLogin[open]').waitFor();assert.equal(await page.locator('#pcBody').count(),0);await page.locator('.ra-browse[data-login-cancel]').click();assert.equal(await page.locator('#roamindLogin[open]').count(),0);assert.equal(await page.evaluate(()=>RoamindAccount.pendingIntent),null);
   await page.locator('#liteAdd').click();assert.equal(await page.evaluate(()=>window.clientBack()),true);assert.equal(await page.locator('#roamindLogin[open]').count(),0);assert.equal(state.loginAttempts,0);assert.equal(state.reloads,0);assert.equal(await page.locator('#pcBody').count(),0);
  });
  await run('failed-login-keeps-intent-and-success-resumes-record-only-once',async()=>{
   await fresh({failLogin:true});await ready();await browse();await page.locator('#liteAdd').click();await page.locator('[data-demo-login]').click();await page.waitForFunction(()=>document.querySelector('#roamindLogin [role=status]').dataset.tone==='error');assert.equal((await page.evaluate(()=>RoamindAccount.pendingIntent)).action,'record');await shot('03-login-retry-360');
   await login();await page.locator('#pcBody').waitFor();assert.equal(state.loginAttempts,2);assert.equal(state.consumed.length,1);assert.equal(state.consumed[0].action,'record');assert.equal(await page.locator('#pcBody').inputValue(),'');assert.equal(state.calls.filter(c=>['location','pick-media','record-start'].includes(c.action)).length,0);await shot('03-record-after-login-360');
   await page.reload();await page.waitForFunction(()=>window.__ready);assert.equal(await page.locator('#pcBody').count(),0);assert.equal(state.consumed.length,1);
  });
  await run('late-login-success-after-cancel-cannot-switch-origin-or-resume',async()=>{
   await fresh({holdLogin:true});await ready();await browse();await page.locator('#liteAdd').click();await page.locator('[data-demo-login]').click();await page.waitForTimeout(40);assert.equal(state.release.length,1);await page.evaluate(()=>window.clientBack());await page.waitForTimeout(40);state.holdLogin=false;state.release.splice(0).forEach(resolve=>resolve());await page.waitForTimeout(150);assert.equal(new URL(page.url()).origin,previewOrigin);assert.equal(state.signed,false);assert.equal(state.reloads,0);assert.equal(state.resume,null);assert.equal(await page.locator('#roamindLogin[open]').count(),0);
  });
  await run('auth-commit-failure-restores-login-controls-without-losing-intent',async()=>{
   await fresh({commitFail:true});await ready();await browse();await page.locator('#liteAdd').click();await page.locator('[data-demo-login]').click();await page.waitForFunction(()=>document.querySelector('#roamindLogin [role=status]').dataset.tone==='error');assert.equal(await page.locator('[data-demo-login]').isDisabled(),false);assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('ra-switching')),false);assert.equal((await page.evaluate(()=>RoamindAccount.pendingIntent)).action,'record');assert.equal(state.signed,false);await login();await page.locator('#pcBody').waitFor();assert.equal(state.consumed.length,1);
  });
  await run('guest-ai-draft-survives-cancel-and-origin-switch-without-model-send',async()=>{
   await fresh();await ready();await browse();await page.locator('#ask').click();const draft='想去喜洲，慢慢走。<img src=x onerror=alert(1)>\n先不用替我发送。';await page.locator('.yx-composer textarea').fill(draft);assert.equal(state.calls.filter(c=>c.action==='device-model').length,0);assert.equal(await page.locator('.yx-status').textContent(),'');await page.locator('.yx-send').click();await page.locator('#roamindLogin[open]').waitFor();await page.keyboard.press('Escape');assert.equal(await page.locator('.yx-composer textarea').inputValue(),draft);assert.equal(await page.locator('#roamindLogin[open]').count(),0);
   await page.locator('.yx-send').click();await login();await page.locator('.yx-composer textarea').waitFor();assert.equal(await page.locator('.yx-composer textarea').inputValue(),draft);assert.equal(await page.locator('.yx-composer [name=consent]').isChecked(),false);assert.equal(state.calls.filter(c=>c.action==='companion-stream'||c.action==='device-model'&&c.args[0]==='generate').length,0);assert.equal(await page.locator('.yx-thread .yx-user').count(),0);assert.equal(state.consumed.length,1);assert.equal(state.consumed[0].draft,draft);await page.setViewportSize({width:320,height:450});await shot('04-ai-draft-after-login-320');
  });
  await run('logout-preview-never-displays-retained-private-data',async()=>{
   await fresh({signed:true});await ready(privateOrigin);const privateId=await page.evaluate(async()=>{const b=JourneyBooks.create({title:'私人保留资料-QA-勿展示',kind:'journal'});store.moments.unshift({id:'private-qa-moment',title:'私人保留资料-QA-勿展示',body:'只有原资料origin可见',type:'text',createdAt:Date.now()});save();await writeFile('private-qa-file',new Blob(['private-media'],{type:'audio/wav'}));return b.id;});
   await page.locator('#railToggle').click();await page.locator('[data-ra-settings]').click();await page.locator('[data-ra-logout]').click();await page.waitForURL(previewOrigin+'/');await page.waitForFunction(()=>window.__ready);await browse();assert.equal(await page.locator('body').textContent().then(t=>t.includes('私人保留资料-QA-勿展示')),false);assert.equal(await page.evaluate(id=>JourneyBooks.get(id),privateId),null);assert.equal(await page.evaluate(()=>fileURL('private-qa-file').then(()=>true,()=>false)),false);assert.equal(state.denied.length,0);
   await page.locator('#railToggle').click();await page.locator('[data-ra-profile]').click();await login();assert.equal(await page.evaluate(id=>JourneyBooks.get(id)?.title,privateId),'私人保留资料-QA-勿展示');assert.equal(await page.evaluate(()=>fileURL('private-qa-file').then(()=>true,()=>false)),true);assert.equal(state.consumed.at(-1).action,'account');
  });
  await run('write-entries-request-specific-intents-and-resume-the-original-editor',async()=>{
   await fresh();await ready();await browse();
   const check=async(action,work,expected={})=>{await work();await page.locator('#roamindLogin[open]').waitFor();const intent=await page.evaluate(()=>RoamindAccount.pendingIntent);assert.equal(intent.action,action);for(const [key,value]of Object.entries(expected))assert.equal(intent[key],value);assert.equal(await page.evaluate(()=>window.clientBack()),true);await page.evaluate(async()=>{if(document.querySelector('#ltDialog').open)await closeSheet()});};
   await check('create-book',()=>page.locator('[data-rm-create]').click());
   await check('create-journey',async()=>{await page.evaluate(()=>enterPlan());await page.locator('[data-pi-create]').click()});
   const coverId=await page.locator('[data-pi-cover]').first().getAttribute('data-pi-cover');await check('edit-journey',()=>page.locator('[data-pi-cover]').first().click(),{id:coverId,control:'cover'});
   await check('ai-diy',()=>page.evaluate(()=>AIJourney.openDIY()));
   await check('reminders',()=>page.evaluate(()=>RoamindReminders.open({journeyId:'dianxi'})),{id:'dianxi'});
   await check('manage-moment',()=>page.evaluate(()=>MomentActions.open('shaxi-note')),{id:'shaxi-note'});
   await check('share-journey',()=>page.evaluate(()=>RoamindShare.open({kind:'journey',id:'dianxi'})),{id:'dianxi'});
   const service=await page.evaluate(()=>{const id=CommerceService.catalog().find(p=>p.type==='guide').id;CommerceService.openItem(id);return id});
   await check('service-inquire',()=>page.locator('[data-svc-action=inquire]').click(),{id:service});
   await page.evaluate(()=>{CommerceTours.openItem(CommerceTours.baseProducts()[0].id)});const route=await page.locator('[data-ct-current]').getAttribute('data-ct-product');await check('tour-book',()=>page.locator('[data-ct-current] [data-route-action=book]').click(),{id:route});
   await page.evaluate(()=>enterPlan('dianxi'));await page.locator('[data-it-meta]').click();assert.deepEqual(await page.evaluate(()=>RoamindAccount.pendingIntent),{v:1,action:'edit-journey',id:'dianxi',control:'meta'});await login();await page.locator('[data-it-meta-form]').waitFor();assert.equal(await page.locator('[data-it-meta-form] [name=title]').inputValue(),await page.evaluate(()=>JourneyBooks.get('dianxi').title));assert.equal(state.consumed.length,1);assert.equal(state.denied.length,0);assert.equal(state.calls.some(c=>/location|record-start|moment-start|share-text|reminder-send/.test(c.action)),false);
   await fresh();await ready();await browse();await page.locator('#ask').click();await page.locator('.yx-more-topics summary').click();await page.locator('[data-journal-start]').click();assert.deepEqual(await page.evaluate(()=>RoamindAccount.pendingIntent),{v:1,action:'ai-journal'});await login();await page.locator('[data-design-book]').first().waitFor();assert.equal(await page.locator('#ltSheetTitle').textContent(),'为哪一程做手账？');assert.equal(await page.locator('.aj-diy-form').count(),0);assert.equal(state.calls.filter(c=>c.action==='device-model'&&['generate','journal-layout'].includes(c.args[0])).length,0);assert.equal(state.consumed.length,1);
   await fresh();await ready();await browse();await page.locator('#ask').click();await page.locator('.yx-more-topics summary').click();await page.getByRole('button',{name:'看预置 DIY · 离线演示',exact:true}).click();const exampleTitle=await page.locator('.aj-plan h3').textContent();await page.locator('.aj-plan .aj-primary').click();assert.deepEqual(await page.evaluate(()=>RoamindAccount.pendingIntent),{v:1,action:'ai-example'});assert.equal(await page.locator('.aj-save-form').count(),0);await page.evaluate(()=>window.clientBack());assert.equal(await page.locator('.aj-plan h3').textContent(),exampleTitle);await page.locator('.aj-plan .aj-primary').click();await login();await page.waitForFunction(()=>document.querySelector('.aj-save-form [name=title]')&&!document.querySelector('.aj-save-form [name=title]').disabled);assert.equal(await page.locator('.aj-save-form [name=title]').inputValue(),exampleTitle);assert.equal(await page.evaluate(title=>JourneyBooks.list().some(b=>b.title===title),exampleTitle),false);assert.equal(state.calls.filter(c=>c.action==='device-model'&&['generate','journal-layout'].includes(c.args[0])).length,0);assert.equal(state.consumed.length,1);await shot('08-ai-example-login-preview-360');
  });
  await run('public-cold-share-skips-intro-and-login-copy-reopens-without-saving',async()=>{
   const url=snapshotURL();await fresh({nextIncoming:url});await ready();assert.equal(await page.locator('#roamindIntro').count(),0);assert.equal(await page.locator('#roamindLogin[open]').count(),0);assert.equal(await page.locator('#ltSheetTitle').textContent(),'朋友分享给你');assert.equal(await page.evaluate(()=>window.__readyCount),1);assert.equal(await page.evaluate(()=>JourneyBooks.list().some(b=>b.title==='朋友的公开待出发行程')),false);await shot('05-public-share-before-login-360');
   await page.locator('[data-receive]').click();assert.deepEqual(await page.evaluate(()=>RoamindAccount.pendingIntent),{v:1,action:'copy-shared-plan',id:'snapshot:'+createHash('sha256').update(url).digest('hex')});await login();await page.locator('[data-receive]').waitFor();assert.equal(await page.evaluate(()=>JourneyBooks.list().some(b=>b.title==='朋友的公开待出发行程')),false);assert.equal(await page.evaluate(()=>window.__readyCount),1);await page.locator('[data-receive]').click();await page.waitForFunction(()=>document.querySelector('.rs-share [role=status]').dataset.tone==='success');assert.equal(await page.evaluate(()=>JourneyBooks.list().filter(b=>b.title==='朋友的公开待出发行程').length),1);await page.evaluate(url=>RoamindShare.receive(url),url);await page.locator('[data-receive]').click();assert.equal(await page.evaluate(()=>JourneyBooks.list().filter(b=>b.title==='朋友的公开待出发行程').length),1);assert.equal(state.denied.length,0);assert.equal(state.consumed.length,1);
  });
  await run('invalid-and-retired-public-shares-show-safe-errors-and-release-startup-once',async()=>{
   for(const incoming of ['roamind://share?data=not-valid',{revision:'removed-fixture'}]){
    await fresh({nextIncoming:incoming});await ready();assert.equal(await page.locator('#roamindIntro').count(),0);assert.equal(await page.locator('#roamindLogin[open]').count(),0);assert.match(await page.locator('#ltSheetBody').textContent(),/暂时无法打开分享/);assert.equal(await page.evaluate(()=>window.__readyCount),1);assert.equal(state.denied.length,0);assert.equal(await page.evaluate(()=>window.clientBack()),true);
   }
   await shot('06-public-share-safe-error-360');
  });
  await run('service-login-cancel-ignores-late-auth-and-keeps-browsing',async()=>{
   await fresh({holdLogin:true});await ready();await browse();await page.locator('#liteAdd').click();await page.locator('.ra-login-methods summary').click();await page.locator('[data-account-connect]').click();const form=page.locator('#ltSheetBody form');await form.locator('[name=base]').fill('https://service.example');await form.locator('[name=email]').fill('test@example.invalid');await form.locator('[name=password]').fill('synthetic-password');await form.locator('[type=submit]').first().click();await page.waitForTimeout(40);assert.equal(state.release.length,1);assert.equal(await page.evaluate(()=>window.clientBack()),true);await page.waitForFunction(()=>!document.querySelector('#ltDialog').open);state.holdLogin=false;state.release.splice(0).forEach(resolve=>resolve());await page.waitForTimeout(150);assert.equal(state.signed,false);assert.equal(state.reloads,0);assert.equal(await page.evaluate(()=>RoamindAccount.pendingIntent),null);assert.equal(await page.locator('#roamindLogin[open]').count(),0);assert.equal(await page.locator('#pcBody').count(),0);assert.equal(state.calls.filter(c=>c.action==='login')[0].args[3].action,'record');
  });
  await run('web-preview-isolates-storage-idb-events-and-restores-private-space-after-login',async()=>{
   if(context)await context.close();context=await browser.newContext({viewport:{width:360,height:780}});page=await context.newPage();page.setDefaultTimeout(10000);page.on('pageerror',e=>report.pageErrors.push(e.message));await page.goto(previewOrigin+'/blank');
   await page.evaluate(async()=>{localStorage.setItem('private-sentinel','private-old-data');localStorage.setItem('roamind.light-review.v2',JSON.stringify({moments:[{id:'private-web',type:'text',title:'网页私人旧资料',body:'不应当作公开示例',trip:'dianxi'}]}));const request=indexedDB.open('private-db',1);await new Promise((resolve,reject)=>{request.onupgradeneeded=()=>request.result.createObjectStore('private');request.onsuccess=()=>{request.result.close();resolve()};request.onerror=()=>reject(request.error)});});
   await page.goto(previewOrigin+'/web-preview');await page.locator('#roamindIntro[open]').waitFor();await browse();assert.equal(await page.evaluate(()=>window.AndroidClient),undefined);assert.equal(await page.evaluate(()=>store.moments.some(m=>m.id==='private-web')),false);assert.equal(await page.evaluate(()=>localStorage.getItem('private-sentinel')),null);
   const isolated=await page.evaluate(async()=>{sessionStorage.clear();sessionStorage.setItem('sample','yes');sessionStorage.extra='value';const before={keys:[...sessionStorage].sort(),objectKeys:Object.keys(sessionStorage).sort(),length:sessionStorage.length,key:sessionStorage.key(0),private:sessionStorage.getItem('private-sentinel')};delete sessionStorage.extra;sessionStorage.removeItem('sample');localStorage.qaScoped='public-namespace';const names=await indexedDB.databases();return {before,sessionEmpty:sessionStorage.length===0,names:names.map(row=>row.name)};});assert.deepEqual(isolated.before.keys,['extra','sample']);assert.deepEqual(isolated.before.objectKeys,['extra','sample']);assert.equal(isolated.before.length,2);assert.equal(isolated.sessionEmpty,true);assert.equal(isolated.names.includes('private-db'),false);
   await page.evaluate(()=>{window.__events=[];window.addEventListener('storage',e=>window.__events.push({key:e.key,newValue:e.newValue,area:e.storageArea===localStorage}));});const other=await context.newPage();await other.goto(previewOrigin+'/blank');await other.evaluate(()=>{localStorage.setItem('private-event','must-not-leak');localStorage.setItem('roamind.visitor.v1:guest-event','visible-example-change');});await page.waitForFunction(()=>window.__events.length===1);assert.deepEqual(await page.evaluate(()=>window.__events),[{key:'guest-event',newValue:'visible-example-change',area:true}]);assert.equal(await other.evaluate(()=>localStorage.getItem('private-sentinel')),'private-old-data');assert.equal(await other.evaluate(()=>localStorage.getItem('roamind.visitor.v1:qaScoped')),'public-namespace');
   await page.locator('#railToggle').click();await page.locator('[data-ra-profile]').click();await page.locator('[data-demo-login]').click();await page.waitForFunction(()=>window.RoamindAccount?.authenticated);assert.equal(await page.evaluate(()=>store.moments.some(m=>m.id==='private-web')),true);assert.equal(await page.evaluate(()=>localStorage.getItem('private-sentinel')),'private-old-data');assert.equal(await page.evaluate(async()=>(await indexedDB.databases()).some(row=>row.name==='private-db')),true);await page.locator('[data-ra-settings]').click();await page.locator('[data-ra-logout]').click();await page.waitForFunction(()=>window.RoamindVisitor?.preview&&!window.RoamindAccount.authenticated);await browse();assert.equal(await page.evaluate(()=>store.moments.some(m=>m.id==='private-web')),false);assert.equal(await other.evaluate(()=>localStorage.getItem('private-sentinel')),'private-old-data');await other.close();await shot('07-web-public-examples-360');
  });
 }finally{
  if(context)await context.close();await browser.close();await Promise.all([new Promise(r=>privateServer.close(r)),new Promise(r=>previewServer.close(r))]);fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({passed:report.results.filter(r=>r.pass).length,total:report.results.length,pageErrors:report.pageErrors}));if(report.results.some(r=>!r.pass)||report.pageErrors.length)process.exitCode=1;
 }
}
main().catch(error=>{console.error(error);privateServer.close();previewServer.close();process.exitCode=1;});
