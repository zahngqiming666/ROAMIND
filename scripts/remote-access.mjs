import {spawn} from 'node:child_process';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import http from 'node:http';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createWriteStream} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRemoteGateway} from './remote-access-gateway.mjs';
import {writeConnectionCard} from './remote-access-card.mjs';
import {prepareRemoteDemo} from './remote-access-demo.mjs';

const root=fileURLToPath(new URL('../',import.meta.url)),runtime=path.join(root,'work/remote-access'),out=path.join(root,'远程连接');
await mkdir(runtime,{recursive:true});
const statePath=path.join(runtime,'state.json'),config=JSON.parse((await readFile(path.join(runtime,'runtime.json'),'utf8')).replace(/^\uFEFF/,''));
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const readState=async()=>{try{return JSON.parse(await readFile(statePath,'utf8'));}catch{return null;}};
const control=async(state,route,method='GET')=>fetch(`http://127.0.0.1:${state.controlPort}/${route}`,{method,headers:{Authorization:'Bearer '+state.controlKey},signal:AbortSignal.timeout(1500)});
const prior=await readState();
if(process.argv.includes('--stop')){
 if(prior?.status==='running'||prior?.status==='starting'){try{await control(prior,'stop','POST');console.log('Remote connection stopped.');}catch{console.log('Remote connection is not running.');}}
 else console.log('Remote connection is not running.');
 process.exit(0);
}
if(prior?.status==='running'){try{if((await control(prior,'status')).ok){console.log('Remote connection is already running.');process.exit(0);}}catch{}}

const accessKey=randomBytes(32).toString('base64url'),sessionKey=randomBytes(32).toString('base64url'),controlKey=randomBytes(32).toString('base64url');
let origin='',tunnel,backend,stopping=false,gateway;
const state={status:'starting',pid:process.pid,startedAt:new Date().toISOString(),controlKey};
const save=()=>writeFile(statePath,JSON.stringify(state,null,2));
const sameKey=value=>typeof value==='string'&&value.length===controlKey.length&&timingSafeEqual(Buffer.from(value),Buffer.from(controlKey));
async function stop(status='stopped',message=''){
 if(stopping)return;stopping=true;state.status=status;state.message=message;state.stoppedAt=new Date().toISOString();await save();
 tunnel?.kill();backend?.kill();gateway?.closeAllConnections();gateway?.close();manager.close();
 // Prevent someone reusing a stale shortcut after this tunnel has stopped.
 await writeFile(path.join(out,'连接状态.txt'),status==='stopped'?'连接已停止，请双击源码根目录的一键远程连接.cmd。':message).catch(()=>{});
 setTimeout(()=>process.exit(status==='failed'?1:0),100).unref();
}
const manager=http.createServer((req,res)=>{
 if(!sameKey(req.headers.authorization?.replace(/^Bearer /,''))){res.writeHead(403);res.end();return;}
 if(req.url==='/status'){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({status:state.status}));return;}
 if(req.url==='/stop'&&req.method==='POST'){res.writeHead(204);res.end();void stop();return;}
 res.writeHead(404);res.end();
});
await new Promise(resolve=>manager.listen(0,'127.0.0.1',resolve));state.controlPort=manager.address().port;await save();
process.on('SIGTERM',()=>void stop());process.on('SIGINT',()=>void stop());
try{
 const demo=await prepareRemoteDemo(root,process.execPath);backend=demo.child;
 state.isolation={database:demo.database,storage:demo.storage,sampleMoments:demo.sampleMoments,readOnly:true,productionData:false};
 gateway=createRemoteGateway({upstream:demo.base,accessKey,sessionKey,publicOrigin:()=>origin,readOnly:true});
 await new Promise(resolve=>gateway.listen(0,'127.0.0.1',resolve));state.gatewayPort=gateway.address().port;await save();
 if(process.argv.includes('--verify-local')){console.log(JSON.stringify({isolated:true,readOnly:true,sampleMoments:demo.sampleMoments}));await stop();process.exit(0);}
 const logs=createWriteStream(path.join(runtime,'tunnel.log'),{flags:'w'});
 // Only the gated application is exposed; the local management listener is separate.
 tunnel=spawn(config.cloudflaredPath,['tunnel','--no-autoupdate','--protocol','http2','--url',`http://127.0.0.1:${state.gatewayPort}`],{cwd:runtime,windowsHide:true,stdio:['ignore','pipe','pipe']});
 tunnel.on('error',error=>void stop('failed',error.message));
 tunnel.on('exit',code=>{if(!stopping)void stop('failed',`远程连接已断开（${code}），请重新运行一键远程连接。`);});
 let logText='';
 for(const stream of [tunnel.stdout,tunnel.stderr])stream.on('data',chunk=>{logs.write(chunk);logText+=chunk.toString();if(logText.length>24000)logText=logText.slice(-24000);const match=logText.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);if(match)origin=match[0];});
 let connected=false;for(let i=0;i<70&&!stopping;i++){
  if(origin&&logText.includes('Registered tunnel connection')){connected=true;break;}
  await delay(1000);
 }
 if(stopping)process.exit(1);
 if(!connected)throw Error('远程通道未连通，请检查网络后重试；详情见 work/remote-access/tunnel.log。');
 const url=origin+'/_connect#access='+accessKey;
 await writeConnectionCard(out,url);await writeFile(path.join(out,'连接状态.txt'),'连接运行中。关闭电脑或停止连接后失效。\r\n启动时间：'+state.startedAt);
 state.status='running';state.url=url;state.origin=origin;await save();
 console.log('Remote connection ready. Open the connection card in the source directory.');
}catch(error){await stop('failed',error.message);}
