/* Exercise the public itinerary surface with the bundled local demo journey. */
const assert = require('node:assert/strict');

module.exports = async function itineraryCards(page, {click, shot}) {
  const sheet = page.locator('#ltDialog');
  const hidden = () => sheet.waitFor({state:'hidden'});
  const demo = page.locator('.pi-card').filter({has:page.locator('[data-pi-plan="dianxi"]')});
  const menu = demo.locator('[data-pi-more]');
  const open = demo.locator('[data-pi-plan]');

  await page.locator('#ltTabs').getByRole('button', {name:'行程', exact:true}).click();
  const title = await demo.locator('.pi-card-copy strong').innerText();
  assert.ok((await open.getAttribute('aria-label')).includes(title));
  assert.ok((await menu.getAttribute('aria-label')).includes(title));
  await menu.scrollIntoViewIfNeeded();
  const targets = await menu.evaluate(button => {
    const r = button.getBoundingClientRect();
    const point = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    const copy = button.closest('article').querySelector('.pi-card-copy strong').getBoundingClientRect();
    return {clickable:button.contains(point), size:[r.width,r.height], separated:copy.right<=r.left+1};
  });
  assert.ok(targets.clickable && targets.separated && targets.size.every(n=>n>=48), 'Card menu must be tappable independently of the title');
  await menu.click();
  for (const key of ['share','remind','cover','delete']) assert.ok(await sheet.locator('[data-pi-'+key+']').isVisible());
  await click('[data-pi-delete]');
  await click('[data-confirm-no]');
  await hidden();
  assert.equal(await open.count(),1);

  for (const map of [true,false]) {
    await menu.click();
    await click('[data-pi-cover]');
    const choice = sheet.locator(map?'[data-cover-moment="@map"]':'[data-cover-moment]:not([data-cover-moment="@map"])').first();
    const expected = await choice.locator('img').getAttribute('src');
    await choice.click();
    await hidden();
    assert.equal(await open.locator('img').getAttribute('src'),expected);
    await open.click();
    const hero=page.locator('.it-landscape');
    await hero.evaluate(img=>img.decode());
    assert.equal(await hero.getAttribute('src'),expected,'Card and detail retain the selected cover');
    if (map) await click('[data-it-back]');
  }
  await click('[data-it-meta]');
  assert.equal(await sheet.locator('[name=startDate]').getAttribute('type'),'date');
  await click('#ltClose');
  await hidden();
  const days = page.locator('[data-it-day]');
  assert.ok(await days.count()>1);
  const first = days.first(),second = days.nth(1);
  await second.click();
  assert.equal(await second.getAttribute('aria-current'),'true');
  assert.equal(await first.getAttribute('aria-current'),'false');
  await first.click();
  const row = page.locator('.it-timeline [data-it-entry]').first();
  assert.ok((await row.getAttribute('aria-label')).includes(await row.locator('strong').innerText()));
  await row.click();
  assert.ok(await sheet.locator('[data-it-entry-form] [name=title]').inputValue());
  await click('#ltClose');
  await hidden();
  await shot('itinerary-timeline');
  await click('[data-it-tab=pending]');
  assert.equal(await page.locator('[data-it-tab=pending]').getAttribute('aria-pressed'),'true');
  await click('[data-it-add]');
  assert.equal(await sheet.locator('[name=dayId]').inputValue(),'');
  await click('#ltClose');
  await hidden();
  await click('[data-it-back]');
  assert.ok(await open.isVisible());
};
