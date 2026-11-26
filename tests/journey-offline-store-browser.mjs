import assert from 'node:assert/strict';
import http from 'node:http';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {chromium} from 'playwright';

const root=fileURLToPath(new URL('../',import.meta.url)),directory=path.join(root,'docs/next-stage/evidence/batch4-store',new Date().toISOString().replaceAll(':','-')+'-'+process.pid);
await mkdir(directory,{recursive:true});const report={started_at:new Date().toISOString(),runtime:process.version,steps:[],external_requests:[],page_errors:[],server_stopped:false};
const sources=new Map(await Promise.all(['journey-offline','journey-model','journey-media'].map(async name=>['/web/'+name+'.js',await readFile(path.join(root,'web/'+name+'.js'))])));
const server=http.createServer((request,response)=>{const source=sources.get(request.url);if(source){response.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store'});response.end(source);}else if(request.url==='/'){response.writeHead(200,{'Content-Type':'text/html'});response.end('<!doctype html><title>Isolated offline-store concurrency review</title>');}else{response.writeHead(404);response.end();}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port;let browser;
const deadline=setTimeout(()=>{report.timeout=true;browser?.close().catch(()=>{});},30000);
try{
 browser=await chromium.launch({executablePath:'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',headless:true,args:['--no-first-run','--disable-default-apps']});
 const context=await browser.newContext();await context.route('**/*',route=>{if(route.request().url().startsWith(base))return route.continue();report.external_requests.push(route.request().url());return route.abort();});
 const pages=await Promise.all([context.newPage(),context.newPage()]);for(const page of pages){page.on('pageerror',error=>report.page_errors.push(error.message));await page.goto(base);await page.evaluate(async()=>{
  const {createOfflineStore,createOfflineEngine}=await import('/web/journey-offline.js');const store=createOfflineStore(),load=store.load;let first=true;
  // Hold both read snapshots only if edit still uses separate load/commit. An
  // atomic update or CAS implementation can complete without this read barrier.
  store.load=async owner=>{const snapshot=await load(owner);if(first){first=false;window.review_read_ready=true;await new Promise(resolve=>window.review_release_read=resolve);}return snapshot;};
  window.review_store=store;window.review_load=load;window.review_engine=createOfflineEngine({store,getOwner:()=> 'review-account',isOnline:()=>false,api:async()=>{throw Error('No backend requests expected');}});
 });}
 const writes=pages.map((page,index)=>page.evaluate(index=>window.review_engine.save({kind:'journey',payload:{title:'Concurrent local record '+index,client_id:'tab-'+index}}),index));
 const completed=Promise.all(writes),ready=Promise.all(pages.map(page=>page.waitForFunction(()=>window.review_read_ready,{},{timeout:3000}))).then(()=>true).catch(()=>false);
 if(await Promise.race([completed.then(()=>false),ready]))await Promise.all(pages.map(page=>page.evaluate(()=>window.review_release_read())));
 const acknowledgements=await completed;report.saved_ids=acknowledgements.map(row=>row.id);
 const persisted=await pages[0].evaluate(()=>window.review_load('review-account'));report.persisted_entities=persisted.entities.map(row=>({id:row.id,client_id:row.client_id}));report.persisted_operations=persisted.operations.length;
 assert.equal(persisted.entities.length,2,'both tabs acknowledged durable local saves; neither record may be lost by a last-writer overwrite');assert.equal(persisted.operations.length,2);assert.equal(new Set(persisted.entities.map(row=>row.client_id)).size,2);
 report.steps.push({name:'two independent tabs preserve both acknowledged edits and queue operations in real IndexedDB',passed:true});assert.deepEqual(report.page_errors,[]);assert.deepEqual(report.external_requests,[]);report.passed=true;
}catch(error){report.passed=false;report.error=error.stack;process.exitCode=1;}finally{
 clearTimeout(deadline);await browser?.close();await new Promise(resolve=>server.close(resolve));report.server_stopped=true;report.finished_at=new Date().toISOString();await writeFile(path.join(directory,'report.json'),JSON.stringify(report,null,2));await writeFile(path.join(root,'docs/next-stage/evidence/batch4-store/latest-report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({passed:report.passed,directory,persisted_entities:report.persisted_entities?.length,error:report.error},null,2));
}
