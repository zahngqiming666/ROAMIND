/* Phase 1: actual staged chat/settings UI and production aiRouter.
   Native configuration and streaming transport are synthetic. No real key,
   external provider request, native key store, or later-phase protocol is used. */
const {chromium}=require(process.env.ROAMIND_QA_PLAYWRIGHT||'playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const assets=path.resolve(process.env.ROAMIND_QA_ASSETS||'work/qa/assets'),out=path.resolve(process.env.ROAMIND_QA_OUT||'work/qa/youyou-router'),root=path.join(assets,'client');
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2','.ttf':'font/ttf','.mp4':'video/mp4','.wav':'audio/wav'};
const report={scope:'Production staged UI/router; synthetic native settings, save and streaming only. No real provider calls or credentials.',synthetic_native_transport:true,results:[],routes:[],pageErrors:[],blockedExternalRequests:[]};
const privateMarker=/TEST_ONLY_KEY_|ROUTER_PRIVATE_|【合成回复】/;
const server=http.createServer((req,res)=>{try{const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname),base=name.startsWith('/journal/')?assets:root,file=path.resolve(base,'.'+(name==='/'?'/index.html':name));if(!file.startsWith(base+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())throw Error('missing');res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});fs.createReadStream(file).pipe(res)}catch{res.writeHead(404).end()}});

function bridge(initial){
 const keys={deepseek:initial.deepseek?'TEST_ONLY_KEY_DEEPSEEK_INITIAL':'',qwen:initial.qwen?'TEST_ONLY_KEY_QWEN_INITIAL':''};
 const saved={providers:{deepseek:{base_url:'https://api.deepseek.com',model:'deepseek-flash'},qwen:{base_url:'https://dashscope.aliyuncs.com/compatible-mode/v1',text_model:'qwen-plus',vl_model:'qwen3-vl-plus'}},memory_consent:false};
 const settings=()=>({providers:Object.fromEntries(Object.entries(saved.providers).map(([p,value])=>[p,{...value,has_key:Boolean(keys[p])}])),memory_consent:saved.memory_consent,has_key:Object.values(keys).some(Boolean)});
 window.__routerReady=false;window.__routerBoot=crypto.randomUUID();window.__routerReloads=0;window.__routerGenerations=[];window.__routerSaves=[];window.__routerSettingsDelay=0;window.__routerSettingsReads=0;
 window.__routerFinish=index=>{const generation=window.__routerGenerations[index];window.youXinDelta(generation.turn,'【合成回复】已收到这条测试消息。');window.roamindResult(generation.id,true,{finish_reason:'stop',synthetic:true})};
 window.AndroidClient={
  profile:()=>JSON.stringify({base:'',demo:true,demoSigned:true,signed:false,name:'Phase 1 路由测试',fixed:false}),
  ready(){window.__routerReady=true},reloadProfile(){window.__routerReloads++},stopAdvice(){},
  request(id,action,json){
   const args=JSON.parse(json),done=(value,delay=0)=>setTimeout(()=>window.roamindResult(id,true,structuredClone(value)),delay);
   if(action==='device-model'){
    if(args[0]==='settings'){window.__routerSettingsReads++;return done(settings(),window.__routerSettingsDelay)}
    if(args[0]==='save'){
     const body=args[1];for(const [p,patch] of Object.entries(body.providers||{})){if(patch.remove_key)keys[p]='';if(patch.api_key)keys[p]=patch.api_key;for(const key of ['base_url','model','text_model','vl_model'])if(key in patch)saved.providers[p][key]=patch[key]}
     if('memory_consent' in body)saved.memory_consent=body.memory_consent;
     window.__routerSaves.push({providers:Object.keys(body.providers||{}),configured:Object.fromEntries(Object.entries(keys).map(([p,k])=>[p,Boolean(k)]))});return done(settings());
    }
    if(args[0]==='generate'){
     // Do not implement routing in the fake transport. The real aiRouter log
     // and the task sent here are the independent UI observations asserted below.
     const body=args[1];window.__routerGenerations.push({id,turn:args[2],task:body.task,consent:body.consent,hasImages:Boolean(body.images?.length),hasAudio:Boolean(body.audio||body.input_audio||body.audio_url),hasSecretField:JSON.stringify(body).includes('TEST_ONLY_KEY_')});return;
    }
    return done({});
   }
   if(action==='legacy')return done({books:[],moments:[]});
   if(action==='speech-input')return done({ok:true,available:false,permission:'denied'});
   if(action==='reminder-apps')return done([]);
   return done({items:[]});
  }
 };
}

