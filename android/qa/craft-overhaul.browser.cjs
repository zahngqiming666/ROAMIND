/* Run against sync-visual-assets output. The browser bridge captures actual exported bytes. */
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require(process.env.ROAMIND_PLAYWRIGHT||'playwright');
const assets=path.resolve(process.env.ROAMIND_QA_ASSETS),out=path.resolve(process.env.ROAMIND_QA_OUT);
const mime={'.html':'text/html;charset=utf-8','.js':'application/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.ttf':'font/ttf','.mp4':'video/mp4','.m4a':'audio/mp4','.wav':'audio/wav','.json':'application/json'};
const errors=[],results=[];
const chosenCases=new Set((process.env.ROAMIND_QA_CASES||'').split(',').map(s=>s.trim()).filter(Boolean));
fs.mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{
 try{
  const url=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  const folder=/^\/journal\//.test(url)?assets:path.join(assets,'client');
  const file=path.resolve(folder,'.'+(url==='/'?'/index.html':url));
  assert.ok(file.startsWith(folder+path.sep));const bytes=fs.readFileSync(file);
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});res.end(bytes);
 }catch{res.writeHead(404);res.end()}
});
function bridge(){
 if(location.protocol==='http:')localStorage.setItem('roamind.theme.v1','light');
 window.__files={};window.__sent=[];
 window.AndroidClient={profile:()=>JSON.stringify({base:'',demo:true,demoSigned:true,signed:false,preview:false,name:'演示旅行者'}),ready(){},stopAdvice(){},readerSpread(open){window.__readerSpread=open},
  request(id,action,args){
   const a=JSON.parse(args);let result=null;
   if(action==='legacy')result={books:[],moments:[]};
   if(action==='moment-start'){result=String(Object.keys(__files).length);__files[result]={name:a[0],chunks:[]}}
   if(action==='moment-write')__files[a[0]].chunks.push(a[1]);
   if(action==='moment-share'||action==='moment-save')__sent.push(Array.isArray(a[0])?a[0][0]:a[0]);
   if(action==='device-model')result={};
   queueMicrotask(()=>roamindResult(id,true,result));
  }};
}
async function run(browser,size){
 const [width,height]=size,dir=path.join(out,width+'x'+height);fs.mkdirSync(dir,{recursive:true});
 async function makeContext(){
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',colorScheme:width===390?'light':'dark',hasTouch:true,isMobile:true});
  await ctx.addInitScript(bridge);return ctx;
 }
 const context=await makeContext();
 function observe(page){
  page.on('pageerror',e=>errors.push(['PAGE_ERROR',width,e.message]));
  page.on('console',m=>{if(m.type()==='error')errors.push(['CONSOLE',width,m.text()])});
  page.on('response',r=>{if(r.status()>=400)errors.push(['HTTP',width,r.status(),r.url()])});
  page.on('requestfailed',r=>{if(!r.failure()?.errorText.includes('ABORTED'))errors.push(['REQUEST',width,r.failure()?.errorText,r.url().slice(0,200)])});
 }
 const base='http://127.0.0.1:'+server.address().port;
 async function test(name,fn,{isolated=false}={}){
  if(chosenCases.size&&!chosenCases.has(name))return;
  const ctx=isolated?await makeContext():context;
  const p=await ctx.newPage();observe(p);p.setDefaultTimeout(5500);
  const shot=async label=>{await p.waitForTimeout(270);await p.screenshot({path:path.join(dir,label+'.png')});assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'document overflow')};
  const click=async sel=>p.locator(sel).first().click();
  const exported=async file=>{await p.waitForFunction(()=>__sent.length>0);const chunks=await p.evaluate(()=>__files[__sent.shift()].chunks);const target=path.join(dir,file);fs.writeFileSync(target,Buffer.concat(chunks.map(s=>Buffer.from(s,'base64'))));return target};
  try{
   if(name==='launch'){await p.route('**/client.js',async r=>{await new Promise(resolve=>setTimeout(resolve,800));await r.continue()})}
   await p.goto(base,{waitUntil:'commit'});
   if(name==='launch'){await p.locator('#roamindLaunch .rl-name').waitFor();assert.equal(await p.locator('#roamindLaunch svg,.rl-mark-wrap').count(),0);await shot('01-launch')}
   await p.waitForFunction(()=>window.RoamindAccount&&document.querySelector('#ltMain button'));
   await p.locator('#roamindLaunch').waitFor({state:'hidden'});await p.evaluate(()=>document.fonts.ready);
   await fn(p,{shot,click,exported,dir});
   results.push({width,height,name,pass:true});console.log('PASS',width,name);
  }catch(e){results.push({width,height,name,pass:false,reason:e.message});console.log('FAIL',width,name,e.message.slice(0,550));await p.screenshot({path:path.join(dir,'fail-'+name+'.png')}).catch(()=>{});fs.writeFileSync(path.join(dir,'fail-'+name+'.txt'),await p.locator('body').innerText().catch(()=>''))}
  finally{await p.close();if(isolated)await ctx.close()}
 }
 await test('launch',async(p,{shot})=>{await shot('02-moments');assert.equal(await p.locator('#liteDock .rm-sign').count(),3);assert.equal(await p.locator('#ltBrand').evaluate(e=>e.naturalWidth),408);assert.deepEqual(await p.evaluate(()=>[document.documentElement.dataset.uiTheme,localStorage.getItem('roamind.theme.v1'),getComputedStyle(document.documentElement).colorScheme]),['dark',null,'dark'])});
 if(!chosenCases.size||['page-heights-offline','page-heights-app','reader-hit-targets'].some(name=>chosenCases.has(name))){
  const heights=require('./journal-page-size.browser.cjs');
  await test('page-heights-offline',heights.offline,{isolated:true});
  await test('page-heights-app',heights.app,{isolated:true});
  await test('reader-hit-targets',heights.hitTargets,{isolated:true});
 }
 await test('moment',async(p,{click,shot,exported})=>{
  await click('[data-rm-holo]');await shot('03-card-studio');
  const picker=p.locator('[data-hv-cutout]'),thumb=p.locator('[data-hv-cutout-preview]');
  assert.equal(await picker.locator('option').count(),25);
  assert.ok(!(await picker.inputValue()).startsWith('badge-'));
  assert.equal(await p.locator('[data-hv-optin]').isChecked(),false);
  const badgeIds=await picker.locator('optgroup[label="旅行徽章"] option').evaluateAll(options=>options.map(o=>o.value));
  assert.equal(badgeIds.length,6);
  const images=new Set();
  for(const id of badgeIds){
   const previous=await thumb.getAttribute('src');
   await picker.selectOption(id);
   await p.waitForFunction(prev=>{const el=document.querySelector('[data-hv-cutout-preview]');return !el.hidden&&el.complete&&el.naturalWidth>0&&el.getAttribute('src')!==prev},previous);
   images.add(await thumb.getAttribute('src'));
  }
  assert.equal(images.size,6);await click('[data-hv-position=left]');const expected=await thumb.getAttribute('src');
  await click('[data-hv-save]');await click('[data-hv-html]');const file=await exported('moment.html');
  const html=fs.readFileSync(file,'utf8');assert.ok(html.includes('data:image/')&&html.includes('class="rm-sign"'));
  await p.goto('file:///'+file.replaceAll('\\','/'));await shot('04-wax-envelope');
  await click('#hvWaxBtn');await p.waitForFunction(()=>!document.querySelector('main').inert);await click('#flipBtn');
  await click('[data-s=kraft]');assert.equal(await p.locator('#card').getAttribute('data-flipped'),'true');await shot('05-card-back');
  const back=p.locator('.back .paper-cutout');assert.equal(await back.getAttribute('src'),expected);assert.equal(await back.getAttribute('data-position'),'left');
 });
 await test('reader',async(p,{click,shot})=>{
  await p.evaluate(()=>enterBook('dianxi'));await p.locator('.rr-room').waitFor();
  await click('[data-rr-step="1"]');await p.waitForTimeout(700);await click('[data-rr-pin]');await shot('06-reader-ribbon');
  const shortcut=p.locator('[data-rr-spread-shortcut]');
  await shortcut.click();assert.equal(await shortcut.getAttribute('aria-pressed'),'true');
  assert.ok(await p.locator('.rr-index').isHidden(),'overview is a separate reader view');
  assert.ok(await p.locator('.rr-pages .rr-leaf').evaluateAll(leaves=>leaves.every(leaf=>{
   const page=leaf.getBoundingClientRect(),viewport=leaf.closest('.rr-viewport').getBoundingClientRect();
   return [...leaf.querySelectorAll('.rr-leaf-actions > *')].every(action=>{
    const box=action.getBoundingClientRect();return box.left>=page.left-1&&box.right<=page.right+1&&box.top>=viewport.top-1&&box.bottom<=viewport.bottom+1&&box.width>0;
   });
  })),'each action fits on its own page');
  await shot('07-spread');assert.equal(await p.evaluate(()=>window.__readerSpread),true);
  if(width>height)assert.ok(await p.locator('.rr-reading-modes button').evaluateAll(buttons=>buttons.every(b=>b.scrollWidth<=b.clientWidth+1)&&buttons[0].getBoundingClientRect().bottom<=buttons[1].getBoundingClientRect().top));
  await click('[data-rr-mode=flat]');await shot('08-scroll');assert.equal(await p.evaluate(()=>window.__readerSpread),false);await click('[data-rr-directory]');await shot('09-directory');
  assert.ok(await p.locator('.rr-index').isVisible());assert.ok(await p.locator('.rr-pages').isHidden());
 });
 await test('workshop',async(p,{click,shot})=>{
  await p.evaluate(()=>enterBook('dianxi'));await click('[data-rr-edit]');await p.locator('.jr-editor-main').waitFor();await shot('10-workshop');await click('[data-jr-tool=words]');
  await p.locator('[name=jrTitle]').fill('沿途的山色');await click('[data-jr=revert]');assert.notEqual(await p.locator('[name=jrTitle]').inputValue(),'沿途的山色');
  await click('[data-jr=redo]');assert.equal(await p.locator('[name=jrTitle]').inputValue(),'沿途的山色');await shot('11-workshop-redo');
  await click('[data-jr=moreTools]');assert.equal(await p.locator('[data-jr=moreTools]').getAttribute('aria-expanded'),'true');
  await click('[data-jr-tool=move]');assert.equal(await p.locator('[data-jr-tool=move]').getAttribute('aria-pressed'),'true');
  await click('[data-jr-tool=stamp]');assert.ok(await p.locator('.jr-extra-tools').isHidden());await click('[data-jr-sticker]');
  const canvas=p.locator('.jr-workproof canvas').first();await canvas.evaluate(el=>el.scrollIntoView({block:'center'}));const r=await canvas.boundingBox();
  const cx=r.x+r.width/2,cy=Math.max(85,Math.min(height-85,r.y+r.height*.45));
  await p.mouse.move(cx-28,cy);await p.mouse.down();await p.mouse.move(cx+5,cy,{steps:8});await shot('11b-magnetic-guide');await p.mouse.up();
  await p.waitForFunction(()=>Object.keys(localStorage).filter(k=>k.startsWith('roamind.page-edit.v1.')).some(k=>JSON.parse(localStorage.getItem(k)).page?.stickers?.at(-1)?.x===.5));
 });
 await test('cover-diy',async(p,{click,shot,dir})=>{
  const pages=await p.evaluate(()=>JSON.stringify(JourneyBooks.get('dianxi').pages));
  const open=async()=>{
   await p.evaluate(()=>switchTo('memory','books','all'));await click('.jr-library-head [data-jr=manage]');await click('[data-jr-edit-book=dianxi]');
   await click('[data-cover-design]');await p.locator('.jr-workproof canvas[data-ready=true]').waitFor();
  };
  const draft=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('roamind.cover-art.v1.dianxi')).page.stickers);
  const canvas=p.locator('.jr-workproof canvas');
  const point=async(x,y)=>{await canvas.evaluate(el=>el.scrollIntoView({block:'center'}));const r=await canvas.boundingBox();return {x:r.x+x*r.width,y:r.y+y*r.height}};
  const place=async(kit,type,x,y)=>{await click('[data-jr-kit="'+kit+'"]');await click('[data-jr-sticker="'+type+'"]');const pos=await point(x,y);await p.mouse.click(pos.x,pos.y)};
  await open();
  const selector=p.locator('[data-jr-cover-theme]'),themes=await selector.locator('option').evaluateAll(opts=>opts.map(o=>o.value));
  assert.equal(new Set(themes).size,10);const renders=new Set();
  const select=async key=>{await selector.selectOption(key);await p.waitForFunction(t=>document.querySelector('.jr-workproof canvas[data-ready=true]')?.dataset.coverTemplate===t,key)};
  for(const theme of themes){await select(theme);renders.add(await canvas.evaluate(c=>c.toDataURL('image/jpeg',.7)))}
  assert.equal(renders.size,10,'each choice renders a distinct binding');
  await select('lake');await place('paper-town','paper-boat',.70,.77);await place('paper-badges','badge-suitcase',.70,.77);
  await click('[data-jr-layer=down]');let stickers=await draft();assert.ok(stickers[0].z>stickers[1].z);
  await click('[data-jr=revert]');assert.ok((await draft())[0].z<(await draft())[1].z);
  await click('[data-jr=redo]');assert.deepEqual(await draft(),stickers);
  await p.locator('[data-jr-layer-target]').selectOption('sticker:0');
  const from=await point(.70,.77),to=await point(.52,.74);
  await p.mouse.move(from.x,from.y);await p.mouse.down();await p.mouse.move(to.x,to.y,{steps:5});await p.mouse.up();
  assert.ok((await draft())[0].x<.60);
  const scale=p.locator('[data-jr-scale]');await scale.focus();await scale.press('ArrowRight');assert.ok((await draft())[0].scale>1);
  await canvas.evaluate(c=>c.scrollIntoView({block:'center'}));await shot('33-cover-diy-workshop');
  await click('[data-jr=liftPaper]');assert.equal((await draft()).length,1);await click('[data-jr=revert]');stickers=await draft();assert.equal(stickers.length,2);
  await click('[data-jr=savepage]');await click('[data-jr=viewSaved]');
  const shape=()=>p.evaluate(()=>{const b=JourneyBooks.get('dianxi');return [b.template,b.coverDesign,b.pages.length]});
  assert.deepEqual((await shape()).slice(0,2),['lake',{stickers}]);await p.reload();await open();
  assert.equal(await p.locator('[data-jr-layer-target] option').count(),3);
  await select('forest');await click('[data-jr=savepage]');await click('[data-jr=viewSaved]');
  await p.locator('.jr-coverproof canvas[data-cover-template=forest][data-ready=true]').waitFor();
  assert.deepEqual((await shape()).slice(0,2),['forest',{stickers}]);assert.equal(await p.evaluate(()=>JSON.stringify(JourneyBooks.get('dianxi').pages)),pages);
  await shot('34-cover-diy-saved');
  await p.reload();await p.waitForFunction(()=>window.JourneyBooks?.get('dianxi'));await p.evaluate(()=>switchTo('memory','books','all'));
  const shelf=p.locator('[data-jr-open-book=dianxi] canvas[data-ready=true]');await shelf.waitFor();
  const check=await shelf.evaluate(async c=>{
   const b=JourneyBooks.get('dianxi'),plain={...b,coverDesign:null};
   const render=async(book,n)=>{const cv=document.createElement('canvas');await XYBook.drawCover(cv,book,n);return cv};
   const asData=blob=>new Promise(resolve=>{const f=new FileReader();f.onload=()=>resolve(f.result);f.readAsDataURL(blob)});
   const poster=async book=>asData(await RoamindShareCards.renderAt(book,'book',0));
   const jpg=(await render(b,832)).toDataURL('image/jpeg',.91),html=await(await RoamindShare.bookFile(b)).text();
   // Screen and offscreen canvases can antialias the same high-frequency illustration differently.
   // Compare the actual sticker area at shelf size against both rendered alternatives.
   const swatch=cv=>{const tiny=document.createElement('canvas');tiny.width=32;tiny.height=16;const x=tiny.getContext('2d');x.drawImage(cv,cv.width*.39,cv.height*.64,cv.width*.45,cv.height*.22,0,0,32,16);return x.getImageData(0,0,32,16).data};
   const shelf=swatch(c),delta=cv=>swatch(cv).reduce((n,v,i)=>n+Math.abs(v-shelf[i]),0)/shelf.length;
   return {decoratedDistance:delta(await render(b,c.width)),plainDistance:delta(await render(plain,c.width)),difference:jpg!==(await render(plain,832)).toDataURL('image/jpeg',.91),jpg,html,poster:await poster(b),basePoster:await poster(plain)};
  });
  assert.ok(check.decoratedDistance<check.plainDistance*.25,'shelf sticker crop matches the decorated cover');assert.ok(check.difference,'cover design changes the image');assert.notEqual(check.poster,check.basePoster);assert.ok(check.html.includes(check.jpg),'decorated cover embedded in offline bytes');
  await click('.jr-library-head [data-jr=manage]');await click('[data-jr-edit-book=dianxi]');await click('[data-cover-design]');
  await p.locator('[data-jr-layer-target]').selectOption('sticker:1');await click('[data-jr=liftPaper]');
  const last=await point(stickers[0].x,stickers[0].y);await p.mouse.click(last.x,last.y);await click('[data-jr=liftPaper]');
  await click('[data-jr=savepage]');await click('[data-jr=viewSaved]');assert.deepEqual((await shape())[1],{stickers:[]});
  assert.ok(await p.evaluate(async()=>{const b=JourneyBooks.get('dianxi'),a=document.createElement('canvas'),z=document.createElement('canvas');await XYBook.drawCover(a,b,440);await XYBook.drawCover(z,{...b,coverDesign:null},440);return a.toDataURL()===z.toDataURL()}),'clearing the last sticker restores the baseline exactly');
  await p.reload();await p.waitForFunction(()=>window.JourneyBooks?.get('dianxi'));await p.evaluate(()=>switchTo('memory','books','all'));
  await click('.jr-library-head [data-jr=new]');await click('[data-cover-design]');
  assert.equal(await p.locator('[data-jr-layer-target] option[value^="sticker:"]').count(),0,'a new cover starts undecorated');
  await place('paper-keepsakes','paper-tickets',.78,.80);await click('[data-jr=savepage]');await click('[data-jr=viewSaved]');
  await p.locator('#ltDialog').waitFor({state:'hidden'});await p.locator('.jr-coverproof canvas[data-ready=true]').waitFor();
  const draftBook=await p.evaluate(()=>JSON.parse(localStorage.getItem('roamind.new-book-cover.v1')));
  assert.equal(draftBook.coverDesign.stickers[0].type,'paper-tickets');
  const name=p.locator('.jr-coverform [name=name]');await name.fill('纸饰新册');assert.equal(await name.inputValue(),'纸饰新册');
  await name.press('Enter');await p.waitForFunction(()=>JourneyBooks.list().some(b=>b.title==='纸饰新册'));
  assert.deepEqual(await p.evaluate(()=>{const b=JourneyBooks.list().find(b=>b.title==='纸饰新册');return [b.pages.length,b.coverDesign.stickers[0].type]}),[0,'paper-tickets']);
  fs.writeFileSync(path.join(dir,'cover-diy-share.png'),Buffer.from(check.poster.split(',')[1],'base64'));
  const file=path.join(dir,'cover-diy-book.html');fs.writeFileSync(file,check.html);
  await p.context().setOffline(true);await p.goto(require('node:url').pathToFileURL(file).href);
  const cover=p.locator('.wxf-leaf.is-cover img');await cover.waitFor();assert.equal(await cover.getAttribute('src'),check.jpg);await shot('35-cover-diy-offline');await click('[data-wxf-open]');
 },{isolated:true});
 await test('keepsakes',async(p,{click,shot,exported,dir})=>{
  await p.evaluate(()=>enterBook('dianxi'));await click('[data-rr-edit="0"]');await click('[data-jr-tool=stamp]');
  const kit=p.locator('.jr-keepsake-tray [data-jr-sticker]');
  assert.equal(await kit.count(),6);
  await p.waitForFunction(()=>document.querySelectorAll('.jr-keepsake-tray button:enabled').length===6);
  await kit.first().evaluate(el=>el.parentElement.scrollIntoView({block:'center'}));await shot('28-paper-tray');
  const canvas=p.locator('.jr-workproof canvas'),points=[[.20,.20],[.55,.2],[.80,.34],[.20,.62],[.52,.72],[.77,.78]];
  const point=async(x,y)=>{
   await canvas.evaluate(el=>el.scrollIntoView({block:'center'}));
   const r=await canvas.boundingBox();return {x:r.x+x*r.width,y:r.y+y*r.height};
  };
  const placed=()=>p.evaluate(()=>{
   const key=Object.keys(localStorage).find(k=>k.startsWith('roamind.page-edit.v1.dianxi/'));
   return JSON.parse(localStorage.getItem(key)).page.stickers.filter(s=>s.type.startsWith('paper-'));
  });
  for(const [i,[x,y]] of points.entries()){
   await kit.nth(i).click();const where=await point(x,y);await p.mouse.click(where.x,where.y);
  }
  assert.equal((await placed()).length,6);
  const from=await point(.77,.78),to=await point(.73,.68);await p.mouse.move(from.x,from.y);await p.mouse.down();await p.mouse.move(to.x,to.y,{steps:5});await p.mouse.up();
  const seal=(await placed()).at(-1);assert.ok(seal.y<.74);
  const center=await point(seal.x,seal.y);
  const input=await p.context().newCDPSession(p);
  const touches=dx=>[{x:center.x-dx,y:center.y,id:1},{x:center.x+dx,y:center.y,id:2}];
  await input.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:touches(6).slice(0,1)});
  await input.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:touches(6)});
  await input.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:touches(9)});
  await input.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await input.detach();
  await p.waitForFunction(()=>+document.querySelector('[data-jr-scale]').value>125);
  const resized=await placed();assert.ok(resized.at(-1).scale>1.25);
  await click('[data-jr=liftPaper]');assert.equal((await placed()).length,5);
  await click('[data-jr=revert]');assert.deepEqual(await placed(),resized);
  await click('[data-jr=redo]');assert.equal((await placed()).length,5);
  await click('[data-jr=revert]');await click('[data-jr=savepage]');
  await p.reload();await p.waitForFunction(()=>window.JourneyBooks?.get('dianxi'));
  assert.deepEqual(await p.evaluate(()=>JourneyBooks.get('dianxi').pages[0].stickers.filter(s=>s.type.startsWith('paper-'))),resized);
  await p.evaluate(()=>enterBook('dianxi'));await p.locator('.rr-pages canvas.jr-leaf').waitFor();await shot('29-paper-page');
  const check=await p.evaluate(async()=>{
   const book=JourneyBooks.get('dianxi'),page=book.pages[0];
   const render=async(leaf,w)=>{const cv=document.createElement('canvas');await XYBook.drawLeaf(cv,book,leaf,0,w);return cv};
   const decorated=await render(page,384),plain=await render({...page,stickers:page.stickers.filter(s=>!s.type.startsWith('paper-'))},384);
   const a=decorated.getContext('2d'),b=plain.getContext('2d');
   const changed=page.stickers.filter(s=>s.type.startsWith('paper-')).map(s=>{
    const x=Math.round(s.x*384)-14,y=Math.round(s.y*480)-14,ap=a.getImageData(x,y,28,28).data,bp=b.getImageData(x,y,28,28).data;
    let n=0;for(let i=0;i<ap.length;i+=4)if(Math.abs(ap[i]-bp[i])+Math.abs(ap[i+1]-bp[i+1])+Math.abs(ap[i+2]-bp[i+2])>22)n++;return n;
   });
   return {changed,bookImage:(await render(page,920)).toDataURL('image/jpeg',.9),cardImage:(await render(page,900)).toDataURL('image/jpeg',.92)};
  });
  assert.ok(check.changed.every(n=>n>120),'all six cells visibly changed the saved page');
  const html=await p.evaluate(async()=>(await RoamindShare.bookFile(JourneyBooks.get('dianxi'))).text());assert.ok(html.includes(check.bookImage),'offline journal embeds the decorated page');
  fs.writeFileSync(path.join(dir,'paper-journal.html'),html);
  await click('[data-rr-card3d="0"]');await click('[data-hv-html]');const file=await exported('paper-card.html');
  assert.ok(fs.readFileSync(file,'utf8').includes(check.cardImage),'offline card embeds the decorated page');
 },{isolated:true});
 await test('paper-layers',async(p,{click,shot})=>{
  await p.evaluate(()=>enterBook('dianxi'));await click('[data-rr-edit="0"]');await click('[data-jr-tool=stamp]');
  const canvas=p.locator('.jr-workproof canvas');
  const pagePoint=async(x,y)=>{
   await canvas.evaluate(c=>c.scrollIntoView({block:'center'}));const r=await canvas.boundingBox();
   return {x:r.x+x*r.width,y:r.y+y*r.height};
  };
  const patch=(x,y)=>canvas.evaluate((c,[x,y])=>{
   const copy=document.createElement('canvas');copy.width=56;copy.height=56;
   copy.getContext('2d').drawImage(c,c.width*x-28,c.height*y-28,56,56,0,0,56,56);return copy.toDataURL();
  },[x,y]);
  const props=()=>p.evaluate(()=>{
   const key=Object.keys(localStorage).find(k=>k.startsWith('roamind.page-edit.v1.dianxi/'));
   return JSON.parse(localStorage.getItem(key)).page.stickers;
  });
  const previews=new Set(),kinds=[];
  const groups=['paper-keepsakes','paper-town','paper-desk','paper-badges'];
  assert.ok(await p.locator('[data-jr-kit]').evaluateAll(bs=>bs.length===4&&new Set(bs.map(b=>b.offsetTop)).size===1),'all four sticker groups align in one row');
  for(const [g,id] of groups.entries()){
   await click('[data-jr-kit="'+id+'"]');await p.waitForFunction(()=>document.querySelectorAll('.jr-keepsake-tray button:enabled').length===6);
   const tray=p.locator('.jr-keepsake-tray');
   await tray.evaluate(el=>el.scrollIntoView({block:'center'}));await shot('30-kit-'+g);
   const cells=await tray.locator('button').evaluateAll(buttons=>buttons.map(b=>{
    const c=b.querySelector('canvas'),pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    return {type:b.dataset.jrSticker,ink:pixels.filter((v,i)=>i%4===3&&v>100).length,preview:c.toDataURL()};
   }));
   assert.equal(cells.length,6);
   for(const [i,{type,ink,preview}] of cells.entries()){
    assert.ok(ink>1000);previews.add(preview);kinds.push(type);
    await click('[data-jr-sticker="'+type+'"]');
    const overlap=g===groups.length-1&&i>=4;
    const x=overlap?.62:.2+(i%3)*.3,y=overlap?.60:.32+(i>2?.36:0);
    const before=await patch(x,y),pos=await pagePoint(x,y);await p.mouse.click(pos.x,pos.y);
    assert.notEqual(await patch(x,y),before,'placed '+type+' changes the page');
   }
  }
  assert.equal(previews.size,24);assert.deepEqual((await props()).map(s=>s.type),kinds);
  const picker=p.locator('[data-jr-layer-target]'),penultimate='sticker:'+(kinds.length-2),last='sticker:'+(kinds.length-1);
  const top=await patch(.62,.60);await picker.selectOption(penultimate);
  await click('[data-jr-layer=up]');const reordered=await patch(.62,.60);assert.notEqual(reordered,top);
  await click('[data-jr-layer=down]');assert.equal(await patch(.62,.60),top);
  await picker.selectOption(last);await click('[data-jr=copyPaper]');
  const copied=await props();assert.equal(copied.length,kinds.length+1);assert.equal(copied.at(-1).type,kinds.at(-1));assert.notEqual(copied.at(-1).x,copied.at(-2).x);
  await click('[data-jr=revert]');assert.equal((await props()).length,kinds.length);await click('[data-jr=redo]');assert.equal((await props()).length,kinds.length+1);
  await picker.selectOption('sticker:'+kinds.length);await click('[data-jr=liftPaper]');await click('[data-jr=savepage]');
  await p.reload();await p.waitForFunction(()=>window.JourneyBooks?.get('dianxi'));
  assert.deepEqual(await p.evaluate(()=>JourneyBooks.get('dianxi').pages[0].stickers.map(s=>s.type)),kinds);
  const distinct=await p.evaluate(async()=>{
   const book=JourneyBooks.get('dianxi'),page=book.pages[0],cv=document.createElement('canvas'),crop=document.createElement('canvas');
   crop.width=72;crop.height=72;const colors=new Set();
   for(const sticker of [null,...page.stickers]){
    const stickers=sticker?[{...sticker,x:.5,y:.5,scale:1}]:[];
    await XYBook.drawLeaf(cv,book,{...page,stickers},0,384);
    crop.getContext('2d').drawImage(cv,156,204,72,72,0,0,72,72);colors.add(crop.toDataURL());
   }
   return colors.size;
  });
  assert.equal(distinct,kinds.length+1,'cold reader draws every persisted paper item and the plain page distinctly');
 },{isolated:true});
 await test('itinerary',async(p,{shot})=>{await p.evaluate(()=>enterPlan());await shot('12-trips');await p.evaluate(()=>enterPlan('dianxi'));await shot('13-trip-detail')});
 await test('itinerary-cards',require('./itinerary-cards.browser.cjs'),{isolated:true});
 await test('service',async(p,{click,shot})=>{
  await click('[data-area=service]');await p.evaluate(()=>CommerceService.openItem(CommerceService.catalog().find(o=>o.type==='guide').id));
  await p.locator('.svc-verify-card').scrollIntoViewIfNeeded();await shot('14-expert');
  await click('[data-svc-voice-btn]');await p.waitForFunction(()=>!document.querySelector('[data-svc-voice] audio').paused);
  await p.evaluate(()=>{window.__priorAudio=document.querySelector('[data-svc-voice] audio')});
  await click('[data-svc-action=cart]');assert.ok(await p.evaluate(()=>__priorAudio.paused&&!__priorAudio.isConnected));await p.locator('[data-tc-config] [type=submit]').click();await p.locator('.tc-added').waitFor();await click('[data-tc-view]');
  await click('[data-tc-split="4"]');await shot('15-bag');assert.match(await p.locator('.tc-per-person').innerText(),/4 人/);
  await click('[data-tc-checkout]');await click('[data-tc-confirm] [type=submit]');await shot('16-receipt');assert.match(await p.locator('.tc-receipt').innerText(),/按 4 人/);
 });
 await test('route',async(p,{click,shot,exported})=>{
  await click('[data-area=tour]');await p.evaluate(()=>CommerceTours.openItem(CommerceTours.baseProducts()[0].id));
  const current=p.locator('[data-ct-current]');await current.locator('[data-folio-dir="1"]').click();await p.waitForTimeout(800);
  await current.locator('[data-ct-folio]').scrollIntoViewIfNeeded();await shot('17-field-book');assert.match(await current.locator('[data-folio-count]').innerText(),/02/);await current.locator('[data-voice-toggle]').click();await p.waitForFunction(()=>!document.querySelector('[data-ct-current] audio').paused);
  await current.locator('[data-route-action=quote]').click();await shot('18-route-quote');await click('[data-q-png]');await exported('19-quote.png');
 });
 await test('desk',async(p,{click,shot})=>{
  await click('#railToggle');await click('[data-ra-partner]');const f=p.locator('[data-partner-form]');
  await f.locator('[name=advisor]').fill('山野顾问');await f.locator('[type=submit]').click();assert.match(await p.locator('[data-partner-sig]').innerText(),/山野顾问/);await shot('20-desk');
  await click('[data-desk-card-tour]');assert.match(await p.locator('[data-hv-advisor]').inputValue(),/山野顾问/);await shot('21-advisor-card');await p.evaluate(()=>window.clientBack());await p.locator('[data-partner-form]').waitFor();
 });
 await test('long-quote',async(p,{dir})=>{
  const uri=await p.evaluate(async()=>{const {dataUrl}=await RoamindShare.renderQuotePNG({title:'沿途'.repeat(50),subtitle:'远方'.repeat(60),total:'¥123,456,789.98',perPerson:'¥61,728,394.99 / 人',code:'A'.repeat(80),items:Array.from({length:30},(_,i)=>({title:'第'+(i+1)+'项 喜洲慢行'.repeat(7),meta:'大理 · 沙溪 · '.repeat(8),price:'¥9,999,999.98'})),note:'顾问与旅行社核对档期。'.repeat(20)});return dataUrl});
  fs.writeFileSync(path.join(dir,'22-long-quote.png'),Buffer.from(uri.split(',')[1],'base64'));
  await require('./quote-local-date.browser.cjs')(p,{dir});
 },{isolated:true});
 await test('offline-book',async(p,{shot,dir})=>{
  const html=await p.evaluate(async()=>{const book=JourneyBooks.get('dianxi');return (await RoamindShare.bookFile(book)).text()});const file=path.join(dir,'journal.html');fs.writeFileSync(file,html);
  await p.goto('file:///'+file.replaceAll('\\','/'));await p.locator('.wxf-shell').waitFor();await shot('23-offline-journal');
 });
