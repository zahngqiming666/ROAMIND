import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const adb = process.env.ANDROID_QA_ADB || 'adb', serial = process.env.ANDROID_QA_SERIAL;
if(!serial?.startsWith('emulator-'))throw Error('Use a dedicated emulator');
const an=(...args)=>execFileSync(adb,['-s',serial,...args],{timeout:22000});
const sh=(...args)=>an('shell',...args).toString('utf8').trim();
if(!/^roamind-(203-market-qa|test)$/.test(sh('getprop','ro.boot.qemu.avd_name')))throw Error('Expected a ROAMIND QA AVD');
const dir=process.env.ROAMIND_QA_DIR;
if(!dir)throw Error('Set ROAMIND_QA_DIR for evidence');
fs.mkdirSync(dir,{recursive:true});
const sleep=t=>new Promise(r=>setTimeout(r,t));
const shot=name=>fs.writeFileSync(path.join(dir,name+'.png'),an('exec-out','screencap','-p'));
const proof={geometry:{},flow:[]};
const ok=str=>{console.log(str);proof.flow.push(str);};
const dump=()=>{
 let success=false;for(let attempt=0;attempt<3;attempt++){if(sh('uiautomator','dump','/sdcard/roamind-featured-ui.xml').includes('dumped')){success=true;break;}}
 if(!success)throw Error('Android UI hierarchy not ready');
 const xml=sh('cat','/sdcard/roamind-featured-ui.xml');
 return [...xml.matchAll(/<node\s+([^>]+)>/g)].map(m=>Object.fromEntries([...m[1].matchAll(/([\w-]+)="([^"]*)"/g)].map(v=>[v[1],v[2]])));
};
const box=n=>n.bounds.match(/\d+/g).map(Number);
const find=(nodes,s)=>nodes.find(n=>typeof s==='function'?s(n):n['content-desc']===s||n.text===s);
const requireNode=(nodes,s)=>{const n=find(nodes,s);assert.ok(n,String(s)+' missing: '+nodes.map(v=>v['content-desc']||v.text).filter(Boolean).join('|'));return n};
const tapNode=n=>{const [l,t,r,b]=box(n);sh('input','tap',String((l+r)>>1),String((t+b)>>1));};
const tap=async s=>{tapNode(requireNode(dump(),s));await sleep(200)};
const title=i=>['落日停在洱海','把云南的鸟鸣也留下','喜洲，桥下有另一座桥','一艘船的留白','岸边的石头还暖着'][i];
const launch=async()=>{sh('am','force-stop','cn.roamind.journal');sh('am','start','-n','cn.roamind.journal/.MainActivity');await sleep(800);};
async function visit(width,scale,record){
 await launch();await tap('翻开手账 · 滇西慢行');
 const edges=[];
 for(let i=0;i<5;i++){
   let n=dump();
   const rect=box(requireNode(n,title(i)+' · 手账书页'));edges.push([rect[0],rect[2]]);
   if(record){
      shot('page-'+(i+1));const label=['播放视频','播放录音','播放 LIVE'][i];
      if(label){
        let play=find(n,label);
        if(!play){sh('input','swipe',String(width>>1),'1030',String(width>>1),'620','380');n=dump();play=requireNode(n,label);}
        tapNode(play);await sleep(i===2?1350:1800);
        shot('playing-'+(i+1));
        const metrics=sh('dumpsys','media.player');fs.writeFileSync(path.join(dir,'player-'+(i+1)+'.txt'),metrics);
        assert.ok(/NuPlayerDriver|state\s*\(?\s*6|started|playing/i.test(metrics),'Android media player session');
        await sleep(400);shot('playing-later-'+(i+1));
      }
   }
   if(i<4)await tap('下一页');
 }
 assert.ok(edges.every(([x,y])=>x===edges[0][0]&&y===edges[0][1]),JSON.stringify(edges));
 assert.deepEqual(edges[0],[24,width-24],'12dp safe-area margin at density 2');
 const dock=dump();
 for(const name of ['回忆','在地行家','旅行社线路']){
  const hit=box(requireNode(dock,v=>v['content-desc']===name)),text=box(requireNode(dock,v=>v.text===name));
  assert.ok(text[0]>hit[0]&&text[2]<hit[2]&&text[1]>hit[1]&&text[3]<hit[3],'Dock padding '+name);
 }
 proof.geometry[width+'px-font'+scale]=edges;
 ok('All five leaves share width at '+width+'px, font scale '+scale+'; dock labels are inset');
}
const originalSize=sh('wm','size').match(/Override size: ([\dx]+)/)?.[1]||'reset';
const originalDensity=sh('wm','density').match(/Override density: (\d+)/)?.[1]||'reset';
const timeout=sh('settings','get','system','screen_off_timeout');
const originalFont=sh('settings','get','system','font_scale');
try{
 sh('input','keyevent','224');sh('wm','dismiss-keyguard');sh('settings','put','system','screen_off_timeout','900000');
 sh('wm','size','780x1688');sh('wm','density','320');sh('settings','put','system','font_scale','1.0');await sleep(500);
 await visit(780,1,true);
 await tap('在地行家');await tap('住宿');await tap('旅行社线路');await tap('古镇');await tap('在地行家');
 let n=dump();assert.equal(requireNode(n,v=>v['content-desc']==='住宿').selected,'true');await tap('在地行家');
 n=dump();assert.equal(requireNode(n,v=>v['content-desc']==='全部').selected,'true');
 await tap('旅行社线路');assert.equal(requireNode(dump(),v=>v['content-desc']==='古镇').selected,'true');
 await tap('回忆');requireNode(dump(),'5 / 5');ok('Tab switches restore reader and service/route filters; reselect resets');
 await tap('回忆');requireNode(dump(),'翻开手账 · 滇西慢行');
 await tap('记录片刻');requireNode(dump(),v=>v.text.includes('留下你的'));await tap('关闭');requireNode(dump(),'翻开手账 · 滇西慢行');
 await tap('翻开手账 · 滇西慢行');n=dump();tapNode(requireNode(n,v=>['复制行程安排','查看我的行程'].includes(v.text)));await sleep(450);
 n=dump();requireNode(n,'我的行程安排');requireNode(n,v=>v.text.includes('2 天 · 9 项'));shot('copied');
 await tap('编辑安排 · 四方街会合');n=dump();const fields=n.filter(v=>v.class==='android.widget.EditText');assert.ok(fields.length>=3);
 tapNode(fields[1]);sh('input','keyevent','123');for(let i=0;i<5;i++)sh('input','keyevent','67');sh('input','text','09:16');sh('input','keyevent','4');await tap('保存修改');requireNode(dump(),'09:16');
 await launch();await tap('行程');await tap(v=>v.text.includes('滇西慢行')&&v.text.includes('9 项安排'));requireNode(dump(),'09:16');
 await tap('回忆');await tap('翻开手账 · 滇西慢行');await tap('查看我的行程');requireNode(dump(),'09:16');
 await tap('回忆');await tap('行程');n=dump();assert.equal(n.filter(v=>v.text.includes('滇西慢行')&&v.text.includes('9 项安排')).length,1);
 ok('Copied 2 days / 9 entries to private notebook; time edit survives restart; repeat copy returns same book');
 sh('wm','size','640x1440');sh('settings','put','system','font_scale','1.3');await sleep(800);
 await visit(640,1.3,false);shot('narrow-large-type');
} finally {
 sh('settings','put','system','screen_off_timeout',timeout);
 sh('wm','size',originalSize);sh('wm','density',originalDensity);
 if(originalFont==='null')sh('settings','delete','system','font_scale');else sh('settings','put','system','font_scale',originalFont);
 fs.writeFileSync(path.join(dir,'result.json'),JSON.stringify(proof,null,2));
}
