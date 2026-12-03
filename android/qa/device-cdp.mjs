import {execFileSync} from 'node:child_process';
import {writeFileSync,mkdirSync} from 'node:fs';
import path from 'node:path';
export const adb=process.env.ADB||'C:/devtools/android-sdk/platform-tools/adb.exe';
export const device=process.env.ANDROID_SERIAL||'emulator-5596';
const run=(...args)=>execFileSync(adb,['-s',device,...args],{maxBuffer:12*1024*1024});
export const sleep=ms=>new Promise(r=>setTimeout(r,ms));
export const output=path.resolve(process.env.ROAMIND_PROOF||'../../outputs/游心-审定稿实装/安卓实机');
export async function connect(){
 const user=String(run('shell','am','get-current-user')).trim(); const process=String(run('shell','ps','-A')).split(/\r?\n/).find(l=>l.startsWith('u'+user+'_')&&l.trimEnd().endsWith(' cn.roamind.journal')); if(!process)throw Error('The client is not running for user '+user);const pid=process.trim().split(/\s+/)[1];
 run('forward','tcp:39221','localabstract:webview_devtools_remote_'+pid);
 const pages=await(await fetch('http://127.0.0.1:39221/json/list')).json();
 const ws=new WebSocket(pages[0].webSocketDebuggerUrl);
 await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
 const pending=new Map(),errors=[];let seq=0;
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);if(m.id){const task=pending.get(m.id);if(!task)return;pending.delete(m.id);m.error?task.reject(Error(m.error.message)):task.resolve(m.result)}};
 const call=(method,params={})=>new Promise((resolve,reject)=>{pending.set(++seq,{resolve,reject});ws.send(JSON.stringify({id:seq,method,params}))});
 const evaluate=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value};
 const tap=async selector=>{
  const point=await evaluate('(()=>{const el=[...document.querySelectorAll('+JSON.stringify(selector)+')].find(x=>x.offsetWidth&&x.offsetHeight);if(!el)return null;el.scrollIntoView({block:"nearest",inline:"nearest",behavior:"instant"});const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
  if(!point)throw Error('Missing visible '+selector);
  await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await sleep(380);
 };
 const shot=async name=>{await evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');await sleep(1400);await call('Page.captureScreenshot',{format:'jpeg',quality:30}).catch(()=>{});await sleep(300);mkdirSync(output,{recursive:true});writeFileSync(path.join(output,name+'.png'),run('exec-out','screencap','-p'))};
 const buttons=()=>evaluate('[...document.querySelectorAll("button")].filter(x=>x.offsetWidth&&x.offsetHeight).map(x=>[x.textContent.trim().slice(0,28),x.outerHTML.match(/data-[a-z0-9-]+(?:="[^"]*")?/g)?.slice(0,2),x.id,x.ariaLabel]).slice(0,56)');
 const back=async()=>{run('shell','input','keyevent','4');await sleep(400)};
 await call('Runtime.enable');
 return {evaluate,errors,tap,shot,buttons,back,close:()=>ws.close(),call};
}
if(process.argv[1]?.endsWith('device-cdp.mjs')){const t=await connect();try{for(const arg of process.argv.slice(2)){if(arg==='back')await t.back();else if(arg.startsWith('tap:'))await t.tap(arg.slice(4));else if(arg.startsWith('shot:'))await t.shot(arg.slice(5));else if(arg.startsWith('eval:'))console.log(await t.evaluate(arg.slice(5)));}console.log(JSON.stringify(await t.buttons()));console.log(t.errors)}finally{t.close()}}



