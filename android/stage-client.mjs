import {mkdir, copyFile, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {generateUIColors} from '../scripts/generate-ui-colors.mjs';
import {actionStyles, layoutStyles} from '../mobile-review/action-styles.mjs';
import {folioAssetsScript} from '../mobile-review/folio-assets.mjs';

const source = fileURLToPath(new URL('../mobile-review/', import.meta.url));
const adapters = fileURLToPath(new URL('client/', import.meta.url));
const read = async name => (await readFile(path.join(source,name),'utf8')).replace(/\r\n/g,'\n');
const css = 'foundation/lite ui-affordances foundation/book-art foundation/shell foundation/tasks foundation/compose frame flows xy memory market book service tour navigation cinema capture spread home-place memory-stock page-turn reading-room book-workbench place-picker storage-settings journey-share tour-options safe-frame service-entry folio-receiver book-binding cover-picker ui-colors theme itinerary-view plan-index modern-forms moment-actions account travel-cart share-center banleme-sync holo-vault recorder ai-journey moment-journal date-time-picker fonts/typography'.split(' ');
const components = 'ui-affordances tactile-fx foundation/book-art tasks compose trip-demo app memory-stock portrait-note cinema recorder-face recorder memory field-paint journal-player itinerary-model itinerary-state travel-transfer journal-studio journal-editor book moment-journal ../miniprogram/utils/assistant-reply ai-journey-model ai-service-suggestions ai-journey moment-actions spread place-picker service tour-catalog tour-options tour market search storage-settings cover-picker page-turn reading-room journey-share folio-receiver folio-standalone itinerary-view plan-index account travel-cart-model travel-cart share-cards share-center holo-vault banleme-sync-service reminders shell date-time-picker'.split(' ');

function replace(text,start,end,value){
  const a=text.indexOf(start),b=text.indexOf(end,a+start.length);
  if(a<0||b<0) throw Error('Shared component changed at '+start);
  return text.slice(0,a)+value+text.slice(b);
}
function appComponent(name,text){
  function checked(input){
    return {
      replace(pattern,value){
        const hits=typeof pattern==='string'?input.includes(pattern):pattern.test(input);
        if(pattern instanceof RegExp)pattern.lastIndex=0;
        if(!hits)throw Error('Missing client patch in '+name+': '+String(pattern));
        return checked(input.replace(pattern,value));
      },
      replaceAll(pattern,value){
        if(!input.includes(pattern))throw Error('Missing client patch in '+name+': '+pattern);
        return checked(input.replaceAll(pattern,value));
      },
      toString(){return input}
    };
  }
  switch(name){
    case 'app': return checked(text).replace('const seed=[','const seed=Client.demo?[').replace('];\nconst localKey',']:[];\nconst localKey').replaceAll('roamind.light-review','roamind.client').replace('localStorage.setItem(localKey,JSON.stringify(store));return true','localStorage.setItem(localKey,JSON.stringify(store));Client.changed();return true');
    case 'foundation/book-art': return checked(text).replace('new Map(initial.map','new Map((Client.demo?initial:[]).map').replace("books.get(id) || books.get('dianxi')","books.get(id) || books.get('dianxi') || {id:'',title:'',trip:'all',template:'lake',entries:[]}");
    case 'memory': return checked(text).replace('installSamples(store,save);','if(Client.demo)installSamples(store,save);');
    case 'book': return checked(text).replace('bookStore.set(book.id,book);return true','bookStore.set(book.id,book);Client.changed();return true').replace('if(!b)return;\n    shelfRail();',"if(!b){shelfRail();if(view==='create'){renderCover(s);return}h.innerHTML='<section class=\"client-form\"><h2>我的手账</h2><button type=\"button\">新建手账</button></section>';h.querySelector('button').onclick=()=>s.goto('create');return}\n    shelfRail();");
    case 'tour-catalog': return readFile(path.join(adapters,'catalog.js'),'utf8');
    case 'tour-options': return checked(text).replace("const key=p.poster||seed(p)[0];return","const key=p.poster||seed(p)[0];if(key.startsWith('/remote-media/'))return key;return");
    case 'tour': {
      text=replace(text,'    button.disabled=true;\n    const id=','   };\n  },()=>detail', "    const submittedDraft=c.store[draftKey][p.id];\n    Promise.resolve(Client.bookTour(p,d,count,f.elements.notes.value.trim(),button)).then(result=>{if(result&&c.store[draftKey][p.id]===submittedDraft){delete c.store[draftKey][p.id];if(c.save()===false)c.toast('申请已提交，未能更新本机草稿。请在订单中查看，避免重复提交。',undefined,'warning')}});\n");
      text=replace(text,' function transition(c,o,from,patch){',' function search(query){'," function orderDetail(c,o,back){return historicalOrder(c,o,back)}\n");
      return checked(text).replace("showMine(c,axes(c.tab));return","c.host.replaceChildren();if(saved().length)showMine(c,axes(c.tab));Client.commercialList(c.host,'tour');c.markScreen('T04','我的订单');return");
    }
    case 'service': {
      text=replace(text,'    const r={...v,id:record?.id||uid(),offerId:o.id','   };\n  },back);', "    const submittedDraft=s.drafts[key];\n    Client.inquire(o,v,f.querySelector('[data-svc-submit]')).then(result=>{if(result&&state(c)===s&&s.drafts[key]===submittedDraft)save(c,data=>{delete data.drafts[key]})});\n");
      text=replace(text,' function quoteNeeds(r,o){',' function mine(c){'," function receipt(c,r,back){return historicalReceipt(c,r,back)}\n");
      return checked(text).replace('const offers=data.map','const offers=(Client.demo?data:[]).map')
        .replace('本机演示 · 提交后可预览顾问回执。','提交需求后再核对档期和报价，不会自动确认预约或扣款。')
        .replace('const itemBy=id=>offers.find','Client.registerOffers(offers);\n const itemBy=id=>offers.find')
        .replace("c.markScreen('S05','我的服务');","c.markScreen('S05','我的服务');Client.commercialList(c.host,'service');");
    }
    case 'journey-share': {
      text=replace(text,'    if(!/^https?:$/.test(location.protocol))','   };\n  });',"    Client.shareBook(book,button,status);\n");
      return checked(text).replace('生成分享链接</button>','分享这本手账</button>');
    }
    case 'reading-room': return checked(text).replace('<button data-rr-review>给这屏意见</button>','<button data-client-edition>阅读与复制行程</button>').replace("if(b?.hasAttribute('data-rr-review')){inspectScreen();return}", "if(b?.hasAttribute('data-client-edition')){Client.readCopy(book);return}");
    case 'storage-settings':
      text=replace(text,"    const pref=d.querySelector","    d.querySelector('[data-js-export]')","    d.querySelector('[data-client-account]').onclick=()=>{close();Client.account()};dialogs.sync=()=>Client.storage(d);\n");
      return checked(text).replace(/<footer><button data-js-review>[\s\S]*?<\/footer>/,'<footer><button data-client-account>账号与服务连接</button></footer>')
      .replace(/^.*d\.querySelector\('\[data-js-(?:settings-)?review\]'\)\.onclick=.*$/gm,'')
      .replace('return {settings,close,isOpen:', 'return {archive,settings,close,isOpen:')
      .replace('审稿方案 · 每个账号计划免费提供 1 GB。云端服务等待连接。','可将全本备份保存在手机或系统文件选择器中的云盘。')
      .replace('id="jsSyncLabel">自动同步','id="jsSyncLabel">自动更新备份')
      .replace("a.href=url;a.download=", "if(window.AndroidClient){await Client.backup(result);return}a.href=url;a.download=");
    case 'folio-receiver': {
      text=replace(text,' function chat(id,edition){',' function mediaMarkup(page,audio=\'\'){','');
      return checked(text).replace("if(url.searchParams.get('scene')==='chat')chat(id,edition);else reader(id,edition);","reader(id,edition);")
        .replace("return {openURL};","return {openURL,reader,close(){cleanup();root?.remove();root=null;delete document.documentElement.dataset.wxFolio;document.getElementById('liteApp').inert=false}};")
        .replace("url.pathname.startsWith('/api/shares/')","(url.pathname.startsWith('/api/shares/')||url.pathname.startsWith('/journal/')||url.pathname.startsWith('/art/')||url.pathname.startsWith('/remote-media/'))");
    }
    case 'shell': {
      text=replace(text,"const reviewKey=","function paintHomePlace()","");
      return checked(text).replace(",review=lt('rvDialog')","")
        .replace(/^.*if\((lt\('(?:sourceDialog|deckDialog)'\)|review)\.open\).*$/gm,'')
        .replace('window.phoneReviewBack=stepBack','window.clientBack=()=>{if(window.WidgetGuide?.back())return true;if(window.RoamindDateTimePicker?.back())return true;if(window.RoamindAccount?.back())return true;if(panel.open&&paper.querySelector("[data-client-credits]"))return stepBack();if(document.documentElement.dataset.wxFolio){FolioReceiver.close();return true}return stepBack()}')
        .replace("lt('ask').onclick=ask","lt('ask').onclick=()=>Client.ask(ask)");
    }
    default:return text;
  }
}

export async function stageClient(dir){
  await generateUIColors({check:true,quiet:true});
  const dest=path.join(dir,'client');
  await mkdir(path.join(dest,'art'),{recursive:true});
  await copyFile(path.join(adapters,'startup.js'),path.join(dest,'startup.js'));
  await copyFile(path.join(source,'visitor-context.js'),path.join(dest,'visitor-context.js'));
  const credits=await read('art/旅行影像来源.html');
  await writeFile(path.join(dest,'credits.html'),credits);
  const sources=[...new Set([...credits.matchAll(/href="(https:\/\/[^"]+)"/g)].map(m=>new URL(m[1].replaceAll('&amp;','&')).href))];
  await writeFile(path.join(dest,'credit-links.json'),JSON.stringify(sources));
  const art=JSON.parse(await read('art/manifest.json'));
  for(const filename of new Set(Object.values(art))){
    if(path.basename(filename)!==filename)throw Error('Invalid artwork filename');
    await copyFile(path.join(source,'art',filename),path.join(dest,'art',filename));
  }
  await mkdir(path.join(dest,'art','youxin-avatar'),{recursive:true});
  for(const state of ['idle','listening','thinking','aha','responding'])for(const format of ['mp4','webp']){
    await copyFile(path.join(adapters,'avatars',state+'.'+format),path.join(dest,'art','youxin-avatar',state+'.'+format));
  }
  await copyFile(path.join(source,'art','launch-poster.webp'),path.join(dest,'art','launch-poster.webp'));
  await mkdir(path.join(dest,'fonts'),{recursive:true});
  for(const face of ['Regular','Bold']){
    await copyFile(path.join(source,'fonts','RoamindUI-'+face+'.woff2'),path.join(dest,'fonts','RoamindUI-'+face+'.woff2'));
    await copyFile(path.join(source,'fonts','SourceHanSansCN-'+face+'.ttf'),path.join(dest,'fonts','SourceHanSansCN-'+face+'.ttf'));
  }
  for(const file of ['LaunchSerifSC.ttf','LaunchSerif-OFL.txt'])await copyFile(path.join(source,'fonts',file),path.join(dest,'fonts',file));
  const sheets=await Promise.all(css.map(name=>read(name+'.css')));
  sheets.push(await readFile(path.join(adapters,'client.css'),'utf8'),await readFile(path.join(adapters,'moment-sync.css'),'utf8'),await readFile(path.join(adapters,'youyou-settings.css'),'utf8'),await readFile(path.join(adapters,'youyou-voice.css'),'utf8'));
  sheets.push(await read('ui-feedback.css'), layoutStyles(), actionStyles(), await read('ui-polish.css'));
  sheets.push(await readFile(path.join(adapters,'youyou-chat.css'),'utf8'),await readFile(path.join(adapters,'youyou-cards.css'),'utf8'),await readFile(path.join(adapters,'widget-guide.css'),'utf8'));
  await writeFile(path.join(dest,'client.css'),sheets.join('\n'));
  const {persona}=await import('../server/travel-advice.js');
  await writeFile(path.join(dest,'ai-persona.txt'),persona,'utf8');
  for(const file of ['youyou-persona.txt','youyou-journal-tool.txt'])await copyFile(path.join(adapters,file),path.join(dest,file));
  const prompts=await read('../miniprogram/utils/youxin-start.js');
  const classic=text=>text.replace(/^import .+;\n/gm,'').replace(/^export /gm,'');
  const offlineCore='const JourneyOfflineCore=(()=>{'+classic(await read('../web/journey-model.js'))+'\n'+classic(await read('../web/journey-offline-engine.js'))+';return {createOfflineStore,createOfflineEngine};})();';
  const momentSyncModel='const ClientMomentSyncModel=(()=>{'+classic(await readFile(path.join(adapters,'moment-sync-model.js'),'utf8'))+';return {createMomentSync};})();';
  const js=[offlineCore,momentSyncModel,await read('../miniprogram/utils/journal-design.js'),await read('../miniprogram/utils/travel-discovery.js'),'const YouXinData=(()=>{const module={exports:{}};'+prompts+';return module.exports})();',await readFile(path.join(adapters,'youxin-avatar.js'),'utf8'),await readFile(path.join(adapters,'ai-router.js'),'utf8'),await readFile(path.join(adapters,'youyou-protocol.js'),'utf8'),await readFile(path.join(adapters,'youyou-drafts.js'),'utf8'),await readFile(path.join(adapters,'youyou-settings.js'),'utf8'),await readFile(path.join(adapters,'voice-input-provider.js'),'utf8'),await readFile(path.join(adapters,'youxin-voice.js'),'utf8'),await readFile(path.join(adapters,'youxin.js'),'utf8'),await readFile(path.join(adapters,'client.js'),'utf8')];
  for(const name of components){if(name==='folio-standalone')js.push(folioAssetsScript());js.push(await appComponent(name,await read(name+'.js')));}
  js.push(await read('../miniprogram/field/folio-session.js'),await readFile(path.join(adapters,'folio-room.js'),'utf8'),await readFile(path.join(adapters,'publication.js'),'utf8'),await readFile(path.join(adapters,'moment-sync.js'),'utf8'),await readFile(path.join(adapters,'widget-inbox.js'),'utf8'),await readFile(path.join(adapters,'widget-bridge.js'),'utf8'),await readFile(path.join(adapters,'widget-guide.js'),'utf8'),'Client.ready();');
  // Context stays local and request snapshots are read-only; load before the chat
  // entry invokes them, without changing the existing component framework.
  const youxinIndex=js.findIndex(text=>text.startsWith('const YouXin ='));
  if(youxinIndex<0)throw Error('Missing companion entry for local context');
  js.splice(youxinIndex,0,await readFile(path.join(adapters,'youyou-context.js'),'utf8'),await readFile(path.join(adapters,'youyou-request.js'),'utf8'),await readFile(path.join(adapters,'youyou-cards.js'),'utf8'),await readFile(path.join(adapters,'youyou-images.js'),'utf8'));
  const code=js.join('\n');
  new Function(code);
  await writeFile(path.join(dest,'client.js'),code);
  let html=await read('index.html');
  const launchCSS=await readFile(path.join(adapters,'startup.css'),'utf8');
  const launchHTML=await readFile(path.join(adapters,'startup.html'),'utf8');
  html=html.replace('<html lang="zh-CN">','<html lang="zh-CN" data-roamind-boot="loading">').replace('<body>','<body>'+launchHTML);
  html=replace(html,'<dialog id="rvDialog"','<div id="ltToast"','');
  html=html.replace(/<button[^>]*(?:id="audit"|class="rv-open")[\s\S]*?<\/button>/g,'')
      .replace('<style>__STYLE__</style>','<link rel="preload" as="font" type="font/ttf" href="/fonts/LaunchSerifSC.ttf" crossorigin><link rel="preload" as="font" type="font/woff2" href="/fonts/RoamindUI-Regular.woff2" crossorigin><style id="roamindLaunchCritical">'+launchCSS+'</style><script src="/startup.js"></script><script src="/visitor-context.js"></script><link rel="stylesheet" href="/client.css">')
      .replace(/<script id="deckData"[\s\S]*?<\/script>/,'')
      .replace('__ART__',JSON.stringify(Object.fromEntries(Object.entries(art).map(([id,file])=>[id,'/art/'+file]))))
      .replace('<script>__SCRIPT__</script>','<script src="/client.js"></script>');
  await writeFile(path.join(dest,'index.html'),html);
}