const count=p=>p.evaluate(()=>window.__routerGenerations.length);
const input=p=>p.locator('.yx-composer textarea');
const prompts={chat:'今天过得好吗？ ROUTER_PRIVATE_CHAT',plan_trip:'帮我规划大理两天的行程。 ROUTER_PRIVATE_PLAN',pre_trip_summary:'请给我一份行前摘要。 ROUTER_PRIVATE_PRE',post_trip_summary:'请整理这次行后总结。 ROUTER_PRIVATE_POST'};
async function openChat(p){await p.locator('#ask').click();await p.locator('.yx-chat').waitFor();await p.locator('[name=consent]').check();await p.waitForFunction(()=>document.querySelector('.yx-chat')?.dataset.busy==='false'&&!document.querySelector('[name=consent]').disabled)}
async function openSettings(p){await p.locator('.yx-chat [data-settings]').click();await p.locator('.yy-settings').waitFor();await p.waitForFunction(()=>document.querySelector('.yy-settings')?.getAttribute('aria-busy')==='false'&&!document.querySelector('.yy-settings [data-save]').disabled)}
async function saveSettings(p){await p.locator('.yy-settings [data-save]').click();await p.waitForFunction(()=>document.querySelector('[data-settings-status]')?.dataset.tone==='success'&&document.querySelector('.yy-settings')?.getAttribute('aria-busy')==='false')}
async function returnToChat(p){await p.locator('#sheetBack').click();await p.locator('.yx-chat').waitFor();await p.waitForFunction(()=>document.querySelector('.yx-chat')?.dataset.busy==='false')}
async function finish(p,index){await p.evaluate(i=>window.__routerFinish(i),index);await p.waitForFunction(()=>document.querySelector('.yx-chat')?.dataset.busy==='false');assert.match(await p.locator('.yx-answer').last().innerText(),/合成回复/)}
async function send(p,name,task,provider,{fill=true}={}){
 const index=await count(p);if(fill)await input(p).fill(prompts[task]);await p.locator('.yx-send').click();await p.waitForFunction(i=>window.__routerGenerations.length===i+1,index);
 const generation=await p.evaluate(i=>window.__routerGenerations[i],index);assert.equal(generation.task,task);assert.equal(generation.consent,true);assert.equal(generation.hasImages,false);assert.equal(generation.hasAudio,false);assert.equal(generation.hasSecretField,false);
 const route=report.routes.filter(row=>row.case===name).at(-1);assert.ok(route,'the production router logs its selected route');assert.equal(route.task,task);assert.equal(route.provider,provider);assert.equal(route.model,provider==='deepseek'?'deepseek-flash':'qwen-plus');
 await finish(p,index);assert.equal(await count(p),index+1);return route;
}

