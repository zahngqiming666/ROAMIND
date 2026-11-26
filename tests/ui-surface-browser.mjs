import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {browserFixture,tenSecondWav} from './journey-browser-fixture.mjs';
const f=await browserFixture('ui-surfaces',4388,{viewport:{width:390,height:844}}),{page,api}=f;
const json=async(route,options)=>(await api(route,options)).json();
async function go(route){await page.goto(f.base+'/#profile');await page.locator('.pt-profile').waitFor();await page.evaluate(route=>location.hash='#'+route,route);await page.waitForFunction(route=>document.querySelector('#youxin-root')?.dataset.route==='#'+route&&document.querySelector('#youxin-root')?.getAttribute('aria-busy')!=='true',route);}
async function shot(name){await page.evaluate(async()=>{await document.fonts.ready;await Promise.all(document.getAnimations().filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));});await page.screenshot({path:f.directory+'/'+name+'.png',fullPage:false});f.report.screenshots.push(f.directory+'/'+name+'.png');}
async function upload(bytes,mime,name){const response=await json('/journey-media/uploads',{method:'POST',body:{name,mime,size:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),client_id:crypto.randomUUID()}});if(response.item.status==='ready')return response.item.id;for(let i=0;i<Math.ceil(bytes.length/response.chunk_size);i++)await json('/journey-media/uploads/'+response.item.id+'/chunks/'+i,{method:'PUT',body:{base64:bytes.subarray(i*response.chunk_size,(i+1)*response.chunk_size).toString('base64')}});return(await json('/journey-media/uploads/'+response.item.id+'/complete',{method:'POST',body:{}})).item.id;}
try{
 const journey=(await json('/journeys',{method:'POST',body:{title:'隔离界面验证 · 纸张与弹窗'}})).item;
 const create=async body=>(await json('/journeys/'+journey.id+'/moments',{method:'POST',body})).item;
 const fresh=await create({text:'今天的纸，还很新。',local_date:new Date().toISOString().slice(0,10),time_precision:'day'});
 const older=await create({text:'那天，没顾上好看。',local_date:'2022-11-01',time_precision:'day'});
 const photoId=await upload(readFileSync(path.join(f.root,'public/images/mood/blue-evening.jpg')),'image/jpeg','验收影像.jpg');
 const photo=await create({text:'影像下方的一整张纸。',local_date:'2023-01-15',time_precision:'day',media_ids:[photoId]});
 const soundId=await upload(tenSecondWav(),'audio/wav','验收声音.wav');
 const sound=await create({text:'这段声音，留在海边。',place:{name:'海边'},media_ids:[soundId]});
 const longNote=await create({text:'坐在窗边，看风把树影慢慢吹过来。\n'.repeat(35),time_precision:'unknown'});
 await f.step('New and old notes preserve exact text, use record age and give media captions real paper',async()=>{
  for(const scheme of ['light','dark']){
   await page.emulateMedia({colorScheme:scheme});await go('moments');
   const newNote=page.locator('[data-moment-id="'+fresh.id+'"]'),oldNote=page.locator('[data-moment-id="'+older.id+'"]');
   assert.equal(await newNote.getAttribute('data-paper-age'),'0');assert.ok(Number(await oldNote.getAttribute('data-paper-age'))>=2);
   for(const item of [fresh,older,longNote]){
    const paper=page.locator('[data-moment-id="'+item.id+'"] .jx-note-content');
    const metrics=await paper.evaluate(el=>{const copy=el.querySelector('.jx-note-copy'),style=getComputedStyle(copy);return {rect:el.getBoundingClientRect().toJSON(),stock:getComputedStyle(el).getPropertyValue('--paper-stock').trim(),ink:style.color,rule:style.backgroundImage,lines:copy.clientHeight/parseFloat(style.lineHeight)};});
    assert.ok(metrics.rect.height<=metrics.rect.width*1.5,'Letter preview is compact even for long text');
    assert.equal(metrics.stock,scheme==='dark'?'#24354b':'#f3e5ad');
    assert.equal(metrics.ink,scheme==='dark'?'rgb(244, 234, 208)':'rgb(40, 45, 53)');
    assert.match(metrics.rule,/repeating-linear-gradient/);
    assert.ok(Math.abs(metrics.lines-Math.round(metrics.lines))<.05,'Preview ends on a complete line, never through handwriting');
   }
   for(const item of [photo,sound]){
    const caption=page.locator('[data-moment-id="'+item.id+'"] .jx-paper-caption');
    assert.ok(await caption.isVisible(),'Media caption is visible');
    assert.equal((await caption.locator('.jx-label-paper').textContent()).trim(),item.text);
    assert.equal(await caption.evaluate(el=>getComputedStyle(el,'::after').pointerEvents),'none');
   }
   await shot('paper-captions-'+scheme+'-390');
   await page.locator('[data-moment-id="'+photo.id+'"] .jx-note-link').click();await page.locator('.jx-focus-paper').waitFor();
   assert.ok(await page.locator('.jx-focus-media .jx-aged-paper').isVisible());
   assert.equal((await page.locator('.jx-full-prose').textContent()).trim(),photo.text);
   await page.locator('.jx-full-prose').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
   const captionRect=await page.locator('.jx-full-prose').boundingBox(),actionsRect=await page.locator('.jx-focus-actions').boundingBox();
   assert.ok(captionRect.y+captionRect.height<actionsRect.y,'The media note can be read above the floating actions');
   await shot('photo-caption-reader-'+scheme+'-390');
   await go('moments');await page.locator('[data-moment-id="'+longNote.id+'"] .jx-note-link').click();await page.locator('.jx-full-prose').waitFor();
   assert.equal(await page.locator('.jx-full-prose').textContent(),longNote.text,'Preview truncation never changes the saved full text');
  }
 });
 await f.step('Plan footer is opaque and final fields scroll fully above it in both themes',async()=>{
  for(const scheme of ['light','dark'])for(const width of [320,390]){
   await page.emulateMedia({colorScheme:scheme});await page.setViewportSize({width,height:844});await go('journey-plan/'+journey.id);
   await page.locator('[data-action=jx-plan-edit]').click();const dialog=page.locator('dialog[open]');await dialog.locator('#jx-plan-form').waitFor();
   await dialog.locator('details').evaluateAll(nodes=>nodes.forEach(el=>el.open=true));
   const footer=dialog.locator('.jx-form-foot');
   assert.notEqual(await footer.evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)');
   const pace=dialog.locator('[name=pace]');await pace.scrollIntoViewIfNeeded();
   await page.evaluate(async()=>{await Promise.all(document.getAnimations().filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));});
   const field=await pace.boundingBox(),bar=await footer.boundingBox();
   if(field.y+field.height>bar.y){await shot('plan-overlap-'+scheme+'-'+width);console.log(JSON.stringify(await dialog.evaluate(el=>[el,...el.querySelectorAll('.dialog-body,#jx-plan-form,.jx-plan-form-scroll,.jx-form-foot,[name=pace]')].map(n=>({class:n.className,id:n.id,rect:n.getBoundingClientRect().toJSON(),style:{display:getComputedStyle(n).display,overflow:getComputedStyle(n).overflow,flex:getComputedStyle(n).flex,height:getComputedStyle(n).height,minHeight:getComputedStyle(n).minHeight,position:getComputedStyle(n).position}}))),null,2));}
   assert.ok(field.y+field.height<=bar.y,'Final field above opaque actions '+JSON.stringify({field,bar}));
   const body=await dialog.locator('.dialog-body').boundingBox();assert.ok(body.y+body.height<=844,'One bounded dialog body');
   await shot('plan-aligned-'+scheme+'-'+width);await dialog.locator('.dialog-close').click();
  }
 });
 await f.step('Expanded capture options stack their label above fields and remain inside the dialog',async()=>{
  await page.setViewportSize({width:320,height:844});await go('moments');await page.locator('.sx-record-button').click();
  const dialog=page.locator('dialog[open]');await dialog.locator('#jx-moment-form').waitFor();await dialog.locator('details').evaluateAll(nodes=>nodes.forEach(el=>el.open=true));
  const results=await dialog.locator('.jx-compose-option').evaluateAll(nodes=>nodes.map(el=>{const heading=el.querySelector('summary').getBoundingClientRect(),body=el.querySelector('.jx-compose-option-body')?.getBoundingClientRect();return {title:el.querySelector('summary').textContent,headingBottom:heading.bottom,bodyTop:body?.top,right:body?.right,width:innerWidth};}));
  for(const result of results)if(result.bodyTop!==undefined){assert.ok(result.bodyTop>=result.headingBottom-1,result.title+' body below its title');assert.ok(result.right<=result.width,result.title+' fits width');}
  await dialog.locator('.jx-visibility-field').scrollIntoViewIfNeeded();await shot('capture-aligned-dark-320');
  await dialog.locator('.sx-capture-close').click();
 });
 await f.finish();console.log('Evidence: '+f.directory);
}catch(error){f.report.error=error.stack;await f.close();throw error;}
