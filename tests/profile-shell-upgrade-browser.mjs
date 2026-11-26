import assert from 'node:assert/strict';
import http from 'node:http';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {revisionShellAssets,publicAssetRevision} from '../scripts/public-shell-revisions.mjs';
import {avatarMarkup} from '../web/profile-avatar.js';

// An actual old service worker remains in control of the first upgraded page.
// The fixture intentionally contains no account data or private storage.
const root=fileURLToPath(new URL('../',import.meta.url));
const out=path.join(root,'work/ui-audit/profile-cache-upgrade');mkdirSync(out,{recursive:true});
const css=readFileSync(path.join(root,'public/profile-travel.css'),'utf8');
const legacyCss=css.split('/* Personal controls')[0];
const revision=publicAssetRevision('/profile-travel.css',css);
const currentWorker=readFileSync(path.join(root,'public/journey-sw.js'),'utf8');
const legacyWorker=`const key='youxin-public-shell-legacy';self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(key);await c.addAll(['/profile-travel.css']);await self.skipWaiting()})()));self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(u.pathname==='/profile-travel.css'&&!u.search)e.respondWith(caches.open(key).then(c=>c.match(u.pathname)))})`;
const shell=`<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/profile-travel.css"><style>*{box-sizing:border-box}body{margin:0;background:var(--ui-bg);font-family:Arial,sans-serif}html{--ui-bg:#fff;--ui-ink:#111;--ui-muted:#888;--ui-surface:#f3f3f3;--ui-line:#ddd;--ui-solid:#111;--ui-on-solid:#fff;--font-body:Arial}@media(prefers-color-scheme:dark){html{--ui-bg:#090909;--ui-ink:#fff;--ui-muted:#999;--ui-surface:#191919;--ui-line:#333;--ui-solid:#fff;--ui-on-solid:#111}}</style></head><body><div id="youxin-root" data-page="profile"><main class="pt-profile"><div class="pt-top-controls"><button class="pt-tool">分享</button><div class="pt-top-right"><button class="pt-top-button">外观</button><button class="pt-top-button">设置</button></div></div><section class="pt-identity"><button class="pt-avatar pt-avatar-button" aria-label="更换头像">${avatarMarkup(null,'pt-avatar-image')}<span class="pt-avatar-label">更换头像</span></button><div><h1>旅行者</h1><p>在游心，收集自己的旅途。</p><button class="pt-edit-profile">编辑个人资料</button></div></section><p class="pt-stats">3 段旅行 · 0 份珍藏</p><div class="pt-primary-actions"><a class="pt-primary">我的回忆</a></div><nav class="pt-tabs"><a aria-current="page">我的旅行</a><a>特别珍藏</a></nav></main></div></body></html>`;
let upgraded=false,newWorker=false;
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost');
 let data,type='text/html';
 if(url.pathname==='/journey-sw.js'){data=newWorker?currentWorker:legacyWorker;type='text/javascript';}
 else if(url.pathname==='/journey-assets.js'){data='self.__youxinOfflineAssets='+JSON.stringify({version:'profile-revision-fixture',urls:['/offline.html',revision,'/images/avatar-frog.svg'],fallback:'/offline.html'});type='text/javascript';}
 else if(url.pathname==='/profile-travel.css'){data=upgraded?css:legacyCss;type='text/css';}
 else if(url.pathname==='/images/avatar-frog.svg'){data=readFileSync(path.join(root,'public/images/avatar-frog.svg'));type='image/svg+xml';}
 else if(url.pathname==='/'||url.pathname==='/offline.html')data=upgraded?revisionShellAssets(shell,()=>css):shell;
 else{res.writeHead(404);res.end();return;}
 res.writeHead(200,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store'});res.end(data);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
const context=await browser.newContext({viewport:{width:390,height:844},colorScheme:'dark'}),page=await context.newPage();
const report={passed:false,checks:[]};
try{
 await page.goto(base);await page.evaluate(async()=>{await navigator.serviceWorker.register('/journey-sw.js');await navigator.serviceWorker.ready;});
 await page.waitForFunction(()=>navigator.serviceWorker.controller);await page.reload();
 assert.equal(await page.locator('.pt-avatar-label').evaluate(el=>getComputedStyle(el).fontSize),'30px');
 report.checks.push('Confirmed the old cached stylesheet omits avatar containment and caption sizing');
 upgraded=true;
 for(const width of [320,390,768])for(const mode of ['light','dark']){
  await page.setViewportSize({width,height:844});await page.emulateMedia({colorScheme:mode});await page.reload();
  const box=await page.locator('.pt-avatar').boundingBox(),img=await page.locator('.pt-avatar-image').boundingBox(),heading=await page.locator('h1').boundingBox();
  assert.ok(img.width<=box.width&&img.height<=box.height);assert.ok(heading.x>=box.x+box.width);
  assert.equal(await page.locator('.pt-avatar-label').evaluate(el=>getComputedStyle(el).fontSize),'10px');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.screenshot({path:path.join(out,`upgraded-${mode}-${width}.png`)});
  report.checks.push(`Legacy worker retained; revised profile correct at ${width}px ${mode}`);
 }
 newWorker=true;
 await page.evaluate(async()=>{const registration=await navigator.serviceWorker.getRegistration();await registration.update();});
 await page.waitForFunction(async()=>!(await caches.keys()).includes('youxin-public-shell-legacy'));
 await context.setOffline(true);await page.reload();
 assert.equal(await page.locator('.pt-avatar-label').evaluate(el=>getComputedStyle(el).fontSize),'10px');
 assert.equal(await page.locator('.pt-avatar-image').evaluate(el=>el.complete&&el.naturalWidth>0),true);
 report.checks.push('Updated worker restores the matching styles and frog when reopened offline');
 report.passed=true;console.log(JSON.stringify(report,null,2));
}finally{writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));await browser.close();await new Promise(resolve=>server.close(resolve));}
