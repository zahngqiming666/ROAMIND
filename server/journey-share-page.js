import {shareStyles} from './journey-share-theme.js';
import {pageTurnStyles,readerScript,readerScriptHash,brandData} from './journey-share-reader-assets.js';
import {escapePublication as e,publicationMarkup,publicationDescription,publicationMediaUrl} from '../web/journey-published-view.js';
const safePath=value=>typeof value==='string'&&value.startsWith('/')&&!value.startsWith('//')&&!/[\r\n\\]/.test(value)?value:'/';
function documentPage(title,description,body,previewImage){return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><meta name="robots" content="noindex,nofollow"><title>${e(title)} · 游心</title><meta name="description" content="${e(description)}"><meta property="og:title" content="${e(title)}"><meta property="og:description" content="${e(description)}"><meta property="og:type" content="article">${previewImage?`<meta property="og:image" content="${e(previewImage)}">`: ''}<link rel="stylesheet" href="/journey-share.css"><link rel="stylesheet" href="/folio-page-turn.css"><script src="/folio-page-turn.js" defer></script><script src="/journey-share.js" defer></script></head><body class="jsv-page"><header class="jsv-brand"><a href="/" aria-label="游心"><img src="/brand/roamind-lockup-light.svg" alt="游心 ROAMIND"><span>旅行手账</span></a></header><main class="jsv-reader">${body}</main><footer class="jsv-site-foot"><span>游心 · 每一程，都有自己的样子</span></footer></body></html>`;}
function previewImage(view, token, origin) {
 if (!origin || !['link', 'public'].includes(view?.scope)) return '';
 const base = new URL(origin);
 if (!['http:', 'https:'].includes(base.protocol)) return '';
 for (const item of view.items || []) {
  for (const asset of item.media || []) {
   const path = asset.kind === 'image' && publicationMediaUrl(asset.content_url, token);
   if (path) return new URL(path, base.origin).href;
  }
 }
 return new URL('/travel-icons/book.png', base.origin).href;
}
export function renderJourneySharePage(view, {token='', origin='', inWeChat=false}={}) {
 const title = typeof view?.title === 'string' ? view.title : '一段旅程';
 const help = inWeChat ? '<details class="jsv-open-help"><summary>微信里打不开？</summary><p>轻点右上角的「…」，选择「在浏览器打开」。也可以复制链接，粘贴到浏览器中查看。</p></details>' : '';
 const report = `<div class="jsv-report-link"><a href="/#journey-share-report/${encodeURIComponent(token)}">举报这份分享</a></div>`;
 return documentPage(title, publicationDescription(view), help + publicationMarkup(view, {token}) + report, previewImage(view, token, origin));
}
export function renderJourneyShareUnavailable({status=404,message,loginUrl=null}={}){const login=status===401||status===404&&typeof loginUrl==='string'&&safePath(loginUrl)===loginUrl,title=status===401?'请使用获准的账号查看':'这份分享暂时无法查看',copy=typeof message==='string'?message:status===401?'登录后仍会核对访问权限。':'分享可能已撤销、过期或不向当前访问者开放。';return documentPage(title,copy,`<section class="jsv-unavailable"><p class="jsv-edition">游心 / 旅行片页</p><h1>${title}</h1><p>${e(copy)}</p>${login?`<a class="jsv-button" href="${e(safePath(loginUrl))}">登录后查看</a>`:'<a class="jsv-button" href="/">返回游心</a>'}</section>`);}

export function renderJourneyShareHtml(view,{mediaSources=new Map()}={}){const clean={...view,scope:undefined,copy:undefined,notice:'这份文件只包含你选择的内容。持有文件即可离线查看，分享撤销和到期无法收回已下载副本。'},title=typeof view?.title==='string'?view.title:'一段回忆';return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; media-src data:; style-src \'unsafe-inline\'; script-src \'sha256-'+readerScriptHash+'\'; base-uri \'none\'; form-action \'none\'"><title>'+e(title)+' · 游心</title><style>'+shareStyles+'\n'+pageTurnStyles+'</style></head><body class="jsv-page" data-folio-offline="true"><header class="jsv-brand"><img src="'+brandData+'" alt="游心 ROAMIND"></header><main class="jsv-reader"><details class="jsv-open-help"><summary>在微信里查看手账文件</summary><p>若无法翻页，先保存 HTML 文件，再在「文件」中选择浏览器打开。</p></details>'+publicationMarkup(clean,{mediaSources})+'</main><footer class="jsv-site-foot">游心 · 每一程，都有自己的样子</footer><script>'+readerScript+'</script></body></html>';}
