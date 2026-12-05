const {chromium}=require(process.env.ROAMIND_PLAYWRIGHT||'playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=process.env.ROAMIND_QA_ASSETS||path.resolve('android/app/build/generated/roamindCommonArtwork'),out=process.env.ROAMIND_QA_OUT||path.resolve('work/qa-share-import');
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.ttf':'font/ttf','.mp4':'video/mp4','.wav':'audio/wav','.m4a':'audio/mp4'};
fs.mkdirSync(out,{recursive:true});
const errors=[];
const server=http.createServer((req,res)=>{try{const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);const base=pathname.startsWith('/journal/')?root:path.join(root,'client'),file=path.resolve(base,'.'+(pathname==='/'?'/index.html':pathname));if(!file.startsWith(base+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return}const bytes=fs.readFileSync(file);res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(bytes)}catch(e){res.writeHead(500);res.end(String(e))}});
// This suite starts with a synthetic signed-in profile to isolate import behavior.
// Guest introduction, login and separate-origin privacy are covered by guest-entry;
// a same-origin reload here would not validate Android authentication isolation.
const bridge=()=>{
 window.__bridgeCalls=[];window.__ready=false;window.__plays=0;window.__generationTimers=[];
 const actual=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){window.__plays++;return actual.call(this)};
 window.AndroidClient={profile:()=>JSON.stringify({base:'',demo:true,signed:false,demoSigned:true,name:'旅行体验官',fixed:false}),ready(){window.__ready=true},reloadProfile(){},stopAdvice(){window.__generationTimers.forEach(clearTimeout);window.__generationTimers=[]},request(id,action,args){
  const data=JSON.parse(args);window.__bridgeCalls.push({action,args:data});const done=value=>window.roamindResult(id,true,value),fail=value=>window.roamindResult(id,false,value);
  if(action==='demo-login'){localStorage.setItem('qa-demo-signed','1');setTimeout(()=>done(true),0);return}
  if(action==='logout'){localStorage.removeItem('qa-demo-signed');setTimeout(()=>done(true),0);return}
  if(action==='reminder-apps'){setTimeout(()=>done([{package:'com.banleme.app',name:'办了么'}]),0);return}
  if(['reminder-send','share-text'].includes(action)){setTimeout(()=>done(true),0);return}
  if(action==='legacy'){setTimeout(()=>done({books:[],moments:[]}),0);return}
  if(action==='device-model'&&data[0]==='settings'){setTimeout(()=>done({provider:'deepseek',model:'deepseek-flash',has_key:true,memory_consent:false}),0);return}
  if(action==='device-model'&&data[0]==='generate'){
   const reply='【界面测试桥回复，不是真实模型调用】\n'+Array.from({length:18},(_,i)=>'第'+(i+1)+'段：沿着湖边慢慢走，留一点时间听风，也留一点空间记下今天。').join('\n');
   const chunks=reply.match(/.{1,48}|\n/gs)||[];chunks.forEach((chunk,i)=>window.__generationTimers.push(setTimeout(()=>window.youXinDelta(data[2],chunk),20+i*18)));window.__generationTimers.push(setTimeout(()=>done({provider:'deepseek',used_journey_context:false}),40+chunks.length*18));return;
  }
  if(action==='moment-start'){setTimeout(()=>done('test-'+crypto.randomUUID()),0);return}
  if(action==='moment-write'||action==='moment-cancel'){setTimeout(()=>done(true),0);return}
  if(action==='moment-share'||action==='moment-save'){setTimeout(()=>done({destination:action==='moment-share'?'share':'gallery'}),0);return}
  setTimeout(()=>fail('测试桥未模拟此项操作：'+action),0);
 }};
};
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.ROAMIND_QA_BROWSER,headless:true,args:['--no-sandbox']});try{const context=await browser.newContext({viewport:{width:360,height:780}});await context.addInitScript(bridge);const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.__ready&&RoamindAccount.authenticated);const token=await page.evaluate(()=>TravelTransfer.encode(TravelTransfer.snapshot('journey',{title:'朋友分享的完整安排',startDate:'2030-05-10',destinations:['沙溪'],routes:[],services:[],itinerary:{days:[{id:'d1',title:'慢游'}],entries:[{id:'e1',kind:'activity',dayId:'d1',refId:'',title:'走过古桥',time:'10:00',place:'玉津桥',note:'带水'},{id:'e2',kind:'activity',dayId:'',refId:'',title:'待定的手作',time:'',place:'沙溪',note:'等同行意见'}]}})));for(let i=0;i<2;i++){await page.evaluate(token=>RoamindShare.receive('roamind://share?data='+token),token);await page.locator('[data-receive]').click();await page.waitForFunction(()=>document.querySelector('[data-receive]')?.textContent==='查看我的行程');await page.locator('#ltClose').click();await page.waitForFunction(()=>!document.getElementById('ltDialog').open)}const report=await page.evaluate(()=>{const books=JourneyBooks.list().filter(b=>b.title==='朋友分享的完整安排');return {count:books.length,source:books[0].sourcePlan,html:RoamindShare.planHtml(books[0])}});assert.equal(report.count,1);assert.match(report.source,/^shared:[a-f0-9]{64}$/);assert.match(report.html,/待安排项目/);assert.match(report.html,/待定的手作/);assert.equal(errors.length,0);fs.writeFileSync(path.join(out,'share-import-results.json'),JSON.stringify({passed:2,checks:['same shared itinerary imported twice stays one book','HTML includes unscheduled entries'],errors},null,2));console.log('PASS share import deduplication and complete itinerary export');await context.close()}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);server.close();process.exitCode=1});
