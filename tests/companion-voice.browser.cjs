// Actual packaged/staged frontend. Model, account and speech transports are explicit fixtures.
const {chromium}=require(process.env.ROAMIND_QA_PLAYWRIGHT||'playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const source=path.resolve(__dirname,'../android/client');
const assets=path.resolve(process.env.ROAMIND_QA_ASSETS||path.join(__dirname,'../work/qa/assets'));
const out=path.resolve(process.env.ROAMIND_QA_OUT||path.join(__dirname,'../work/qa/companion-voice'));
const report={assets,synthetic_native_transport:true,results:[],measurements:[],pageErrors:[]};
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.ttf':'font/ttf','.mp4':'video/mp4','.m4a':'audio/mp4','.wav':'audio/wav'};
const server=http.createServer((req,res)=>{try{const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname),base=name.startsWith('/journal/')?assets:path.join(assets,'client'),file=path.resolve(base,'.'+(name==='/'?'/index.html':name));if(!file.startsWith(base+path.sep))throw Error('path');const data=fs.readFileSync(file);res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);}catch{res.writeHead(404);res.end();}});
function bridge(remote){
 window.__ready=false;window.__calls=[];window.__historyDelay=20;window.__chooseDelay=20;window.__generations=[];window.__speechRequests=[];window.__speech={available:true,onDevice:true,permission:'granted',statusDelay:0};window.__speechSessions={};window.__prepareRequests=[];window.__speechStatusQueue=[];
 window.__emitSpeech=(sessionId,status,extra={})=>window.dispatchEvent(new CustomEvent('roamind:speech',{detail:{sessionId,status,...extra}}));
 window.__engineEnded=sessionId=>window.__emitSpeech(sessionId,'processing',{released:!!window.__speechSessions[sessionId]?.released,waitingForRelease:!window.__speechSessions[sessionId]?.released});
 window.__engineResult=(sessionId,text)=>{const s=window.__speechSessions[sessionId];if(!s)return;s.text=text;if(s.released)window.__emitSpeech(sessionId,'final',{text,released:true});else{window.__emitSpeech(sessionId,'partial',{text,released:false});window.__engineEnded(sessionId);}};
 window.__grantPrepare=(index,ok=true)=>{const p=window.__prepareRequests[index];if(ok)window.__speech.permission='granted';window.roamindResult(p.id,true,ok?{ok:true,available:true,onDevice:true,status:'prepared',permission:'granted',sessionId:p.sessionId}:{ok:false,code:'permission_denied',fallback:'text',message:'麦克风未获允许，可以继续打字。',sessionId:p.sessionId});};
 window.AndroidClient={profile:()=>JSON.stringify({base:'',demo:true,demoSigned:!remote,signed:remote,owner:remote?'qa-owner':'',name:'语音交互测试',fixed:false}),ready(){window.__ready=true;},reloadProfile(){},stopAdvice(){},request(id,action,json){
  const args=JSON.parse(json);window.__calls.push({id,action,args});const ok=value=>window.roamindResult(id,true,value);
  if(action==='legacy'){setTimeout(()=>ok({books:[],moments:[]}),0);return;}
  if(action==='speech-input'){
   const [operation,payload={}]=args,sessionId=payload.sessionId;window.__speechRequests.push({id,operation,payload});
   if(operation==='status'){const reply={ok:true,...window.__speech,...window.__speechStatusQueue.shift(),maxDurationMs:60000};if(window.__speechNeverReply)return;setTimeout(()=>ok(reply),reply.statusDelay);return;}
   if(operation==='prepare'){window.__prepareRequests.push({id,sessionId});return;}
   if(operation==='start'){window.__speechSessions[sessionId]={released:false,text:null};setTimeout(()=>{ok({ok:true,available:true,onDevice:true,sessionId,...window.__speechStartReply});if(!window.__speechStartReply)window.__emitSpeech(sessionId,'listening',{onDevice:true,released:false});},0);return;}
   if(operation==='stop'){const s=window.__speechSessions[sessionId];if(s)s.released=true;setTimeout(()=>{ok({ok:true,sessionId,status:'processing'});window.__emitSpeech(sessionId,'processing',{released:true,waitingForRelease:false});if(s&&s.text!==null)window.__emitSpeech(sessionId,'final',{text:s.text,released:true});},0);return;}
   if(operation==='cancel'){setTimeout(()=>{ok({ok:true,sessionId});window.__emitSpeech(sessionId,'cancelled');},0);return;}
  }
  if(action==='device-model'&&args[0]==='generate'||action==='companion-stream'){
   const turn=action==='device-model'?args[2]:args[1];window.__generations.push({id,action,args});setTimeout(()=>{window.youXinDelta(turn,'【测试回复】\n'+Array.from({length:20},(_,i)=>'第 '+(i+1)+' 段，留一些时间，慢慢看路上的风景。').join('\n\n'));ok({provider:'deepseek'});},15);return;
  }
  if(action==='device-model'){setTimeout(()=>ok({provider:'deepseek',has_key:true,memory_consent:false}),0);return;}
  if(action==='companion-api'){
   const [method,url]=args;
   if(url==='/companion/settings'){setTimeout(()=>ok({provider:'deepseek',has_key:true,memory_consent:false}),0);return;}
   if(method==='POST'&&url==='/ai/conversations'){setTimeout(()=>ok({item:{id:'voice-room'}}),0);return;}
   if(method==='PATCH'){setTimeout(()=>ok({item:{model_consent:args[2].model_consent}}),0);return;}
   if(url==='/ai/conversations'){setTimeout(()=>ok({items:[{id:'other-room',journey_title:'另一段会话'}]}),window.__historyDelay);return;}
   if(url.startsWith('/ai/conversations/')){setTimeout(()=>ok({item:{id:'other-room',model_consent:false},messages:[{role:'user',content:'不该迟到切换的另一段会话'},{role:'assistant',content:'另一段回答'}]}),window.__chooseDelay);return;}
  }
  setTimeout(()=>ok(true),0);
 }};
}
const settle=page=>page.evaluate(async()=>{await document.fonts.ready;await Promise.allSettled(document.getAnimations().filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished));});
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
(async()=>{
 fs.mkdirSync(out,{recursive:true});await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.ROAMIND_QA_BROWSER,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 async function run(name,work,{width=320,height=450,remote=false}={}){
  if(process.env.ROAMIND_QA_ONLY&&!process.env.ROAMIND_QA_ONLY.split(',').some(prefix=>name.startsWith(prefix)))return;
  const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',hasTouch:true});await context.addInitScript(bridge,remote);const page=await context.newPage();page.setDefaultTimeout(8000);page.on('pageerror',e=>report.pageErrors.push({name,message:e.message}));
  try{await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.__ready);if(!await page.evaluate(()=>!!window.VoiceInputProvider))await page.addScriptTag({path:path.join(source,'voice-input-provider.js')});await page.addStyleTag({path:path.join(source,'youyou-voice.css')});await page.locator('#ask').click();await settle(page);await work(page);report.results.push({name,pass:true});console.log('PASS '+name);}
  catch(e){report.results.push({name,pass:false,error:e.stack});console.log('FAIL '+name+': '+e.message);await page.screenshot({path:path.join(out,name+'-FAILED.png')}).catch(()=>{});}
  finally{await context.close();}
 }
 async function makeRoom(page){await page.locator('.yx-composer [name=consent]').check();await page.locator('.yx-composer textarea').fill('陪我慢慢想想下一程。');await page.locator('.yx-send').click();await page.waitForFunction(()=>window.__generations.length===1&&document.querySelector('.yx-chat')?.dataset.busy==='false');await page.locator('.yx-composer textarea').fill('还没发出的手写草稿');await page.locator('.yx-scroll').evaluate(e=>e.scrollTop=70);await delay(80);return page.locator('.yx-scroll').evaluate(e=>e.scrollTop);}
 async function voiceMode(page){if(await page.locator('.yx-composer').getAttribute('data-input-mode')!=='voice')await page.locator('.yx-voice-toggle').click();}
 async function press(page){await voiceMode(page);const box=await page.locator('.yx-hold-to-talk').boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2,count=await page.evaluate(()=>window.__speechRequests.filter(r=>r.operation==='start').length);await page.mouse.move(x,y);await page.mouse.down();await page.waitForFunction(count=>window.__speechRequests.filter(r=>r.operation==='start').length>count&&document.querySelector('.yx-composer').dataset.voiceState==='listening',count);const id=await page.evaluate(()=>window.__speechRequests.filter(r=>r.operation==='start').at(-1).payload.sessionId);return {id,x,y};}
 const draft=page=>page.locator('.yx-composer textarea').inputValue();
 const event=(page,id,status,extra={})=>page.evaluate(({id,status,extra})=>window.__emitSpeech(id,status,extra),{id,status,extra});
 const idle=page=>page.waitForFunction(()=>document.querySelector('.yx-composer').dataset.voiceState==='idle');
 try{
  for(const remote of [false,true])await run('history-close-returns-to-same-chat-'+(remote?'account':'local'),async page=>{
   const top=await makeRoom(page);await page.locator('[data-history]').click();await page.locator('.yx-history').waitFor();await page.locator('#ltClose').click();await settle(page);await delay(180);
   const restored=await page.evaluate(()=>({chat:!!document.querySelector('.yx-chat'),open:document.querySelector('#ltDialog').open,draft:document.querySelector('.yx-composer textarea')?.value,top:document.querySelector('.yx-scroll')?.scrollTop,user:document.querySelector('.yx-user')?.textContent}));report.measurements.push({name:'history-close-'+remote,beforeTop:top,...restored});assert.equal(restored.chat,true);assert.equal(restored.open,true);assert.equal(restored.draft,'还没发出的手写草稿');assert.equal(restored.user,'陪我慢慢想想下一程。');assert.ok(Math.abs(restored.top-top)<2);await page.screenshot({path:path.join(out,'history-return-'+(remote?'account':'local')+'.png')});
  },{remote});
  await run('empty-composer-has-no-reserved-status-space',async page=>{
   const size=await page.evaluate(()=>{const get=selector=>{const e=document.querySelector(selector),b=e.getBoundingClientRect();return {height:b.height,width:b.width,top:b.top,bottom:b.bottom,text:e.textContent,display:getComputedStyle(e).display};};return {composer:get('.yx-composer'),status:get('.yx-status'),consent:get('.yx-check'),input:get('.yx-composer textarea'),reading:get('.yx-scroll')};});report.measurements.push({name:'empty-composer',...size});assert.equal(size.status.height,0);assert.ok(size.composer.height<=116);assert.ok(size.consent.height>=44);await page.screenshot({path:path.join(out,'compact-composer-320.png')});
  });
  for(const remote of [false,true])await run('history-all-dismissals-stay-local-'+(remote?'account':'local'),async page=>{
   const top=await makeRoom(page);
   for(const action of ['back','escape','android','backdrop']){
    await page.locator('[data-history]').click();await page.locator('.yx-history').waitFor();
    if(action==='back')await page.locator('#sheetBack').click();else if(action==='escape')await page.keyboard.press('Escape');else if(action==='android')await page.evaluate(()=>window.clientBack());else await page.mouse.click(4,4);
    await settle(page);assert.equal(await page.locator('.yx-chat').count(),1,action);assert.equal(await draft(page),'还没发出的手写草稿');assert.ok(Math.abs(await page.locator('.yx-scroll').evaluate(e=>e.scrollTop)-top)<2,action+' restores reading');
   }
   if(remote){await page.locator('[data-history]').click();await page.locator('.yx-history-entry').click();await page.locator('.yx-chat').waitFor();assert.equal(await draft(page),'还没发出的手写草稿');assert.equal(await page.locator('.yx-user').textContent(),'陪我慢慢想想下一程。');assert.equal(await page.evaluate(()=>window.__calls.filter(c=>c.action==='companion-api'&&String(c.args[1]).startsWith('/ai/conversations')).length),0,'signed-in account history also stays local');}
   await page.locator('#ltClose').click();await settle(page);assert.equal(await page.locator('#ltDialog').evaluate(e=>e.open),false,'closing the restored chat really leaves the chat');
  },{remote});
  await run('voice-hold-release-only-appends-draft-without-consent-or-send',async page=>{
   await page.locator('.yx-composer textarea').fill('我已经写好的草稿');await voiceMode(page);assert.match(await page.locator('.yx-voice-privacy').innerText(),/仅使用手机端侧/);assert.equal(await page.evaluate(()=>window.__speechRequests.length),0);await page.screenshot({path:path.join(out,'voice-ready-320.png')});
   const s=await press(page);await event(page,s.id,'partial',{text:'中间候选'});assert.equal(await page.locator('[data-voice-partial]').innerText(),'中间候选');assert.equal(await draft(page),'我已经写好的草稿');await page.screenshot({path:path.join(out,'voice-listening-320.png')});await page.mouse.up();await page.waitForFunction(()=>document.querySelector('.yx-composer').dataset.voiceState==='transcribing');assert.equal(await draft(page),'我已经写好的草稿');await page.screenshot({path:path.join(out,'voice-transcribing-320.png')});await event(page,s.id,'final',{text:'这次想去湖边慢慢走。'});await idle(page);
   assert.equal(await draft(page),'我已经写好的草稿\n这次想去湖边慢慢走。');assert.equal(await page.locator('.yx-composer').getAttribute('data-input-mode'),'text');assert.equal(await page.locator('[name=consent]').isChecked(),false);assert.equal(await page.evaluate(()=>window.__generations.length),0);assert.equal(await page.locator('.yx-message--user').count(),0);await page.screenshot({path:path.join(out,'voice-draft-confirm-320.png')});
  });
  await run('voice-slide-cancel-and-transcribing-cancel-reject-late-results',async page=>{
   await page.locator('.yx-composer textarea').fill('原草稿保持原样');let s=await press(page);await page.mouse.move(s.x,s.y-80);assert.equal(await page.locator('.yx-hold-to-talk').getAttribute('data-cancel'),'true');await page.screenshot({path:path.join(out,'voice-slide-cancel-320.png')});await page.mouse.up();await idle(page);await event(page,s.id,'final',{text:'取消后不能回来'});assert.equal(await draft(page),'原草稿保持原样');assert.equal(await page.evaluate(()=>window.__speechRequests.filter(r=>r.operation==='stop').length),0);
   const old=s.id;s=await press(page);await event(page,old,'final',{text:'旧会话不该污染新录音'});await page.mouse.up();await page.locator('[data-voice-cancel]').click();await idle(page);await event(page,s.id,'final',{text:'取消转写后不能回来'});assert.equal(await draft(page),'原草稿保持原样');assert.equal(await page.evaluate(()=>window.__generations.length),0);
  });
  await run('voice-permission-grant-never-starts-without-a-new-hold',async page=>{
   await page.evaluate(()=>window.__speech.permission='prompt');await voiceMode(page);const box=await page.locator('.yx-hold-to-talk').boundingBox();await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await page.waitForFunction(()=>window.__prepareRequests.length===1);await page.mouse.up();assert.equal(await page.locator('.yx-composer').getAttribute('data-voice-state'),'preparing');await page.evaluate(()=>window.__grantPrepare(0));await idle(page);assert.equal(await page.evaluate(()=>window.__speechRequests.filter(r=>r.operation==='start').length),0);assert.equal(await draft(page),'');assert.equal(await page.locator('[name=consent]').isChecked(),false);
   const s=await press(page);await page.mouse.up();await event(page,s.id,'final',{text:'重新按住后才产生的文字'});await idle(page);assert.equal(await draft(page),'重新按住后才产生的文字');
   await page.evaluate(()=>window.__speech.permission='prompt');await voiceMode(page);const b=await page.locator('.yx-hold-to-talk').boundingBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.waitForFunction(()=>window.__prepareRequests.length===2);await page.evaluate(()=>window.__grantPrepare(1,false));await idle(page);await page.mouse.up();assert.match(await page.locator('.yx-status').innerText(),/未获允许/);assert.equal(await draft(page),'重新按住后才产生的文字');
  });
  await run('voice-grant-while-held-and-slow-status-release-do-not-start-recording',async page=>{
   await page.locator('.yx-composer textarea').fill('授权前的原稿');await page.evaluate(()=>window.__speech.permission='prompt');await voiceMode(page);let b=await page.locator('.yx-hold-to-talk').boundingBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.waitForFunction(()=>window.__prepareRequests.length===1);await page.evaluate(()=>window.__grantPrepare(0));await idle(page);assert.match(await page.locator('.yx-status').innerText(),/重新按住/);assert.equal(await page.evaluate(()=>window.__speechRequests.filter(r=>r.operation==='start').length),0);await page.mouse.up();assert.equal(await draft(page),'授权前的原稿');
   await page.evaluate(()=>window.__speech.statusDelay=160);b=await page.locator('.yx-hold-to-talk').boundingBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.waitForFunction(()=>document.querySelector('.yx-composer').dataset.voiceState==='checking');await page.mouse.up();await idle(page);await delay(220);assert.equal(await page.evaluate(()=>window.__speechRequests.filter(r=>r.operation==='start').length),0);assert.equal(await draft(page),'授权前的原稿');
   await page.evaluate(()=>window.__speech.statusDelay=0);const s=await press(page);await page.mouse.up();await event(page,s.id,'final',{text:'再次按住得到的文字'});await idle(page);assert.equal(await draft(page),'授权前的原稿\n再次按住得到的文字');assert.equal(await page.evaluate(()=>window.__generations.length),0);assert.equal(await page.locator('[name=consent]').isChecked(),false);
  });
  await run('voice-auto-stop-allows-final-but-armed-cancel-discards-it',async page=>{
   await page.locator('.yx-composer textarea').fill('最长录音前的草稿');let s=await press(page);await event(page,s.id,'processing',{released:true,waitingForRelease:false,autoStop:true});await page.waitForFunction(()=>document.querySelector('.yx-composer').dataset.voiceState==='transcribing');assert.equal(await draft(page),'最长录音前的草稿');await event(page,s.id,'final',{text:'自动结束的文字',released:true,autoStop:true});await idle(page);await page.mouse.up();assert.equal(await draft(page),'最长录音前的草稿\n自动结束的文字');
   s=await press(page);await page.mouse.move(s.x,s.y-80);await event(page,s.id,'processing',{released:true,waitingForRelease:false,autoStop:true});await idle(page);await event(page,s.id,'final',{text:'上滑取消的文字不能回填',released:true,autoStop:true});await page.mouse.up();assert.equal(await draft(page),'最长录音前的草稿\n自动结束的文字');assert.equal(await page.evaluate(()=>window.__generations.length),0);
  });
  for(const early of ['ended','result'])await run('voice-system-early-'+early+'-still-requires-release',async page=>{
   await page.locator('.yx-composer textarea').fill('旧草稿');const s=await press(page);
   await page.evaluate(({id,early})=>early==='ended'?window.__engineEnded(id):window.__engineResult(id,'系统提前结束得到的完整候选'),{id:s.id,early});assert.equal(await page.locator('.yx-composer').getAttribute('data-voice-state'),'holding');assert.equal(await page.locator('.yx-hold-to-talk').isDisabled(),false);assert.equal(await draft(page),'旧草稿');assert.equal(await page.evaluate(()=>window.__speechRequests.filter(r=>r.operation==='stop').length),0);await page.screenshot({path:path.join(out,'voice-early-'+early+'-held.png')});
   await page.mouse.up();await page.waitForFunction(()=>window.__speechRequests.some(r=>r.operation==='stop'));
   if(early==='ended')await page.evaluate(id=>window.__engineResult(id,'静音后松手得到的完整结果'),s.id);await idle(page);assert.match(await draft(page),/^旧草稿\n/);assert.equal(await page.evaluate(()=>window.__generations.length),0);
  });
  await run('voice-early-candidate-can-slide-cancel-and-final-cannot-bypass-hold',async page=>{
   await page.locator('.yx-composer textarea').fill('只保留这句');let s=await press(page);await page.evaluate(id=>window.__engineResult(id,'不该自动回填的候选'),s.id);await page.mouse.move(s.x,s.y-80);await page.mouse.up();await idle(page);await event(page,s.id,'final',{text:'很晚才来的最终文字'});assert.equal(await draft(page),'只保留这句');
   s=await press(page);await event(page,s.id,'final',{text:'违规提前到达的最终事件'});assert.equal(await draft(page),'只保留这句');assert.equal(await page.locator('.yx-hold-to-talk').isDisabled(),false);await page.locator('[data-voice-cancel]').dispatchEvent('click');await page.mouse.up();await idle(page);assert.equal(await draft(page),'只保留这句');
  });
  await run('voice-keyboard-and-screen-reader-actions-have-explicit-stop-and-cancel',async page=>{
   await voiceMode(page);await page.locator('.yx-hold-to-talk').focus();await page.keyboard.down('Space');await page.waitForFunction(()=>document.querySelector('.yx-composer').dataset.voiceState==='listening');const id=await page.evaluate(()=>window.__speechRequests.filter(r=>r.operation==='start').at(-1).payload.sessionId);await page.keyboard.up('Space');await event(page,id,'final',{text:'键盘按住生成的草稿'});await idle(page);assert.equal(await draft(page),'键盘按住生成的草稿');
   await voiceMode(page);await delay(520);await page.locator('.yx-hold-to-talk').dispatchEvent('click',{detail:0});await page.waitForFunction(()=>document.querySelector('.yx-composer').dataset.voiceState==='listening');await page.locator('.yx-hold-to-talk').dispatchEvent('click',{detail:0});await page.waitForFunction(()=>document.querySelector('.yx-composer').dataset.voiceState==='transcribing');await page.keyboard.press('Escape');await idle(page);assert.equal(await page.locator('#ltDialog').evaluate(e=>e.open),true);assert.equal(await draft(page),'键盘按住生成的草稿');assert.equal(await page.evaluate(()=>window.__generations.length),0);
  });
  await run('voice-pointer-loss-background-history-and-input-change-cancel',async page=>{
   await page.locator('.yx-composer textarea').fill('不能被晚到内容替换');
   for(const reason of ['pointercancel','lostpointercapture','blur','background','input']){
    const s=await press(page);
    if(reason==='pointercancel'||reason==='lostpointercapture')await page.locator('.yx-hold-to-talk').dispatchEvent(reason,{pointerId:1,isPrimary:true});
    else if(reason==='blur')await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
    else if(reason==='background')await page.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden;});
    else await page.evaluate(()=>{const input=document.querySelector('.yx-composer textarea');input.dispatchEvent(new Event('input',{bubbles:true}));});
    await idle(page);await page.mouse.up();await event(page,s.id,'final',{text:'取消后的迟到结果'});assert.equal(await draft(page),'不能被晚到内容替换',reason);
   }
   const s=await press(page);await page.mouse.up();await page.locator('[data-history]').click();await page.locator('#ltClose').click();await event(page,s.id,'final',{text:'从历史页返回后不能写入'});assert.equal(await draft(page),'不能被晚到内容替换');assert.equal(await page.locator('.yx-composer').getAttribute('data-voice-state'),'idle');
  });
  await run('voice-empty-too-long-and-unavailable-preserve-the-original-draft',async page=>{
   await page.locator('.yx-composer textarea').fill('原来的文字');for(const text of ['  ','长'.repeat(await page.locator('.yx-composer textarea').evaluate(e=>e.maxLength))]){const s=await press(page);await page.mouse.up();await event(page,s.id,'final',{text});await idle(page);assert.equal(await draft(page),'原来的文字');assert.equal(await page.locator('.yx-status').getAttribute('data-tone'),'error');}
   await page.evaluate(()=>window.__speech.available=false);const b=await page.locator('.yx-hold-to-talk').boundingBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await idle(page);await page.mouse.up();assert.match(await page.locator('.yx-status').innerText(),/不支持端侧语音/);assert.equal(await page.locator('.yx-composer').getAttribute('data-input-mode'),'text');assert.equal(await draft(page),'原来的文字');assert.equal(await page.locator('[name=consent]').isChecked(),false);
  });
  await run('voice-unverified-device-and-denied-permission-return-to-focused-text',async page=>{
   const original='不可用时也保留这段草稿';await page.locator('.yx-composer textarea').fill(original);
   assert.equal(await page.evaluate(()=>VoiceInputProvider.create().kind),'system-on-device');
   for(const state of [{available:false,onDevice:false},{available:true,onDevice:false,systemRecognitionAvailable:true},{available:true,onDevice:null},{available:true,onDevice:true,permission:'denied'}]){
    await page.evaluate(state=>window.__speech={permission:'granted',statusDelay:0,...state},state);await voiceMode(page);await page.locator('.yx-voice-tap').click();await page.waitForFunction(()=>document.querySelector('.yx-composer').dataset.inputMode==='text');
    assert.equal(await draft(page),original);assert.equal(await page.locator('.yx-composer textarea').evaluate(e=>document.activeElement===e),true);assert.equal(await page.locator('.yx-status').getAttribute('data-tone'),'neutral');assert.equal(await page.evaluate(()=>window.__speechRequests.filter(r=>r.operation==='start'||r.operation==='prepare').length),0);
   }
   assert.equal(await page.evaluate(()=>window.__generations.length),0);await page.screenshot({path:path.join(out,'voice-unavailable-focused-text-320.png')});
  });
  await run('voice-explicit-tap-start-end-displays-partial-and-keeps-hold-independent',async page=>{
   await page.locator('.yx-composer textarea').fill('先写下的文字');await voiceMode(page);const tap=page.locator('.yx-voice-tap');
   const size=await tap.boundingBox();assert.ok(size.width>=44&&size.height>=44);assert.equal(await tap.innerText(),'点按开始');await tap.click();await page.waitForFunction(()=>document.querySelector('.yx-composer').dataset.voiceState==='listening');
   const id=await page.evaluate(()=>window.__speechRequests.filter(r=>r.operation==='start').at(-1).payload.sessionId);assert.equal(await tap.innerText(),'点按结束');assert.equal(await page.locator('.yx-hold-to-talk').isDisabled(),true);
   await event(page,id,'partial',{text:'湖边的风很轻，<文字仍可编辑>。'});assert.equal(await page.locator('[data-voice-partial]').innerText(),'湖边的风很轻，<文字仍可编辑>。');assert.equal(await draft(page),'先写下的文字');
   await event(page,id,'final',{text:'点按结束后再补进草稿'});assert.equal(await draft(page),'先写下的文字');assert.equal(await tap.innerText(),'点按结束');assert.equal(await page.evaluate(()=>window.__speechRequests.filter(r=>r.operation==='start').length),1);
   const geometry=await page.locator('.yx-composer').evaluate(e=>({overflow:document.documentElement.scrollWidth>innerWidth,controls:[...e.querySelectorAll('button')].filter(b=>b.getClientRects().length).map(b=>{const r=b.getBoundingClientRect();return {left:r.left,right:r.right,width:r.width,height:r.height}})}));assert.equal(geometry.overflow,false);assert.ok(geometry.controls.every(r=>r.left>=0&&r.right<=320.5&&r.width>=44&&r.height>=44),JSON.stringify(geometry));report.measurements.push({name:'tap-partial-320',...geometry});await page.screenshot({path:path.join(out,'voice-tap-partial-320.png')});
   await tap.click();await idle(page);assert.equal(await draft(page),'先写下的文字\n点按结束后再补进草稿');assert.equal(await page.locator('.yx-composer textarea').evaluate(e=>document.activeElement===e),true);
   const s=await press(page);assert.equal(await tap.isDisabled(),true);await tap.dispatchEvent('click');assert.equal(await page.locator('.yx-composer').getAttribute('data-voice-state'),'listening');await page.mouse.up();await event(page,s.id,'final',{text:'按住与点按互不触发'});await idle(page);await delay(40);
   assert.equal(await page.evaluate(()=>window.__speechRequests.filter(r=>r.operation==='start').length),2);assert.equal(await page.evaluate(()=>window.__generations.length),0);assert.equal(await page.locator('[name=consent]').isChecked(),false);
   assert.equal(await page.evaluate(()=>window.__speechRequests.every(r=>Object.keys(r.payload).every(k=>['sessionId','language'].includes(k)))),true);
  },{height:640});
  await run('voice-language-and-native-timeout-errors-keep-draft-and-focus',async page=>{
   await page.locator('.yx-composer textarea').fill('语言错误前的原稿');
   for(const code of ['language_unavailable','start_timeout','result_timeout']){
    await voiceMode(page);await page.locator('.yx-voice-tap').click();await page.waitForFunction(()=>document.querySelector('.yx-composer').dataset.voiceState==='listening');const id=await page.evaluate(()=>window.__speechRequests.filter(r=>r.operation==='start').at(-1).payload.sessionId);
    await event(page,id,'partial',{text:'这个候选不能保留'});await event(page,id,'error',{code,message:'语音暂时不可用，可以继续打字。',fallback:'text',onDevice:true});await idle(page);await event(page,id,'final',{text:'故障后的迟到结果'});
    assert.equal(await page.locator('.yx-composer').getAttribute('data-input-mode'),'text');assert.equal(await page.locator('.yx-composer textarea').evaluate(e=>document.activeElement===e),true);assert.equal(await draft(page),'语言错误前的原稿');assert.equal(await page.locator('[data-voice-partial]').textContent(),'');
   }
   assert.equal(await page.evaluate(()=>window.__generations.length),0);
  });
  await run('voice-capability-recheck-and-unverified-start-never-continue',async page=>{
   await page.locator('.yx-composer textarea').fill('能力检查前的文字');await page.evaluate(()=>window.__speechStatusQueue=[{}, {onDevice:false,available:false,code:'on_device_unavailable'}]);await voiceMode(page);await page.locator('.yx-voice-tap').click();await page.waitForFunction(()=>document.querySelector('.yx-composer').dataset.inputMode==='text');assert.equal(await page.evaluate(()=>window.__speechRequests.filter(r=>r.operation==='start').length),0);
   await page.evaluate(()=>window.__speechStartReply={onDevice:false});await voiceMode(page);await page.locator('.yx-voice-tap').click();await page.waitForFunction(()=>document.querySelector('.yx-composer').dataset.inputMode==='text');assert.equal(await page.evaluate(()=>window.__speechRequests.filter(r=>r.operation==='start').length),1);const id=await page.evaluate(()=>window.__speechRequests.find(r=>r.operation==='start').payload.sessionId);assert.ok(await page.evaluate(id=>window.__speechRequests.some(r=>r.operation==='cancel'&&r.payload.sessionId===id),id));await event(page,id,'final',{text:'不可采纳的识别器结果'});assert.equal(await draft(page),'能力检查前的文字');assert.equal(await page.locator('.yx-composer textarea').evaluate(e=>document.activeElement===e),true);
  });
  await run('voice-tap-cancel-and-release-during-recheck-block-late-start',async page=>{
   await page.locator('.yx-composer textarea').fill('任何取消都留下这句');await page.evaluate(()=>window.__speechStatusQueue=[{}, {statusDelay:220}]);await voiceMode(page);await page.locator('.yx-voice-tap').click();await page.waitForFunction(()=>document.querySelector('.yx-composer').dataset.voiceState==='starting');await page.locator('.yx-voice-tap').click();await idle(page);await delay(260);assert.equal(await page.evaluate(()=>window.__speechRequests.filter(r=>r.operation==='start').length),0);
   await page.locator('.yx-voice-tap').click();await page.waitForFunction(()=>document.querySelector('.yx-composer').dataset.voiceState==='listening');let id=await page.evaluate(()=>window.__speechRequests.filter(r=>r.operation==='start').at(-1).payload.sessionId);await event(page,id,'partial',{text:'准备取消'});await page.locator('[data-voice-cancel]').click();await idle(page);await event(page,id,'final',{text:'取消后的迟到结果'});assert.equal(await draft(page),'任何取消都留下这句');
   await page.locator('.yx-voice-tap').click();await page.waitForFunction(()=>document.querySelector('.yx-composer').dataset.voiceState==='listening');id=await page.evaluate(()=>window.__speechRequests.filter(r=>r.operation==='start').at(-1).payload.sessionId);await page.locator('.yx-voice-toggle').click();await event(page,id,'final',{text:'切回文字后的迟到结果'});assert.equal(await draft(page),'任何取消都留下这句');assert.equal(await page.locator('.yx-composer textarea').evaluate(e=>document.activeElement===e),true);assert.equal(await page.evaluate(()=>window.__generations.length),0);
  });
  await run('voice-bridge-timeout-returns-to-text-and-ignores-late-status',async page=>{
   await page.locator('.yx-composer textarea').fill('无回调也不能丢失');await page.clock.install();await page.evaluate(()=>window.__speechNeverReply=true);await voiceMode(page);await page.locator('.yx-voice-tap').click();await page.waitForFunction(()=>window.__speechRequests.some(r=>r.operation==='status'));await page.clock.fastForward(12001);await page.waitForFunction(()=>document.querySelector('.yx-composer').dataset.inputMode==='text');
   assert.equal(await draft(page),'无回调也不能丢失');assert.equal(await page.locator('.yx-composer textarea').evaluate(e=>document.activeElement===e),true);await page.evaluate(()=>{window.__speechNeverReply=false;window.roamindResult(window.__speechRequests.find(r=>r.operation==='status').id,true,{ok:true,available:true,onDevice:true,permission:'granted'})});await page.clock.fastForward(100);assert.equal(await page.evaluate(()=>window.__speechRequests.filter(r=>r.operation==='start').length),0);assert.equal(await page.evaluate(()=>window.__generations.length),0);
  });
  await run('voice-permission-dialog-blur-still-reports-denial-without-late-start',async page=>{
   await page.locator('.yx-composer textarea').fill('权限弹窗前的原稿');await page.evaluate(()=>window.__speech.permission='prompt');await voiceMode(page);const b=await page.locator('.yx-hold-to-talk').boundingBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.waitForFunction(()=>window.__prepareRequests.length===1);await page.mouse.up();await page.evaluate(()=>window.dispatchEvent(new Event('blur')));assert.equal(await page.locator('.yx-composer').getAttribute('data-voice-state'),'preparing');await page.evaluate(()=>window.__grantPrepare(0,false));await idle(page);
   assert.equal(await page.locator('.yx-composer').getAttribute('data-input-mode'),'text');assert.equal(await page.locator('.yx-composer textarea').evaluate(e=>document.activeElement===e),true);assert.equal(await draft(page),'权限弹窗前的原稿');assert.equal(await page.evaluate(()=>window.__speechRequests.filter(r=>r.operation==='start').length),0);
   await page.evaluate(()=>window.__speech.permission='prompt');await voiceMode(page);await page.locator('.yx-voice-tap').click();await page.waitForFunction(()=>window.__prepareRequests.length===2);await page.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden;});await idle(page);await page.evaluate(()=>window.__grantPrepare(1));assert.equal(await draft(page),'权限弹窗前的原稿');assert.equal(await page.evaluate(()=>window.__speechRequests.filter(r=>r.operation==='start').length),0);
  });
 }finally{await browser.close();await new Promise(r=>server.close(r));fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({passed:report.results.filter(x=>x.pass).length,total:report.results.length,pageErrors:report.pageErrors}));if(report.results.some(x=>!x.pass)||report.pageErrors.length)process.exitCode=1;}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
