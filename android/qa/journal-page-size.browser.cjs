// Called by craft-overhaul.browser.cjs with its real demo bridge and isolated browser contexts.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
async function offline(p,{dir,click,shot}){
 const sample=process.env.ROAMIND_QA_FOLIO||'';
 let file=sample;
 if(!file){
  const html=await p.evaluate(async()=>await (await RoamindShare.bookFile(JourneyBooks.get('dianxi'))).text());
  file=path.join(dir,'尺寸测试手账.html');fs.writeFileSync(file,html);
 }
 await p.context().setOffline(true);await p.goto(require('node:url').pathToFileURL(path.resolve(file)).href);await p.locator('[data-current-page="0"]').waitFor();
 const count=await p.locator('.wxf-slide').count(),modes={};
 for(const mode of ['book','pages']){
  await click('[data-wxf-mode="'+mode+'"]');modes[mode]=[];
  const indexes=Array.from({length:count},(_,i)=>mode==='book'?i:count-1-i);
  for(const [n,index] of indexes.entries()){
   if(n)await click(mode==='book'?'[data-wxf-next]':'[data-wxf-prev]');
   await p.locator('[data-current-page="'+index+'"]').waitFor();
   await p.locator('.wxf-slide[data-wxf-index="'+index+'"] .wxf-paper').evaluate(img=>img.decode());
   const data=await p.locator('.wxf-slide[data-wxf-index="'+index+'"]').evaluate(slide=>{
    const rect=el=>{if(!el)return null;const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}};
    const leaf=slide.querySelector('.wxf-leaf'),img=leaf.querySelector('.wxf-paper'),audio=slide.querySelector('.wxf-sound');
    return {index:Number(slide.dataset.wxfIndex),frame:rect(leaf),paper:rect(img),slide:rect(slide),audio:rect(audio),video:rect(slide.querySelector('.wxf-slot')),natural:[img.naturalWidth,img.naturalHeight],scroll:[slide.scrollTop,slide.scrollHeight,slide.clientHeight],bodyWidth:document.documentElement.scrollWidth};
   });
   modes[mode].push(data);if(n<3&&mode==='book')await shot('offline-'+mode+'-'+index);
   if(data.audio){
    const transport=p.locator('.wxf-slide[data-wxf-index="'+index+'"] input[type=range]');
    await transport.scrollIntoViewIfNeeded();const control=await transport.boundingBox();
    assert.ok(control&&control.height>=44&&control.y>=0&&control.y+control.height<=p.viewportSize().height+1,'offline audio transport reachable');
    if(mode==='book')await shot('offline-audio');
    await p.locator('.wxf-slide[data-wxf-index="'+index+'"]').evaluate(el=>el.scrollTop=0);
   }
  }
 }
 fs.writeFileSync(path.join(dir,'offline-sizes.json'),JSON.stringify(modes,null,2));

 for(const [mode,rows] of Object.entries(modes)){
  const first=rows[0],w=p.viewportSize().width;
  for(const r of rows){
   assert.ok(Math.abs(r.paper.h-first.paper.h)<=1&&Math.abs((r.paper.y-r.slide.y)-(first.paper.y-first.slide.y))<=1,mode+' page geometry changes at '+r.index);
   assert.ok(Math.abs(r.frame.h-r.paper.h)<=1&&Math.abs(r.paper.w/r.paper.h-.8)<.002);
   assert.ok(r.bodyWidth<=w+1);
   if(r.audio)assert.ok(r.audio.y>=r.frame.y+r.frame.h-1&&r.audio.y+r.audio.h<=r.slide.y+r.scroll[1]+1);
  }
 }
}
async function app(p,{dir,click,shot}){
 await p.evaluate(()=>enterBook('dianxi'));await p.locator('.rr-room').waitFor();await p.waitForTimeout(1050);
 const count=await p.evaluate(()=>JourneyBooks.get('dianxi').pages.length),rows={page:[],spread:[],flat:[],index:[],editor:[]};
 const info=async()=>p.evaluate(()=>{
  const rect=el=>{if(!el)return null;const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}};
  const stage=document.querySelector('.rr-pages'),port=document.querySelector('.rr-viewport');
  return {stage:rect(stage),port:rect(port),leaves:[...stage.querySelectorAll('.rr-leaf')].map(el=>({index:+el.dataset.rrLeaf,page:rect(el.querySelector('.rr-page')),leaf:rect(el),foot:rect(el.querySelector('.rr-leaf-foot'))}))};
 });
 for(let i=0;i<count;i++){
  if(i)await click('[data-rr-step="1"]');await p.locator('.rr-page[data-rr-page="'+i+'"] canvas[data-ready=true]').waitFor();await p.waitForTimeout(130);
  rows.page.push(await info());
  if(i===1){
   const player=p.locator('[data-rr-audio-for="1"]'),play=player.locator('.rec-play'),seek=player.locator('input[type=range]');
   assert.ok(!(await player.evaluate(el=>el.closest('.rr-pages'))));
   await play.scrollIntoViewIfNeeded();await play.click();await p.waitForFunction(()=>document.querySelector('[data-rr-audio-for="1"] .rec-play')?.getAttribute('aria-pressed')==='true');
   await seek.scrollIntoViewIfNeeded();await shot('app-audio');await play.click();
   await click('[data-rr-transcript]');await p.locator('[data-rr-transcript-body]').waitFor();const expanded=await info();
   assert.ok(Math.abs(expanded.stage.h-rows.page[1].stage.h)<1,'expanded transcript keeps the paper binding stable');await click('[data-rr-transcript]');
  }
  await click('[data-rr-edit="'+i+'"]');await p.locator('.jr-workproof canvas[data-ready=true]').waitFor();
  const editor=await p.locator('.jr-workproof canvas').evaluate(c=>{const r=c.getBoundingClientRect(),s=c.closest('.jr-workproof').getBoundingClientRect();return {canvas:r.height,stage:s.height}});
  await click('[data-jr=preview]');const full=p.locator('.jr-full-scroll canvas[data-ready=true]');await full.waitFor();editor.full=(await full.boundingBox()).height;await click('.jr-full-preview [data-close]');rows.editor.push(editor);
  await p.evaluate(()=>closeSheet());await p.locator('#ltDialog').waitFor({state:'hidden'});
 }
 await click('[data-rr-spread-shortcut]');await p.locator('.rr-room[data-mode=spread]').waitFor();
 for(let pair=Math.floor((count-1)/2)*2;pair>=0;pair-=2){
  await p.locator('.rr-page[data-rr-page="'+pair+'"] canvas[data-ready=true]').waitFor();rows.spread.push(await info());
  if(pair>=2)await click('[data-rr-step="-1"]');
 }
 await click('[data-rr-spread-shortcut]');await click('[data-rr-mode=flat]');rows.flat=(await info()).leaves;
 await click('[data-rr-directory]');rows.index=await p.locator('.rr-index-grid [data-rr-jump]').evaluateAll(items=>items.map(el=>({tile:el.getBoundingClientRect().height,canvas:el.querySelector('canvas').getBoundingClientRect().height})));
 fs.writeFileSync(path.join(dir,'app-sizes.json'),JSON.stringify(rows,null,2));
 const fixed=(values,msg)=>{const delta=Math.max(...values)-Math.min(...values);assert.ok(delta<1.1,msg+' ('+delta.toFixed(2)+' px)')};
 for(const mode of ['page','spread']){
  fixed(rows[mode].map(r=>r.stage.h),mode+' binding height');
  fixed(rows[mode].flatMap(r=>r.leaves.map(x=>x.page.h)),mode+' page height');
 }
 fixed(rows.flat.map(r=>r.page.h),'long-scroll paper heights');fixed(rows.flat.map(r=>r.leaf.h),'long-scroll leaf heights');
 fixed(rows.index.map(r=>r.tile),'overview tile heights');fixed(rows.index.map(r=>r.canvas),'overview page heights');
 fixed(rows.editor.map(r=>r.canvas),'default editor page heights');fixed(rows.editor.map(r=>r.stage),'editor workspace heights');
 fixed(rows.editor.map(r=>r.full),'full-screen preview size');
}

