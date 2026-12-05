import {s3Storage} from './s3-storage.mjs';
import http from 'node:http';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {readFile,mkdir,writeFile,unlink} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import {serveFeaturedMedia} from './featured-media.mjs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {SQLiteD1} from './sqlite.js';
import {handleApi} from './api.js';
import {handleJourneySharePage} from './journey-share-http.js';
import {handleCatalogShare} from './catalog-share.js';
import {runMaintenance} from './jobs.js';
import {runAccountDeletionMaintenance} from './account-deletion.js';
import {Context,authenticate} from './core.js';
import {staticFile} from './static-path.js';
import {syncOfflineAssets} from '../scripts/sync-offline-assets.mjs';
import {revisionShellAssets} from '../scripts/public-shell-revisions.mjs';
syncOfflineAssets();
const root=fileURLToPath(new URL('../',import.meta.url));
const production=process.argv.includes('--production');
const dbPath=process.env.DATABASE_PATH||path.join(root,'work/youxin.sqlite');
if(production && path.resolve(dbPath)===path.resolve(root,'work/demo/demo.sqlite')) throw Error('正式模式需要独立业务库。请配置 DATABASE_PATH。');
const db=new SQLiteD1(dbPath);
if(production && db.raw.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='_roamind_demo_dataset'").get()){db.close();throw Error('此数据库带有演示标记。请配置独立正式业务库。');}
db.migrate(path.join(root,'drizzle'));
const storage=process.env.PRIVATE_STORAGE_PATH||path.join(root,'work/private-files');
const privatePath=key=>{const filename=path.resolve(storage,key);if(!filename.startsWith(path.resolve(storage)+path.sep))throw Error('Invalid private storage key');return filename};
const demoContent=!production && process.env.ROAMIND_DEMO_CONTENT!=='false';
const env={LOCAL_ACCOUNT_ENABLED:production?'false':'true',...process.env,ROAMIND_DEMO_CONTENT:String(demoContent),AUTH_MODE:'standalone',LOCAL_DEV:production?'false':'true',DB:db,BUCKET:{async put(key,bytes){const filename=privatePath(key);await mkdir(path.dirname(filename),{recursive:true});await writeFile(filename,bytes)},async get(key){try{return {body:new Uint8Array(await readFile(privatePath(key)))}}catch{return null}},async delete(key){try{await unlink(privatePath(key))}catch(error){if(error.code!=='ENOENT')throw error}}}};
if(process.env.STORAGE_DRIVER==='s3')env.BUCKET=s3Storage(process.env);
if(!production)await authenticate(new Context(new Request('http://127.0.0.1',{headers:{'x-local-persona':'admin'}}),env));
await runAccountDeletionMaintenance(env);
const types={'.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.html':'text/html; charset=utf-8','.mp4':'video/mp4','.m4a':'audio/mp4','.wav':'audio/wav'};
const port=Number(process.env.PORT||4317);
async function sendResponse(res,response){res.writeHead(response.status,Object.fromEntries(response.headers));if(!response.body){res.end();return;}await pipeline(Readable.fromWeb(response.body),res);}
const server=http.createServer(async(req,res)=>{try{
 const origin=`http://${req.headers.host||'127.0.0.1:'+port}`;
 const external=process.env.PUBLIC_HTTPS_ORIGIN;const url=new URL(req.url,external&&new URL(external).protocol==='https:'&&new URL(external).host===req.headers.host?external:origin);const headers=new Headers(Object.entries(req.headers).filter(([k])=>!k.startsWith('oai-')&&!k.startsWith('x-local-')).map(([k,v])=>[k,Array.isArray(v)?v.join(','):v||'']));
 const sessionCookie=(req.headers.cookie||'').match(/(?:^|; )roamind_session=(ses_[a-f0-9]+key_[a-f0-9]+)(?:;|$)/);
 if(sessionCookie&&!headers.has('authorization'))headers.set('authorization','Bearer '+sessionCookie[1]);
 const cookie=(req.headers.cookie||'').match(/(?:^|; )yx_local=(traveler|other|admin|parttime|visitor)(?:;|$)/);
 if(!production&&url.pathname==='/dev/session'&&req.method==='POST'){
  if(req.headers.origin&&new URL(req.headers.origin).host!==url.host){res.writeHead(403);res.end();return}
  let data='';for await(const chunk of req){data+=chunk;if(data.length>1000)throw new Error('body limit')}const b=JSON.parse(data);if(!['traveler','other','admin','parttime','visitor'].includes(b.persona)){res.writeHead(400);res.end();return}res.writeHead(200,{'Content-Type':'application/json','Set-Cookie':`yx_local=${b.persona}; HttpOnly; SameSite=Strict; Path=/`});res.end('{"development_identity":true}');return;
 }
 const publicShare=url.pathname.startsWith('/r/')||url.pathname.startsWith('/s/')||url.pathname.startsWith('/api/v1/published-journeys/');
 if(!production&&cookie?.[1]!=='visitor'&&(cookie||!publicShare))headers.set('x-local-persona',cookie?.[1]||'traveler');
 if(url.pathname.startsWith('/r/')){const response=await handleCatalogShare(new Request(url,{method:req.method,headers}),env);await sendResponse(res,response);return}
 if(url.pathname.startsWith('/s/')){const request=new Request(url,{method:req.method,headers});const response=await handleJourneySharePage(request,env);await sendResponse(res,response);return}
 if(url.pathname.startsWith('/api/v1')){let body; if(!['GET','HEAD'].includes(req.method)){const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>1700000){res.writeHead(413);res.end();return}chunks.push(chunk)}body=Buffer.concat(chunks)}const aborter=new AbortController();res.once('close',()=>{if(!res.writableEnded)aborter.abort();});const request=new Request(url,{method:req.method,headers,body,duplex:'half',signal:aborter.signal});let response=await handleApi(request,env);if(['/api/v1/auth/register','/api/v1/auth/login'].includes(url.pathname)&&response.ok&&req.headers['x-roamind-browser']==='1'){const payload=await response.json();const h=new Headers(response.headers);h.append('Set-Cookie','roamind_session='+payload.token+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800'+(process.env.COOKIE_SECURE==='true'?'; Secure':''));delete payload.token;response=new Response(JSON.stringify(payload),{headers:h});}if(url.pathname==='/api/v1/auth/logout'&&response.ok){const h=new Headers(response.headers);h.append('Set-Cookie','roamind_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');h.append('Set-Cookie','yx_local=visitor; HttpOnly; SameSite=Strict; Path=/');response=new Response(response.body,{status:response.status,headers:h});}await sendResponse(res,response);return}
 const filename=staticFile(root,url.pathname);
 if(!filename){res.writeHead(403);res.end();return}
 if(!demoContent && (filename===path.join(root,'public','example') || filename.startsWith(path.join(root,'public','example')+path.sep))){res.writeHead(404,{'Cache-Control':'no-store'});res.end();return}
 if(demoContent&&/^\/example\/featured\/[a-z0-9-]+\.(?:mp4|wav)$/.test(url.pathname)){await serveFeaturedMedia(req,res,filename,types[path.extname(filename)]);return}
 const mediaSources=url.pathname==='/ops'||url.pathname.startsWith('/ops/')?"'self' https: blob: data:":"'self' blob: data:";
 try{let data=await readFile(filename);if(filename===path.join(root,'web/index.html'))data=revisionShellAssets(data.toString('utf8'),url=>readFileSync(path.join(root,'public',url)));res.writeHead(200,{'Content-Type':types[path.extname(filename)]||'application/octet-stream','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; img-src 'self' https: data: blob:; media-src "+mediaSources+"; frame-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self' https://api.bigdatacloud.net; frame-ancestors 'self'",'Cache-Control':'no-cache'});res.end(data)}catch{res.writeHead(404);res.end('Not found')}
 }catch(e){console.error(String(e));if(res.headersSent){res.destroy();return;}res.writeHead(500);res.end('服务暂时不可用')}});
const timer=setInterval(()=>runMaintenance({...env,JOB_SOURCE:'node_interval'}).catch(e=>console.error('Maintenance error',e.message)),30000);timer.unref();
server.listen(port,production?(process.env.LISTEN_HOST||'0.0.0.0'):'127.0.0.1',()=>console.log(`游心 ${production?'独立服务':'本地开发模式（身份为模拟，业务数据真实持久化）'} http://127.0.0.1:${port}`));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{clearInterval(timer);server.close(()=>{db.close();process.exit(0)})});
