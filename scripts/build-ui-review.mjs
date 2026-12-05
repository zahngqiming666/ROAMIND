import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {generateUIColors} from './generate-ui-colors.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const styles=new Map([
 ['/mobile-review/ui-colors.css','mobile-review/ui-colors.css'],
 ['/mobile-review/ui-affordances.css','mobile-review/ui-affordances.css'],
 ['/mobile-review/ui-feedback.css','mobile-review/ui-feedback.css'],
 ['/review.css','design/review/review.css']
]);
const globals=new Map([
 ['/mobile-review/ui-colors.js','mobile-review/ui-colors.js'],
 ['/mobile-review/ui-affordances.js','mobile-review/ui-affordances.js'],
 ['/miniprogram/utils/journal-design.js','miniprogram/utils/journal-design.js']
]);
const read=name=>readFile(path.join(root,name),'utf8');
const htmlText=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const jsonText=value=>JSON.stringify(value).replaceAll('<','\\u003c').replaceAll('\u2028','\\u2028').replaceAll('\u2029','\\u2029');
const scriptText=value=>value.replace(/<\/script/gi,'<\\/script');
function once(text,find,replacement,label){
 const first=text.indexOf(find);if(first<0||text.indexOf(find,first+find.length)>=0)throw Error('审查工具入口已变化，请更新单文件构建适配：'+label);
 return text.slice(0,first)+replacement+text.slice(first+find.length);
}

