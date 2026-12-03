import http from 'node:http';
import { createReadStream,existsSync,readFileSync,mkdirSync,statSync } from 'node:fs';
import { dirname,resolve,join } from 'node:path';
import {fileURLToPath} from 'node:url';
import { randomBytes,createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import {init,fail,transaction,storeShare,catalog,knownCredit} from './review-data.mjs';
const base=dirname(fileURLToPath(import.meta.url)),args=process.argv.slice(2),arg=(key,fallback)=>args.includes(key)?args[args.indexOf(key)+1]:fallback;
const port=Number(arg('--port',43862)),web=resolve(arg('--web',existsSync(join(base,'游心手机审稿.html'))?join(base,'游心手机审稿.html'):join(base,'qa/live-preview.html'))),dbFile=resolve(arg('--db',join(base,'data','review.sqlite')));
mkdirSync(dirname(dbFile),{recursive:true});const db=new DatabaseSync(dbFile);init(db);
const demoPath=join(base,'demo-share.json');
let cachedSample;
function sample(){
 if(!existsSync(demoPath))return null;const stamp=statSync(demoPath).mtimeMs;if(cachedSample?.stamp===stamp)return cachedSample.id;
 const raw=readFileSync(demoPath,'utf8'),name='demo-'+createHash('sha256').update(raw).digest('hex');
 const input=JSON.parse(raw.replace(/^\uFEFF/,''));
 const existing=db.prepare('SELECT shares.id,shares.doc FROM samples JOIN shares ON shares.id=samples.id WHERE samples.name=?').get(name);
 const id=existing?.id||storeShare(db,input,name);
 if(existing){
  // Only the exact bundled edition identified by its hash can recover a newly supported attribution.
  const doc=JSON.parse(existing.doc);let changed=false;
  doc.pages.forEach((page,i)=>{
   const credit=input.pages[i]?.credit;
   if(!page.credit&&knownCredit(credit)){page.credit=credit;changed=true}
  });
  if(changed)db.prepare('UPDATE shares SET doc=? WHERE id=?').run(JSON.stringify(doc),id);
 }
 cachedSample={stamp,id};return id;
}
const publicOrigin=process.env.REVIEW_PUBLIC_ORIGIN?new URL(process.env.REVIEW_PUBLIC_ORIGIN).origin:null;
const localOrigins=new Set(['http://127.0.0.1:'+port,'http://localhost:'+port,'http://[::1]:'+port]);
const sessions=new Map(), readCatalog=kind=>{const r=db.prepare('SELECT revision,items FROM catalog WHERE kind=?').get(kind);return {revision:r.revision,items:JSON.parse(r.items)}};
const htmlEsc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function body(req,limit){if(!/^application\/json\b/i.test(req.headers['content-type']||''))fail(415,'需要 JSON 格式');const chunks=[];let size=0;for await(const c of req){size+=c.length;if(size>limit)fail(413,'分享内容超过单次大小上限');chunks.push(c)}try{return JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{fail(400,'JSON 无效')}}
function send(res,code,data,type='application/json; charset=utf-8'){res.writeHead(code,{'Content-Type':type});res.end(typeof data==='string'?data:JSON.stringify(data))}
function file(res,path,type,head=false){if(!existsSync(path))fail(404,'找不到审稿文件');res.writeHead(200,{'Content-Type':type,'Content-Length':statSync(path).size});if(head)res.end();else createReadStream(path).on('error',()=>res.destroy()).pipe(res)}
function mediaResponse(req,res,id,slot){
 const meta=db.prepare('SELECT mime,length(bytes) AS size FROM media WHERE share=? AND slot=?').get(id,slot);if(!meta)fail(404,'找不到素材');
 const {mime,size}=meta;let start=0,end=size-1,code=200;
 if(req.headers.range){const m=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);if(m&&(m[1]||m[2])){start=m[1]?Number(m[1]):Math.max(0,size-Number(m[2]));end=m[1]&&m[2]?Math.min(end,Number(m[2])):end}else start=size;
  if(start>=size||start>end){res.writeHead(416,{'Content-Range':'bytes */'+size});res.end();return}code=206;res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+size)}
 res.writeHead(code,{'Content-Type':mime,'Content-Length':end-start+1,'Accept-Ranges':'bytes'});
 if(req.method==='HEAD')res.end();else res.end(db.prepare('SELECT substr(bytes,?,?) AS data FROM media WHERE share=? AND slot=?').get(start+1,end-start+1,id,slot).data);
}
let ticket,expires=0,ticketJob;
async function signature(raw){
 const appId=process.env.WECHAT_APP_ID,secret=process.env.WECHAT_APP_SECRET;if(!appId||!secret||!publicOrigin)return {configured:false};
 let url;try{url=new URL(raw)}catch{fail(400,'签名地址无效')}if(url.origin!==publicOrigin||url.hash||url.username||url.password)fail(400,'签名域名不匹配');
 if(!ticket||Date.now()>=expires){ticketJob??=(async()=>{const token=await fetch('https://api.weixin.qq.com/cgi-bin/stable_token',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({grant_type:'client_credential',appid:appId,secret}),signal:AbortSignal.timeout(10000)}).then(r=>r.json());if(!token.access_token)fail(502,'微信授权未成功');
 const t=await fetch('https://api.weixin.qq.com/cgi-bin/ticket/getticket?type=jsapi&access_token='+encodeURIComponent(token.access_token),{signal:AbortSignal.timeout(10000)}).then(r=>r.json());if(!t.ticket)fail(502,'微信签名服务未就绪');ticket=t.ticket;expires=Date.now()+Math.max(30,t.expires_in-300)*1000})().finally(()=>{ticketJob=null});await ticketJob}
 const nonceStr=randomBytes(12).toString('hex'),timestamp=Math.floor(Date.now()/1000);
 return {configured:true,appId,timestamp,nonceStr,signature:createHash('sha1').update('jsapi_ticket='+ticket+'&noncestr='+nonceStr+'&timestamp='+timestamp+'&url='+raw).digest('hex')};
}
http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
 try{
  const host=req.headers.host,origin=publicOrigin&&new URL(publicOrigin).host===host?publicOrigin:'http://'+host;
  if(!localOrigins.has(origin)&&origin!==publicOrigin)fail(403,'此域名未启用');const u=new URL(req.url,origin),p=u.pathname,method=req.method,read=method==='GET'||method==='HEAD';
  const local=localOrigins.has(origin)&&['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)&&!req.headers.forwarded&&!req.headers['x-forwarded-for']&&!req.headers['x-forwarded-host'];
  if(u.origin!==origin)fail(400,'无效地址');
  if(!read&&(req.headers.origin&&req.headers.origin!==origin||req.headers['sec-fetch-site']==='cross-site'))fail(403,'跨站提交未授权');
  if(read&&p==='/health'){
   const instance=process.env.ROAMIND_REVIEW_INSTANCE;
   send(res,200,{ok:true,service:'roamind-review',...(/^[a-f\d]{64}$/.test(instance||'')?{instance}:{})});return
  }
  if(read&&p==='/review/'){file(res,join(base,'手机审稿台.html'),'text/html; charset=utf-8',method==='HEAD');return}
  if(read&&p===encodeURI('/旅行影像来源.html')){file(res,join(dirname(web),'旅行影像来源.html'),'text/html; charset=utf-8',method==='HEAD');return}
  if(read&&p==='/theme.css'){file(res,join(base,'theme.css'),'text/css; charset=utf-8',method==='HEAD');return}
  if(read&&p==='/typography.css'){file(res,join(base,'fonts','typography.css'),'text/css; charset=utf-8',method==='HEAD');return}
  if(read&&/^\/(s\/)?fonts\//.test(p)){const name=p.split('/').pop();if(!/^SourceHanSansCN-(Regular|Bold)\.ttf$/.test(name))fail(404,'没有这个字重');res.setHeader('Cache-Control','public, max-age=604800');file(res,join(base,'fonts',name),'font/ttf',method==='HEAD');return}
  if(p.startsWith('/admin')){if(!local)fail(403,'后台仅供本机运营审稿');if(p==='/admin'){res.writeHead(302,{Location:'/admin/'});res.end();return}const name=p.slice(7)||'index.html',types={'admin.js':'application/javascript','admin.css':'text/css','index.html':'text/html'};if(!read||!Object.hasOwn(types,name))fail(404,'找不到页面');file(res,join(base,'catalog-admin',name),types[name]+'; charset=utf-8',method==='HEAD');return}
  if(p.startsWith('/api/review/catalog/')){
   const kind=p.split('/').pop();if(!['draft','published'].includes(kind))fail(404,'没有这个版本');
   if(read&&kind==='published'){send(res,200,readCatalog(kind));return}
   if(!local)fail(403,'无后台权限');
   const cookie=/(?:^|;\s*)roamind_admin=([\w-]+)/.exec(req.headers.cookie||'')?.[1],session=sessions.get(cookie);
   if(read){let s=session;if(!s||s.until<Date.now()){for(const [k,v] of sessions)if(v.until<Date.now())sessions.delete(k);const key=randomBytes(24).toString('base64url');s={token:randomBytes(24).toString('base64url'),until:Date.now()+12*3600000};sessions.set(key,s);res.setHeader('Set-Cookie','roamind_admin='+key+'; HttpOnly; SameSite=Strict; Path=/api/review/catalog/')}res.setHeader('X-Review-CSRF',s.token);send(res,200,readCatalog(kind));return}
   if(!session||session.until<Date.now()||session.token!==req.headers['x-review-csrf'])fail(403,'管理会话已过期，请刷新');
   const value=await body(req,24*1024*1024);if(!(kind==='draft'&&method==='PUT'||kind==='published'&&method==='POST'))fail(405,'不支持此操作');
   const doc=transaction(db,()=>{const draft=readCatalog('draft'),pub=readCatalog('published');if(draft.revision!==value.revision||kind==='published'&&pub.revision!==value.publishedRevision)fail(409,'另一位编辑已更新，请重新载入');
    const items=kind==='draft'?catalog(value.items):draft.items;db.prepare('UPDATE catalog SET revision=revision+1,items=? WHERE kind=?').run(JSON.stringify(items),kind);return readCatalog(kind)});send(res,200,doc);return;
  }
  if(read&&p==='/api/wechat/signature'){send(res,200,await signature(u.searchParams.get('url')));return}
  if(method==='POST'&&p==='/api/shares'){if(!local)fail(403,'此审稿环境仅授权本机发布');const id=storeShare(db,await body(req,128*1024*1024));send(res,201,{id,url:'/s/'+id,...(publicOrigin?{publicUrl:publicOrigin+'/s/'+id}:{})});return}
  if(read&&/^\/demo\/(chat|read)$/.test(p)){const id=sample();if(!id)fail(404,'示例暂未生成');res.writeHead(302,{Location:'/s/'+id+(p.endsWith('chat')?'?scene=chat':'')});res.end();return}
  const m=/^\/api\/shares\/([\w-]{12,60})(?:\/(cover)|\/media\/(\d+))?$/.exec(p);
  if(read&&m){if(m[2]||m[3]){mediaResponse(req,res,m[1],m[2]?0:Number(m[3]));return}const doc=db.prepare('SELECT doc FROM shares WHERE id=?').get(m[1]);if(!doc)fail(404,'这份分享手账不存在');send(res,200,doc.doc);return}
  const shared=/^\/s\/([\w-]{12,60})$/.exec(p);
  if(read&&shared){const row=db.prepare('SELECT doc FROM shares WHERE id=?').get(shared[1]);if(!row)fail(404,'这份分享手账不存在');const doc=JSON.parse(row.doc),title=htmlEsc(doc.plan.title+' · 游心手账'),img=htmlEsc(origin+'/api/shares/'+shared[1]+'/cover');const html=readFileSync(join(dirname(web),'分享阅读器.html'),'utf8').replace(/<title>[^<]*<\/title>/,()=>'<title>'+title+'</title><meta name="robots" content="noindex"><meta property="og:title" content="'+title+'"><meta property="og:image" content="'+img+'"><meta property="og:description" content="'+htmlEsc(doc.plan.destinations.join(' → '))+'">');send(res,200,method==='HEAD'?'':html,'text/html; charset=utf-8');return}
  if(read&&p==='/'){file(res,web,'text/html; charset=utf-8',method==='HEAD');return}fail(404,'找不到这个页面')
 }catch(e){if(res.headersSent){res.destroy();return}const status=e.status||500;if(status===500)console.error(e.message);send(res,status,{error:status===500?'审稿服务暂时无法完成操作':e.message})}
}).listen(port,'127.0.0.1',()=>console.log('游心手机审稿 http://127.0.0.1:'+port));
