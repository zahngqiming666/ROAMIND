// Actual staged client and real media decoder. Model/recognizer transport is
// explicitly synthetic; no provider credentials, microphone or live data used.
const {chromium}=require(process.env.ROAMIND_QA_PLAYWRIGHT||'playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const assets=path.resolve(process.env.ROAMIND_QA_ASSETS||'work/qa/assets'),out=path.resolve(process.env.ROAMIND_QA_OUT||'work/qa/companion-avatar');
const root=path.join(assets,'client'),report={synthetic_native_transport:true,results:[],pageErrors:[]};
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png','.ttf':'font/ttf','.woff2':'font/woff2','.mp4':'video/mp4'};
const server=http.createServer((req,res)=>{const name=new URL(req.url,'http://localhost').pathname,file=path.resolve(root,'.'+(name==='/'?'/index.html':decodeURIComponent(name)));if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res);});
function bridge(){
 window.__ready=false;window.__generations=[];window.__speechCalls=[];window.__stopCount=0;window.__hidden=false;
 Object.defineProperty(document,'hidden',{configurable:true,get:()=>window.__hidden});
 window.__delta=(index,text)=>window.youXinDelta(window.__generations[index].args[2],text);
 window.__finish=(index,ok=true)=>window.roamindResult(window.__generations[index].id,ok,ok?{provider:'deepseek'}:'【合成断网】连接中断');
 window.__speechEvent=(status,extra={})=>window.dispatchEvent(new CustomEvent('roamind:speech',{detail:{sessionId:window.__speechId,status,...extra}}));
 window.AndroidClient={profile:()=>JSON.stringify({base:'',demo:true,demoSigned:true,signed:false,name:'头像生命周期测试',fixed:false}),ready(){window.__ready=true;},reloadProfile(){},stopAdvice(){window.__stopCount++;},request(id,action,json){
  const args=JSON.parse(json),ok=value=>setTimeout(()=>window.roamindResult(id,true,value),0);
  if(action==='device-model'&&args[0]==='generate'){window.__generations.push({id,args});return;}
  if(action==='speech-input'){
   const [operation,payload={}]=args;window.__speechCalls.push({operation,payload});
   if(operation==='status'){ok({ok:true,available:true,onDevice:true,permission:'granted'});return;}
   if(operation==='prepare'){ok({ok:true,available:true,onDevice:true,status:'prepared',permission:'granted',sessionId:payload.sessionId});return;}
   if(operation==='start'){window.__speechId=payload.sessionId;ok({ok:true,available:true,onDevice:true,sessionId:payload.sessionId});setTimeout(()=>window.__speechEvent('listening'),10);return;}
   if(operation==='stop'){ok({ok:true});setTimeout(()=>window.__speechEvent('processing',{released:true}),10);return;}
   ok({ok:true});return;
  }
  ok(action==='legacy'?{books:[],moments:[]}:action==='device-model'?{has_key:true,provider:'deepseek',memory_consent:false}:action==='reminder-apps'?[]:true);
 }};
}
const state=(page,value)=>page.waitForFunction(value=>document.querySelector('.yx-portrait')?.dataset.avatarState===value,value);
const idleVideo=page=>page.waitForFunction(()=>{const v=document.querySelector('.yx-portrait video');return v?.paused&&!v.hasAttribute('src');});
async function open(page){await page.locator('#ask').click();await state(page,'idle');await page.locator('[name=consent]').check();}
async function send(page,text='请帮我安排一段轻松的周末。'){const index=await page.evaluate(()=>window.__generations.length);await page.locator('.yx-composer textarea').fill(text);await page.locator('.yx-send').click();await page.waitForFunction(index=>window.__generations.length>index,index);await state(page,'thinking');return index;}
const plan={intent:'plan_trip',action_draft:{draft_id:'avatar-plan',draft_type:'itinerary_patch',summary_title:'两天慢行',diff_preview:['古城与湖边'],payload:{operation:'create',plan:{title:'大理两天慢行',destinations:['大理'],startDate:'2031-06-03',itinerary:{days:[{id:'day-1',title:'古城慢走'},{id:'day-2',title:'湖边留白'}],entries:[{id:'walk-1',dayId:'day-1',kind:'activity',refId:'',title:'古城散步',place:'大理',time:'15:00',note:'给休息留一点时间',leg:''},{id:'walk-2',dayId:'day-2',kind:'activity',refId:'',title:'湖边散步',place:'洱海',time:'09:00',note:'出发前核实交通',leg:''}]}}}},card_slots:[]};
(async()=>{
 fs.mkdirSync(out,{recursive:true});await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,executablePath:process.env.ROAMIND_QA_BROWSER,args:['--no-sandbox','--disable-dev-shm-usage']});
 async function run(name,work,viewport={width:390,height:844}){
  const context=await browser.newContext({viewport,reducedMotion:'no-preference'});await context.addInitScript(bridge);const page=await context.newPage();page.setDefaultTimeout(12000);page.on('pageerror',error=>report.pageErrors.push({name,message:error.message}));
  try{await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.__ready&&!document.documentElement.hasAttribute('data-roamind-boot'));await work(page);report.results.push({name,pass:true});console.log('PASS '+name);}
  catch(error){report.results.push({name,pass:false,error:error.stack});console.error('FAIL '+name+': '+error.message);await page.screenshot({path:path.join(out,name+'-FAILED.png')}).catch(()=>{});}
  finally{await context.close();}
 }
 try{
  await run('real-stream-and-plan-acknowledgment',async page=>{
   const entry=await page.locator('#ask').boundingBox();assert.ok(entry.width>=44&&entry.height>=44);assert.match(await page.locator('#ltAIIcon').getAttribute('src'),/youxin-avatar\.png$/);
   await open(page);await page.waitForFunction(()=>{const v=document.querySelector('.yx-portrait video');return v&&!v.paused&&v.readyState>=2&&!v.hidden;});
   assert.equal((await page.locator('.yx-portrait').boundingBox()).width,84);await page.screenshot({path:path.join(out,'avatar-idle-390.png')});
   await page.locator('.yx-composer textarea').focus();await state(page,'listening');const i=await send(page,'请帮我规划大理两天的路线。');
   await page.evaluate(i=>window.__delta(i,'<think>内部推演不应显示'),i);await state(page,'thinking');
   await page.evaluate(i=>window.__delta(i,'</think>每天留一点空白。'),i);await state(page,'responding');
   await page.evaluate(({i,plan})=>{window.__delta(i,'\n---JSON_PAYLOAD---\n'+JSON.stringify(plan));window.__finish(i);},{i,plan});await state(page,'aha');
   await page.waitForFunction(()=>document.querySelector('.yx-portrait video')?.currentTime>1.6);await page.screenshot({path:path.join(out,'avatar-aha-390.png')});
   assert.equal(await page.locator('.yx-thread video').count(),0,'transcript icons must not each decode an animation');assert.match(await page.locator('.yx-avatar').last().getAttribute('src'),/youxin-avatar\.png$/);
   await state(page,'idle');
  });
  await run('stop-failure-retry-exit-and-reentry',async page=>{
   await open(page);const old=await send(page);await page.locator('[data-stop]').click();await state(page,'idle');assert.equal(await page.evaluate(()=>window.__stopCount),1);
   const next=await send(page,'重新安排一下');await page.evaluate(old=>{window.__delta(old,'迟到的旧答案');window.__finish(old);},old);await state(page,'thinking');
   await page.evaluate(next=>window.__finish(next,false),next);await state(page,'idle');assert.match(await page.locator('.yx-status').innerText(),/连接中断/);
   const closing=await send(page,'再试一遍');await page.evaluate(()=>window.__oldVideo=document.querySelector('.yx-portrait video'));
   await page.locator('#ltClose').click();await page.locator('.yx-chat').waitFor({state:'detached'});assert.equal(await page.evaluate(()=>window.__oldVideo.paused&&!window.__oldVideo.hasAttribute('src')),true);
   await page.evaluate(closing=>{window.__delta(closing,'离开后不能回来的文字');window.__finish(closing);},closing);await open(page);await state(page,'idle');assert.equal(await page.locator('.yx-portrait video').count(),1);
   await page.screenshot({path:path.join(out,'avatar-reentry-390.png')});
  });
  await run('visibility-and-reduced-motion-release-the-decoder',async page=>{
   await open(page);const i=await send(page);await page.evaluate(()=>{window.__hidden=true;document.dispatchEvent(new Event('visibilitychange'));});await idleVideo(page);
   await page.evaluate(({i,plan})=>{window.__delta(i,'这里是可编辑的行程。\n---JSON_PAYLOAD---\n'+JSON.stringify(plan));window.__finish(i);},{i,plan});
   await page.waitForFunction(()=>document.querySelector('.yx-chat').dataset.busy==='false');await page.evaluate(()=>{window.__hidden=false;document.dispatchEvent(new Event('visibilitychange'));});await state(page,'idle');
   await page.emulateMedia({reducedMotion:'reduce'});await idleVideo(page);await page.locator('.yx-composer textarea').focus();await state(page,'listening');await idleVideo(page);
   await page.screenshot({path:path.join(out,'avatar-reduced-motion-390.png')});await page.emulateMedia({reducedMotion:'no-preference'});await page.waitForFunction(()=>!document.querySelector('.yx-portrait video').paused);
  });
  await run('real-recognizer-events-drive-listening-and-transcribing',async page=>{
   await open(page);await page.locator('.yx-voice-toggle').click();await page.locator('.yx-hold-to-talk').focus();await page.keyboard.down('Space');await state(page,'listening');assert.equal(await page.locator('[data-avatar-status]').innerText(),'正在听你说');
   await page.keyboard.up('Space');await state(page,'thinking');assert.equal(await page.locator('[data-avatar-status]').innerText(),'正在转成文字');
   await page.evaluate(()=>window.__speechEvent('final',{text:'这段文字还要由我确认'}));await state(page,'listening');assert.equal(await page.locator('.yx-composer textarea').inputValue(),'这段文字还要由我确认');assert.equal(await page.evaluate(()=>window.__generations.length),0);
   await page.locator('.yx-voice-toggle').click();await page.locator('.yx-hold-to-talk').focus();await page.keyboard.down('Space');await state(page,'listening');await page.evaluate(()=>{window.__hidden=true;document.dispatchEvent(new Event('visibilitychange'));});await idleVideo(page);assert.ok(await page.evaluate(()=>window.__speechCalls.some(x=>x.operation==='cancel')));await page.keyboard.up('Space');
  });
  await run('blocked-media-keeps-a-readable-static-avatar',async page=>{
   await page.route('**/art/youxin-avatar/*.mp4',route=>route.abort());await open(page);await idleVideo(page);assert.equal(await page.locator('.yx-portrait img').evaluate(img=>img.complete&&img.naturalWidth===1254),true);
   await send(page);await state(page,'thinking');await idleVideo(page);await page.locator('[data-stop]').click();await state(page,'idle');
  });
  await run('compact-screen-keeps-input-and-controls-usable',async page=>{
   await open(page);const metrics=await page.evaluate(()=>{const box=selector=>{const r=document.querySelector(selector).getBoundingClientRect();return {width:r.width,height:r.height,bottom:r.bottom};};return {avatar:box('.yx-portrait'),input:box('.yx-composer textarea'),scroll:box('.yx-scroll'),overflow:document.documentElement.scrollWidth>innerWidth,buttons:[...document.querySelectorAll('.yx-tools nav button')].map(b=>({width:b.getBoundingClientRect().width,height:b.getBoundingClientRect().height}))};});
   assert.equal(metrics.overflow,false);assert.equal(metrics.avatar.width,42);assert.ok(metrics.input.bottom<=450&&metrics.input.height>=48);assert.ok(metrics.scroll.height>=100);assert.ok(metrics.buttons.every(b=>b.width>=44&&b.height>=44));
   await page.screenshot({path:path.join(out,'avatar-compact-320.png')});report.compact=metrics;
  },{width:320,height:450});
 }finally{await browser.close();await new Promise(r=>server.close(r));fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({passed:report.results.filter(x=>x.pass).length,total:report.results.length,pageErrors:report.pageErrors}));if(report.results.some(x=>!x.pass)||report.pageErrors.length)process.exitCode=1;}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
