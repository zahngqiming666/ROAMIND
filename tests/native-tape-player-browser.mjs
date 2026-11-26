// Actual native template/CSS material rendered in Chromium. Slider is an HTML stand-in;
// these screenshots do not establish WeChat device playback or accessibility behavior.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
const root=fileURLToPath(new URL('../',import.meta.url)),mini=path.join(root,'miniprogram'),out=path.join(root,'work/native-tape');fs.mkdirSync(out,{recursive:true});
const nativeModule={exports:{}};vm.runInNewContext(fs.readFileSync(path.join(mini,'utils/appearance.js'),'utf8'),{module:nativeModule});
const appearance=nativeModule.exports.createAppearanceController({getAppBaseInfo:()=>({theme:'light'}),setStorageSync(){}});appearance.start();
function css(file,width){return fs.readFileSync(path.join(mini,file),'utf8').replace(/@import\s+["']([^"']+)["'];/g,(_,src)=>css(path.join(path.dirname(file),src),width)).replace(/url\("data:[^"]+"\)|(-?\d*\.?\d+)rpx/g,(match,value)=>value===undefined?match:Number(value)*width/750+'px').replace(/(^|[},\s])page(?=[\s,{.#:]|$)/g,'$1body');}
const wxml=fs.readFileSync(path.join(mini,'pages/journey/journey-wall.wxml'),'utf8');
const audioMarkup=wxml.slice(wxml.indexOf('  <view wx:if="{{media.kind'),wxml.indexOf('  <view wx:elif="{{media.kind'));
const videoMarkup=wxml.slice(wxml.indexOf('  <view wx:elif="{{media.kind'),wxml.lastIndexOf(' </view>')).replace(/\s*<video[^>]+\/>/,'');
const state={inlineAudioId:'audio',audioRequested:true,audioReelPlaying:true,audioProgress:312,audioSeekMax:32,audioElapsedLabel:'0:10',audioDurationLabel:'0:32',inlineMediaLoading:'',inlineVideoId:'',inlineVideoPath:'',videoSeekMax:0,videoProgress:0,videoElapsedLabel:'0:00',videoDurationLabel:'--:--'};
function render(markup,kind,snapshot,playing=true){const scope={...state,...snapshot,media:{id:kind,kind},audioRequested:playing,audioReelPlaying:playing};return '<div class="jx-inline-player">'+markup.replace(/\{\{([^}]+)\}\}/g,(_,expression)=>String(vm.runInNewContext(expression,scope))).replace(/\s+(?:wx:[\w-]+|bind[\w-]+|catch[\w-]+|data-[\w-]+)="[^"]*"/g,'').replace(/<view\b/g,'<div').replace(/<\/view>/g,'</div>').replace(/<div([^>]*?)\/>/g,'<div$1></div>').replace(/<slider\b([^>]*?)\/>/g,(_,attributes)=>'<input type="range"'+attributes.replace(/disabled="false"/g,'').replace(/disabled="true"/g,'disabled')+'/>')+'</div>'}
const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const report={scope:'Actual native WXML audio/video structure and native CSS in Chromium; HTML slider stand-in; not real-device validation',checks:[],screenshots:[]};
try{const context=await browser.newContext();await context.route('**/*',route=>route.abort());const page=await context.newPage();
 for(const width of [320,390])for(const mode of ['light','dark'])for(const layout of ['wall','detail']){
  appearance.setPreference(mode);const snapshot=appearance.snapshot(),tape=render(audioMarkup,'audio',snapshot),paused=render(audioMarkup,'audio',snapshot,false),video=render(videoMarkup,'video',snapshot);
  const paper='<div class="jx-caption-paper jx-note-paper"><text class="jx-wall-text">留下街边的风声，和那天没有说完的话。</text></div>';
  const card=content=>'<div class="jx-wall-card jx-memory-tile jx-has-media"><div class="jx-wall-paper">'+content+paper+'</div><div class="jx-wall-caption">2026.11.07 · 仅自己</div></div>';
  const html=layout==='wall'?'<div class="jx-wall"><div class="jx-wall-column">'+card(tape)+card(paused)+'</div><div class="jx-wall-column">'+card(video)+'</div></div>':'<div class="jx-detail-media">'+tape+paper+video+'</div>';
  await page.setViewportSize({width,height:844});await page.setContent('<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0}div,main{display:block;box-sizing:border-box}text{display:inline}button,input{font:inherit}button{border:0}input[type=range].jx-media-seek{box-sizing:border-box;width:100%;height:44px;accent-color:#d4c79f;padding:0;background:transparent;border:0;border-radius:0}'+css('app.wxss',width)+css('pages/journey/journey.wxss',width)+'</style></head><body style="'+snapshot.appearanceStyle+'"><main class="jx jx-app"><div style="font:22px system-ui;padding:24px 0">'+(layout==='wall'?'瞬间':'那天留下的声音')+'</div>'+html+'</main></body></html>');
  await page.evaluate(()=>document.fonts.ready);
  const metrics=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,buttons:[...document.querySelectorAll('.jx-tape-play')].map(e=>({width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height})),reels:[...document.querySelectorAll('.jx-tape-reel')].map(e=>getComputedStyle(e).animationPlayState),seek:[...document.querySelectorAll('.jx-media-seek')].map(e=>({width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height})),paper:getComputedStyle(document.querySelector('.jx-note-paper'),'::before').backgroundColor}));
  assert.equal(metrics.overflow,false);assert(metrics.buttons.every(x=>x.width>=44&&x.height>=44));assert(metrics.seek.every(x=>x.width>=90&&x.height>=44),JSON.stringify(metrics));assert.equal(metrics.reels[0],'running');if(layout==='wall')assert.equal(metrics.reels[2],'paused');assert.equal(metrics.paper,mode==='dark'?'rgb(36, 53, 75)':'rgb(243, 229, 173)');
  const shot=path.join(out,`${layout}-${mode}-${width}.png`);await page.screenshot({path:shot,fullPage:true});report.screenshots.push(shot);report.checks.push({width,mode,layout,metrics});
  await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.locator('.jx-tape-reel').first().evaluate(e=>getComputedStyle(e).animationName),'none');await page.emulateMedia({reducedMotion:'no-preference'});
  await page.locator('.jx-app').evaluate(e=>e.classList.add('jx-reduced'));assert.equal(await page.locator('.jx-tape-reel').first().evaluate(e=>getComputedStyle(e).animationName),'none');
 }
 report.passed=true;console.log(`PASS ${report.checks.length} native tape CSS fixtures; ${report.screenshots.length} screenshots`);
}finally{await browser.close();fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2))}
