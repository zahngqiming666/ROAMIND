import assert from 'node:assert/strict';
import {browserFixture} from './journey-browser-fixture.mjs';

const f=await browserFixture('memory-search-layout',4385,{viewport:{width:390,height:844}});
const {page,api}=f;
const form=page.locator('#jx-memory-search-form');
const settle=async()=>page.evaluate(async()=>{
 await document.fonts.ready;
 await Promise.all(document.getAnimations().filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));
});
async function search(values){
 for(const [name,value] of Object.entries(values)){
  const control=form.locator('[name="'+name+'"]');
  if(name==='precision')await control.selectOption(value);else await control.fill(value);
 }
 const response=page.waitForResponse(r=>r.url().includes('/journey-memory/search?'));
 await form.locator('button[type=submit]').click();
 const result=await response;assert.equal(result.status(),200);
 await page.waitForFunction(()=>document.querySelector('#youxin-root')?.getAttribute('aria-busy')!=='true');
 await settle();
 return result.json();
}
try{
 await f.context.request.post(f.base+'/dev/session',{data:{persona:'traveler'}});
 const journey=(await(await api('/journeys',{method:'POST',body:{title:'搜索布局验收'}})).json()).item;
 const record=(await(await api('/journeys/'+journey.id+'/moments',{method:'POST',body:{text:'海边晚风 100%_原文',place:{name:'海边'},emotion:'安心',companions:['家人'],local_date:'2024-02-29',time_precision:'day',timezone:'Asia/Shanghai'}})).json()).item;
 await page.goto(f.base+'/#memory-search');await form.waitFor();await settle();

 await f.step('Search controls remain inside their columns with separate touch areas at five widths',async()=>{
  for(const width of [320,375,390,768,1280]){
   await page.setViewportSize({width,height:1000});
   await form.locator('details').evaluate(el=>{el.open=true;});
   await form.locator('[name=place]').fill('很长的地点名字 Long-place-name-that-must-stay-inside-the-input');
   await settle();
   const geometry=await form.evaluate(el=>{
    const rect=node=>{const r=node.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
    return {width:innerWidth,overflow:document.documentElement.scrollWidth-innerWidth,controls:[...el.querySelectorAll('input,select')].map(node=>({name:node.name,rect:rect(node),parent:rect(node.parentElement)}))};
   });
   assert.ok(geometry.overflow<=1,'No horizontal page overflow at '+width);
   for(const control of geometry.controls){
    assert.ok(control.rect.x>=control.parent.x-1&&control.rect.right<=control.parent.right+1,control.name+' fits its column at '+width);
    assert.ok(control.rect.height>=44,control.name+' remains touchable');
    assert.ok(Math.abs(control.rect.width-control.parent.width)<=1,control.name+' fills the column');
   }
   for(let i=0;i<geometry.controls.length;i++)for(let j=i+1;j<geometry.controls.length;j++){
    const a=geometry.controls[i].rect,b=geometry.controls[j].rect;
    assert.ok(a.right+8<=b.x||b.right+8<=a.x||a.bottom+8<=b.y||b.bottom+8<=a.y,'Controls do not collide at '+width);
   }
   f.report.layouts??=[];f.report.layouts.push(geometry);
   await form.locator('[name=place]').fill('');
   await form.screenshot({path:f.directory+'/search-form-'+width+'.png'});
   f.report.screenshots.push(f.directory+'/search-form-'+width+'.png');
  }
 });
 await f.step('Original text, place, emotion, companion, date and precision still filter real records',async()=>{
  await page.setViewportSize({width:390,height:844});
  const result=await search({text:'100%_原文',place:'海边',emotion:'安心',companion:'家人',from:'2024-02-29',to:'2024-02-29',year:'2024',precision:'day'});
  assert.deepEqual(result.items.map(item=>item.id),[record.id]);
  await page.locator('[data-memory-moment-id="'+record.id+'"]').waitFor();
  await form.locator('summary').click();
  await page.evaluate(()=>scrollTo(0,0));await settle();
  await f.shot('search-mobile-results');
 });
 await f.step('Invalid date range gives visible feedback; clearing restores every filter',async()=>{
  await form.locator('.rm-filters > summary').click(); await form.locator('[name=from]').fill('2024-03-01');
  await form.locator('button[type=submit]').click();
  await page.getByText('结束日期不能早于开始日期',{exact:true}).waitFor();
  assert.ok(await form.locator('button[type=submit]').isEnabled());
  const response=page.waitForResponse(r=>r.url().includes('/journey-memory/search?'));
  await form.locator('[data-action=jx-memory-search-clear]').click();await response;await settle();
  for(const name of ['text','place','emotion','companion','from','to','year','precision'])assert.equal(await form.locator('[name="'+name+'"]').inputValue(),'');
  await form.locator('[name=text]').focus();
  assert.equal(await form.locator('[name=text]').evaluate(el=>getComputedStyle(el).outlineStyle),'solid');
  const result=await search({text:'没有这段原文 unique-empty-query'});
  assert.equal(result.total,0);await page.locator('.jx-memory-empty').waitFor();
 });
 await f.finish();
 console.log('Evidence: '+f.directory);
}catch(error){f.report.error=error.stack;await f.close();throw error;}
