/* Run with ROAMIND_QA_CASES=action-system using craft-overhaul.browser.cjs. */
const assert = require('node:assert/strict');

module.exports = async function actionSystem(page, {click}) {
  async function verify(selector, role, {height, radius, disabled=false}={}) {
    const control = page.locator(selector).first();
    await control.waitFor({state:'visible'});
    const style = await control.evaluate(element => {
      const css = getComputedStyle(element), face = getComputedStyle(element, '::after');
      const box = element.getBoundingClientRect();
      const convert = color => {
        const canvas=document.createElement('canvas');canvas.width=canvas.height=1;
        const context=canvas.getContext('2d');context.fillStyle=color;context.fillRect(0,0,1,1);
        return Array.from(context.getImageData(0,0,1,1).data);
      };
      const luminance = rgb => rgb.slice(0,3).reduce((sum,v,i)=>{
        const c=v/255;
        return sum+[.2126,.7152,.0722][i]*(c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
      },0);
      const fill=convert(face.backgroundColor), ink=convert(css.color);
      const light=Math.max(luminance(fill),luminance(ink)),dark=Math.min(luminance(fill),luminance(ink));
      return {
        role: css.getPropertyValue('--rm-action-role').trim(), width:box.width, height:box.height,
        faceHeight:parseFloat(face.height), radius:face.borderRadius, face:face.backgroundColor,
        background:css.backgroundColor, hasFace:face.content==='""' && face.pointerEvents==='none',
        disabled:element.matches(':disabled,[aria-disabled=true]'),
        contrast:fill[3]===255&&ink[3]===255?(light+.05)/(dark+.05):null
      };
    });
    assert.equal(style.role, role, selector);
    assert.ok(style.height>=47.5 && style.width>=47.5, selector+' must have a 48-pixel hit target');
    assert.equal(style.hasFace, true, selector+' needs a painted face independent of its hit target');
    assert.equal(style.background, 'rgba(0, 0, 0, 0)', selector);
    if (height) assert.ok(Math.abs(style.faceHeight-height)<1, selector+' face '+style.faceHeight);
    if (radius) assert.equal(style.radius, radius, selector+' resting shape');
    assert.equal(style.disabled, disabled, selector+' availability');
    if (disabled) {
      await control.focus();
      assert.equal(await control.evaluate(e=>e===document.activeElement), false, selector);
      return;
    }
    if (role==='primary'||role==='tonal') assert.ok(style.contrast>=4.5,selector+' foreground contrast '+style.contrast);
    await page.keyboard.press('Tab');
    await control.focus();
    const focused = await control.evaluate(element => {
      const css = getComputedStyle(element);
      return document.activeElement===element && element.matches(':focus-visible') && css.outlineStyle==='solid' && parseFloat(css.outlineWidth)>=2;
    });
    assert.equal(focused, true, selector+' must show keyboard focus');
  }

  async function press(selector, corner) {
    const control=page.locator(selector).first();
    await control.scrollIntoViewIfNeeded();
    const box=await control.boundingBox();
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
    await page.mouse.down();
    try {
      await page.waitForFunction(({selector,corner})=>{
        const e=document.querySelector(selector),face=getComputedStyle(e,'::after');
        return e.matches(':active') && face.borderRadius===corner;
      },{selector,corner},{timeout:1800});
    } finally {
      await page.mouse.up();
    }
  }

  const ownShape = selector => page.locator(selector).first().evaluate(element=>getComputedStyle(element).getPropertyValue('--rm-action-role').trim());
  assert.equal(await ownShape('#liteDock [data-area=memory]'), '');
  await click('#liteAdd');
  await verify('[data-cs-publish]','primary',{height:40,radius:'999px',disabled:true});
  await click('#ltClose');
  await page.locator('#ltDialog').waitFor({state:'hidden'});
  await page.locator('.rm-sections').getByRole('button',{name:'手账',exact:true}).click();
  await click('[data-jr-open-book=dianxi]');
  await click('[data-rr-menu]');
  await verify('.rr-menu-danger', 'danger');
  await click('[data-rr-menu]');
  await click('[data-rr-edit="0"]');
  await verify('#ltClose', 'icon',{height:32,radius:'999px'});
  const editorTools=page.locator('.jr-tooltabs > button');
  assert.equal(await editorTools.count(),5);
  const geometry=await editorTools.evaluateAll(buttons=>buttons.map(b=>{
   const r=b.getBoundingClientRect(),icon=b.querySelector('svg').getBoundingClientRect(),label=b.querySelector('span');
   return {w:r.width,h:r.height,icon:icon.width,font:getComputedStyle(label).fontSize,y:label.getBoundingClientRect().y,face:getComputedStyle(b).backgroundColor};
  }));
  assert.ok(geometry.every(t=>t.w>=48&&t.h>=48&&Math.abs(t.w-geometry[0].w)<1&&Math.abs(t.y-geometry[0].y)<1&&t.icon===22&&t.font==='14px'&&t.face==='rgba(0, 0, 0, 0)'));
  await verify('[data-jr=revert]', 'tertiary',{disabled:true});
  await verify('[data-jr=savepage]', 'primary',{height:40,disabled:true});
  await click('[data-jr-tool=stamp]');
  assert.equal(await page.locator('[data-jr-tool=stamp]').evaluate(el=>getComputedStyle(el,'::after').opacity),'1');
  assert.equal(await page.locator('[data-jr=moreTools]').getAttribute('aria-pressed'),null);
  const groups=page.locator('.jr-kit-picker button');
  assert.equal(await groups.count(),4);
  await groups.nth(1).click();
  await verify('.jr-kit-picker button:first-child','segment',{height:32,radius:'999px 8px 8px 999px'});
  await verify('.jr-kit-picker button:nth-child(2)','segment',{height:32,radius:'999px'});
  await verify('.jr-kit-picker button:last-child','segment',{height:32,radius:'8px 999px 999px 8px'});
  await press('.jr-kit-picker button:last-child','8px 999px 999px 8px');
  await click('#ltClose');
  await page.locator('#ltDialog').waitFor({state:'hidden'});
  await click('[data-rr-step="1"]');
  await page.locator('[data-recorder-play]').first().waitFor();
  assert.equal(await ownShape('[data-recorder-play]'), '');
  await click('[data-jr=shelf]');
  await click('[data-area=tour]');
  await page.evaluate(()=>CommerceTours.openItem(CommerceTours.baseProducts()[0].id));
  await verify('[data-route-action=quote]', 'tonal',{radius:'999px'});
  await press('[data-route-action=quote]','999px');
  await verify('[data-q-cart]', 'primary',{height:40,radius:'999px'});
  await verify('[data-q-png]', 'secondary',{height:40,radius:'999px'});
  await verify('[data-q-book]', 'tertiary',{radius:'999px'});
  await verify('[data-qp]', 'chip',{height:32,radius:'8px'});
};
