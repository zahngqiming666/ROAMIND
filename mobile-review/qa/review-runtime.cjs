const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const net=require('node:net');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {chromium}=require('playwright');

const build=path.resolve(__dirname,'../build');
const proofs=path.join(build,'qa');
const launchBrowser=()=>chromium.launch({headless:true,channel:process.env.ROAMIND_BROWSER_CHANNEL||(process.platform==='win32'?'msedge':undefined)});

async function withReview(run){
 const explicit=process.env.ROAMIND_REVIEW_ORIGIN;
 if(explicit)return run(new URL(explicit).origin);
 const server=path.join(build,'review-server.mjs');
 try{await fs.access(server)}catch{throw Error('先执行 node mobile-review/build.mjs，然后再运行手机回归。')}
 const socket=net.createServer();
 socket.listen(0,'127.0.0.1');await once(socket,'listening');
 const port=socket.address().port;
 await new Promise(resolve=>socket.close(resolve));
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'roamind-phone-qa-'));
 const database=path.join(dir,'test.sqlite'),origin='http://127.0.0.1:'+port;
 const child=spawn(process.execPath,[server,'--port',String(port),'--db',database],{cwd:build,windowsHide:true,stdio:['ignore','pipe','pipe']});
 const closed=once(child,'close');let stderr='',timer;
 child.stderr.on('data',chunk=>{stderr=(stderr+chunk).slice(-3000)});
 try{
  // Checking the child’s startup message prevents running against another listener on a reused port.
  const started=once(child.stdout,'data').then(([message])=>String(message));
  const result=await Promise.race([
   started,closed.then(()=>{throw Error('审稿服务启动失败 '+stderr)}),
   new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('审稿服务启动超时')),10000)})
  ]);
  clearTimeout(timer);
  if(!result.includes(origin))throw Error('审稿服务未监听预期地址 '+result);
  return await run(origin);
 }finally{
  clearTimeout(timer);
  if(child.exitCode===null&&child.signalCode===null)child.kill();
  try{await closed}finally{
   await Promise.all(['','-wal','-shm','-journal'].map(s=>fs.rm(database+s,{force:true})));
   await fs.rmdir(dir);
  }
 }
}
module.exports={build,proofs,launchBrowser,withReview};
