import http from 'node:http';
import {timingSafeEqual} from 'node:crypto';

const equal=(a,b)=>typeof a==='string'&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const page='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>连接游心</title><style>html{color-scheme:light dark}body{margin:0;min-height:100dvh;display:grid;place-items:center;font:16px/1.8 system-ui;text-align:center}main{padding:28px}h1{font-size:30px;font-weight:500}p{opacity:.65;max-width:26em}</style><main><h1>游心</h1><p id="status">正在建立连接…</p></main><script src="/_connect.js"></script></html>';
const script="(async()=>{const key=new URLSearchParams(location.hash.slice(1)).get('access');history.replaceState(null,'',location.pathname);try{const r=await fetch('/_remote/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key})});if(!r.ok)throw Error();location.replace('/#moments');}catch{document.querySelector('#status').textContent='连接已失效，请在电脑上重新打开一键远程连接，使用最新二维码。';}})();";

export function createRemoteGateway({upstream,accessKey,sessionKey,publicOrigin,readOnly=false}){
 const target=new URL(upstream);
 if(target.hostname!=='127.0.0.1'||target.protocol!=='http:')throw Error('Remote gateway requires a loopback HTTP upstream');
 return http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://gateway.local');
  const send=(status,body='',type='text/plain; charset=utf-8')=>{res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'});res.end(body);};
  try{
   if(url.pathname==='/_connect'&&req.method==='GET')return send(200,page,'text/html; charset=utf-8');
   if(url.pathname==='/_connect.js'&&req.method==='GET')return send(200,script,'text/javascript; charset=utf-8');
   const mutating=!['GET','HEAD'].includes(req.method);
   if(mutating&&req.headers.origin!==publicOrigin())return send(403,'Origin not allowed');
   if(url.pathname==='/_remote/session'&&req.method==='POST'){
    let body='';for await(const chunk of req){body+=chunk;if(body.length>1024)return send(413);}
    let input;try{input=JSON.parse(body);}catch{return send(400);}
    if(!equal(input.key,accessKey))return send(403,'Invalid access link');
    res.setHeader('Set-Cookie',`__Host-yx_remote=${sessionKey}; Path=/; Max-Age=43200; HttpOnly; Secure; SameSite=Lax`);return send(204);
   }
   const cookie=(req.headers.cookie||'').match(/(?:^|;\s*)__Host-yx_remote=([^;]*)/);
   if(!equal(cookie?.[1],sessionKey)){
    if(req.method==='GET'&&!url.pathname.startsWith('/api/')){res.setHeader('Location','/_connect');return send(302);}
    return send(401,'Use the private connection link');
   }
   if(url.pathname.startsWith('/dev/'))return send(403,'Local identity switching is not available remotely');
   if(url.pathname.startsWith('/_remote/'))return send(404);
   if(readOnly&&mutating)return send(403,JSON.stringify({error:{code:'REMOTE_DEMO_READ_ONLY',message:'这是独立远程演示，内容为示例。记录、上传、修改和下单请回到本机应用。'}}),'application/json; charset=utf-8');
   const headers={...req.headers,host:target.host,cookie:'yx_local=traveler'};
   for(const name of Object.keys(headers))if(name.startsWith('x-local-')||['connection','forwarded','x-forwarded-host','x-forwarded-for'].includes(name))delete headers[name];
   const request=http.request(new URL(url.pathname+url.search,target),{method:req.method,headers},response=>{
    const responseHeaders={...response.headers,'Cache-Control':'no-store'};
    // A remote session must never acquire a local test-role cookie.
    delete responseHeaders['set-cookie'];delete responseHeaders['cache-control'];
    res.writeHead(response.statusCode||502,responseHeaders);response.pipe(res);
   });
   request.on('error',()=>{if(!res.headersSent)send(502,'游心本机服务暂时未运行，请在电脑上重新启动连接。');else res.destroy();});
   request.setTimeout(60000,()=>request.destroy());req.pipe(request);
  }catch{if(!res.headersSent)send(500,'连接暂时不可用');else res.destroy();}
 });
}
