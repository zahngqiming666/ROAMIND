import {fail,sha} from './core.js';
import {renderJourneyShareHtml} from './journey-share-page.js';

export const HTML_LIMITS=Object.freeze({per_media_bytes:8*1024*1024,total_media_bytes:24*1024*1024,html_bytes:34*1024*1024,media_count:100});
export const HTML_TYPES=['image/jpeg','image/png','image/webp','image/gif','audio/mpeg','audio/mp4','audio/wav','audio/ogg','video/mp4','video/webm'];
export function checkHtmlMedia(media,total=0){
 if(!HTML_TYPES.includes(media.mime))fail(422,'SHARE_HTML_TYPE','单文件 HTML 不支持所选媒体类型。请移除该媒体或改为 JPEG、PNG、WebP、GIF、MP3、M4A、WAV、OGG、MP4 或 WebM。');
 if(!Number.isSafeInteger(media.size)||media.size<1||media.size>HTML_LIMITS.per_media_bytes||total+media.size>HTML_LIMITS.total_media_bytes)fail(422,'SHARE_HTML_LIMIT','单文件 HTML 限单个媒体 8 MiB、媒体合计 24 MiB。请减少选择或压缩原件后重试，没有省略任何内容。');
 return total+media.size;
}
function base64(bytes){let binary='';for(let offset=0;offset<bytes.length;offset+=8192)binary+=String.fromCharCode(...bytes.subarray(offset,offset+8192));return btoa(binary);}
// Only already authorized projected assets enter this builder. It never fetches a URL.
export async function buildJourneyShareHtml(view,assets,readMedia,{signal}={}){
 const check=()=>{if(signal?.aborted)throw new DOMException('已取消导出','AbortError')};check();
 let total=0;const sources=new Map();if(assets.length>HTML_LIMITS.media_count)fail(422,'SHARE_HTML_LIMIT','单文件 HTML 最多包含 100 个媒体，请减少选择。');
 const projected=(view.items||[]).flatMap(item=>item.media||[]),keys=new Set(assets.map(asset=>asset.key));
 if(projected.length!==assets.length||keys.size!==assets.length||projected.some(asset=>!keys.has(asset.key)||!['image','audio','video'].includes(asset.kind)))fail(422,'SHARE_HTML_MEDIA_MISMATCH','所选媒体与预览不一致，请重新选择并预览，没有省略内容。');
 for(const asset of assets)total=checkHtmlMedia(asset,total);
 for(const asset of assets){check();const bytes=await readMedia(asset);check();if(bytes.length!==asset.size)fail(503,'MEDIA_CORRUPT','媒体完整性校验未通过，请重新预览。');sources.set(asset.key,'data:'+asset.mime+';base64,'+base64(bytes));}
 const html=renderJourneyShareHtml(view,{mediaSources:sources}),bytes=new TextEncoder().encode(html).length;
 if(bytes>HTML_LIMITS.html_bytes)fail(422,'SHARE_HTML_LIMIT','生成的 HTML 超过 34 MiB，请减少所选内容后重试。');
 const sha256=await sha(html);check();
 return {html,bytes,sha256,filename:(view.title||'一段回忆').replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,70)+'.html',limits:HTML_LIMITS};
}
