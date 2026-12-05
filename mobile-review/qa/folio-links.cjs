const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {proofs,launchBrowser,withReview}=require('./review-runtime.cjs');
let base;
const phone={viewport:{width:390,height:844},screen:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true,locale:'zh-CN',reducedMotion:'reduce'};
const qa=path.join(proofs,'folio'),app=path.join(__dirname,'..');
const seed=process.argv.includes('--seed');
const routes=['dianxi-town','dianxi-main'],services=['xizhou-inn','xizhou-photo'];
function testRecording(){
 const rate=8000,samples=2*rate,bytes=2*samples,wav=Buffer.alloc(44+bytes);
 wav.write('RIFF');wav.writeUInt32LE(36+bytes,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);
 wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(rate,24);wav.writeUInt32LE(2*rate,28);
 wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(bytes,40);
 for(let n=0;n<samples;n++)wav.writeInt16LE(Math.round(800*Math.sin(2*Math.PI*220*n/rate)),44+2*n);
 return 'data:audio/wav;base64,'+wav.toString('base64');
}
async function sender(page){
 const tap=s=>page.locator(s).first().tap();
 await page.goto(base+'/#tour');await page.evaluate(()=>document.fonts.ready);
 for(const id of routes){
  await tap('[data-tour="'+id+'"]');await tap('[data-ct-keep]');
  await page.locator('.jsv select').selectOption('dianxi');await tap('[data-trip-save]');await tap('#ltClose');
 }
 await tap('[data-area=service]');
 for(const [index,project] of ['stay','photo'].entries()){
  await tap('[data-svc-project="'+project+'"]');await tap('[data-svc-city=dianxi]');await tap('[data-svc-offer="'+services[index]+'"]');await tap('[data-svc-action=plan]');
  await page.locator('select[name=trip]').selectOption('dianxi');await tap('#ltSheetBody [type=submit]');await tap('#ltClose');
 }
 await page.evaluate(()=>{
  const schedule=ItineraryModel.read(JourneyBooks.get('dianxi'));
  schedule.days=[{id:'xizhou',title:'走进喜洲'},{id:'erhai',title:'沿湖慢行'}];
  schedule.entries.forEach(item=>{if(item.kind!=='activity')item.dayId=item.refId==='dianxi-main'?'erhai':item.refId==='xizhou-photo'?'':'xizhou';if(item.refId==='xizhou-inn')item.time='17:30'});
  if(!schedule.entries.some(e=>e.id==='lake-sunset'))schedule.entries.push({id:'lake-sunset',dayId:'erhai',kind:'activity',refId:'',title:'码头看落日',time:'18:10',place:'洱海西岸',note:'沿岸步行到码头。'});
  if(!JourneyBooks.saveItinerary('dianxi',schedule))throw Error('作者行程安排未保存');
 });
 await tap('[data-area=memory]');await tap('#ltTabs :is([data-view=books],[data-rm-scope=book])');await tap('[data-jr-open-book=dianxi]');await tap('[data-jr=journey-plan]');
 if(!seed)await page.evaluate(()=>{
  const m=store.moments.find(v=>v.id==='lake-film');
  m.attachments=[...(m.attachments||[]),{kind:'audio',file:'private-take-unselected',name:'未收入书页的录音'},{kind:'image',file:'private-photo-unselected',name:'未收入书页的照片'}];
  store.tourChannelOrders.push({id:'private-booking-canary',product:'dianxi-town',contact:'private-contact-canary',paid:1777});
 });
 if(!await page.locator('[data-trip-publish]').isVisible())await tap('[data-it-share]');
 await tap('[data-trip-publish]');
 const preview=page.locator('[data-trip-preview-link]');await preview.waitFor({timeout:30000});
 return preview.getAttribute('href');
}
async function waitFrame(page,index,kind){
 const fig=page.locator('[data-wxf-index="'+index+'"]');await fig.locator('[data-wxf-play="'+kind+'"]').tap();
 const v=fig.locator('video');await v.evaluate(video=>new Promise((resolve,reject)=>{
  if(video.currentTime>.08&&video.videoWidth)return resolve();
  const limit=setTimeout(()=>reject(Error('No decoded frame')),5000);
  const time=()=>{if(video.currentTime>.08&&video.videoWidth){clearTimeout(limit);video.removeEventListener('timeupdate',time);resolve()}};
  video.addEventListener('timeupdate',time);
 }));
 assert(await v.evaluate((n,live)=>n.playsInline&&n.videoWidth>0&&n.currentTime>0&&(!live||n.muted),kind==='live'));
 return v;
}
async function verifyPosters(page){
 return page.evaluate(async()=>{
  const results={};
  for(const key of ['demo-erhai-film','demo-bridge-live']){
   const video=document.createElement('video'),still=new Image();still.src=mediaArt[key+'-first'];
   await Promise.all([still.decode(),new Promise((resolve,reject)=>{video.onloadeddata=resolve;video.onerror=reject;video.preload='auto';video.muted=true;video.src=mediaArt[key]})]);
   const canvas=document.createElement('canvas');canvas.width=video.videoWidth;canvas.height=video.videoHeight;
   const context=canvas.getContext('2d',{willReadFrequently:true});
   const pixels=media=>{context.drawImage(media,0,0,canvas.width,canvas.height);return context.getImageData(0,0,canvas.width,canvas.height).data};
   const a=pixels(still),b=pixels(video);let diff=0;
   for(let n=0;n<a.length;n++){if(n%4!==3)diff+=Math.abs(a[n]-b[n])}
   results[key]=Number((diff/(a.length*.75)).toFixed(2));
   video.removeAttribute('src');video.load();
  }
  return results;
 });
}
async function shippedSample(request){
 const source=JSON.parse(await fs.readFile(path.join(app,'demo-share.json'),'utf8'));
 const reader=await request.get(base+'/demo/read');assert.equal(reader.status(),200);
 const url=new URL(reader.url()),id=url.pathname.split('/').pop();
 const edition=await (await request.get(base+'/api/shares/'+id)).json();
 assert.equal(edition.pages.length,source.pages.length);assert.deepEqual(edition.plan.itinerary,source.plan.itinerary);
 const pairs=[[source.cover,edition.cover]];
 for(const [i,page] of source.pages.entries()){
  const shared=edition.pages[i];assert.equal(shared.title,page.title);assert.equal(shared.credit,page.credit);
  pairs.push([page.image,shared.image]);
  if(page.audio)pairs.push([page.audio,shared.audio]);
  if(page.motion)pairs.push([page.motion.src,shared.motion.src],[page.motion.overlay,shared.motion.overlay]);
 }
 await Promise.all(pairs.map(async([original,link])=>{
  const response=await request.get(new URL(link,base).href);assert.equal(response.status(),200);
  assert((await response.body()).equals(Buffer.from(original.split(',')[1],'base64')),'示例公开媒体与制稿原件不一致');
 }));
 return edition.pages.length;
}
async function legacyAndEmpty(ctx,errors){
 const raw=JSON.parse(await fs.readFile(path.join(app,'demo-share.json'),'utf8'));
 delete raw.plan.itinerary;
 const publish=async(input)=>{
  const response=await ctx.request.post(base+'/api/shares',{data:input});assert.equal(response.status(),201);
  const result=await response.json();return {id:result.id,url:new URL(result.url,base).href};
 };
 const p=await ctx.newPage();p.on('pageerror',e=>errors.push(String(e)));p.setDefaultTimeout(6000);
 try{
  const old=await publish(raw);
  await p.goto(old.url);await p.locator('[data-wxf-tab=plan]').tap();assert.match(await p.locator('.wxf-plan').innerText(),/待安排/);
  await p.locator('[data-wxf-copy]').tap();await p.locator('[data-wxf-open-own]').tap();await p.locator('[data-itinerary-view]').waitFor();
  const stored=await p.evaluate(()=>JourneyBooks.get(new URL(location.href).searchParams.get('plan')));
  assert(stored.itinerary.entries.length>0&&stored.itinerary.entries.every(e=>e.dayId===''));assert.equal(stored.startDate,'');
  assert.equal(await p.locator('[data-it-tab=pending]').getAttribute('aria-pressed'),'true');
  const existingId='local-old-receipt';await p.evaluate(({id,oldId,seed})=>{
   localStorage.removeItem('roamind.journal-studio.v1.'+seed.id);
   const previous={...seed,id:oldId,trip:oldId,title:'之前保存的行程',startDate:'2027-01-02',sourcePlan:'shared:'+id};
   delete previous.itinerary;delete previous.kind;localStorage.setItem('roamind.journal-studio.v1.'+oldId,JSON.stringify(previous));
   localStorage.setItem('roamind.received-link.'+id,oldId);
  },{id:old.id,oldId:existingId,seed:stored});
  await p.goto(old.url);await p.getByRole('button',{name:'打开我的行程安排'}).tap();await p.locator('[data-itinerary-view="'+existingId+'"]').waitFor();
  assert.equal(await p.evaluate(()=>JourneyBooks.list().filter(b=>b.sourcePlan).length),1);
  assert.equal(await p.evaluate(id=>JourneyBooks.get(id).startDate,existingId),'2027-01-02');
  await p.goto(base+'/?openBook='+existingId+'#journal');await p.locator('[data-itinerary-view="'+existingId+'"]').waitFor();
  assert.equal(new URL(p.url()).searchParams.get('plan'),existingId);
  const draft={...raw,plan:{...raw.plan,routes:[],services:[],destinations:['喜洲'],startDate:'2027-01-01'}};
  const empty=await publish(draft);
  await p.goto(empty.url);await p.locator('[data-wxf-copy]').waitFor();assert(await p.locator('[data-wxf-copy]').isDisabled());await p.locator('[data-wxf-tab=plan]').tap();assert.match(await p.locator('.wxf-plan').innerText(),/没有添加/);
  const justPlan=await publish({...raw,pages:[]});
  await p.goto(justPlan.url);await p.locator('.wxf-plan').waitFor();assert(await p.locator('[data-wxf-tab=book]').isHidden());assert.match(await p.locator('.wxf-head').innerText(),/行程安排/);
  const again=await ctx.newPage();again.on('pageerror',e=>errors.push(String(e)));await again.goto(justPlan.url);
  await Promise.all([p,again].map(tab=>tab.locator('[data-wxf-copy]').tap()));
  await Promise.all([p,again].map(tab=>tab.waitForFunction(()=>document.querySelector('.wxf-success,[data-itinerary-view]'))));
  assert.equal(await p.evaluate(id=>Object.entries(localStorage).filter(([k,v])=>k.startsWith('roamind.journal-studio.v1.')&&JSON.parse(v).sourcePlan==='shared:'+id).length,justPlan.id),1);
  await again.close();await p.bringToFront();
  const withSound=await publish({...raw,pages:[{title:'测试录音',image:raw.pages[0].image,audio:testRecording()},raw.pages[0]]});
  await p.goto(withSound.url);await p.locator('[data-wxf-open]').tap();
  const bar=p.locator('.wxf-sound'),voice=bar.locator('audio');assert.match(await bar.innerText(),/本页录音/);assert(await p.locator('.wxf-credit').isHidden());
  await bar.getByRole('button',{name:'播放本页录音'}).tap();await p.waitForFunction(()=>document.querySelector('.wxf-sound audio')?.currentTime>.13);
  assert.equal(await voice.evaluate(el=>el.duration),2);await bar.getByRole('button',{name:'暂停本页录音'}).tap();await p.waitForFunction(()=>document.querySelector('.wxf-sound audio')?.paused);
  await bar.locator('input').focus();await p.keyboard.press('Home');await p.keyboard.press('PageUp');
  assert(await voice.evaluate(el=>el.currentTime>0&&el.currentTime<1));await bar.getByRole('button',{name:'播放本页录音'}).tap();await p.waitForFunction(()=>document.querySelector('.wxf-sound audio')?.currentTime>.5);
  await p.locator('[data-wxf-next]').tap();await p.waitForFunction(()=>document.querySelector('.wxf-sound audio')?.paused);
 }finally{await ctx.close()}
}
async function main(origin){
 base=origin;
 await fs.mkdir(qa,{recursive:true});const browser=await launchBrowser();
 try{
  const author=await browser.newContext(phone),reader=await browser.newContext(phone);
  const a=await author.newPage(),b=await reader.newPage();const errors=[];
  [a,b].forEach(p=>{p.setDefaultTimeout(6000);p.on('pageerror',e=>errors.push(String(e)))});
  let captured;
  if(seed){
   await a.route(base+'/api/shares',async route=>{
    if(route.request().method()==='POST'){
     captured=route.request().postDataJSON();return route.fulfill({json:{id:'preview-fixture',url:'/s/preview-fixture'}});
    }
    return route.continue();
   });
  }
  const link=await sender(a);
  if(seed){
   assert(captured?.version===1);
   assert.equal(captured.pages.length,5);
   assert.deepEqual(captured.pages.filter(p=>p.motion).map(p=>p.motion.kind),['video','live']);
   assert.deepEqual(captured.plan.routes.map(p=>p.id),routes);assert.deepEqual(captured.plan.services.map(p=>p.id),services);
   const seedDir=path.join(proofs,'seed'),file=path.join(seedDir,'demo-share.json');
   await fs.mkdir(seedDir,{recursive:true});
   await fs.writeFile(file,JSON.stringify(captured),'utf8');
   console.log('已生成五页审稿样册快照',file);return;
  }
  const id=new URL(link).pathname.split('/').pop();
  const publishedDemoPages=await shippedSample(b.request);
  const posterDifference=await verifyPosters(a);for(const [kind,diff] of Object.entries(posterDifference))assert(diff<12,kind+' poster RGB error '+diff);
  assert(Object.keys(await a.evaluate(()=>localStorage)).every(k=>!k.startsWith('roamind.received-link.')));
  const response=await b.request.get(base+'/api/shares/'+id);assert.equal(response.status(),200);
  const snapshot=await response.json();assert.equal(snapshot.version,1);assert.equal(snapshot.pages.length,5);assert.equal(publishedDemoPages,5);assert.deepEqual(snapshot.plan.services.map(v=>v.id),services);
  assert.equal(snapshot.pages[0].credit,'demo-erhai');assert.equal(snapshot.pages[1].credit,'demo-yunnan-birds');assert.equal(snapshot.pages[2].credit,'demo-xizhou');
  assert(snapshot.pages[1].audio,'演示样册缺少承诺的可播放录音');
  assert(snapshot.pages[0].motion.src.startsWith('/api/shares/'));assert(!JSON.stringify(snapshot).includes('data:video'));
  assert(!/private-(take-unselected|photo-unselected|booking-canary|contact-canary)/.test(JSON.stringify(snapshot)));assert(!snapshot.pages[0].audio);
  const shot=async name=>{await b.evaluate(()=>document.fonts.ready);await b.waitForTimeout(160);await b.screenshot({path:path.join(qa,name+'.png'),scale:'device',type:'png'})};
  await b.goto(link+'?scene=chat');await b.locator('[data-wx-open-card] img').first().evaluate(i=>i.decode());await shot('chat');
  await b.locator('[data-wx-open-card]').tap();await b.locator('.is-cover .wxf-paper').evaluate(i=>i.decode());assert.equal(new URL(b.url()).search,'');await shot('front');
  assert(await b.locator('#liteDock').isHidden());assert.match(await b.locator('[data-wxf-open]').innerText(),/翻开/);
  await b.emulateMedia({reducedMotion:'no-preference'});await b.locator('[data-wxf-open]').tap();
  await b.locator('.wxf-unfold').waitFor({state:'attached'});await b.locator('.wxf-unfold').waitFor({state:'detached'});
  await b.emulateMedia({reducedMotion:'reduce'});
  const first=b.locator('[data-wxf-index="1"] .wxf-paper');
  assert(await first.evaluate(async img=>{await img.decode();return img.naturalWidth>100}));
  const attribution=b.locator('.wxf-credit');assert.equal(new URL(await attribution.getAttribute('href'),base).hash,'#demo-erhai');
  const credits=await b.request.get(new URL(await attribution.getAttribute('href'),base).href);
  assert.equal(credits.status(),200);const creditHTML=await credits.text();
  for(const p of snapshot.pages)if(p.credit)assert(creditHTML.includes('id="'+p.credit+'"'),'署名无对应条目 '+p.credit);
  const asset=new URL(snapshot.pages[0].motion.src,base).href;
  let allowVideo;const release=new Promise(resolve=>{allowVideo=resolve});
  await b.route(asset,async route=>{await release;await route.continue()});
  const waiting=waitFrame(b,1,'video');
  try{
   await b.locator('[data-wxf-index="1"] [data-wxf-play][aria-busy=true]').waitFor();
   assert.equal(await b.locator('[data-wxf-index="1"] video').evaluate(n=>getComputedStyle(n).opacity),'0');
   assert(await first.isVisible());
  }finally{allowVideo()}
  const v=await waiting;await b.unroute(asset);assert.equal(await v.evaluate(n=>getComputedStyle(n).opacity),'1');
  await b.waitForFunction(()=>document.querySelector('[data-wxf-index="1"] video')?.currentTime>=1.1);await shot('reader');
  await b.locator('[data-wxf-next]').tap();await b.waitForFunction(()=>document.querySelector('[data-wxf-index="2"]').getAttribute('aria-hidden')==='false');
  assert(await v.evaluate(el=>el.paused&&!el.getAttribute('src')));
  let audioVerified=false,audioPeak=0;
  if(snapshot.pages[1].audio){
   const sound=b.locator('[data-wxf-index="2"] .wxf-sound'),play=sound.locator('button'),audio=sound.locator('audio');
   assert.equal(await sound.locator('b').textContent(),snapshot.pages[1].credit==='demo-yunnan-birds'?'云南村边 · 鸟鸣实录':'湖岸风声 · 原创合成');
   audioPeak=await audio.evaluate(async el=>{
    const context=new AudioContext();
    try{const decoded=await context.decodeAudioData(await (await fetch(el.currentSrc||el.src)).arrayBuffer());let peak=0;
     for(let i=0;i<decoded.numberOfChannels;i++){for(const value of decoded.getChannelData(i))peak=Math.max(peak,Math.abs(value))}
     return Number(peak.toFixed(4));
    }finally{await context.close()}
   });assert(audioPeak>.001,'演示音频没有可辨识的信号');
   await play.tap();await b.waitForFunction(()=>document.querySelector('[data-wxf-index="2"] audio').currentTime>.25);
   assert(await audio.evaluate(el=>Number.isFinite(el.duration)&&!el.paused));await play.tap();await b.waitForFunction(()=>document.querySelector('[data-wxf-index="2"] audio')?.paused);
   const seek=sound.locator('input'),rect=await seek.boundingBox();await seek.tap({position:{x:Math.round(rect.width*.53),y:Math.round(rect.height/2)}});
   await play.tap();await b.waitForFunction(()=>{const e=document.querySelector('[data-wxf-index="2"] audio');return !e.paused&&e.currentTime>=e.duration*.45});
   await shot('audio');audioVerified=true;await b.locator('[data-wxf-next]').tap();
   await b.waitForFunction(()=>document.querySelector('[data-wxf-index="2"] audio').paused);
  }else await b.locator('[data-wxf-next]').tap();
  const live=await waitFrame(b,3,'live');await shot('live-page');
  await b.locator('[data-wxf-tab=plan]').tap();assert(await live.evaluate(el=>el.paused&&!el.getAttribute('src')));assert.match(await b.locator('.wxf-plan').innerText(),/走进喜洲/);assert.match(await b.locator('.wxf-plan').innerText(),/码头看落日/);await shot('plan');
  await b.reload();await b.getByRole('button',{name:/继续读第 3 页/}).tap();await b.locator('[data-wxf-index="3"][aria-hidden=false]').waitFor();
  for(let n=4;n<=snapshot.pages.length;n++){
   await b.locator('[data-wxf-next]').tap();
   const page=b.locator('[data-wxf-index="'+n+'"][aria-hidden=false]');
   await page.waitFor();assert(await page.locator('.wxf-paper').evaluate(async img=>{await img.decode();return img.naturalWidth>=300&&img.naturalHeight>=300}));
   assert.equal(new URL(await b.locator('.wxf-credit').getAttribute('href'),base).hash,'#'+snapshot.pages[n-1].credit);
   await shot('page-'+n);
  }
  assert(await b.locator('[data-wxf-next]').isDisabled());
  await b.locator('[data-wxf-copy]').tap();await b.locator('[data-wxf-open-own]').waitFor();assert.equal(await b.locator('.wxf-ticket img, .wxf-ticket canvas').count(),0);assert.match(await b.locator('.wxf-ticket').innerText(),/出发日期待定/);await shot('success');
  await b.locator('[data-wxf-open-own]').tap();
  await b.waitForFunction(()=>location.hash==='#itinerary'&&new URLSearchParams(location.search).has('plan')&&document.querySelector('#ltMain')?.innerText.includes('四方街会合'));
  assert.equal(await b.locator('.jr-empty').count(),0);await shot('own');
  const received=await b.evaluate(()=>JourneyBooks.list().filter(x=>x.sourcePlan));
  assert.equal(received.length,1);const book=received[0];assert.equal(book.kind,'plan');assert.equal(book.startDate,'');assert.equal(book.pages.length,0);assert.deepEqual(book.destinations,['喜洲','洱海']);assert.deepEqual(book.routes.map(v=>v.id),routes);assert.deepEqual(book.services.map(v=>v.id),services);
  assert.deepEqual(book.itinerary,snapshot.plan.itinerary);
  assert(!JSON.stringify(book).includes('data:image')&&!JSON.stringify(book).includes('api/shares/')&&!JSON.stringify(book).includes('priceHint'));
  assert(!await b.evaluate(()=>JourneyBooks.journals().some(j=>j.sourcePlan)));
  assert(!await b.evaluate(()=>JSON.stringify(store).includes('private-booking-canary')));
  assert.deepEqual(await b.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('roamind.journal-studio.v1.'))),['roamind.journal-studio.v1.'+book.id]);
  await b.locator('[data-it-meta]').tap();
  await b.locator('[data-it-meta-form] [name=startDate]').fill('2027-02-09');
  await b.locator('[data-it-meta-form] [type=submit]').tap();
  await b.locator('[data-it-tab=pending]').tap();await b.locator('[data-it-entry=service-xizhou-photo]').tap();
  await b.locator('[data-it-entry-form] [name=dayId]').selectOption('erhai');await b.locator('[data-it-entry-form] [name=time]').fill('16:15');
  await b.locator('[data-it-entry-form] [type=submit]').tap();await b.reload();await b.locator('[data-itinerary-view]').waitFor();
  const altered=await b.evaluate(id=>JourneyBooks.get(id),book.id);assert.equal(altered.startDate,'2027-02-09');
  assert(altered.itinerary.entries.some(e=>e.refId==='xizhou-photo'&&e.dayId==='erhai'&&e.time==='16:15'));
  assert.equal((await (await a.request.get(base+'/api/shares/'+id)).json()).plan.itinerary.entries.find(e=>e.refId==='xizhou-photo').dayId,'');
  await b.locator('[data-it-day=erhai]').tap();await shot('own-edited');
  await b.goto(link);await b.getByRole('button',{name:'打开我的行程安排'}).tap();await b.locator('[data-itinerary-view]').waitFor();assert.equal(new URL(b.url()).searchParams.get('plan'),book.id);assert.equal(await b.evaluate(()=>JourneyBooks.list().filter(x=>x.sourcePlan).length),1);
  await b.setViewportSize({width:320,height:568});await b.goto(link);
  const track=b.locator('.wxf-track');await track.waitFor();
  const rect=await track.boundingBox();const y=Math.round(rect.y+rect.height*.5),s=await reader.newCDPSession(b);
  await s.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:266,y}]});
  for(const x of [245,210,170,130,90,52]){await s.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y}]});await b.waitForTimeout(32)}
  await s.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await b.waitForFunction(()=>document.querySelector('[data-wxf-index="1"]')?.getAttribute('aria-hidden')==='false');
  await b.setViewportSize({width:736,height:414});await b.locator('[data-wxf-tab=plan]').tap();
  assert.equal(await b.evaluate(()=>document.documentElement.scrollWidth),736);
  assert(await b.locator('[data-wxf-copy]').isVisible());await s.detach();
  await legacyAndEmpty(await browser.newContext(phone),errors);
  await fs.writeFile(path.join(qa,'checked.json'),JSON.stringify({link,plan:book.id,publishedDemoPages,originalPages:snapshot.pages.length,copiedPages:book.pages.length,routeIds:routes,serviceIds:services,days:book.itinerary.days.length,entries:book.itinerary.entries.length,audioVerified,audioPeak,posterDifference},null,2));
  assert.deepEqual(errors,[]);console.log('PASS: actual share, separate recipient, cover unfold/resume, video/live, audio:',audioVerified,'scheduled days and pending services, exact itinerary deep link, no copied media/price, legacy/empty plan and no duplicate.',id);
 }finally{await browser.close()}
}
withReview(main).catch(e=>{console.error(e);process.exitCode=1});