(async()=>{
 fs.mkdirSync(out,{recursive:true});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,executablePath:process.env.ROAMIND_QA_BROWSER,args:['--no-sandbox','--disable-dev-shm-usage']});
 async function run(name,initial,work){
  if(process.env.ROAMIND_ROUTER_QA_ONLY&&!name.includes(process.env.ROAMIND_ROUTER_QA_ONLY))return;
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',timezoneId:'Asia/Shanghai'});await context.addInitScript(bridge,initial);const p=await context.newPage();p.setDefaultTimeout(15000);const consoleLines=[],invalidRoutes=[];let navigations=0;
  p.on('pageerror',error=>report.pageErrors.push({case:name,message:error.message}));p.on('dialog',d=>d.accept());p.on('framenavigated',frame=>{if(frame===p.mainFrame())navigations++});
  p.on('console',message=>{const text=message.text();consoleLines.push(text);if(!text.startsWith('[游游 aiRouter]'))return;const match=/^\[游游 aiRouter\] (\w+) (deepseek|qwen) ([\w.-]+) (fallback|preferred)$/.exec(text);if(match)report.routes.push({case:name,task:match[1],provider:match[2],model:match[3],selection:match[4]});else invalidRoutes.push(message.type())});
  await context.route('**/*',route=>{const url=new URL(route.request().url());if(/^https?:$/.test(url.protocol)&&url.origin!==origin){report.blockedExternalRequests.push({case:name,origin:url.origin});return route.abort()}return route.continue()});
  try{
   await p.goto(origin);await p.waitForFunction(()=>window.__routerReady&&window.aiRouter&&window.YouyouSettings&&RoamindAccount.authenticated&&!document.documentElement.hasAttribute('data-roamind-boot'));
   const boot=await p.evaluate(()=>window.__routerBoot);await openChat(p);await work(p,name);
   assert.equal(await p.evaluate(()=>window.__routerBoot),boot,'configuration changes do not reload the document');assert.equal(await p.evaluate(()=>window.__routerReloads),0,'configuration changes do not reload the native profile');assert.equal(navigations,1);
   assert.equal(consoleLines.some(line=>privateMarker.test(line)),false,'console output must not expose keys, prompts or reply text');assert.equal(invalidRoutes.length,0,'route logs contain only task, provider, model and selection metadata');
   assert.equal(report.routes.filter(row=>row.case===name).length,await count(p),'one metadata-only route log per generated request');
   assert.equal(await p.evaluate(()=>Object.values(localStorage).some(value=>value.includes('TEST_ONLY_KEY_'))),false,'configuration secrets are not saved to web drafts');
   report.results.push({name,pass:true,requests:await count(p),navigations,consolePrivacy:'no key, prompt or reply text'});console.log('PASS '+name);
  }catch(error){report.results.push({name,pass:false,error:error.stack});console.error('FAIL '+name+': '+error.message);await p.screenshot({path:path.join(out,name+'-FAILED.png')}).catch(()=>{})}
  finally{await context.close()}
 }
 try{
  await run('no-key-blocks-send-and-configuration-preserves-draft',{deepseek:false,qwen:false},async(p,name)=>{
   await input(p).fill(prompts.chat);await p.locator('.yx-send').click();await p.waitForFunction(()=>document.querySelector('.yx-status')?.textContent.includes('保存一个 Key'));
   assert.equal(await count(p),0);assert.equal(await input(p).inputValue(),prompts.chat);assert.equal(await p.locator('.yx-message--user').count(),0);assert.equal(await p.locator('.yx-chat [data-settings]').innerText(),'配置 Key');await p.screenshot({path:path.join(out,'no-key-chat-390.png')});
   await openSettings(p);assert.equal(await p.locator('#ltSheetTitle').textContent(),'游游 AI 调试配置');await p.locator('[name=deepseek_key]').fill('TEST_ONLY_KEY_DEEPSEEK_SAVED');await saveSettings(p);assert.equal(await p.locator('[data-configured=deepseek]').innerText(),'已配置');await p.setViewportSize({width:320,height:740});await p.screenshot({path:path.join(out,'configured-from-chat-320.png')});await returnToChat(p);
   assert.equal(await input(p).inputValue(),prompts.chat);assert.equal(await p.locator('[name=consent]').isChecked(),true);await send(p,name,'chat','deepseek',{fill:false});
  });
  await run('deepseek-only-routes-chat-plan-and-both-summaries',{deepseek:true,qwen:false},async(p,name)=>{
   for(const task of Object.keys(prompts)){const route=await send(p,name,task,'deepseek');assert.equal(route.selection,task.endsWith('_summary')?'fallback':'preferred')}
  });
  await run('qwen-only-routes-all-text-tasks',{deepseek:false,qwen:true},async(p,name)=>{
   for(const task of Object.keys(prompts)){const route=await send(p,name,task,'qwen');assert.equal(route.selection,task.endsWith('_summary')?'preferred':'fallback')}
  });
  await run('dual-key-prefers-deepseek-chat-plan-and-qwen-summaries',{deepseek:true,qwen:true},async(p,name)=>{
   for(const task of Object.keys(prompts)){const provider=task.endsWith('_summary')?'qwen':'deepseek';const route=await send(p,name,task,provider);assert.equal(route.selection,'preferred')}
   await p.screenshot({path:path.join(out,'dual-key-routed-chat-390.png')});
  });
  await run('saved-and-removed-keys-take-effect-without-reload-or-draft-loss',{deepseek:true,qwen:false},async(p,name)=>{
   await send(p,name,'chat','deepseek');await input(p).fill(prompts.post_trip_summary);await openSettings(p);await p.locator('[name=active_provider]').selectOption('qwen');await p.locator('[name=qwen_key]').fill('TEST_ONLY_KEY_QWEN_ADDED');await saveSettings(p);await returnToChat(p);
   assert.equal(await input(p).inputValue(),prompts.post_trip_summary);await send(p,name,'post_trip_summary','qwen',{fill:false});
   await input(p).fill(prompts.chat);await openSettings(p);await p.locator('[data-remove=deepseek]').click();await p.waitForFunction(()=>document.querySelector('[data-configured=deepseek]')?.dataset.ready==='false'&&document.querySelector('.yy-settings')?.getAttribute('aria-busy')==='false');assert.equal(await p.locator('[data-configured=qwen]').innerText(),'已配置');await returnToChat(p);
   assert.equal(await input(p).inputValue(),prompts.chat);await send(p,name,'chat','qwen',{fill:false});assert.equal(await p.locator('.yx-message--user').count(),3);
  });
  await run('repeated-clicks-and-submit-shortcuts-create-one-request',{deepseek:true,qwen:true},async p=>{
   await p.evaluate(()=>window.__routerSettingsDelay=180);await input(p).fill(prompts.chat);const button=await p.locator('.yx-send').boundingBox();await p.mouse.dblclick(button.x+button.width/2,button.y+button.height/2,{delay:25});
   await p.waitForFunction(()=>window.__routerGenerations.length===1);assert.equal(await p.locator('.yx-message--user').count(),1);
   const draft='下一条先留在这里。 ROUTER_PRIVATE_PENDING';await input(p).fill(draft);await input(p).press('Control+Enter');await input(p).press('Control+Enter');await p.waitForTimeout(600);assert.equal(await count(p),1);assert.equal(await p.locator('.yx-message--user').count(),1);await finish(p,0);assert.equal(await input(p).inputValue(),draft);assert.equal(await count(p),1);
  });
 }finally{
  await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2));fs.writeFileSync(path.join(out,'router-console.log'),report.routes.map(r=>'['+r.case+'] [游游 aiRouter] '+[r.task,r.provider,r.model,r.selection].join(' ')).join('\n')+'\n');
  console.log(JSON.stringify({passed:report.results.filter(r=>r.pass).length,total:report.results.length,pageErrors:report.pageErrors,blockedExternalRequests:report.blockedExternalRequests.length}));if(report.results.some(r=>!r.pass)||report.pageErrors.length||report.blockedExternalRequests.length)process.exitCode=1;
 }
})().catch(error=>{console.error(error);server.close();process.exitCode=1});
