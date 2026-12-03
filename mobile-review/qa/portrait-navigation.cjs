const assert = require('node:assert/strict');
const {launchBrowser, withReview} = require('./review-runtime.cjs');

withReview(async origin => {
  const browser = await launchBrowser();
  try {
    for (const [width,height] of [[320,568],[390,844],[430,760]]) {
      const page = await browser.newPage({viewport:{width,height}, isMobile:true, hasTouch:true, reducedMotion:'reduce'});
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(origin + '/?openBook=dianxi#journal');
      await page.locator('.rr-room').waitFor();
      const dock = key => page.locator('#liteDock [data-area="' + key + '"]');
      await dock('service').click();
      await page.locator('#ltTabs [data-key="mine"]').click();
      await dock('memory').click();
      await page.locator('.rr-room').waitFor();
      await dock('memory').click();
      await page.locator('.rm-feed').waitFor();
      await dock('service').click();
      assert.equal(await page.locator('#ltTabs [data-key="mine"]').getAttribute('aria-current'),'true');
      await dock('service').click();
      assert.equal(await page.locator('#ltTabs [data-key="browse"]').getAttribute('aria-current'),'true');
      await dock('tour').click();
      await page.locator('#ltTabs [data-key="mine"]').click();
      await dock('service').click();
      await dock('tour').click();
      assert.equal(await page.locator('#ltTabs [data-key="mine"]').getAttribute('aria-current'),'true');
      await dock('tour').click();
      assert.equal(await page.locator('#ltTabs [data-key="all"][data-axis="primary"]').getAttribute('aria-current'),'true');
      const gaps = await page.locator('#liteDock .lt-tray button').evaluateAll(buttons => buttons.map(button => {
        const icon = button.querySelector('.dk-object').getBoundingClientRect();
        const label = button.querySelector('span').getBoundingClientRect();
        const box = button.getBoundingClientRect();
        return Math.min(icon.left-box.left,box.right-icon.right,icon.top-box.top,box.bottom-label.bottom,label.left-box.left,box.right-label.right);
      }));
      assert(gaps.every(gap => gap >= 2), 'dock icon or label touches bezel: '+gaps);
      await page.goto(origin + '/demo/read');
      await page.locator('.wxf-paper').first().waitFor();
      const geometry = await page.locator('.wxf-slide').evaluateAll(slides => slides.map(slide => {
        const box = slide.getBoundingClientRect();
        const paper = slide.querySelector('.wxf-leaf').getBoundingClientRect();
        const sound = slide.querySelector('.wxf-sound')?.getBoundingClientRect();
        return {left:paper.left-box.left,right:box.right-paper.right,width:paper.width,audio:sound ? sound.width : null};
      }));
      assert.equal(geometry.length,6);
      for (const leaf of geometry) {
        assert(Math.abs(leaf.left-12)<1 && Math.abs(leaf.right-12)<1,JSON.stringify(leaf));
        if (leaf.audio) assert(Math.abs(leaf.audio-leaf.width)<1);
      }
      assert.deepEqual(errors,[]);
      console.log(`${width}×${height}: ${geometry.length} aligned leaves at ${geometry[0].width}px; smallest dock inset ${Math.min(...gaps).toFixed(1)}px`);
      await page.close();
    }
  } finally { await browser.close(); }
}).catch(error => { console.error(error); process.exitCode=1; });
