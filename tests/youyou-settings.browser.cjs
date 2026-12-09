/* Real component, existing App sheet/form guard, synthetic native bridge only. */
const {chromium}=require(process.env.ROAMIND_QA_PLAYWRIGHT||'playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),assets=path.resolve(process.env.ROAMIND_QA_ASSETS||'work/qa/assets'),out=path.resolve(process.env.ROAMIND_QA_OUT||'work/qa/youyou-settings');
const results=[],pageErrors=[],mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.ttf':'font/ttf','.woff2':'font/woff2','.wav':'audio/wav','.m4a':'audio/mp4','.mp4':'video/mp4'};
const server=http.createServer((req,res)=>{try{const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname),base=name.startsWith('/journal/')?assets:path.join(assets,'client'),file=path.resolve(base,'.'+(name==='/'?'/index.html':name));if(!file.startsWith(base+path.sep)||!fs.existsSync(file))throw Error('missing');res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});res.end(fs.readFileSync(file));}catch{res.writeHead(404).end();}});
function bridge(){
 window.__ready=false;window.__calls=[];window.__nativeKeys={deepseek:'',qwen:''};window.__saved={providers:{deepseek:{base_url:'https://api.deepseek.com',model:'deepseek-flash',has_key:false},qwen:{base_url:'https://dashscope.aliyuncs.com/compatible-mode/v1',text_model:'qwen-plus',vl_model:'qwen3-vl-plus',has_key:false}},memory_consent:false,has_key:false};
 window.AndroidClient={profile:()=>JSON.stringify({base:'https://fixture.invalid',demo:true,demoSigned:false,signed:true,name:'Dual-key fixture',fixed:false}),ready(){__ready=true},reloadProfile(){},request(id,action,json){
  const args=JSON.parse(json),done=value=>setTimeout(()=>window.roamindResult(id,true,structuredClone(value)),0),fail=message=>setTimeout(()=>window.roamindResult(id,false,message),0);
  if(action==='legacy')return done({books:[],moments:[]});if(action!=='device-model')return done({items:[]});__calls.push({action:args[0],body:args[1]});
  if(args[0]==='settings'){if(window.__failRead){window.__failRead=false;return fail('读取暂时失败')}return done(__saved)}
  if(args[0]==='save'){
   if(window.__failSave){window.__failSave=false;return fail('保存暂时失败，稍后重试')}
   const data=args[1];for(const [p,patch] of Object.entries(data.providers||{})){if(patch.remove_key)__nativeKeys[p]='';if(patch.api_key)__nativeKeys[p]=patch.api_key;for(const key of ['base_url','model','text_model','vl_model'])if(key in patch)__saved.providers[p][key]=patch[key];__saved.providers[p].has_key=Boolean(__nativeKeys[p])}
   if('memory_consent' in data)__saved.memory_consent=data.memory_consent;__saved.has_key=Object.values(__nativeKeys).some(Boolean);return done(__saved);
  }
  if(args[0]==='test'){if(window.__failTest===args[1].provider)return fail('该供应商连接失败');return done({model:args[1].provider==='deepseek'?__saved.providers.deepseek.model:__saved.providers.qwen.text_model})}
  return done({});
 }};
}
(async()=>{
 fs.mkdirSync(out,{recursive:true});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const browser=await chromium.launch({executablePath:process.env.ROAMIND_QA_BROWSER,headless:true});
 const context=await browser.newContext({viewport:{width:320,height:740},reducedMotion:'reduce'});await context.addInitScript(bridge);const page=await context.newPage();page.setDefaultTimeout(10000);page.on('pageerror',e=>pageErrors.push(e.message));page.on('dialog',d=>d.accept());
 const pick=p=>page.locator('[name=active_provider]').selectOption(p),key=p=>page.locator('[name='+p+'_key]'),save=()=>page.locator('.yy-settings [data-save]').click();
 const ready=()=>page.waitForFunction(()=>document.querySelector('.yy-settings')?.getAttribute('aria-busy')==='false'&&!document.querySelector('.yy-settings [data-save]').disabled);
 const status=()=>page.locator('[data-settings-status]');
 const run=async(name,fn)=>{try{await fn();results.push({name,pass:true});console.log('PASS '+name)}catch(error){results.push({name,pass:false,error:error.stack});console.log('FAIL '+name+' '+error.message);await page.screenshot({path:path.join(out,name+'-failed.png')}).catch(()=>{})}};
 try{
  await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>__ready&&window.JournalEditor);await page.addScriptTag({path:path.join(root,'android/client/youyou-settings.js')});await page.addStyleTag({path:path.join(root,'android/client/youyou-settings.css')});
  await run('two-keys-switch-without-loss-and-no-secret-draft',async()=>{
   await page.evaluate(()=>YouyouSettings.open({back:()=>{window.__backCalled=true;return closeSheet()}}));await ready();assert.equal(await page.locator('#ltSheetTitle').textContent(),'游游 AI 调试配置');assert.equal(await page.locator('[data-clear-dismissed]').count(),0);
   assert.equal(await page.locator('[name=deepseek_base_url]').inputValue(),'https://api.deepseek.com');assert.equal(await page.locator('[name=qwen_vl_model]').inputValue(),'qwen3-vl-plus');
   await key('deepseek').fill('TEST_DEEPSEEK_ALPHA');await pick('qwen');await key('qwen').fill('TEST_QWEN_ALPHA');await pick('deepseek');assert.equal(await key('deepseek').inputValue(),'TEST_DEEPSEEK_ALPHA');await pick('qwen');assert.equal(await key('qwen').inputValue(),'TEST_QWEN_ALPHA');await page.locator('[name=memory]').check();await save();await ready();
   const call=await page.evaluate(()=>__calls.filter(c=>c.action==='save').at(-1).body);assert.equal(call.providers.deepseek.api_key,'TEST_DEEPSEEK_ALPHA');assert.equal(call.providers.qwen.api_key,'TEST_QWEN_ALPHA');assert.equal(call.memory_consent,true);assert.equal('provider' in call,false);
   for(const p of ['deepseek','qwen']){assert.equal(await key(p).inputValue(),'');assert.equal(await page.locator('[data-configured='+p+']').innerText(),'已配置')}
   assert.equal(await page.evaluate(()=>Object.values(localStorage).some(v=>/TEST_DEEPSEEK|TEST_QWEN/.test(v))),false);
  });
  await run('empty-key-does-not-overwrite-and-independent-tests',async()=>{
   await page.locator('[data-provider-panel=qwen] summary').click();await page.locator('[name=qwen_text_model]').fill('qwen-plus-test');await save();await ready();
   const call=await page.evaluate(()=>__calls.filter(c=>c.action==='save').at(-1).body);assert.equal('api_key' in call.providers.deepseek,false);assert.equal('api_key' in call.providers.qwen,false);assert.deepEqual(await page.evaluate(()=>__nativeKeys),{deepseek:'TEST_DEEPSEEK_ALPHA',qwen:'TEST_QWEN_ALPHA'});
   await page.locator('[data-test=qwen]').click();await ready();assert.match(await status().innerText(),/Qwen 已连接/);await pick('deepseek');await page.locator('[data-test=deepseek]').click();await ready();assert.match(await status().innerText(),/DeepSeek 已连接/);
   assert.deepEqual(await page.evaluate(()=>__calls.filter(c=>c.action==='test').map(c=>c.body)),[{provider:'qwen'},{provider:'deepseek'}]);
   await page.evaluate(()=>window.__failTest='deepseek');await page.locator('[data-test=deepseek]').click();await ready();assert.match(await status().innerText(),/连接失败/);assert.equal(await page.locator('[data-configured=qwen]').innerText(),'已配置');
  });
  await run('remove-one-provider-preserves-other-pending-input',async()=>{
   await pick('qwen');await key('qwen').fill('TEST_QWEN_PENDING');await page.locator('[name=memory]').uncheck();await pick('deepseek');await page.locator('[data-remove=deepseek]').click();await ready();
   const call=await page.evaluate(()=>__calls.filter(c=>c.action==='save').at(-1).body);assert.deepEqual(call,{providers:{deepseek:{remove_key:true}},memory_consent:true});assert.equal(await page.locator('[data-configured=deepseek]').innerText(),'未配置');assert.equal(await page.locator('[data-configured=qwen]').innerText(),'已配置');
   await pick('qwen');assert.equal(await key('qwen').inputValue(),'TEST_QWEN_PENDING');assert.equal(await page.locator('[name=memory]').isChecked(),false);assert.equal(await page.evaluate(()=>__nativeKeys.qwen),'TEST_QWEN_ALPHA');assert.equal(await page.locator('[data-test=qwen]').isDisabled(),true);
  });
  await run('save-error-and-leave-protection-preserve-inputs',async()=>{
   await pick('deepseek');await key('deepseek').fill('TEST_DEEPSEEK_RETRY');await page.evaluate(()=>window.__failSave=true);await save();await ready();assert.match(await status().innerText(),/保存暂时失败/);assert.equal(await key('deepseek').inputValue(),'TEST_DEEPSEEK_RETRY');await pick('qwen');assert.equal(await key('qwen').inputValue(),'TEST_QWEN_PENDING');
   await page.locator('#ltClose').click();await page.locator('.jr-exit-confirm').waitFor();assert.equal(await page.locator('[data-exit=draft]').count(),0);await page.locator('[data-exit=cancel]').click();assert.equal(await key('qwen').inputValue(),'TEST_QWEN_PENDING');
   assert.equal(await page.evaluate(()=>Object.values(localStorage).some(v=>/TEST_DEEPSEEK|TEST_QWEN/.test(v))),false);await save();await ready();assert.equal(await key('qwen').inputValue(),'');await page.locator('#ltClose').click();await page.locator('#ltDialog').waitFor({state:'hidden'});
   await page.evaluate(()=>YouyouSettings.open());await ready();assert.equal(await key('deepseek').inputValue(),'');assert.equal(await key('qwen').inputValue(),'');assert.equal(await page.locator('[name=memory]').isChecked(),false);
  });
  await run('reference-city-context-hook-read-retry-and-320px',async()=>{
   await page.locator('[data-reference-city]').click();await page.locator('#placePicker').waitFor();await page.keyboard.press('Escape');await page.locator('#placePicker').waitFor({state:'hidden'});
   await page.locator('#ltClose').click();await page.locator('#ltDialog').waitFor({state:'hidden'});await page.evaluate(()=>{window.YouyouContext={clearDismissed:()=>{window.__cleared=(window.__cleared||0)+1}};window.__failRead=true;YouyouSettings.open()});
   await page.locator('[data-reload]').waitFor();assert.equal(await page.locator('.yy-settings [data-save]').isDisabled(),true);await page.locator('[data-reload]').click();await ready();await page.locator('[data-clear-dismissed]').click();await ready();assert.equal(await page.evaluate(()=>__cleared),1);
   await pick('qwen');await page.locator('[data-provider-panel=qwen] summary').click();const geometry=await page.locator('.yy-settings').evaluate(form=>({overflow:document.documentElement.scrollWidth>innerWidth,width:form.getBoundingClientRect().width,fields:[...form.querySelectorAll('input,select,button')].filter(e=>e.getClientRects().length).every(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.left>=0&&r.right<=innerWidth+1})}));assert.ok(!geometry.overflow&&geometry.fields,JSON.stringify(geometry));await page.screenshot({path:path.join(out,'youyou-dual-key-320.png')});
  });
 }finally{await context.close();await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({results,pageErrors,scope:'Local synthetic native credentials only; no external provider call or real secret used.'},null,2));}
 if(results.some(r=>!r.pass)||pageErrors.length)process.exitCode=1;
})().catch(error=>{console.error(error);server.close();process.exitCode=1});