export async function buildUIReview({output}={}){
 // Read-only consistency check. This command never regenerates App assets.
 await generateUIColors({check:true,quiet:true});
 const names=['design/review/index.html','design/review/review.js','design/color-checks.js','design/ui-tokens.json','android/app/build.gradle','public/icons/phosphor/LICENSE.txt',...styles.values(),...globals.values()];
 const sources=new Map(await Promise.all(names.map(async name=>[name,await read(name)])));
 const version=sources.get('android/app/build.gradle').match(/\bversionName\s+['"](\d+\.\d+\.\d+)['"]/)?.[1];
 if(!version)throw Error('无法读取 Android 快照版本');
 const target=output?path.resolve(output):path.resolve(root,'../deliverables','ROAMIND-UI-Review-'+version+'.html');
 if(path.extname(target).toLowerCase()!=='.html')throw Error('输出路径须以 .html 结尾');
 if(names.some(name=>path.resolve(root,name)===target))throw Error('输出文件不能覆盖审查工具源文件');
 let html=sources.get('design/review/index.html');
 for(const [url,name]of styles){
  const css=sources.get(name);
  if(/@import\b/i.test(css)||/<\/style/i.test(css))throw Error('样式含未内联的依赖：'+name);
  for(const match of css.matchAll(/url\(([^)]+)\)/gi)){
   const value=match[1].trim().replace(/^(['"])([\s\S]*)\1$/,'$2');
   if(!/^(data:|blob:|#)/.test(value))throw Error('样式含外部资源：'+name);
  }
  html=once(html,'<link rel="stylesheet" href="'+url+'">','<style data-source="'+name+'">\n'+css+'\n</style>',url);
 }
 for(const [url,name]of globals)html=once(html,'<script src="'+url+'" defer></script>','<script data-source="'+name+'">\n'+scriptText(sources.get(name))+'\n</script>',url);
 let review=sources.get('design/review/review.js');
 review=once(review,"import {auditColors,TONES} from '/design/color-checks.js';",'', 'shared color-checks import');
 review=once(review,"tokens=await fetch('/design/ui-tokens.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('颜色源文件未读取');return r.json()});",'tokens=embeddedReviewTokens;', 'token fetch');
 // Keep provenance as text in the offline snapshot; no external navigation is needed.
 review=once(review,"$('references').innerHTML=(tokens.references||[]).map(ref=>'<a href=\"'+esc(ref.url)+'\" target=\"_blank\" rel=\"noopener noreferrer\">'+esc(ref.title)+' '+icon('up',16)+'</a>').join('');", "$('references').innerHTML=(tokens.references||[]).map(ref=>'<p><strong>'+esc(ref.title)+'</strong><br><code>'+esc(ref.url)+'</code></p>').join('');", 'offline references');
 const module=sources.get('design/color-checks.js')+'\nconst embeddedReviewTokens='+jsonText(JSON.parse(sources.get('design/ui-tokens.json')))+';\n'+review;
 if(/^\s*import\b/m.test(module)||/\b(?:fetch|XMLHttpRequest|WebSocket|EventSource)\s*\(/.test(module))throw Error('审查脚本含未内联的依赖或网络调用');
 html=once(html,'<script type="module" src="/review.js"></script>','<script type="module" data-source="design/color-checks.js + design/review/review.js">\n'+scriptText(module)+'\n</script>', 'review module');
 const csp="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
 html=once(html,'<meta charset="utf-8">','<meta charset="utf-8">\n <meta http-equiv="Content-Security-Policy" content="'+csp+'">','offline policy');
 html=once(html,'<title>游心 · 内部界面审查</title>','<title>游心 · 内部界面审查 · '+version+' 离线快照</title>','snapshot title');
 const note='<p class="ui-feedback" data-tone="info" id="snapshotNotice"><strong>'+version+' 离线快照</strong> · 此文件内嵌生成时的规则、配色与图标，不会联网更新。持续维护请在仓库运行 <code>npm run ui:review</code>；颜色源修改后重新生成快照。</p>';
 const storageNote='<p class="ui-feedback" data-tone="warning" id="snapshotStorageNote">审查记录依赖当前浏览器对本地文件存储的支持。更换浏览器、移动或重命名此文件，可能看不到原有记录。若浏览器禁止保存，页面会明确提示失败并保留输入，不会把记录标记为已保存；请复制备注，并及时导出已保存记录。</p>';
 html=once(html,'<main id="main">','<main id="main">\n  '+note,'snapshot notice');
 html=once(html,'<form id="reviewForm"',storageNote+'\n   <form id="reviewForm"','local-file storage notice');
 const license=sources.get('public/icons/phosphor/LICENSE.txt').replaceAll('\r\n','\n').trim();
 if(!sources.get('mobile-review/ui-affordances.js').includes('MIT License'))throw Error('共享图标的 MIT 许可缺失');
 html=once(html,'<footer><p>内部维护工具 · 不出现在普通 App 导航中 · 不连接业务 API</p></footer>','<footer><p>内部维护工具 · '+version+' 单文件快照 · 不出现在普通 App 导航中 · 不连接业务 API</p><details><summary>Phosphor Icons · MIT 许可</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere">'+htmlText(license)+'</pre></details></footer>','license footer');
 const manifest={schema:'roamind-ui-review-snapshot/v1',version,builtAt:new Date().toISOString(),sources:Object.fromEntries([...sources].map(([name,text])=>[name,createHash('sha256').update(text).digest('hex')]))};
 html=once(html,'</head>','<script type="application/json" id="reviewSnapshotMeta">'+jsonText(manifest)+'</script>\n</head>','snapshot provenance');
 if(/<(?:script|link)\b[^>]*\b(?:src|href)\s*=/i.test(html))throw Error('单文件仍有外部脚本或样式资源');
 await mkdir(path.dirname(target),{recursive:true});await writeFile(target,html,'utf8');
 return {output:target,version,bytes:Buffer.byteLength(html),sha256:createHash('sha256').update(html).digest('hex')};
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const args=process.argv.slice(2);let output;
  if(args.length===1&&!args[0].startsWith('-'))output=args[0];
  else if(args.length===2&&args[0]==='--output')output=args[1];
  else if(args.length)throw Error('用法：node scripts/build-ui-review.mjs [--output 路径.html]');
  console.log(JSON.stringify(await buildUIReview({output}),null,2));
 }catch(error){console.error(error.message);process.exitCode=1}
}
