import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root=fileURLToPath(new URL('../../',import.meta.url));
const allowed=new Map([
 ['/', 'design/review/index.html'],['/review.css','design/review/review.css'],['/review.js','design/review/review.js'],
 ...['design/color-checks.js','design/ui-tokens.json','mobile-review/ui-colors.css','mobile-review/ui-colors.js','mobile-review/ui-feedback.css','mobile-review/ui-affordances.js','mobile-review/ui-affordances.css','miniprogram/utils/journal-design.js'].map(p=>['/'+p,p])
]);
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8'};
export async function startReviewServer({port=4178}={}){
 if(!Number.isInteger(port)||port<0||port>65535)throw Error('端口必须是 0 到 65535 的整数');
 const server=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cross-Origin-Resource-Policy','same-origin');
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{Allow:'GET, HEAD'});res.end('只提供审查工具静态资源');return}
  let pathname;try{pathname=new URL(req.url,'http://127.0.0.1').pathname}catch{res.writeHead(400);res.end();return}
  const relative=allowed.get(pathname);if(!relative){res.writeHead(404);res.end('工具资源不存在');return}
  try{const bytes=await readFile(path.join(root,relative));res.writeHead(200,{'Content-Type':mime[path.extname(relative)],'Content-Length':bytes.length});res.end(req.method==='HEAD'?undefined:bytes)}
  catch{res.writeHead(404);res.end('资源尚未生成，请先运行 npm run ui:tokens')}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve)});
 return {server,url:'http://127.0.0.1:'+server.address().port,close:()=>new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()))};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const args=process.argv.slice(2);if(args.length&&!(args.length===2&&args[0]==='--port'&&/^\d+$/.test(args[1])))throw Error('用法：npm run ui:review -- [--port 4178]');
  const app=await startReviewServer({port:args.length?Number(args[1]):4178});console.log('游心内部界面审查：'+app.url+'\n仅监听本机；只提供工具白名单资源，不连接业务账号或读取旅行数据。');
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>app.close().then(()=>process.exit(0)));
 }catch(error){console.error(error.message);process.exitCode=1}
}
