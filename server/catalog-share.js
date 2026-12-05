/* Public catalog snapshots reuse the same visibility rules as the published JSON API. */
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export {catalogMiniProgramUrl as miniProgramLink} from './catalog-links.js';
import {catalogMiniProgramUrl as miniProgramLink} from './catalog-links.js';
const headers={'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store, max-age=0','CDN-Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, noarchive','Content-Security-Policy':"default-src 'none'; img-src 'self' https:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"};
function imageSource(value,origin){if(typeof value!=='string'||!value.trim())return '';try{const u=new URL(value,origin);return u.protocol==='https:'||u.origin===origin?u.href:''}catch{return ''}}
function page(title,body){return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+escape(title)+' · 游心</title><meta property="og:title" content="'+escape(title)+'"><style>*{box-sizing:border-box}body{margin:0;background:#132e24;color:#ede5cd;font:15px/1.8 system-ui,sans-serif}main{max-width:620px;margin:auto;padding:22px 20px 38px}.brand{font-size:20px;letter-spacing:.15em;margin:8px 0 22px}.brand small{font-size:10px;color:#cbbd98;margin-left:14px;letter-spacing:.18em}article{border-radius:20px;background:#eee8d6;color:#213c2d;overflow:hidden;box-shadow:0 20px 50px #071c1566}.photo{display:block;width:100%;max-height:550px;object-fit:contain;background:#1d362a}.copy{padding:24px}h1{font-size:29px;line-height:1.45;margin:7px 0 18px}p{margin:10px 0;white-space:pre-wrap;overflow-wrap:anywhere}.place{font-size:12px;color:#5e715e}.price{font-size:17px;font-weight:600}.actions{display:grid;gap:10px;margin-top:24px}.actions a,.unavailable{display:block;padding:13px 18px;border:1px solid #d8c89a4d;border-radius:12px;text-align:center;text-decoration:none;color:#e5dcc1}.actions a:first-child{background:#dfcda4;color:#193c2a;font-weight:600}.unavailable{font-size:12px;color:#aebaab;border-style:dashed}.notice{font-size:12px;color:#acb9a9;margin:20px 0}.footer{border-top:1px solid #aebd932d;padding-top:20px;margin-top:26px;font-size:11px;color:#b3c0ad}</style></head><body><main><header class="brand">游心<small>ROAMIND</small></header>'+body+'<footer class="footer">每一程，都有自己的样子。</footer></main></body></html>';}
async function load(kind,id,request,env){
 const {handleApi}=await import('./api.js');
 const url=new URL('/api/v1/'+(kind==='service'?'experiences/':'tours/')+encodeURIComponent(id),request.url);
 const response=await handleApi(new Request(url,{headers:{Accept:'application/json'}}),env);
 if(!response.ok)return null;
 const result=await response.json();if(!result.item)return null;
 const key='catalog-maintenance:'+(kind==='service'?'services':'tours')+':'+id;
 let link='';if(env.DB){const row=await env.DB.prepare('SELECT value FROM content_config WHERE key=?').bind(key).first();if(row)try{link=JSON.parse(row.value).mini_program_url||''}catch{}}
 return {item:result.item,miniProgramUrl:miniProgramLink(link)};
}
export async function handleCatalogShare(request,env,provided={}){
 if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:{...headers,Allow:'GET, HEAD'}});
 const url=new URL(request.url),match=url.pathname.match(/^\/r\/(service|tour)\/([\w-]{1,160})\/?$/),head=request.method==='HEAD';
 if(!match)return new Response(head?null:page('分享不可用','<h1>找不到这份分享</h1><p>请确认链接完整，或请朋友重新分享。</p>'),{status:404,headers});
 try{
  const [,kind,id]=match,result=await (provided.load||load)(kind,id,request,env);
  if(!result?.item)return new Response(head?null:page('项目暂不可用','<h1>项目暂不可用</h1><p>这项服务或路线已经暂停展示，或仍在等待核验。</p>'),{status:404,headers});
  const p=result.item,title=p.title||'游心旅行',description=String(p.description||'').slice(0,6000),photo=imageSource(kind==='service'?p.details?.image_url:p.cover_url,url.origin),mini=miniProgramLink(result.miniProgramUrl),cents=kind==='service'?p.min_price_cents:Math.min(...(p.departures||[]).map(d=>d.price_cents).filter(v=>Number.isSafeInteger(v)&&v>=0)),app='roamind://open?kind='+kind+'&id='+encodeURIComponent(id);
  const html=page(title,'<article>'+(photo?'<img class="photo" src="'+escape(photo)+'" alt="">':'')+'<div class="copy"><small class="place">'+(kind==='service'?'在地行家':'精选路线')+' · '+escape(p.destination)+'</small><h1>'+escape(title)+'</h1><p>'+escape(description)+'</p><p class="price">'+(Number.isFinite(cents)&&cents>=0?'参考 ¥'+(cents/100).toLocaleString('zh-CN')+' 起':'实际费用待核实')+'</p><small class="place">费用和可预约日期以服务方确认及当前详情为准。</small></div></article><nav class="actions" aria-label="选择打开方式"><a href="'+escape(app)+'">在游心 App 打开</a>'+(mini?'<a href="'+escape(mini)+'" rel="noreferrer">在微信小程序打开</a>':'<span class="unavailable">小程序入口尚未启用</span>')+'</nav><p class="notice">App 需已安装并登录，连接同一正式服务后可查看当前项目。'+(!mini?'当前尚未配置这个项目的小程序链接。':'小程序链接由运营方提供；如已过期，请使用 App 或联系服务方更新。')+'</p>');
  return new Response(head?null:html,{status:200,headers});
 }catch{return new Response(head?null:page('暂时无法打开','<h1>暂时无法加载</h1><p>请稍后重试，或在游心 App 中查看。</p>'),{status:503,headers});}
}
