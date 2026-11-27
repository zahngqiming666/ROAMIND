import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,mkdir,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as sleep} from 'node:timers/promises';
import {chromium} from 'playwright';
import {fixture as createTour} from './v12-fixture.mjs';
import {planBody} from './journey-copy-fixture.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const reportFile=path.join(root,'deliverables/reports/route-inventory-2.0.4.json');
const appCode=async file=>readFile(path.join(root,'web',file),'utf8');
const routeSources=new Map();
function register(route,file){if(!routeSources.has(route))routeSources.set(route,new Set());routeSources.get(route).add('web/'+file)}
function extract(text,file){
 for(const m of text.matchAll(/\bpage\s*===\s*'([a-z-]+)'/g))register(m[1],file);
 for(const m of text.matchAll(/\[((?:'[-a-z]+'\s*,?\s*)+)\]\.includes\((?:page|p)\)/g))for(const s of m[1].matchAll(/'([^']+)'/g))register(s[1],file);
}
const router=await appCode('client.js');
extract(router.slice(router.indexOf('async function render()'),router.indexOf('async function start()')),'client.js');
for(const file of ['completion-ui.js','services-ui.js','profile-travel.js','journeys-ui.js','journey-services.js','journey-memory.js','journey-copy.js','journey-sharing.js','journey-collaboration.js']){
 const code=await appCode(file);
 for(const line of code.split('\n').filter(line=>/export (?:const|function) is\w+Page/.test(line))){
  extract(line,file);
  if(line.includes('paths.includes(p)'))for(const m of line.match(/const paths=\[([^\]]+)\]/)[1].matchAll(/'([^']+)'/g))register(m[1],file);
 }
}
const subs=[];
for(const [file,variable,prefix] of [['client.js','adminNav','admin'],['v12.js','studioNav','studio'],['services-ui.js','adminTabs','service-admin']]){
 const code=await appCode(file);
 const line=code.split('\n').find(l=>l.includes('const '+variable+'='));
 for(const m of line.matchAll(/\['([a-z-]+)','/g))subs.push(prefix+'/'+m[1]);
}
const content=await appCode('completion-ui.js');
for(const m of content.matchAll(/href="#(content-admin\/[a-z-]+)"/g))if(!subs.includes(m[1]))subs.push(m[1]);
for(const mode of ['single','day','place'])subs.push('service-request/'+mode);
const staticFiles=(await readdir(path.join(root,'public'))).filter(f=>f.endsWith('.html'));
const files=Object.fromEntries([...routeSources].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,[...v]]));
const exceptions={
 'service-order':'已确认服务订单','tour-order':'已签署团游订单','payment':'真实业务线和待支付意图','tour-aftercare':'已建订单与对应售后流程'
};
const dynamic=new Set(['tour','journey','moment','journey-plan','journey-share-view','journey-share-report','operations-supplier','operations-company']);
const ops=new Set(['admin','operations','operations-policies','operations-channels','operations-supplier','studio','service-admin','content-admin','journey-share-moderation']);
const supplier=new Set(['supplier','service-provider','operations-company']);
const publicRoutes=['home','moments','journeys','travel','tours','tour','services','catalog','privacy','login','admin','supplier','companion.html'];

const report={started_at:new Date().toISOString(),environment:{node:process.version,engine:'Chrome',network:'仅回环服务；独立 SQLite；使用仓库支持的开发身份，从未访问第三方。',viewports:['1440x960','390x844']},
 source_inventory:{hash_routes:files,submenu_routes:subs,public_html:staticFiles,ops_page:'/ops/'},runs:[],issues:[]};
const dir=await mkdtemp(path.join(os.tmpdir(),'roamind-route-check-'));
const probe=net.createServer();probe.listen(0,'127.0.0.1');await once(probe,'listening');const port=probe.address().port;await new Promise(r=>probe.close(r));
const base='http://127.0.0.1:'+port;
let browser;
const server=spawn(process.execPath,['server/local.mjs'],{cwd:root,env:{PORT:String(port),LOCAL_DEV:'true',DATABASE_PATH:path.join(dir,'db.sqlite'),PRIVATE_STORAGE_PATH:path.join(dir,'media'),PATH:process.env.PATH,SystemRoot:process.env.SystemRoot||''},windowsHide:true,stdio:['ignore','pipe','pipe']});
let logs='';server.stdout.on('data',s=>{logs=(logs+s).slice(-1200)});server.stderr.on('data',s=>{logs=(logs+s).slice(-1200)});
const exit=once(server,'exit');
async function api(route,method='GET',body,persona='admin',expected=200){
 const res=await fetch(base+'/api/v1'+route,{method,headers:{Cookie:'yx_local='+persona,'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID()},...(method==='GET'?{}:{body:JSON.stringify(body||{})})});
 const result=await res.json();assert.equal(res.status,expected,method+' '+route+' '+JSON.stringify(result.error));return result;
}
const tokens=new Map();
function mapped(route){return tokens.get(route)||route}
function display(route){for(const [key,value] of tokens)if(route===value)return key+'/:fixture';return route}
function address(route){return /^(\/|[\w-]+\.html)/.test(route)?base+(route.startsWith('/')?'':'/')+route:base+'/#'+route}
function isStatic(route){return route.startsWith('/')||route.includes('.html')}
async function wait(page,route){
 if(!isStatic(route)){
  await page.waitForFunction(hash=>{const root=document.querySelector('#youxin-root');return (root?.dataset.route===hash||(hash==='#home'&&root?.dataset.route==='#moments'&&location.hash==='#moments'))&&root?.getAttribute('aria-busy')!=='true'},'#'+route,{timeout:4500});return;
 }
 if(route==='/ops/')await page.waitForFunction(()=>document.querySelector('#content h2,#content h3')||/未|没有|登录|权限|绑定/.test(document.querySelector('#feedback')?.textContent||''));
 if(route.startsWith('support.html'))await page.waitForFunction(()=>document.querySelector('#root')?.getAttribute('aria-busy')==='false');
 if(route==='companion.html')await page.waitForFunction(()=>/已读取|登录或|当前账号|失败/.test(document.querySelector('#status')?.textContent||''));
 if(route==='model-operations.html')await page.waitForFunction(()=>document.querySelector('main')?.innerText.length>40);
}
async function collect(page){
 return page.evaluate(()=>{
  const viewWidth=document.documentElement.clientWidth;
  const links=[...document.querySelectorAll('a[href]')].filter(a=>!a.dataset.action&&a.target!=='_blank').map(a=>({url:a.getAttribute('href'),text:(a.textContent||a.getAttribute('aria-label')||'').trim().slice(0,30)}));
  const root=document.querySelector('#youxin-root')||document.body;
  const body=root.querySelector('main')||root;
  const heads=[...body.querySelectorAll('h1,h2,h3')].filter(el=>el.checkVisibility()).slice(0,3).map(el=>el.innerText.trim().slice(0,55));
  const text=body.innerText||'';
  const pageError=!!root.querySelector('.jx-error,.pt-error')||/暂时无法获取最新信息|暂时无法读取|分享暂时无法打开/.test(text);
  const gate=/登录后，接着留下你的旅行|工作台仅向授权人员开放|当前账号没有访问权限|当前账号没有内容管理权限|需要登录|请选择登录或新建账号|没有此操作的权限|请先登录/.test(text);
  const overflow=document.documentElement.scrollWidth-viewWidth;
  const offenders=overflow>1?[...document.querySelectorAll('body *')].filter(el=>{
   const b=el.getBoundingClientRect();if(!el.checkVisibility()||b.width<=0||b.right<=viewWidth+1)return false;
   for(let p=el.parentElement;p&&p!==document.documentElement;p=p.parentElement)if(/hidden|clip|auto|scroll/.test(getComputedStyle(p).overflowX))return false;
   return true;
  }).slice(0,4).map(el=>el.tagName.toLowerCase()+'.'+el.className.toString().slice(0,65)):[];
  return {links,headings:heads,text_length:text.trim().length,gate,pageError,overflow,offenders};
 });
}
function routeLink(href){
 if(!href)return null;
 const url=new URL(href,base+'/');if(url.origin!==base)return null;
 if(url.pathname==='/')return url.hash.slice(1)||null;
 const normalized=url.pathname==='/ops/'?'/ops/':url.pathname.slice(1)+url.search;
 return normalized==='offline.html'?null:normalized;
}
async function activateLink(page,href){
 const matches=page.locator('a[href='+JSON.stringify(href)+']:not([data-action])');
 for(let i=0;i<await matches.count();i++){
  const link=matches.nth(i);
  const ancestors=link.locator('xpath=ancestor::details');
  for(let j=0;j<await ancestors.count();j++){const details=ancestors.nth(j);if(!await details.evaluate(e=>e.open)){const summary=details.locator(':scope > summary');if(await summary.isVisible())await summary.click({timeout:900})}}
  if(!await link.isVisible())continue;
  await link.scrollIntoViewIfNeeded({timeout:1400});
  const rect=await link.boundingBox();
  if(!rect||!rect.width||!rect.height)continue;
  const hits=await link.evaluate(el=>{const b=el.getBoundingClientRect();const x=Math.min(Math.max(b.left+b.width/2,1),innerWidth-1),y=Math.min(Math.max(b.top+b.height/2,1),innerHeight-1);const hit=document.elementFromPoint(x,y);return !!hit&&el.contains(hit)});
  if(!hits)continue;
  await link.click({timeout:1500});return true;
 }
 return false;
}
function issue(run,row,reason){report.issues.push({identity:run.identity,viewport:run.viewport,route:row.route,reason})}
async function run(persona,width,height,targets){
 const context=await browser.newContext({viewport:{width,height},isMobile:width<600,hasTouch:width<600,locale:'zh-CN',reducedMotion:'reduce',serviceWorkers:'block'});
 await context.route('**/*',r=>r.request().url().startsWith(base+'/')||/^(blob:|data:)/.test(r.request().url())?r.continue():r.abort());
 await context.addCookies([{name:'yx_local',value:persona,url:base}]);
 const tab=await context.newPage();tab.setDefaultTimeout(4500);
 const run={identity:persona,viewport:width+'x'+height,pages:[],back_keyboard:[],page_errors:[]};report.runs.push(run);
 let current='',active='';
 tab.on('pageerror',error=>run.page_errors.push({route:display(active),error:error.message}));
 const links=new Map();
 function learn(from,items){for(const l of items){const dest=routeLink(l.url);if(!dest||dest===from)continue;
  const sources=links.get(dest)||[];if(!sources.some(s=>s.from===from&&s.href===l.url))sources.push({from,href:l.url});links.set(dest,sources);
 }}
 try{
  for(const dest of [...new Set(targets.map(mapped))]){
   active=dest;
   const row={route:display(dest),entry:'直接访问'};
   try{
    const edges=(links.get(dest)||[]).sort((a,b)=>Number(b.from===current)-Number(a.from===current));
    // Prefer an actual visible navigation control. Direct entries are counted separately.
    let clicked=false;
    for(const edge of edges.slice(0,3)){
     if(edge.from!==current){await tab.goto(address(edge.from));await wait(tab,edge.from);current=edge.from}
     try{clicked=await activateLink(tab,edge.href)}catch{}
     if(clicked){row.entry='点击链接';row.from=display(edge.from);break}
    }
    if(!clicked)await tab.goto(address(dest));
    await wait(tab,dest);const m=await collect(tab);learn(dest,m.links);
    if(dest==='home'&&new URL(tab.url()).hash==='#moments')row.canonical_route='moments';
    Object.assign(row,{state:m.gate?'权限或登录提示':m.pageError?'页面内错误':'页面已渲染',headings:m.headings,horizontal_overflow_px:m.overflow});
    if(m.overflow>1){row.overflow_elements=m.offenders;issue(run,row,'页面横向溢出 '+m.overflow+' px')}
    if(m.pageError&&!m.gate)issue(run,row,'页面展示读取失败');
    if(!m.text_length)issue(run,row,'页面主体为空');
    current=dest;
   }catch(error){row.state='未完成';row.reason=String(error.message).split('\n')[0];issue(run,row,row.reason);current=''}
   run.pages.push(row);
  }
  // Explicit keyboard activation, real Chromium history, and hit testing on a primary navigation link.
  if(['traveler','admin','parttime','visitor'].includes(persona)){
   const from=persona==='traveler'?'profile':persona==='visitor'?'services':persona==='admin'?'admin':'/ops/';
   const desired=persona==='traveler'?'my-orders':persona==='visitor'?'catalog':persona==='admin'?'admin/orders':'service-provider';
   const entry={from,to:desired};run.back_keyboard.push(entry);active=from;
   try{
    await tab.goto(address(from));await wait(tab,from);
    const candidates=tab.locator('a[href="#'+desired+'"],a[href="/#'+desired+'"]');
    await candidates.first().waitFor({state:'attached'});const link=candidates.first();
    const ancestors=link.locator('xpath=ancestor::details');
    for(let i=0;i<await ancestors.count();i++){const node=ancestors.nth(i);if(!await node.evaluate(el=>el.open))await node.locator(':scope > summary').click()}
    await tab.waitForFunction(()=>!document.querySelector('dialog[open]'));
    // Wait through startup enrichment if it rerenders the navigation after initial paint.
    await link.evaluate(el=>el.scrollIntoView({block:'center'}));
    await tab.waitForFunction(href=>{const links=[...document.querySelectorAll('a[href]')].filter(el=>el.getAttribute('href')===href&&el.checkVisibility());const a=links[0];if(!a)return false;a.focus();return a===document.activeElement;},await link.getAttribute('href'));
    entry.focus_at_start=true;await tab.keyboard.press('Enter');await wait(tab,desired);
    entry.keyboard_activated=true;await tab.goBack();await wait(tab,from);entry.back_returned=true;
    await tab.keyboard.press('Tab');
    entry.tab_moves_focus_to_control=await tab.evaluate(()=>document.activeElement?.matches('a[href],button,input,textarea,select,summary,[tabindex]'));
    if(!entry.focus_at_start||!entry.tab_moves_focus_to_control)issue(run,{route:from},'后退后的键盘导航未落在控件');
   }catch(e){entry.error=String(e.message).split('\n')[0];issue(run,{route:from},'键盘或后退导航未完成')}
  }
  if(persona==='admin'){
   const pattern='**/api/v1/admin/suppliers';
   const failure={route:'admin/suppliers',injected_http_status:503};run.transient_error_recovery=failure;
   try{
    await tab.route(pattern,r=>r.fulfill({status:503,json:{error:{code:'TEST_UNAVAILABLE',message:'本地巡检模拟暂时中断'}}}),{times:1});
    await tab.goto(address('admin/suppliers'));await tab.getByText('本地巡检模拟暂时中断',{exact:true}).waitFor();failure.error_displayed=true;
    await tab.getByRole('button',{name:'重新加载'}).click();
    await tab.getByRole('heading',{name:'地脉供应商',exact:true}).waitFor();failure.real_retry_recovered=true;
   }catch(e){failure.error=String(e.message).split('\n')[0];issue(run,{route:'admin/suppliers'},'临时故障后的重试未完成')}
  }
 }finally{await context.close()}
}
try{
 for(let i=0;i<120;i++){
  if(server.exitCode!=null)throw Error(logs);
  try{if((await fetch(base+'/api/v1/health')).ok)break}catch{}await sleep(100);
 }
 const tour=await createTour(api);const own='traveler';
 await api('/admin/supplier-members/'+tour.membership.id+'/service-role','POST',{role:'manager',reason:'隔离路由测试'});
 await api('/admin/suppliers/'+tour.supplier.id+'/service-profile','POST',{mode:'company',service_types:['photo'],areas:['大理'],min_notice_minutes:0,reason:'隔离路由测试'});
 const j=(await api('/journeys','POST',{title:'路由验收的沙溪之旅'},own)).item;
 const m=(await api('/journeys/'+j.id+'/moments','POST',{text:'沙溪街角的记忆。',local_date:'2024-05-03',time_precision:'day'},own)).item;
 const plan=(await api('/journeys/'+j.id+'/plan','PUT',{version:0,plan:planBody()},own)).item;
 const archived=(await api('/journey-memories','POST',{moment_ids:[m.id],title:'街巷',client_id:'route-audit-fixture'},own)).item;
 const trip=(await api('/trip-requests','POST',{destination:'沙溪'},own)).item;
 const inviter=(await api('/journeys','POST',{title:'约好一起走'},'other')).item;
 const account=(await api('/me','GET',undefined,own)).customer;
 const invite=(await api('/journeys/'+inviter.id+'/invitations','POST',{target_customer_id:account.id,role:'viewer'},'other')).item;
 const d=(await api('/journeys/'+j.id+'/shares','POST',{title:'公开预览路由样本',scope:'link',selection:[{moment_id:m.id,version:m.version,public_caption:'允许公开的句子'}],settings:{confirm_public_caption:true}},own)).item;
 const preview=await api('/journey-shares/'+d.id+'/preview','POST',{version:d.version},own);
 const shared=await api('/journey-shares/'+d.id+'/publish','POST',{version:preview.item.version,preview_hash:preview.preview_hash},own);
 const cp=await api('/journey-shares/'+shared.item.id+'/copy-template/preview','POST',{plan_version:plan.version,selection:{include:['title','destination'],stop_keys:plan.plan.stops.map(s=>s.key)}},own);
 await api('/journey-shares/'+shared.item.id+'/copy-template/allow','POST',{template_id:cp.item.id,version:cp.item.version,preview_hash:cp.preview_hash,confirm_public_plan:true},own);
 for(const [route,id] of [['memory-year','2024'],['memory',archived.id],['notebook','request/'+trip.id],['journey-invite',invite.id],['journey-copy',shared.token],['tour',tour.product.id],['journey',j.id],['moment',m.id],['journey-plan',j.id],['journey-share-view',shared.token],['journey-share-report',shared.token],['operations-supplier',tour.supplier.id],['operations-company',tour.supplier.id]])tokens.set(route,route+'/'+id);
 for(const route of dynamic)assert.ok(tokens.has(route));
 browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--disable-gpu']});
 report.environment.version=browser.version();
 const ordered=[...routeSources.keys()].filter(route=>!exceptions[route]&&!ops.has(route)&&!supplier.has(route));
 const customer=['moments','journeys','profile','profile-settings','my-orders','travel','services','tours',...ordered,...subs.filter(s=>s.startsWith('service-request/')),'companion.html','support.html'];
 const staff=['admin',...subs.filter(s=>s.startsWith('admin/')),'studio',...subs.filter(s=>s.startsWith('studio/')),'service-admin',...subs.filter(s=>s.startsWith('service-admin/')),...ops,...subs.filter(s=>s.startsWith('content-admin/')),'/ops/','support.html?desk=1','model-operations.html'];
 const provider=['/ops/','service-provider','supplier','operations-company','support.html?desk=1'];
 for(const [width,height] of [[1440,960],[390,844]]){
  const all=await Promise.allSettled([run('traveler',width,height,customer),run('admin',width,height,staff),run('parttime',width,height,provider),run('visitor',width,height,publicRoutes)]);
  for(const r of all)if(r.status==='rejected')throw r.reason;console.log('Finished viewport '+width);
 }
 report.skipped={entity_or_token_required:exceptions,offline_document:'offline.html 为 Service Worker 离线后备文档，另见 web-offline.json。'};
 report.scope=['只计入实际渲染和页面内观察到的结果。点击记录针对真实可见且点击中心未被遮挡的原有链接；其他登记路由单列直接访问。','浏览器后退和键盘样本单独列出。横向溢出测量页面根滚动宽度，不包含每个弹层、每个按钮或滚动表格内部。','本轮使用桌面 Chrome 两个视口，本机测试账号与合成数据，敏感提交、资金变更、外部分享、全部业务状态组合与移动真机不在本轮范围。'];
 report.summary={visits:report.runs.reduce((n,r)=>n+r.pages.length,0),distinct_concrete_routes:new Set(report.runs.flatMap(r=>r.pages.map(p=>p.route))).size,clicked:report.runs.reduce((n,r)=>n+r.pages.filter(p=>p.entry==='点击链接').length,0),gates:report.runs.reduce((n,r)=>n+r.pages.filter(p=>p.state==='权限或登录提示').length,0),unfinished:report.runs.reduce((n,r)=>n+r.pages.filter(p=>p.state==='未完成').length,0),page_errors:report.runs.reduce((n,r)=>n+r.page_errors.length,0),issues:report.issues.length};
 report.passed=report.summary.issues===0&&report.summary.page_errors===0;
}finally{
 await browser?.close();if(server.exitCode===null&&server.signalCode===null){server.kill();await exit}
 assert.equal(path.dirname(dir),path.resolve(os.tmpdir()));assert.match(path.basename(dir),/^roamind-route-check-/);await rm(dir,{recursive:true,force:true,maxRetries:4});
 report.finished_at=new Date().toISOString();await mkdir(path.dirname(reportFile),{recursive:true});await writeFile(reportFile,JSON.stringify(report,null,2)+'\n');
}
console.log(report.summary);if(!report.passed)process.exitCode=1;
