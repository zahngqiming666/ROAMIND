const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

module.exports=async function checkCommerceCopy(page,{click,shot,dir}){
 const screens={};
 const retired=/棉纸(?:档期)?报价|游心报价|配装袋|游心棉纸|发单台|信任微标|温柔推荐|组合加购/;
 async function record(name,selector){
  const area=page.locator(selector).last();
  await area.waitFor({state:'visible'});
  const labels=await area.evaluate(root=>[root.innerText,...[...root.querySelectorAll('[aria-label],[title],[placeholder]')]
   .filter(el=>el.checkVisibility()).map(el=>[el.getAttribute('aria-label'),el.title,el.getAttribute('placeholder')].filter(Boolean).join(' '))].join('\n'));
  assert.doesNotMatch(labels,retired,name);
  screens[name]=labels;
 }
 await click('[data-area=tour]');
 await record('routes','#ltMain');
 await click('.to-feature-open');
 await record('route detail','dialog[open]');
 await click('[data-ct-current] [data-route-action=quote]');
 await record('quote','dialog[open]');
 assert.ok(await page.getByRole('button',{name:'保存报价单',exact:true}).isVisible());
 await shot('plain-route-quote');
 await click('#ltClose');
 await click('[data-area=service]');
 const list=page.getByRole('button',{name:/预订清单/});
 await list.waitFor();
 await list.click();
 await record('booking list','dialog[open]');
 await shot('plain-booking-list');
 await click('#ltClose');
 await page.evaluate(()=>enterPlan());
 await record('itineraries','#ltMain');
 fs.writeFileSync(path.join(dir,'plain-interface-copy.json'),JSON.stringify(screens,null,2));
};
