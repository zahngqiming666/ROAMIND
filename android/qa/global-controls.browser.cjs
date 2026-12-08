const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
module.exports=async (page,{click,dir,shot})=>{
  const evidence={};
  const quick=page.locator('button[data-rm-holo]').first();await quick.scrollIntoViewIfNeeded();
  evidence.quick=await quick.evaluate(b=>({w:b.offsetWidth,h:b.offsetHeight,role:getComputedStyle(b).getPropertyValue('--rm-action-role').trim(),label:b.textContent.trim()}));
  assert.ok(evidence.quick.w>=48 && evidence.quick.h>=48);assert.equal(evidence.quick.role,'tonal');assert.equal(evidence.quick.label,'制卡');
  await click('#ask');const chat=page.locator('.yx-chat');await chat.waitFor();
  assert.equal(await chat.locator('.yx-empty').count(),1);assert.equal(await chat.locator('.yx-greeting').count(),0);
  const seed=chat.getByRole('button',{name:'规划行程',exact:true});await seed.click();
  assert.match(await chat.locator('textarea').inputValue(),/规划/);
  await shot('assistant-actions');await click('#ltClose');
  await click('[data-area=service]');
  const bag=page.getByRole('button',{name:/配装袋 · 行程清单/});
  evidence.bag=await bag.evaluate(button=>{
    const target=button.getBoundingClientRect(),text=button.querySelector('span').getBoundingClientRect();
    return {width:target.width,height:target.height,leftInset:text.left-target.left,rightInset:target.right-text.right};
  });
  assert.ok(evidence.bag.width>=48&&evidence.bag.height>=48);
  assert.ok(Math.min(evidence.bag.leftInset,evidence.bag.rightInset)>=0,JSON.stringify(evidence.bag));
  await page.evaluate(()=>enterPlan());await click('[data-pi-create]');
  const date=page.locator('.pi-create [name=start]');await date.waitFor();await date.scrollIntoViewIfNeeded();
  if(page.viewportSize().width<352){
    const intercepted=await date.evaluate(e=>!e.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,button:0})));
    assert.equal(intercepted,false);await date.fill('2027-02-10');assert.equal(await date.inputValue(),'2027-02-10');evidence.date='system input';
  }else{
    await date.click();const calendar=page.locator('#roamindDateTimePicker[open]');await calendar.waitFor();
    assert.equal(await calendar.locator('.rdt-eyebrow').count(),0);
    const day=calendar.locator('[data-rdt-day]:not(:disabled)').nth(14);evidence.day=await day.boundingBox();
    assert.ok(evidence.day.width>=48&&evidence.day.height>=48,JSON.stringify(evidence.day));const value=await day.getAttribute('data-rdt-day');
    await day.click();await calendar.locator('[data-rdt-confirm]').click();assert.equal(await date.inputValue(),value);
  }
  fs.writeFileSync(path.join(dir,'control-review.json'),JSON.stringify(evidence,null,2));
};
