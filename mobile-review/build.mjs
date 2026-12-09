import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateUIColors } from '../scripts/generate-ui-colors.mjs';
import {actionStyles, layoutStyles} from './action-styles.mjs';
import { embeddedBookBindingCSS, embeddedRecorderCSS, folioAssetsScript, syncPublishedFolioAssets } from './folio-assets.mjs';
syncPublishedFolioAssets();
await generateUIColors({check:true,quiet:true});

const source = dirname(fileURLToPath(import.meta.url));
const output = join(source, 'build');
const read = name => readFileSync(join(source, name), 'utf8').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
const json = name => JSON.parse(read(name));
const bundle = names => names.map(name=>{
  if(name==='folio-standalone.js')return folioAssetsScript()+read(name);
  if(name==='recorder.css')return embeddedRecorderCSS();
  return read(name);
}).join('\n');
const scriptJSON = value => JSON.stringify(value).replaceAll('</', '<\\/');
const mime = { '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.m4a': 'audio/mp4', '.wav': 'audio/wav' };

function media(folder, file) {
  if (basename(file) !== file || !Object.hasOwn(mime, extname(file))) throw new Error('Unsupported media: '+file);
  const bytes = readFileSync(join(source, folder, file));
  return 'data:'+mime[extname(file)]+';base64,'+bytes.toString('base64');
}

function write(name, bytes) {
  const dest = join(output, name);
  mkdirSync(dirname(dest), {recursive:true});
  const temporary = dest+'.'+randomUUID()+'.tmp';
  try {
    writeFileSync(temporary, bytes);
    renameSync(temporary, dest);
  } finally {
    rmSync(temporary, {force:true});
  }
}

function writeHTML(name, document) {
  // Keep generated HTML identical on Windows, macOS and Linux.
  write(name, document.replaceAll('\n', '\r\n'));
}

const css = bundle([
  'foundation/lite.css','ui-affordances.css','foundation/book-art.css','foundation/shell.css','foundation/tasks.css','foundation/compose.css',
  'frame.css','flows.css','xy.css','memory.css','market.css','book.css','service.css','tour.css','navigation.css',
  'cinema.css','capture.css','spread.css','home-place.css','memory-stock.css','page-turn.css','reading-room.css','book-workbench.css',
  'place-picker.css','storage-settings.css','journey-share.css','tour-options.css','safe-frame.css','service-entry.css',
  'folio-receiver.css','cover-picker.css','ui-colors.css','theme.css','itinerary-view.css','plan-index.css','modern-forms.css','moment-actions.css','account.css','travel-cart.css','share-center.css','banleme-sync.css','holo-vault.css','recorder.css','ai-journey.css','moment-journal.css','date-time-picker.css','ui-feedback.css','fonts/typography.css'
])+'\n'+embeddedBookBindingCSS()+'\n'+layoutStyles()+'\n'+actionStyles()+'\n'+read('ui-polish.css');
const scripts = bundle([
  'visitor-context.js','ui-affordances.js','tactile-fx.js','foundation/book-art.js','tasks.js','compose.js','trip-demo.js','app.js','memory-stock.js','portrait-note.js',
  '../miniprogram/utils/journal-design.js','cinema.js','recorder-face.js','recorder.js','memory.js','field-paint.js','journal-player.js','itinerary-model.js','itinerary-state.js','travel-transfer.js','journal-studio.js','journal-editor.js','book.js','moment-journal.js','../miniprogram/utils/assistant-reply.js','ai-journey-model.js','ai-service-suggestions.js','ai-journey.js','moment-actions.js','spread.js',
  '../miniprogram/utils/travel-discovery.js','place-picker.js','service.js','tour-catalog.js','tour-options.js','tour.js','market.js','search.js',
  'storage-settings.js','cover-picker.js','page-turn.js','reading-room.js','wechat-share.js','journey-share.js','folio-receiver.js','folio-standalone.js',
  'itinerary-view.js','plan-index.js','account.js','travel-cart-model.js','travel-cart.js','share-cards.js','share-center.js','holo-vault.js','banleme-sync-service.js','reminders.js','shell.js','date-time-picker.js','deck.js'
]);
const art = Object.fromEntries(Object.entries(json('art/manifest.json')).map(([key,file])=>[key,media('art',file)]));
const deck = json('deck/manifest.json').map(({filename,...slide})=>({...slide,image:media('deck',filename)}));
if (!deck.length || new Set(deck.map(slide=>slide.id)).size !== deck.length) throw new Error('Empty or duplicate review slides');

// Replacement functions preserve literal dollar signs in the bundled source.
const safeScript = code => code.replace(/<\/script/gi, '<\\/script');
const document = read('index.html').replace('__STYLE__',()=>css).replace('__ART__',()=>scriptJSON(art)).replace('__SCRIPT__',()=>safeScript(scripts));
writeHTML('游心手机审稿.html',document.replace('__DECK__',()=>scriptJSON(deck)));
const market = document.replace('<html lang="zh-CN">','<html lang="zh-CN" data-market-review>')
  .replace('<title>游心 · 旅行手账与在地旅行</title>', '<title>游心 · 在地行家与精选路线手机稿</title>');
writeHTML('在地行家与旅行社线路手机稿.html',market.replace('__DECK__',()=>scriptJSON(deck.filter(slide=>slide.marketReview))));

const readerCSS = bundle(['recorder.css','ui-affordances.css','ui-colors.css','journey-share.css','page-turn.css','folio-receiver.css','ui-feedback.css'])+'body{background:#15261e;margin:0}'+read('fonts/typography.css')+layoutStyles(true)+actionStyles(['journal']);
const readerJS = read('reader-boot.js')+bundle(['recorder-face.js','ui-affordances.js','../miniprogram/utils/journal-design.js','itinerary-model.js','itinerary-state.js','travel-transfer.js','journal-studio.js','journal-editor.js','book.js','../miniprogram/utils/assistant-reply.js','ai-journey-model.js','ai-service-suggestions.js','ai-journey.js','wechat-share.js','journey-share.js','page-turn.js','folio-receiver.js']);
writeHTML('分享阅读器.html',read('reader.html').replace('__STYLE__',()=>readerCSS)
  .replace('__BRAND__',()=>scriptJSON({brand:art.brand})).replace('__SCRIPT__',()=>safeScript(readerJS)));
writeHTML('旅行社竖版海报三案.html','<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=游心手机审稿.html#tour"><title>游心 · 精选路线</title><a href="游心手机审稿.html#tour">打开新版线路</a></html>');
write('旅行影像来源.html',readFileSync(join(source,'art','旅行影像来源.html')));
for (const name of ['package.json','review-server.mjs','review-data.mjs','itinerary-model.js','theme.css','demo-share.json','启动游心审稿.cmd','手机审稿台.html']) {
  write(name,readFileSync(join(source,name)));
}
for (const folder of ['catalog-admin','fonts']) {
  for (const item of readdirSync(join(source,folder),{withFileTypes:true})) {
    if (item.isFile()) write(join(folder,item.name),readFileSync(join(source,folder,item.name)));
  }
}
console.log('Built '+deck.length+' review screens and '+Object.keys(art).length+' media assets in '+output);
