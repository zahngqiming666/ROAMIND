const {proofs,launchBrowser,withReview}=require('./review-runtime.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const proof=path.join(proofs,'surfaces');
fs.mkdirSync(proof,{recursive:true});
const ink=rgb=>rgb.match(/[\d.]+/g).slice(0,3).map(Number);
const luminance=rgb=>ink(rgb).map(v=>v/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((s,x,i)=>s+x*[.2126,.7152,.0722][i],0);
function ratio(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
withReview(async origin=>{
 const from=origin+'/';
 const edge=await launchBrowser();
 const scores=[];
 try{for(const width of [320,390,430]){
  const page=await edge.newPage({viewport:{width,height:width===320?690:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,locale:'zh-CN',reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(5000);
  const shoot=async(name)=>{if(width===390){await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:path.join(proof,name+'.png')})}};
  async function check(name,selector,bg){
   const el=page.locator(selector).first();await el.waitFor();
   const color=await el.evaluate(n=>getComputedStyle(n).color),surface=await page.locator(bg).first().evaluate(n=>getComputedStyle(n).backgroundColor);
   assert(luminance(surface)<.12,name+' surface '+surface);
   const value=ratio(color,surface);assert(value>=4.5,name+' contrast '+value);scores.push({width,name,ratio:+value.toFixed(2)});
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await page.goto(from+'?item=custom-trip&intent=inquire#service');
  await check('定制起始页','.mf-step:not([hidden]) h3','#ltSheetBody');await shoot('custom-first');
  await page.locator('[data-mf-next]').click();
  await check('定制需求页','.mf-step:not([hidden]) h3','#ltSheetBody');await shoot('custom-next');
  await page.locator('#ltClose').click();await page.goto(from+'?item=xizhou-inn&intent=inquire#service');
  await check('住宿询价','.svc-form label','#ltSheetBody');await shoot('stay-enquiry');
  await page.goto(from+'#memory');await page.locator('#scopeSearch').click();
  await check('分类搜索','.xy-search label','#ltSheetBody');await page.locator('#ltClose').click();
  await page.locator('#homePlace').click();await check('选地点','.pp-head h2','#placePicker');await shoot('location');
  await page.keyboard.press('Escape');await page.locator('#homeSettings').click();
  await check('数据设置','.js-storage h2','.js-storage');await shoot('settings');
  await page.locator('[data-js-close]').click();
  await page.goto(from+'#itinerary');await page.locator('[data-pi-create]').click();
  await check('创建行程','.pi-create label','#ltSheetBody');
  await page.locator('.pi-create [name=title]').fill('海边的周末');
  await page.locator('.pi-create [name=places]').fill('喜洲、洱海');
  await page.locator('.pi-primary').click();await page.locator('[data-itinerary-view]').waitFor();
  assert.equal(await page.locator('.it-hero h1').innerText(),'海边的周末');
  const deep=page.url();await page.reload();await page.locator('[data-itinerary-view]').waitFor();assert.equal(page.url(),deep);
  await page.locator('[data-it-back]').click();await page.locator('.pi-index').waitFor();
  if(width===390){
   await page.goto(from+'?openBook=dianxi#journal');
   await page.locator('.rr-room').waitFor();await page.locator('[data-rr-step="1"]').click();
   await check('书页底栏','.rr-foot output','.rr-foot');
   await page.waitForFunction(()=>document.querySelector('.rr-pagekeys output')?.textContent.startsWith('02'));
   await page.reload();await page.waitForFunction(()=>document.querySelector('.rr-pagekeys output')?.textContent.startsWith('02'));
   assert.equal(await page.locator('.rr-flyleaf').count(),0);
   await page.locator('[data-rr-menu]').click();await page.locator('[data-rr-itinerary]').click();
   await page.locator('[data-itinerary-view=dianxi]').waitFor();
  }
  assert.deepEqual(errors,[]);await page.close();
 }}finally{await edge.close()}
 fs.writeFileSync(path.join(proof,'contrast.json'),JSON.stringify(scores,null,2));console.log(scores.length+' dark surface checks; minimum text contrast '+Math.min(...scores.map(s=>s.ratio))+':1');
}).catch(e=>{console.error(e);process.exitCode=1});
