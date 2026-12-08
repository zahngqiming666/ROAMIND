const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

module.exports=async function launchBrand(page,{dir}){
 const screen=page.locator('#roamindLaunch');
 const reduced=page.viewportSize().width===320;
 await page.emulateMedia({reducedMotion:reduced?'reduce':'no-preference'});
 let release;
 const gate=new Promise(resolve=>{release=resolve});
 await page.route('**/client.js',async route=>{await gate;await route.continue()});
 await page.addInitScript(()=>{
  window.brandTiming={};
  const observer=new MutationObserver(()=>{
   if(!window.brandTiming.appeared&&document.querySelector('#roamindLaunch .rl-quote'))window.brandTiming.appeared=performance.now();
   if(!window.brandTiming.leaving&&document.querySelector('#roamindLaunch[data-leaving]'))window.brandTiming.leaving=performance.now();
   if(!document.querySelector('#roamindLaunch')&&window.brandTiming.appeared&&!window.brandTiming.removed){
    window.brandTiming.removed=performance.now();observer.disconnect();
   }
  });
  observer.observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['data-leaving']});
 });
 try{
  await page.reload({waitUntil:'commit'});
  await screen.locator('.rl-poster').evaluate(img=>img.decode());
  const caption=screen.locator('.rl-quote');
  assert.equal(await caption.textContent(),'游不必有方，此心安处是吾乡');
  assert.equal(await screen.locator('svg,.rl-mark-wrap').count(),0);
  await caption.evaluate(async()=>{await document.fonts.load('600 24px "Roamind Launch Serif"','游不必有方，此心安处是吾乡');await document.fonts.ready});
  assert.equal(await screen.locator('.rl-name').textContent(),'游心');
  assert.equal(await screen.locator('.rl-wordmark').textContent(),'ROAMIND');
  assert.equal(await screen.locator('.rl-purpose').textContent(),'旅行手账与在地精选服务');
  const metrics=await caption.evaluate(el=>{
   function glyphRect(node){
    const range=document.createRange();range.selectNodeContents(node);
    const {left,right,top,bottom,width,height}=range.getBoundingClientRect();
    return {left,right,top,bottom,width,height,color:getComputedStyle(node).color};
   }
   const parent=el.parentNode;
   return {width:innerWidth,height:innerHeight,font:parseFloat(getComputedStyle(el).fontSize),
    loaded:document.fonts.check('600 24px "Roamind Launch Serif"'),lines:[...el.children].map(glyphRect),
    brand:['.rl-name','.rl-wordmark'].map(sel=>glyphRect(parent.querySelector(sel))),purpose:glyphRect(parent.querySelector('.rl-purpose'))};
  });
  const {lines,brand,purpose}=metrics;
  assert.ok(metrics.loaded&&metrics.font>=(metrics.width<=350?20:22));
  assert.ok(lines.every(b=>b.color==='rgb(24, 46, 38)'));
  for(const r of [...brand,...lines,purpose])assert.ok(r.left>=0&&r.right<=metrics.width&&r.top>=0&&r.bottom<metrics.height*.40);
  assert.ok(lines[0].top>=Math.max(...brand.map(b=>b.bottom))-1);
  assert.ok(purpose.top>=lines[1].bottom-1);
  if(metrics.width>=320)assert.ok(Math.abs(lines[1].top-lines[0].top)<1);
  assert.ok(brand[0].height>lines[0].height&&brand[0].color==='rgb(16, 33, 27)');
  await page.screenshot({path:path.join(dir,'brand-legible.png'),animations:'disabled'});
  const hide=await page.addStyleTag({content:'#roamindLaunch .rl-caption{visibility:hidden!important}'});
  await page.screenshot({path:path.join(dir,'brand-background.png'),animations:'disabled'});
  await hide.evaluate(el=>el.remove());
  fs.writeFileSync(path.join(dir,'brand-geometry.json'),JSON.stringify(metrics,null,2));
 }finally{release()}
 await screen.waitFor({state:'hidden',timeout:20000});
 const timing=await page.evaluate(()=>window.brandTiming);
 timing.reducedMotion=reduced;
 assert.ok((timing.leaving||timing.removed)-timing.appeared>=(reduced?1500:2450),JSON.stringify(timing));
 fs.writeFileSync(path.join(dir,'brand-timing.json'),JSON.stringify(timing,null,2));
};
