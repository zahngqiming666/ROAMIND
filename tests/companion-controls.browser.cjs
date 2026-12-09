// Real staged screens; the Android/model/server transports below are synthetic.
const {chromium}=require(process.env.ROAMIND_QA_PLAYWRIGHT||process.env.ROAMIND_PLAYWRIGHT||'playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const assets=path.resolve(process.env.ROAMIND_QA_ASSETS||path.join(__dirname,'../work/qa/assets'));
const out=path.resolve(process.env.ROAMIND_QA_OUT||path.join(__dirname,'../work/qa/companion-controls'));
const report={assets,scope:'Actual staged UI in Chromium; synthetic native and model/server callbacks. No live model or Android runtime.',results:[],measurements:[],pageErrors:[]};
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.ttf':'font/ttf','.mp4':'video/mp4','.m4a':'audio/mp4','.wav':'audio/wav'};
const server=http.createServer((req,res)=>{try{const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname),base=name.startsWith('/journal/')?assets:path.join(assets,'client'),file=path.resolve(base,'.'+(name==='/'?'/index.html':name));if(!file.startsWith(base+path.sep))throw Error('path');const data=fs.readFileSync(file);res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);}catch{res.writeHead(404);res.end();}});
function bridge(remote){
 window.__ready=false;window.__calls=[];window.__historyError=false;window.__historyDelay=15;
 window.__remoteRows=[{id:'remote-a',journey_title:'从昆明出发，途经大理、丽江和西双版纳，慢慢看沿途风景',created_at:'2026-12-06T08:00:00Z'},{id:'remote-b',journey_title:'和家人一起安排下一个周末',created_at:'2026-12-05T08:00:00Z'}];
 window.AndroidClient={profile:()=>JSON.stringify({base:'',demo:true,demoSigned:!remote,signed:remote,name:'界面回归测试',fixed:false}),ready(){window.__ready=true;},reloadProfile(){},stopAdvice(){},request(id,action,json){
  const args=JSON.parse(json);window.__calls.push({action,args});const ok=value=>window.roamindResult(id,true,value),fail=value=>window.roamindResult(id,false,value);
  if(action==='legacy'){setTimeout(()=>ok({books:[],moments:[]}),0);return;}
  if(action==='device-model'&&args[0]==='generate'){setTimeout(()=>{window.youXinDelta(args[2],'【界面测试回复】\n'+Array.from({length:12},(_,i)=>'第 '+(i+1)+' 段，慢慢走，也给自己留一点时间。').join('\n\n'));ok({provider:'deepseek'});},15);return;}
  if(action==='device-model'){setTimeout(()=>ok({provider:'deepseek',has_key:true,memory_consent:false}),0);return;}
  if(action==='companion-api'){
   const [method,url]=args;
   if(url==='/companion/settings'){setTimeout(()=>ok({provider:'deepseek',has_key:true,memory_consent:false}),0);return;}
   if(method==='DELETE'){window.__remoteRows=window.__remoteRows.filter(x=>!url.endsWith(x.id));setTimeout(()=>ok({ok:true}),0);return;}
   if(url==='/ai/conversations'||url.startsWith('/companion/history?')){setTimeout(()=>window.__historyError?fail('测试：暂时未读到历史，可重试。'):ok({items:window.__remoteRows}),window.__historyDelay);return;}
   if(url.startsWith('/ai/conversations/')){setTimeout(()=>ok({item:{model_consent:true},messages:[{role:'user',content:'请原样保留我的 <think>标签</think> 和 {"version":1,"intent":"talk"}'},{role:'assistant',content:'可以，我们一起慢慢安排。'}]}),10);return;}
  }
  setTimeout(()=>ok(true),0);
 }};
}
const settle=page=>page.evaluate(async()=>{await document.fonts.ready;await Promise.allSettled(document.getAnimations().filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished));});
async function send(page,text){await page.locator('.yx-composer textarea').fill(text);await page.locator('.yx-composer [name=consent]').check();await page.locator('.yx-send').click();await page.waitForFunction(()=>document.querySelector('.yx-chat')?.dataset.busy==='false'&&document.querySelectorAll('.yx-message--user').length);}
async function metrics(page,name){
 const data=await page.evaluate(()=>{const box=el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};return {viewport:{width:innerWidth,height:innerHeight},overflow:document.documentElement.scrollWidth>innerWidth,tools:[...document.querySelectorAll('.yx-tools nav button')].map(el=>({text:el.textContent.trim(),hidden:el.hidden,...box(el),background:getComputedStyle(el).backgroundColor!=='rgba(0, 0, 0, 0)'?getComputedStyle(el).backgroundColor:getComputedStyle(el,'::after').backgroundColor,border:getComputedStyle(el).borderTopWidth!=='0px'?getComputedStyle(el).borderTopWidth:getComputedStyle(el,'::after').borderTopWidth})),rows:[...document.querySelectorAll('[data-history-item]')].map(el=>({row:box(el),entry:box(el.querySelector('.yx-history-entry')),remove:box(el.querySelector('.yx-history-remove'))})),search:document.querySelector('.yx-history-search')?box(document.querySelector('.yx-history-search')):null,newAction:document.querySelector('.yx-history-actions')?box(document.querySelector('.yx-history-actions')):null};});
 report.measurements.push({name,...data});assert.equal(data.overflow,false);
 for(const b of data.tools){assert.equal(b.hidden,false);assert.ok(b.width>=44&&b.height>=44&&b.x>=0&&b.right<=data.viewport.width);assert.notEqual(b.background,'rgba(0, 0, 0, 0)');assert.equal(b.border,'1px');}
 for(let i=1;i<data.tools.length;i++)assert.ok(data.tools[i].x-data.tools[i-1].right>=5.9);
 for(const row of data.rows){assert.ok(row.entry.height>=44&&row.remove.height>=44);assert.ok(row.entry.right+7.9<=row.remove.x);assert.ok(row.row.x>=0&&row.row.right<=data.viewport.width);}
 if(data.search&&data.newAction)assert.ok(data.newAction.y-data.search.bottom>=15.9);
 return data;
}
(async()=>{
 fs.mkdirSync(out,{recursive:true});await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.ROAMIND_QA_BROWSER,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 async function run(name,work,{width=360,height=780,remote=false}={}){
  const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',hasTouch:true});await context.addInitScript(bridge,remote);const page=await context.newPage();page.setDefaultTimeout(10000);page.on('pageerror',e=>report.pageErrors.push({name,message:e.message}));
  try{await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.__ready);await page.locator('#ask').click();await settle(page);await work(page);report.results.push({name,pass:true});console.log('PASS '+name);}
  catch(e){report.results.push({name,pass:false,error:e.stack});console.log('FAIL '+name+': '+e.message);await page.screenshot({path:path.join(out,name+'-FAILED.png')}).catch(()=>{});}
  finally{await context.close();}
 }
 try{
  for(const size of [{width:320,height:450},{width:360,height:780},{width:390,height:780}])await run('clear-stable-conversation-controls-'+size.width,async page=>{
   const first=await metrics(page,'toolbar-initial-'+size.width);assert.deepEqual(first.tools.map(x=>x.text),['最新','话题','历史','设置']);
   await page.locator('[data-topics]').click();assert.equal(await page.locator('[data-topics]').getAttribute('aria-expanded'),'false');
   const second=await metrics(page,'toolbar-topics-closed-'+size.width);assert.deepEqual(second.tools.map(x=>[x.x,x.y,x.width,x.height]),first.tools.map(x=>[x.x,x.y,x.width,x.height]));
   await send(page,'请帮我安排一个从容的周末。');await page.locator('.yx-scroll').evaluate(el=>{el.scrollTop=0;});await page.locator('.yx-latest').click();await page.waitForFunction(()=>{const e=document.querySelector('.yx-scroll');return e.scrollHeight-e.clientHeight-e.scrollTop<64;});
   await metrics(page,'toolbar-after-reply-'+size.width);await page.screenshot({path:path.join(out,'chat-controls-'+size.width+'.png')});
  },size);
  for(const size of [{width:320,height:450},{width:390,height:780}])await run('local-history-layout-search-delete-and-draft-'+size.width,async page=>{
   const before=await page.evaluate(()=>JourneyBooks.list().length);await page.locator('[data-history]').click();await page.locator('.yx-history-empty').waitFor();assert.equal(await page.locator('[data-new-chat]').isVisible(),true);await metrics(page,'history-empty-'+size.width);
   await page.locator('[data-new-chat]').click();await send(page,'从昆明出发，途经大理、丽江和西双版纳，每天留一点时间给家人。');await page.locator('[data-history]').click();await page.locator('[data-new-chat]').click();await send(page,'上海周末，想带长辈慢慢散步。');await page.locator('.yx-composer textarea').fill('这句先留着，还没有发送。');
   await page.locator('[data-history]').click();await page.locator('.yx-history-entry').first().waitFor();await metrics(page,'history-long-'+size.width);assert.equal(await page.locator('[data-history-item]').count(),2);await page.screenshot({path:path.join(out,'history-'+size.width+'.png')});
   await page.locator('.yx-history-search input').fill('昆明');assert.equal(await page.locator('[data-history-item]').count(),1);await page.locator('.yx-history-remove').click();assert.equal(await page.locator('[data-history-item]').count(),0);await page.locator('.yx-history-search input').fill('');assert.equal(await page.locator('[data-history-item]').count(),1);await page.locator('.yx-history-entry').click();assert.equal(await page.locator('.yx-composer textarea').inputValue(),'这句先留着，还没有发送。');assert.equal(await page.evaluate(()=>JourneyBooks.list().length),before);
  },size);
  await run('server-history-loading-error-long-row-and-user-text',async page=>{
   await page.evaluate(()=>window.__historyDelay=250);await page.locator('[data-history]').click();await page.waitForFunction(()=>document.querySelector('.yx-history [role=status]')?.dataset.tone==='progress');await page.locator('.yx-history-entry').first().waitFor();await metrics(page,'server-history-320');await page.screenshot({path:path.join(out,'server-history-320.png')});
   await page.evaluate(()=>window.__historyError=true);await page.locator('[data-search]').click();await page.waitForFunction(()=>document.querySelector('.yx-history [role=status]')?.dataset.tone==='error');assert.equal(await page.locator('.yx-history-entry').count(),2);await metrics(page,'server-history-error-320');
   await page.evaluate(()=>window.__historyError=false);await page.locator('[data-search]').click();await page.waitForFunction(()=>document.querySelector('.yx-history [role=status]')?.dataset.tone==='neutral');await page.locator('.yx-history-entry').first().click();assert.equal(await page.locator('.yx-user').textContent(),'请原样保留我的 <think>标签</think> 和 {"version":1,"intent":"talk"}');
  },{width:320,height:450,remote:true});
 }finally{await browser.close();await new Promise(r=>server.close(r));fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({passed:report.results.filter(x=>x.pass).length,total:report.results.length,pageErrors:report.pageErrors}));if(report.results.some(x=>!x.pass)||report.pageErrors.length)process.exitCode=1;}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
