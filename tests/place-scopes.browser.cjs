const {chromium}=require(process.env.ROAMIND_QA_PLAYWRIGHT||process.env.ROAMIND_PLAYWRIGHT||'playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(process.env.ROAMIND_QA_ASSETS||path.join(__dirname,'../work/qa/assets'));
const out=path.resolve(process.env.ROAMIND_PLACE_QA_OUT||path.join(__dirname,'../work/qa/place-scopes'));
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.ttf':'font/ttf','.mp4':'video/mp4','.wav':'audio/wav','.m4a':'audio/mp4'};
const results=[],errors=[],measurements=[];
const server=http.createServer((req,res)=>{
 try{
  const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname),base=pathname.startsWith('/journal/')?root:path.join(root,'client');
  const file=path.resolve(base,'.'+(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(base+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(fs.readFileSync(file));
 }catch(error){res.writeHead(500);res.end(error.message);}
});

function bridge(){
 window.__ready=false;window.__bridgeCalls=[];window.__aiRequests=[];window.__memoryConsent=true;
 window.AndroidClient={profile:()=>JSON.stringify({base:'',demo:true,demoSigned:true,signed:false,name:'位置隔离界面测试',fixed:false}),ready(){window.__ready=true;},reloadProfile(){},stopAdvice(){},request(id,action,args){
  const data=JSON.parse(args);window.__bridgeCalls.push({action,args:data});const ok=value=>window.roamindResult(id,true,value),fail=value=>window.roamindResult(id,false,value);
  if(action==='legacy'){setTimeout(()=>ok({books:[],moments:[]}),0);return;}
  if(action==='device-model'&&data[0]==='settings'){setTimeout(()=>ok({provider:'deepseek',model:'fixture-model',has_key:true,memory_consent:window.__memoryConsent}),0);return;}
  if(action==='device-model'&&data[0]==='save'){window.__memoryConsent=data[1].memory_consent;setTimeout(()=>ok({provider:data[1].provider,model:data[1].model,has_key:true,memory_consent:window.__memoryConsent}),0);return;}
  if(action==='device-model'&&data[0]==='generate'){
   window.__aiRequests.push(data[1]);setTimeout(()=>{window.youXinDelta(data[2],'【界面测试桥回复，未调用真实模型】请告诉我这次想从哪里出发。');ok({provider:'deepseek',used_journey_context:!!data[1].authorized_preferences});},20);return;
  }
  setTimeout(()=>fail('测试桥未实现 '+action),0);
 }};
}

async function section(page,name){await page.locator('#liteDock [data-area="'+name+'"]').click();await page.waitForFunction(name=>document.documentElement.dataset.area===name||document.querySelector('#liteDock [data-area="'+name+'"]')?.getAttribute('aria-current')==='true',name);}
async function pick(page,id){await page.locator('#homePlace').click();await page.locator('#placePicker[open] [data-place-id="'+id+'"]').first().click();await page.waitForFunction(()=>!document.querySelector('#placePicker')?.open);}
async function routePlace(page,name){await page.locator('#homePlace').click();await page.locator('.tr-filter [data-tr-place="'+name+'"]').click();await page.locator('.tr-filter [type=submit]').click();await page.waitForFunction(()=>!document.querySelector('#ltDialog')?.open);}
async function clearPlace(page){await page.locator('#homePlace').click();await page.locator('#placePicker[open] [data-place-reset]').click();await page.waitForFunction(()=>!document.querySelector('#placePicker')?.open);}
const state=page=>page.evaluate(()=>({memory:PlacePicker.current('memory')?.id||null,service:PlacePicker.current('service')?.id||null,reference:PlacePicker.currentLocation()?.name||null,tour:localStorage.getItem('roamind.tour.filters.v1')}));
async function records(page){return page.evaluate(()=>{
 const plan=JourneyBooks.create({title:'位置隔离待出发',kind:'plan',destinations:['上海']});
 const book=JourneyBooks.create({title:'位置隔离手账',kind:'journal',destinations:['大理','上海']});
 const now=Date.now(),date=new Date(now).toISOString().slice(0,10);
 store.moments.unshift(...[{id:'qa-place-dali',place:'大理 · 喜洲',title:'【位置测试】大理片刻'},{id:'qa-place-shanghai',place:'上海',title:'【位置测试】上海片刻'}].map(m=>({...m,type:'text',body:'只用于位置隔离回归。',createdAt:now,date,bookId:book.id,trip:book.id})));
 save();content();return {planId:plan.id,bookId:book.id,books:JourneyBooks.list().length,moments:store.moments.length};
});}

// Stage: node android/sync-visual-assets.mjs --output work/qa/assets --include-example true
// Run with ROAMIND_QA_BROWSER and ROAMIND_QA_PLAYWRIGHT for local installations.
// Native transport and GPS callbacks are synthetic; UI, localStorage and dialog behavior are real Chromium.
async function main(){
 fs.mkdirSync(out,{recursive:true});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({executablePath:process.env.ROAMIND_QA_BROWSER,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 async function run(name,check,{width=360,legacy=false}={}){
  if(process.env.ROAMIND_PLACE_QA_ONLY&&!name.startsWith(process.env.ROAMIND_PLACE_QA_ONLY))return;
  const context=await browser.newContext({viewport:{width,height:780},deviceScaleFactor:1,reducedMotion:'reduce'});await context.addInitScript(bridge);
  if(legacy)await context.addInitScript(()=>localStorage.setItem('roamind.review.place.v1',JSON.stringify({home:{id:'dali',name:'大理',source:'geo'},recent:[{id:'dali',name:'大理',source:'geo'}]})));
  const page=await context.newPage();page.setDefaultTimeout(10000);page.on('pageerror',error=>errors.push({name,message:error.message}));
  try{
   await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.__ready&&window.PlacePicker?.currentLocation);await page.evaluate(()=>document.fonts.ready);await check(page);
   results.push({name,pass:true});console.log('PASS '+name);
  }catch(error){results.push({name,pass:false,error:error.message});console.log('FAIL '+name+': '+error.message);await page.screenshot({path:path.join(out,name+'-FAILED.png')}).catch(()=>{});}
  finally{await context.close();}
 }
 try{
  await run('legacy-migrates-memory-only',async page=>{
   const initial=await state(page);assert.equal(initial.memory,'dali');assert.equal(initial.service,null);assert.equal(initial.reference,null);
   assert.equal(await page.evaluate(()=>AIJourney.getRecommendationContext()?.location_hint||''),'');
   assert.ok(await page.evaluate(()=>localStorage.getItem('roamind.review.place.v2')));
   await clearPlace(page);await page.reload();await page.waitForFunction(()=>window.__ready);assert.equal((await state(page)).memory,null);assert.equal((await state(page)).service,null);assert.equal((await state(page)).reference,null);
  },{legacy:true});

  await run('memory-location-only-filters-moments',async page=>{
   const baseline=await records(page);await pick(page,'dali');const feed=await page.locator('#ltMain').textContent();assert.ok(feed.includes('【位置测试】大理片刻'));assert.ok(!feed.includes('【位置测试】上海片刻'));
   assert.deepEqual(await page.evaluate(()=>({books:JourneyBooks.list().length,moments:store.moments.length})),{books:baseline.books,moments:baseline.moments});
   const visits=await page.evaluate(()=>{AIJourney.setMemoryConsent(true);return AIJourney.getRecommendationContext().visited_places;});assert.ok(visits.includes('上海'));assert.ok(visits.includes('大理 · 喜洲'));
   await page.locator('#ltTabs :is([data-view=itinerary],[data-rm-scope=trip])').click();assert.ok((await page.locator('#ltMain').textContent()).includes('位置隔离待出发'));
   await page.evaluate(()=>switchTo('memory','books','all'));assert.ok((await page.locator('#ltMain').textContent()).includes('位置隔离手账'));
   await page.evaluate(()=>switchTo('memory','latest','all'));assert.equal((await state(page)).memory,'dali');await page.locator('[data-rm-clear-place]').click();assert.equal((await state(page)).memory,null);assert.ok((await page.locator('#ltMain').textContent()).includes('【位置测试】上海片刻'));
  });

  await run('three-sections-stay-independent-and-persist',async page=>{
   await pick(page,'dali');await section(page,'service');assert.equal((await state(page)).service,null);await pick(page,'snow');assert.equal((await state(page)).memory,'dali');
   await section(page,'tour');await routePlace(page,'沙溪');const selected=await state(page);assert.equal(selected.memory,'dali');assert.equal(selected.service,'snow');assert.ok(selected.tour?.includes('沙溪'));
   await page.locator('#homePlace').click();await page.locator('.tr-filter [data-tr-place="喜洲"]').click();await page.locator('#ltClose').click();await page.waitForFunction(()=>!document.querySelector('#ltDialog')?.open);assert.equal((await state(page)).tour,selected.tour);
   await section(page,'tour');assert.equal((await state(page)).tour,selected.tour);
   await section(page,'memory');assert.ok((await page.locator('#homePlace').textContent()).includes('大理'));await clearPlace(page);const cleared=await state(page);assert.equal(cleared.memory,null);assert.equal(cleared.service,'snow');assert.equal(cleared.tour,selected.tour);
   await page.reload();await page.waitForFunction(()=>window.__ready);assert.deepEqual(await state(page),cleared);
   await section(page,'service');assert.ok((await page.locator('#homePlace').textContent()).includes('丽江'));await page.reload();await page.waitForFunction(()=>window.__ready);assert.deepEqual(await state(page),cleared);await section(page,'service');assert.ok((await page.locator('#homePlace').textContent()).includes('丽江'));
   await section(page,'tour');assert.ok((await page.locator('#homePlace').textContent()).includes('沙溪'));await page.reload();await page.waitForFunction(()=>window.__ready);assert.deepEqual(await state(page),cleared);await section(page,'tour');assert.ok((await page.locator('#homePlace').textContent()).includes('沙溪'));
   await page.screenshot({path:path.join(out,'route-independent-360.png')});
  });

  await run('clear-route-location-preserves-other-filters',async page=>{
   await pick(page,'dali');await section(page,'service');await pick(page,'snow');await section(page,'tour');await routePlace(page,'沙溪');
   await page.locator('[data-axis=secondary][data-key=party]').click();
   await page.locator('.tr-filter [data-date]:not([data-date=""])').first().click();await page.locator('.tr-filter [name=people]').fill('3');
   await page.locator('.tr-filter [type=submit]').click();await page.waitForFunction(()=>!document.querySelector('#ltDialog')?.open);
   await page.locator('[data-axis=secondary][data-key=period]').click();
   await page.locator('.tr-filter [data-period]:not([data-period=all])').first().click();await page.locator('.tr-filter [data-sort=price]').click();await page.locator('.tr-filter [name=maxPrice]').fill('1200');
   await page.locator('.tr-filter [type=submit]').click();await page.waitForFunction(()=>!document.querySelector('#ltDialog')?.open);
   await page.locator('#ltRail [data-axis=rail]:not([data-key=all])').first().click();
   const before=await state(page),chosen=JSON.parse(before.tour);assert.ok(chosen.include.includes('沙溪'));assert.equal(chosen.people,3);assert.ok(chosen.date);assert.notEqual(chosen.period,'all');assert.ok(chosen.theme);assert.equal(chosen.maxPrice,'1200');assert.equal(chosen.sort,'price');
   await page.locator('#homePlace').click();const clear=page.locator('.tr-filter [data-tr-clear]');assert.equal(await clear.textContent(),'清除位置');await clear.click();
   await page.waitForFunction(()=>!document.querySelector('#ltDialog')?.open);
   const after=await state(page);assert.equal(after.memory,'dali');assert.equal(after.service,'snow');assert.equal(after.reference,before.reference);
   assert.deepEqual(JSON.parse(after.tour),{...chosen,include:[],exclude:[],region:''});
   await page.reload();await page.waitForFunction(()=>window.__ready);assert.deepEqual(await state(page),after);
  });

  await run('clear-location-is-visible-and-touch-sized',async page=>{
   await pick(page,'dali');await page.locator('#homePlace').click();const clear=page.locator('#placePicker[open] [data-place-reset]');await clear.waitFor({state:'visible'});
   await page.waitForFunction(()=>document.querySelector('#placePicker')?.getAnimations().every(a=>a.playState==='finished'));
   const metric=await clear.evaluate(el=>{const r=el.getBoundingClientRect();return {text:el.textContent.trim(),width:r.width,height:r.height,x:r.x,right:r.right,bottom:r.bottom,viewportWidth:innerWidth,viewportHeight:innerHeight};});
   measurements.push({control:'clear-location',...metric});assert.equal(metric.text,'清除位置');assert.ok(metric.width>=112&&metric.height>=44);assert.ok(metric.x>=0&&metric.right<=metric.viewportWidth&&metric.bottom<=metric.viewportHeight);
   await clear.click();await page.waitForFunction(()=>!document.querySelector('#placePicker')?.open);assert.equal((await state(page)).memory,null);
  },{width:320});

  await run('late-gps-result-cannot-update-another-scope',async page=>{
   await page.evaluate(()=>Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition(ok){window.__lateGps=ok;}}}));
   await page.locator('#homePlace').click();await page.locator('#placePicker [data-place-locate]').click();await page.locator('#placePicker [data-place-close]').click();await section(page,'service');await page.locator('#homePlace').click();
   await page.evaluate(()=>window.__lateGps({coords:{latitude:25.607,longitude:100.266,accuracy:40}}));assert.equal((await state(page)).memory,null);assert.equal((await state(page)).service,null);assert.equal(await page.locator('#placePicker').evaluate(el=>el.open),true);
  });

  await run('late-gps-after-share-or-programmatic-navigation',async page=>{
   await page.evaluate(()=>{window.__gpsCallbacks=[];Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition(ok){window.__gpsCallbacks.push(ok);}}});});
   await section(page,'service');await page.locator('[data-svc-project=photo]').click();await page.locator('#placePicker[open] [data-place-locate]').click();const before=await state(page);
   await page.evaluate(async()=>{
    const snapshot=TravelTransfer.snapshot('journey',{title:'【位置测试】朋友的行程',startDate:'',destinations:['昆明'],routes:[],services:[],itinerary:{days:[{id:'share-day',title:'从容抵达'}],entries:[]}});
    await RoamindShare.receive('roamind://share?data='+TravelTransfer.encode(snapshot));
   });
   await page.locator('.rs-share [data-receive]').waitFor();await page.evaluate(()=>window.__gpsCallbacks[0]({coords:{latitude:25.852,longitude:100.126,accuracy:40}}));
   assert.deepEqual(await state(page),before);assert.equal(await page.locator('#placePicker').evaluate(el=>el.open),false);assert.equal(await page.locator('.rs-share h2').textContent(),'【位置测试】朋友的行程');assert.equal(await page.locator('#ltSheetTitle').textContent(),'朋友分享给你');
   await page.screenshot({path:path.join(out,'share-survives-late-gps-360.png')});await page.locator('#ltClose').click();await page.waitForFunction(()=>!document.querySelector('#ltDialog')?.open);
   await page.evaluate(()=>switchTo('memory','latest','all'));await page.locator('#homePlace').click();await page.locator('#placePicker [data-place-locate]').click();const beforeNavigation=await state(page);
   await page.evaluate(()=>switchTo('tour','browse','all'));await page.evaluate(()=>window.__gpsCallbacks[1]({coords:{latitude:25.852,longitude:100.126,accuracy:40}}));
   assert.deepEqual(await state(page),beforeNavigation);assert.equal(await page.locator('#placePicker').evaluate(el=>el.open),false);assert.equal(await page.locator('#liteDock [data-area=tour]').getAttribute('aria-current'),'true');assert.equal(await page.locator('#ltDialog').evaluate(el=>el.open),false);
  });

  await run('ai-reference-keeps-unsaved-settings-and-is-session-only',async page=>{
   await pick(page,'dali');await section(page,'service');await pick(page,'snow');await section(page,'tour');await routePlace(page,'沙溪');const before=await state(page);
   await page.locator('#ask').click();await page.locator('[data-settings]').click();await page.locator('.yx-config [data-save]').waitFor({state:'visible'});await page.waitForFunction(()=>!document.querySelector('.yx-config [name=secret]').disabled);
   await page.locator('.yx-config [name=secret]').fill('fixture-only-unsaved-key');await page.locator('.yx-model-options>summary').click();await page.locator('.yx-config [name=model]').fill('fixture-unsaved-model');
   await page.evaluate(()=>window.__settingsForm=document.querySelector('.yx-config'));await page.locator('[data-reference-city]').click();await page.locator('#placePicker [data-place-id=shanghai]').first().click();
   assert.equal(await page.locator('.yx-config [name=secret]').inputValue(),'fixture-only-unsaved-key');assert.equal(await page.locator('.yx-config [name=model]').inputValue(),'fixture-unsaved-model');assert.equal(await page.evaluate(()=>window.__settingsForm===document.querySelector('.yx-config')),true);
   const selected=await state(page);assert.equal(selected.reference,'上海');assert.deepEqual({...selected,reference:null},before);assert.ok((await page.locator('[data-reference-city]').textContent()).includes('上海'));
   assert.ok((await page.locator('.yx-config [data-location]').textContent()).includes('无需另外连接服务账号'));assert.equal(await page.evaluate(()=>AIJourney.getRecommendationContext().location_hint),'上海');
   await page.locator('[data-reference-city]').click();await page.locator('#placePicker [data-place-reset]').click();assert.equal((await state(page)).reference,null);assert.ok((await page.locator('[data-reference-city]').textContent()).includes('未选择'));assert.equal(await page.locator('.yx-config [name=secret]').inputValue(),'fixture-only-unsaved-key');
   await page.locator('[data-reference-city]').click();await page.locator('#placePicker [data-place-id=shanghai]').first().click();await page.locator('[data-reference-city]').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(out,'ai-reference-360.png')});
   await page.reload();await page.waitForFunction(()=>window.__ready);assert.equal((await state(page)).reference,null);assert.deepEqual(await state(page),before);
  });

  await run('ai-request-uses-explicit-city-only-with-consent',async page=>{
   await pick(page,'dali');await section(page,'service');await pick(page,'snow');await page.evaluate(()=>AIJourney.setMemoryConsent(true));assert.equal(await page.evaluate(()=>AIJourney.getRecommendationContext().location_hint),'');
   await page.locator('#ask').click();await page.locator('[data-settings]').click();await page.waitForFunction(()=>!document.querySelector('.yx-config [data-reference-city]').disabled);await page.locator('[data-reference-city]').click();await page.locator('#placePicker [data-place-id=shanghai]').first().click();await page.locator('#sheetBack').click();
   await page.locator('.yx-composer textarea').fill('请帮我做免费的行程 DIY');await page.locator('.yx-composer [name=consent]').check();await page.locator('.yx-send').click();await page.waitForFunction(()=>window.__aiRequests.length===1&&document.querySelector('.yx-chat')?.dataset.busy==='false');
   const request=await page.evaluate(()=>window.__aiRequests[0]);assert.equal(request.authorized_preferences.location_hint,'上海');assert.ok(!JSON.stringify(request.authorized_preferences).includes('latitude'));assert.ok(!JSON.stringify(request.authorized_preferences).includes('longitude'));
   await page.locator('[data-settings]').click();await page.waitForFunction(()=>!document.querySelector('.yx-config [name=memory]').disabled);await page.locator('.yx-config [name=memory]').uncheck();await page.locator('.yx-config [data-save]').click();await page.waitForFunction(()=>document.querySelector('.yx-config [role=status]')?.textContent==='设置已保存。');await page.locator('#sheetBack').click();
   await page.locator('.yx-composer textarea').fill('再帮我推荐下一程');await page.locator('.yx-send').click();await page.waitForFunction(()=>window.__aiRequests.length===2&&document.querySelector('.yx-chat')?.dataset.busy==='false');assert.equal(await page.evaluate(()=>window.__aiRequests[1].authorized_preferences),undefined);
  });

  for(const width of [320,360,390])await run('header-controls-'+width,async page=>{
   for(const area of ['memory','service','tour']){
    if(area!=='memory')await section(page,area);
    const metric=await page.evaluate(()=>{const ids=['railToggle','homePlace','scopeSearch','ask'],boxes=ids.map(id=>{const b=document.getElementById(id),r=b.getBoundingClientRect();return {id,x:r.x,right:r.right,y:r.y,bottom:r.bottom,width:r.width,height:r.height,hidden:b.hidden};});const rect=selector=>document.querySelector(selector).getBoundingClientRect(),app=rect('#liteApp'),place=rect('#homePlace'),label=rect('#homePlace span'),arrow=rect('#homePlace svg'),ai=rect('#ask .ai-entry-icon');return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,boxes,placeCenterOffset:(place.x+place.width/2)-(app.x+app.width/2),arrowCenterOffset:(arrow.y+arrow.height/2)-(label.y+label.height/2),ai:{text:document.querySelector('#ask .ai-entry-icon img').alt,loaded:document.querySelector('#ask .ai-entry-icon img').complete&&document.querySelector('#ask .ai-entry-icon img').naturalWidth>=72,width:ai.width,height:ai.height,x:ai.x,right:ai.right,y:ai.y,bottom:ai.bottom},externalAiBadges:document.querySelectorAll('#ask .ai-entry-label').length};});
    measurements.push({area,...metric});assert.ok(metric.scrollWidth<=width);assert.ok(metric.boxes.every(b=>!b.hidden&&b.width>=44&&b.height>=44&&b.x>=0&&b.right<=width));
    assert.ok(Math.abs(metric.placeCenterOffset)<.5,'Location is centered in the top header');assert.ok(Math.abs(metric.arrowCenterOffset)<.5,'Chevron and caption share a center line');assert.equal(metric.ai.text,'AI');assert.equal(metric.ai.loaded,true);assert.equal(metric.ai.width,36);assert.equal(metric.ai.height,36);assert.equal(metric.externalAiBadges,0);const ask=metric.boxes.find(b=>b.id==='ask');assert.ok(metric.ai.x>=ask.x&&metric.ai.right<=ask.right&&metric.ai.y>=ask.y&&metric.ai.bottom<=ask.bottom);
    for(let i=0;i<metric.boxes.length;i++)for(let j=i+1;j<metric.boxes.length;j++){const a=metric.boxes[i],b=metric.boxes[j];assert.ok(a.right<=b.x+.5||b.right<=a.x+.5||a.bottom<=b.y+.5||b.bottom<=a.y+.5);}
    await page.screenshot({path:path.join(out,'header-'+area+'-'+width+'.png')});
   }
  },{width});
 }finally{
  await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({scope:'Real staged Android frontend in Chromium; synthetic Android transport/model and controlled GPS callbacks. No device GPS or external model call.',results,measurements,pageErrors:errors},null,2));
 }
 console.log(JSON.stringify({passed:results.filter(x=>x.pass).length,failed:results.filter(x=>!x.pass),pageErrors:errors},null,2));process.exitCode=results.some(x=>!x.pass)||errors.length?1:0;
}
main().catch(error=>{console.error(error);server.close();process.exitCode=1;});