async function hitTargets(p,{dir,shot}){
 await p.evaluate(()=>enterBook('dianxi'));
 const keys=p.locator('.rr-pages .jr-motion-keys').first(),toggle=keys.locator('[data-jr-play=video]'),sound=keys.locator('.jr-film-sound');
 await sound.waitFor({state:'attached'});assert.equal(await sound.getAttribute('aria-label'),'静音视频');assert.ok(await sound.isDisabled());
 await toggle.click();await p.waitForFunction(()=>document.querySelector('.rr-pages .jr-film-sound:enabled'));
 const soundBox=await sound.boundingBox();assert.ok(soundBox.width>=48&&soundBox.height>=48);
 const ribbon=p.locator('.rr-ribbon-pin');await ribbon.waitFor();
 const simultaneous=await sound.evaluate(el=>{
  const pin=document.querySelector('.rr-ribbon-pin'),r=el.getBoundingClientRect(),s=pin.getBoundingClientRect();
  const hit=node=>{const box=node.getBoundingClientRect(),target=document.elementFromPoint(box.x+box.width/2,box.y+box.height/2);return target===node||node.contains(target)};
  return {sound:hit(el),ribbon:hit(pin),overlap:Math.min(r.right,s.right)>Math.max(r.left,s.left)&&Math.min(r.bottom,s.bottom)>Math.max(r.top,s.top)};
 });
 assert.ok(simultaneous.sound&&simultaneous.ribbon&&!simultaneous.overlap,JSON.stringify(simultaneous));
 await sound.click();assert.equal(await sound.getAttribute('aria-label'),'打开视频声音');assert.equal(await sound.getAttribute('aria-pressed'),'true');
 assert.ok(await keys.locator('..').locator('video').evaluate(video=>video.muted));
 await sound.click();assert.equal(await sound.getAttribute('aria-label'),'静音视频');assert.equal(await sound.getAttribute('aria-pressed'),'false');
 await toggle.click();await shot('video-sound-control');
 const credit=p.locator('.rr-pages .rr-credit-link').first();await credit.scrollIntoViewIfNeeded();
 const bounds=await credit.evaluate(el=>{
  const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
  return {width:r.width,height:r.height,hit:hit===el||el.contains(hit),overlap:[...el.parentElement.children].some(s=>{if(s===el)return false;const other=s.getBoundingClientRect();return Math.min(r.right,other.right)-Math.max(r.left,other.left)>1&&Math.min(r.bottom,other.bottom)-Math.max(r.top,other.top)>1})};
 });assert.ok(bounds.width>=44&&bounds.height>=44&&bounds.hit&&!bounds.overlap,JSON.stringify(bounds));
 fs.writeFileSync(path.join(dir,'reader-hit-targets.json'),JSON.stringify({sound:soundBox,credit:bounds,simultaneous},null,2));
}
module.exports={offline,app,hitTargets};
