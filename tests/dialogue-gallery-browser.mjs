import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { fixture as tourFixture } from './v12-fixture.mjs';
const port = 4367, base = `http://127.0.0.1:${port}`, run = new Date().toISOString().replace(/[:.]/g, '-');
const dir = `docs/next-stage/evidence/ai-gallery-${run}`;
mkdirSync(dir, { recursive: true });
const report = { passed: false, run, checks: [], screenshots: [], page_errors: [], scope: 'Local real API and Chrome; simulated test identities. No model or external provider integration, no payment, no WeChat real-device validation.' };
const server = spawn(process.execPath, ['server/local.mjs'], { env: { ...process.env, PORT: String(port), DATABASE_PATH: `work/ai-gallery-${run}.sqlite` }, windowsHide: true, stdio: 'pipe' });
let output = '', browser;
server.stdout.on('data', x => output += x);
server.stderr.on('data', x => output += x);
const pause = ms => new Promise(r => setTimeout(r, ms));
async function check(name, fn) { await fn(); report.checks.push(name); console.log('PASS ' + name); }
try {
    for (let i = 0; i < 60; i++) {
        try {
            if ((await fetch(base + '/api/v1/health')).ok)
                break;
        }
        catch { }
        if (server.exitCode !== null)
            throw Error(output);
        await pause(150);
    }
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'zh-CN', reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.on('pageerror', e => report.page_errors.push(e.message));
    page.setDefaultTimeout(15000);
    await context.route('**/*', route => { const url = new URL(route.request().url()); return url.origin === base || ['data:', 'blob:'].includes(url.protocol) ? route.continue() : route.abort(); });
    let listHeld = true;
    await page.route('**/api/v1/ai/conversations', async (route) => { if (route.request().method() === 'GET' && listHeld)
        await pause(700); return route.continue(); });
    await page.route('**/api/v1/ai/dialogue', async (route) => { await pause(500); return route.continue(); });
    await check('Immediate send renders welcome, user, separate reply and preserves next draft', async () => {
        await page.goto(base + '/#assistant');
        await page.locator('#chat-form').waitFor();
        assert.equal(await page.locator('[data-welcome]').count(), 1);
        assert.equal(await page.locator('#dialogue-message').isEnabled(), true);
        const welcomeShot=dir+'/assistant-welcome-390.png';await page.screenshot({path:welcomeShot,fullPage:true});report.screenshots.push(welcomeShot);
        await page.locator('#dialogue-message').fill('明天大理包车，2人，预算3000元');
        const response = page.waitForResponse(r => r.url().endsWith('/ai/dialogue') && r.request().method() === 'POST');
        await page.locator('#chat-form button[type=submit]').click();
        await page.waitForFunction(() => document.querySelectorAll('#chatlog .bubble').length === 2);
        await page.locator('#dialogue-message').fill('接下来想问住宿，但还没发送');
        const result = await (await response).json();
        assert.equal(result.model_used, false);
        await page.waitForFunction(() => document.querySelectorAll('#chatlog .bubble').length === 3);
        await pause(150);
        assert.equal(await page.locator('#dialogue-message').inputValue(), '接下来想问住宿，但还没发送');
        assert.equal(await page.locator('#chatlog .bubble').first().getAttribute('data-welcome'), 'true');
        assert.equal(await page.locator('#chatlog .bubble.user').count(), 1);
    });
    listHeld = false;
    await check('Service handoff carries real conversation fields and back restores conversation, draft and reading position', async () => {
        await page.evaluate(() => { const el = document.querySelector('#chatlog'); el.scrollTop = 0; el.dispatchEvent(new Event('scroll')); });
        await page.getByRole('button', { name: '带着需求去咨询' }).click();
        await page.locator('#service-demand-form').waitFor();
        assert.equal(await page.locator('[name=destination]').inputValue(), '大理');
        assert.equal(await page.locator('[name=people]').inputValue(), '2');
        assert.equal(await page.locator('[name=service_type]').inputValue(), 'charter');
        assert.match(await page.locator('[name=description]').inputValue(), /大理包车/);
        assert.ok(await page.locator('[name=service_date]').inputValue());
        await page.goBack();
        await page.locator('#dialogue-message').waitFor();
        assert.equal(await page.locator('#dialogue-message').inputValue(), '接下来想问住宿，但还没发送');
        assert.equal(await page.locator('#chatlog .bubble').count(), 3);
        assert.equal(await page.locator('#chatlog').evaluate(el => el.scrollTop), 0);
    });
    await check('Reload keeps selected conversation and unsent draft', async () => { await page.reload(); await page.locator('#dialogue-message').waitFor(); assert.equal(await page.locator('#dialogue-message').inputValue(), '接下来想问住宿，但还没发送'); await page.waitForFunction(() => document.querySelectorAll('#chatlog .bubble').length === 3); assert.equal(await page.locator('[data-welcome]').count(), 1); });
    await check('Network failure retains draft with retry and creates no duplicate dialogue turn', async () => { await page.unroute('**/api/v1/ai/dialogue'); await page.route('**/api/v1/ai/dialogue', route => route.abort(), { times: 1 }); await page.locator('#dialogue-message').fill('2026-12-03'); await page.locator('#chat-form button[type=submit]').click(); await page.locator('#chat-form .form-error').filter({ hasText: '内容已保留' }).waitFor(); assert.equal(await page.locator('#dialogue-message').inputValue(), '2026-12-03'); await page.locator('#chat-form button[type=submit]').click(); await page.waitForFunction(() => document.querySelectorAll('#chatlog .bubble').length === 5); assert.equal(await page.locator('#chatlog .bubble.user').count(), 2); });
    await check('Five mobile and desktop widths have no horizontal overflow or undersized send target', async () => { for (const width of [360, 390, 448, 768, 1440]) {
        await page.setViewportSize({ width, height: 844 });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'overflow ' + width);
        const b = await page.locator('#chat-form button[type=submit]').boundingBox();
        assert.ok(b.width >= 44 && b.height >= 44);
        assert.ok(b.y+b.height<=844,'composer must remain inside viewport '+width);
        const layout=await page.evaluate(()=>({padding:parseFloat(getComputedStyle(document.querySelector('.dialogue-page')).paddingLeft),heading:getComputedStyle(document.querySelector('.dialogue-heading h1')).color,ground:getComputedStyle(document.querySelector('.dialogue-page')).backgroundColor}));assert.ok(layout.padding>=16);assert.equal(layout.heading,'rgb(23, 23, 23)');assert.equal(layout.ground,'rgb(255, 255, 255)');
        const path = `${dir}/assistant-${width}.png`;
        await page.screenshot({ path, fullPage: true });
        report.screenshots.push(path);
    } });
    await check('Switching local account cannot display previous messages or draft', async () => { await context.request.post(base + '/dev/session', { data: { persona: 'other' } }); await page.reload(); await page.locator('#chat-form').waitFor(); assert.equal(await page.locator('#chatlog .bubble.user').count(), 0); assert.equal(await page.locator('#dialogue-message').inputValue(), ''); });
    await check('Fresh AI entry from service request returns to the same real service form', async () => {
        await page.evaluate(() => sessionStorage.clear());
        await page.goto(base+'/#service-request/single');
        await page.locator('#service-demand-form').waitFor();
        await page.locator('.yx-assistant-entry').click();
        await page.locator('#chat-form').waitFor();
        await page.getByRole('button',{name:'返回原页面'}).click();
        await page.locator('#service-demand-form').waitFor();
        assert.equal(new URL(page.url()).hash,'#service-request/single');
    });
    await check('Fresh AI entry from a published test tour returns to its real tour detail', async () => {
        const fixture = await tourFixture(async(path,method='GET',data=null,persona='admin')=>{
            const response=await fetch(base+'/api/v1'+path,{method,headers:{'Content-Type':'application/json',Cookie:'yx_local='+persona,'Idempotency-Key':crypto.randomUUID()},body:data?JSON.stringify(data):undefined});
            const result=await response.json();assert.ok(response.ok,JSON.stringify(result));return result;
        });
        await page.evaluate(() => sessionStorage.clear());
        const origin='#tour/'+fixture.product.id;
        await page.goto(base+'/'+origin);
        await page.getByRole('heading',{name:'自动验收测试线路 · 非真实供给',exact:true}).waitFor();
        await page.locator('.yx-assistant-entry').click();
        await page.locator('#chat-form').waitFor();
        await page.getByRole('button',{name:'返回原页面'}).click();
        await page.getByRole('heading',{name:'自动验收测试线路 · 非真实供给',exact:true}).waitFor();
        assert.equal(new URL(page.url()).hash,origin);
    });
    await check('AI service recommendation round trip retains the original memories caller', async () => {
        await page.goto(base+'/#journeys');
        await page.locator('.yx-assistant-entry').click();
        await page.locator('#dialogue-message').fill('明天大理包车，2人');
        await page.locator('#chat-form button[type=submit]').click();
        await page.getByRole('button',{name:'带着需求去咨询'}).waitFor();
        await page.getByRole('button',{name:'带着需求去咨询'}).click();
        await page.locator('#service-demand-form').waitFor();
        await page.getByRole('link',{name:'返回游心对话',exact:true}).click();
        await page.locator('#chat-form').waitFor();
        await page.getByRole('button',{name:'返回原页面'}).click();
        await page.waitForURL('**/#journeys');
        assert.equal(new URL(page.url()).hash,'#journeys');
    });
    assert.deepEqual(report.page_errors, []);
    report.passed = true;
}
catch (e) {
    report.error = e.stack;
    throw e;
}
finally {
    writeFileSync(`${dir}/report.json`, JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ report: `${dir}/report.json`, passed: report.passed }));
    await browser?.close();
    server.kill();
}

