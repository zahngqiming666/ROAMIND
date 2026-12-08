// The public document has no private application bootstrap or independent ACL.
// Node and Worker use the exact same published-view reader as the JSON route.
import {AppError} from './core.js';

const headers={
 'Content-Type':'text/html; charset=utf-8',
 'Cache-Control':'private, no-store, max-age=0',
 'CDN-Cache-Control':'no-store',
 'Pragma':'no-cache',
 'Referrer-Policy':'no-referrer',
 'X-Content-Type-Options':'nosniff',
 'X-Frame-Options':'DENY',
 'X-Robots-Tag':'noindex, noarchive',
 'Vary':'Authorization, Cookie, oai-authenticated-user-id',
 'Content-Security-Policy':"default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'self'; font-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};
async function dependencies(){
 const [reader,renderer]=await Promise.all([import('./journey-sharing.js'),import('./journey-share-page.js')]);
 return {readShare:reader.readPublishedShare,renderPage:renderer.renderJourneySharePage,renderUnavailable:renderer.renderJourneyShareUnavailable};
}
export async function handleJourneySharePage(request,env,provided){
 const head=request.method==='HEAD';
 if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:{...headers,Allow:'GET, HEAD'}});
 const pathname=new URL(request.url).pathname;
 const match=pathname.match(/^\/s\/([A-Za-z0-9_-]{24,256})\/?$/);
 if(!match)return new Response(head?null:'分享不可用。',{status:404,headers});
 const token=match[1],loginUrl='/#journey-share-view/'+encodeURIComponent(token);
 const {readShare,renderPage,renderUnavailable}=provided||await dependencies();
 try{
  const view=await readShare(request,env,token);
  const html=renderPage(view,{
   token,loginUrl,origin:new URL(request.url).origin,
   inWeChat:/MicroMessenger/i.test(request.headers.get('user-agent')||'')
  });
  return new Response(head?null:html,{status:200,headers});
 }catch(error){
  const unavailable=error instanceof AppError&&[401,403,404,410].includes(error.status);
  const status=unavailable?404:503;
  const message=unavailable?'分享不可用，或需要有权限的账号登录后查看。':'分享暂时无法加载，请稍后重试。';
  return new Response(head?null:renderUnavailable({status,message,loginUrl}),{status,headers});
 }
}
