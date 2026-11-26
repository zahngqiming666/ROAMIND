import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import net from 'node:net';
import {chromium} from 'playwright';

export async function browserFixture(batch,port,options={}){
 const root=fileURLToPath(new URL('../',import.meta.url));
 const runId=new Date().toISOString().replace(/[:.]/g,'-')+'-'+process.pid;
 const directory=path.join(root,'docs/next-stage/evidence',batch,runId);
 mkdirSync(directory,{recursive:true});mkdirSync(path.join(root,'work'),{recursive:true});
 const base=`http://127.0.0.1:${port}`;
 await new Promise((resolve,reject)=>{const probe=net.createServer();probe.once('error',reject);probe.listen(port,'127.0.0.1',()=>probe.close(resolve));});
 const server=spawn(process.execPath,['server/local.mjs'],{cwd:root,env:{...process.env,PORT:String(port),DATABASE_PATH:path.join(root,'work',`${batch}-${runId}.sqlite`)},windowsHide:true,stdio:['ignore','pipe','pipe']});
 let logs='',browser,closed=false;
 server.stdout.on('data',data=>{logs+=data;});server.stderr.on('data',data=>{logs+=data;});
 const report={passed:false,node:process.version,run_id:runId,checks:[],page_errors:[],screenshots:[],isolation:'Fresh local SQLite; simulated identities; external network blocked; no purchases or external notifications.'};
 async function close(){
  if(closed)return;closed=true;
  await browser?.close();
  if(server.exitCode===null){server.kill('SIGTERM');await new Promise(resolve=>{server.once('exit',resolve);setTimeout(resolve,5000).unref();});}
  report.server_stopped=server.exitCode!==null||server.signalCode!==null;
  writeFileSync(path.join(directory,'server.log'),logs);
  writeFileSync(path.join(directory,'report.json'),JSON.stringify(report,null,2));
  writeFileSync(path.join(directory,'..','latest-browser-report.json'),JSON.stringify(report,null,2));
 }
 try{
  let ready=false;for(let i=0;i<70;i++){
   if(server.exitCode!==null)throw new Error('Isolated server exited: '+logs);
   try{if((await fetch(base+'/api/v1/health',{signal:AbortSignal.timeout(500)})).ok){ready=true;break;}}catch{}
   await new Promise(resolve=>setTimeout(resolve,100));
  }
  assert.ok(ready,'Local server ready');
  browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--autoplay-policy=no-user-gesture-required','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']});
  const context=await browser.newContext({viewport:options.viewport||{width:1440,height:1000},...(options.recordVideo?{recordVideo:{dir:path.join(directory,'video'),size:options.viewport||{width:1440,height:1000}}}:{})});
  context.setDefaultTimeout(15000);
  await context.route('**/*',route=>route.request().url().startsWith(base)||/^(blob:|data:)/.test(route.request().url())?route.continue():route.abort());
  const page=await context.newPage();page.on('pageerror',error=>report.page_errors.push(error.message));
  async function api(route,{method='GET',body,status=200,headers={}}={}){
   const response=await context.request.fetch(base+'/api/v1'+route,{method,headers:{'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID(),...headers},...(body===undefined?{}:{data:body})});
   assert.equal(response.status(),status,`${method} ${route}: ${await response.text()}`);return response;
  }
  async function step(name,fn){const check={name,passed:false};report.checks.push(check);try{await fn();check.passed=true;console.log('PASS '+name);}catch(error){check.error=error.stack;throw error;}}
  async function shot(name){await page.locator('#toast.show').waitFor({state:'hidden'});await page.screenshot({path:path.join(directory,name+'.png'),fullPage:true});report.screenshots.push(path.relative(root,path.join(directory,name+'.png')).replaceAll('\\','/'));}
  async function identityContext(persona){
   const other=await browser.newContext({viewport:{width:1440,height:1000}});other.setDefaultTimeout(15000);
   await other.route('**/*',route=>route.request().url().startsWith(base)||/^(blob:|data:)/.test(route.request().url())?route.continue():route.abort());
   const selected=await other.request.post(base+'/dev/session',{data:{persona}});assert.equal(selected.status(),200);
   const tab=await other.newPage();tab.on('pageerror',error=>report.page_errors.push(error.message));
   async function request(route,{method='GET',body,status=200,headers={}}={}){
    const response=await other.request.fetch(base+'/api/v1'+route,{method,headers:{'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID(),...headers},...(body===undefined?{}:{data:body})});
    assert.equal(response.status(),status,`${persona} ${method} ${route}: ${await response.text()}`);return response;
   }
   return {context:other,page:tab,api:request};
  }
  return {root,base,page,context,api,report,step,shot,close,directory,identityContext,async finish(){assert.deepEqual(report.page_errors,[]);report.passed=true;await close();}};
 }catch(error){report.error=error.stack;await close();throw error;}
}

export function tenSecondWav(){
 const rate=8000,samples=rate*10,bytes=Buffer.alloc(44+samples*2);
 bytes.write('RIFF',0);bytes.writeUInt32LE(bytes.length-8,4);bytes.write('WAVEfmt ',8);bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(1,22);bytes.writeUInt32LE(rate,24);bytes.writeUInt32LE(rate*2,28);bytes.writeUInt16LE(2,32);bytes.writeUInt16LE(16,34);bytes.write('data',36);bytes.writeUInt32LE(samples*2,40);
 for(let i=0;i<samples;i++)bytes.writeInt16LE(Math.round(Math.sin(i/rate*2*Math.PI*440)*400),44+i*2);
 return bytes;
}


