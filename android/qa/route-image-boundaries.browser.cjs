// Real route carousel and poster sheet; includes the Canvas sample and partner images.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
module.exports = async (page, {click, shot, dir}) => {
  await click('[data-area=tour]');
  await page.evaluate(() => CommerceTours.openItem(CommerceTours.baseProducts()[0].id));
  const current = page.locator('.ct-route-page[data-ct-current]');
  const track = page.locator('.ct-route-track');
  const count = await track.locator('.ct-route-page').count();
  assert.ok(count > 0);
  const rows = [];
  async function pictures(scope) {
    await scope.locator('img').evaluateAll(async els => {
      for (const image of els) image.loading = 'eager';
      await Promise.all(els.map(image => image.decode()));
    });
    return scope.evaluate(node => {
      const row = e => {
        const box=e.getBoundingClientRect(), frame=(e.closest('.to-print,[data-folio-stage]') || e.parentElement).getBoundingClientRect();
        const clip = e.closest('.ct-route-page,.to-proof').getBoundingClientRect();
        return {tag:e.tagName, width:box.width,height:box.height,
          frameExcess:Math.max(0,frame.left-box.left,box.right-frame.right,frame.top-box.top,box.bottom-frame.bottom),
          pageExcess:Math.max(0,clip.left-box.left,box.right-clip.right),
          decoded:e.tagName!=='IMG'||e.naturalWidth>0};
      };
      return [...node.querySelectorAll('img,canvas[data-folio-canvas]')].filter(e=>e.getBoundingClientRect().width>0).map(row);
    });
  }
  for (let index=0; index<count; index++) {
    await current.locator('.to-detail').waitFor();
    const id=await current.getAttribute('data-ct-product');
    const items=await pictures(current);
    assert.ok(items.length && items.every(x=>x.decoded && x.pageExcess<1 && x.frameExcess<1), JSON.stringify({id,items}));
    const bounds=await current.evaluate(row=>{
      const box=row.getBoundingClientRect(),hero=row.querySelector('.to-detail-cover'),photo=hero.querySelector('.to-print');
      const content=hero.getBoundingClientRect(),folio=row.querySelector('[data-folio-stage]');
      return {left:content.left-box.left,right:box.right-content.right,photoClip:getComputedStyle(photo).overflowX,
        heroRadius:parseFloat(getComputedStyle(hero).borderTopLeftRadius),folioClip:folio&&getComputedStyle(folio).overflowX};
    });
    assert.ok(Math.min(bounds.left,bounds.right)>=11 && bounds.heroRadius>=8,JSON.stringify({id,bounds}));
    assert.ok(['clip','hidden'].includes(bounds.photoClip) && (!bounds.folioClip||['clip','hidden'].includes(bounds.folioClip)));
    rows.push({id,items,bounds});
    if(index===0) {
      await current.locator('.to-detail-cover').scrollIntoViewIfNeeded();await shot('route-photo-contained');
      await click('.ct-route-page[data-ct-current] [data-route-action=enlarge]');
      const poster=page.locator('.to-proof');
      const enlarged=await pictures(poster);
      assert.ok(enlarged.length && enlarged.every(x=>x.pageExcess<1&&x.frameExcess<1));
      rows[0].enlarged=enlarged;await shot('route-poster-contained');
      await click('#sheetBack');await current.locator('.to-detail').waitFor();
    }
    if(index<count-1){
      await click('[data-route-step="1"]');
      await page.waitForFunction(old=>document.querySelector('.ct-route-page[data-ct-current]')?.dataset.ctProduct!==old,id);
    }
  }
  assert.equal(new Set(rows.map(x=>x.id)).size,count);
  fs.writeFileSync(path.join(dir,'route-bounds.json'),JSON.stringify(rows,null,2));
};