await test('future-trip',async(p,{click,shot})=>{
  await p.evaluate(()=>enterPlan());await click('[data-pi-create]');
  const form=p.locator('form.pi-create');
  await form.locator('[name=title]').fill('沙溪次日出发');await form.locator('[name=places]').fill('大理、沙溪');
  await form.locator('[name=start]').fill(new Date(Date.now()+32*3600000).toISOString().slice(0,10));
  await form.locator('[type=submit]').click();await click('[data-pi-open]');await click('[data-it-back]');
  const card=p.locator('.pi-card').filter({hasText:'沙溪次日出发'});
  assert.equal(await card.locator('.pi-countdown').innerText(),'明天出发');await card.scrollIntoViewIfNeeded();await shot('24-countdown');
  await card.locator('[data-pi-plan]').click();await p.locator('[data-it-bridge]').scrollIntoViewIfNeeded();await shot('25-recommend');await click('[data-it-bridge-dismiss]');assert.equal(await p.locator('[data-it-bridge]:visible').count(),0);
 });
 await test('combine-history',async(p,{click,shot})=>{
  await click('[data-area=service]');await p.evaluate(()=>CommerceService.openItem(CommerceService.catalog().find(o=>o.type==='guide').id));
  await click('[data-svc-action=cart]');await click('[data-tc-config] [type=submit]');await click('[data-tc-view]');await click('[data-tc-split="4"]');
  await click('[data-tc-combo]');await click('[data-tc-config] [type=submit]');await click('[data-tc-view]');assert.equal(await p.locator('[data-tc-select]').count(),2);
  await shot('26-combination');await click('[data-tc-checkout]');await click('[data-tc-confirm] [type=submit]');assert.match(await p.locator('.tc-receipt').innerText(),/按 4 人/);
  await p.evaluate(()=>TravelCart.open());await click('[data-tc-history]');await click('[data-tc-order]');assert.match(await p.locator('.tc-receipt').innerText(),/按 4 人/);await shot('27-history');
 });
 await test('action-system',require('./action-system.browser.cjs'),{isolated:true});
 await test('launch-brand',require('./launch-brand.browser.cjs'),{isolated:true});
 await test('plain-interface-copy',require('./plain-copy.browser.cjs'),{isolated:true});
 if(chosenCases.has('startup-recovery'))await test('startup-recovery',require('./startup-recovery.browser.cjs'),{isolated:true});
 await test('route-image-boundaries',require('./route-image-boundaries.browser.cjs'),{isolated:true});
 await test('global-controls',require('./global-controls.browser.cjs'),{isolated:true});
 await test('navigation-focus',async(p)=>{
  const tabs=p.locator('#ltTabs .rm-sections');
  for(const name of ['行程','手账','珍藏','片刻']){
   const tab=tabs.getByRole('button',{name,exact:true});
   await tab.focus();await tab.press('Enter');
   await p.waitForFunction(name=>document.activeElement?.closest('.rm-sections')&&document.activeElement.textContent.trim()===name,name);
  }
  await p.locator('#liteDock [data-area=service]').click();
  const guide=p.locator('#ltRail [data-axis=rail][data-key=guide]');await guide.focus();await guide.press('Enter');
  assert.ok(await guide.evaluate(b=>b===document.activeElement&&b.getAttribute('aria-current')==='true'));
  const dock=p.locator('#liteDock [data-area]');assert.ok(await dock.evaluateAll(bs=>bs.every(b=>b.getBoundingClientRect().height>=44)));
 },{isolated:true});
 await test('vault-actions',async(p,{click,shot})=>{
  await p.evaluate(()=>switchTo('memory','latest','all'));
  const tabs=p.locator('#ltTabs .rm-sections');
  assert.ok(await tabs.locator('button').evaluateAll(bs=>bs.length===4&&bs.every(b=>b.querySelector('svg'))));
  await tabs.getByRole('button',{name:'珍藏',exact:true}).click();
  assert.equal(await p.locator('#ltRail').isVisible(),false);
  await p.locator('.hv-envelope-art').evaluate(el=>el.decode());await shot('28-vault');
  await click('[data-hv-pick-moment]');await click('[data-hv-m]');
  await click('[data-hv-stock=kraft]');await click('[data-hv-orient=portrait]');
  const note=p.locator('[data-hv-msg]');await note.fill('寄一张沿途的纸卡');
  await p.evaluate(()=>{
   window.restoreVaultStorage=Storage.prototype.setItem;
   Storage.prototype.setItem=function(key,value){
    if(key==='roamind.vault.v1')throw new DOMException('Full','QuotaExceededError');
    return window.restoreVaultStorage.call(this,key,value);
   };
  });
  try{
   await click('[data-hv-save]');assert.equal(await p.locator('.hv-status').getAttribute('data-tone'),'error');
   assert.equal(await note.inputValue(),'寄一张沿途的纸卡');
  }finally{await p.evaluate(()=>{Storage.prototype.setItem=window.restoreVaultStorage;delete window.restoreVaultStorage})}
  await click('[data-hv-save]');assert.equal(await p.locator('.hv-status').getAttribute('data-tone'),'success');
  assert.ok(await p.evaluate(()=>RoamindVault.list().some(c=>c.message==='寄一张沿途的纸卡'&&c.stock==='kraft'&&c.orientation==='portrait')));
 });

 await test('recording-player',async(p,{shot,click,dir})=>{
  await p.evaluate(()=>RoamindRecorder.openSettings({scope:'global'}));
  const choices=p.locator('[data-rec-style]');assert.deepEqual(await choices.evaluateAll(xs=>xs.map(b=>b.dataset.recStyle)),['classic','deck']);await shot('01-recorder-styles');
  await click('[data-rec-style="deck"]');await click('[data-rec-save]');await p.evaluate(()=>closeSheet());await p.locator('#ltDialog').waitFor({state:'hidden'});
  const migrated=await p.evaluate(()=>{const k=RoamindRecorder.key,old=localStorage.getItem(k);localStorage.setItem(k,JSON.stringify({version:1,global:{style:'cassette'},books:{dianxi:{style:'reel'}},moments:{}}));const result=RoamindRecorder.resolve({bookId:'dianxi'}).style;if(old)localStorage.setItem(k,old);else localStorage.removeItem(k);return result;});assert.equal(migrated,'deck');
  await p.evaluate(()=>enterBook('dianxi'));await click('[data-rr-edit="0"]');await click('[data-jr-tool=material]');
  const track=p.locator('[data-jr-audio-track]');const id=await track.locator('option').evaluateAll(xs=>xs.find(x=>!['none','inherit'].includes(x.value)).value);await track.selectOption(id);await shot('02-author-sound');await click('[data-jr=savepage]');await click('[data-jr=viewSaved]');await p.locator('#ltDialog').waitFor({state:'hidden'});
  assert.equal(await p.evaluate(()=>JourneyBooks.get('dianxi').pages[0].audioMomentId),id);
  const device=p.locator('.rr-room .rec-device:visible').first(),play=device.locator('.rec-play'),slider=device.locator('[data-rec-seek]');
  await play.click();await p.waitForFunction(()=>[...document.querySelectorAll('.rr-room audio')].some(a=>!a.paused&&a.currentTime>.15));
  await play.click();const media=device.locator('audio');assert.ok(await media.evaluate(a=>a.paused&&a.currentTime>0));const prior=await media.evaluate(a=>a.currentTime);
  await slider.fill('500');await p.waitForFunction(()=>[...document.querySelectorAll('.rr-room audio')].some(a=>a.currentTime/a.duration>.45));
  await play.click();await p.waitForTimeout(220);await play.click();assert.ok(await media.evaluate(a=>a.currentTime)>prior);await shot('03-page-recorder');
  const html=await p.evaluate(async()=>await (await RoamindShare.bookFile(JourneyBooks.get('dianxi'))).text());const out=path.join(dir,'recorder-book.html');fs.writeFileSync(out,html);
  await p.context().setOffline(true);await p.goto(require('node:url').pathToFileURL(out).href);await click('[data-wxf-open]');const front=p.locator('.wxf-slide[data-wxf-index="1"]'),key=front.locator('[data-wxf-sound]');await key.click();
  await p.waitForFunction(()=>[...document.querySelectorAll('.wxf-slide[data-wxf-index="1"] audio')].some(a=>a.currentTime>.1&&!a.paused));await key.click();await p.waitForFunction(()=>document.querySelector('.wxf-slide[data-wxf-index="1"] [data-wxf-sound]').getAttribute('aria-pressed')==='false');
  const fader=front.locator('[data-rec-seek]');await fader.fill('550');assert.ok(await front.locator('audio').evaluate(a=>a.currentTime/a.duration>.5));await key.click();await shot('04-offline-recorder');await click('[data-wxf-next]');assert.ok(await front.locator('audio').evaluate(a=>a.paused));await p.context().setOffline(false);
 },{isolated:true});
 await test('microphone-transport',async(p,{click,shot})=>{
  await p.context().grantPermissions(['microphone'],{origin:new URL(p.url()).origin});await p.evaluate(()=>record());await click('[data-cs-tool=audio]');await click('[data-cs-mic]');
  const pause=p.locator('[data-cs-pause]');await pause.waitFor();await p.waitForTimeout(1250);await pause.click();await shot('05-record-paused');
  await pause.click();await p.waitForTimeout(900);await click('[data-cs-stop]');await p.locator('.cs-compose audio[controls]').first().waitFor();await shot('06-recorded-take');
  assert.ok(await p.locator('[data-cs-publish]').isEnabled());await click('[data-cs-publish]');
  await p.waitForFunction(()=>store.moments.some(m=>m.attachments?.some(a=>a.file?.startsWith('pc-media-')&&a.kind==='audio')));
  const proof=await p.evaluate(async()=>{const m=store.moments.find(m=>m.attachments?.some(a=>a.file?.startsWith('pc-media-')&&a.kind==='audio')),t=m.attachments.find(a=>a.kind==='audio');const u=await fileURL(t.file);const blob=await(await fetch(u)).blob();return {bytes:blob.size,type:blob.type}});
  assert.ok(proof.bytes>500&&proof.type.startsWith('audio/'));
 },{isolated:true});

 await context.close();
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.ROAMIND_QA_BROWSER,headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});try{for(const size of (process.env.ROAMIND_QA_PHONE320==='1'?[[390,844],[844,390],[320,568]]:[[390,844],[844,390]]))await run(browser,size);for(const name of chosenCases)assert.ok(results.some(r=>r.name===name),'Unknown QA case: '+name)}finally{await browser.close();server.close();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({results,errors},null,2))}console.log('PAGE_ERRORS:',errors.filter(e=>e[0]==='PAGE_ERROR').length, 'ERRORS:',errors.length);if(results.some(r=>!r.pass)||errors.length)process.exitCode=1})().catch(e=>{console.error(e);server.close();process.exitCode=1});
