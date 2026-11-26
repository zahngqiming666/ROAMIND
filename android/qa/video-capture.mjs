import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

// Use the dedicated synthetic AVD. This flow keeps existing records and restores radio state.
const root=fileURLToPath(new URL('../../',import.meta.url));
const out=path.join(root,'work','android-video-'+Date.now());mkdirSync(out,{recursive:true});
const adb=process.env.ANDROID_QA_ADB||'adb',serial=process.env.ANDROID_QA_SERIAL||'emulator-5582';
const pkg='cn.roamind.journal',stamp=Date.now().toString(36);
const call=(...args)=>execFileSync(adb,['-s',serial,...args],{encoding:'utf8',timeout:40000}).trim();
const sh=(...args)=>call('shell',...args),wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function ui(){
 sh('uiautomator','dump','/sdcard/roamind-qa-video.xml');
 return [...sh('cat','/sdcard/roamind-qa-video.xml').matchAll(/<node\b([^>]+)>/g)].map(m=>
  Object.fromEntries([...m[1].matchAll(/([\w-]+)="([^"]*)"/g)].map(a=>[a[1],a[2]])));
}
async function tap(target,delay=400){
 const elements=ui(),node=elements.find(typeof target==='function'?target:n=>n.text===target||n['content-desc']===target);
 assert(node,'Missing '+target+'; visible '+elements.map(n=>n.text||n['content-desc']).filter(Boolean));
 const [l,t,r,b]=node.bounds.match(/\d+/g).map(Number);
 sh('input','tap',String((l+r)>>1),String((t+b)>>1));await wait(delay);
}
async function boot(){sh('am','force-stop',pkg);sh('am','start','-W','-n',pkg+'/.MainActivity');await wait(700);}
const shots={};
function shot(name,expectFrame){
 const element=expectFrame&&ui().find(n=>n['content-desc']==='视频首帧');if(expectFrame)assert(element,'No decoded video poster on '+name);
 const bytes=execFileSync(adb,['-s',serial,'exec-out','screencap','-p'],{maxBuffer:16000000});
 writeFileSync(path.join(out,name+'.png'),bytes);shots[name]=element?.bounds||true;
}
async function saveAndOpen(marker,tag){
 await tap(n=>n.class==='android.widget.EditText');sh('input','text',marker);sh('input','keyevent','4');await tap('写下此刻');
 await boot();await tap(n=>n.text===marker||n['content-desc']===marker);shot(tag+'-detail',true);
 await tap('播放视频',1350);shot(tag+'-playing',false);
}
assert(serial.startsWith('emulator-')&&sh('getprop','ro.boot.qemu.avd_name')==='roamind-test','Dedicated test AVD required');
const radios=sh('cmd','connectivity','airplane-mode');
try{
 sh('cmd','connectivity','airplane-mode','enable');await boot();await tap('记录');
 const filename='Roamind-Red-Blue-'+stamp+'.mp4';
 call('push',path.join(root,'tests/fixtures/first-frame-red-then-blue.mp4'),'/sdcard/Download/'+filename);
 sh('am','broadcast','-a','android.intent.action.MEDIA_SCANNER_SCAN_FILE','-d','file:///sdcard/Download/'+filename);
 await tap('上传影像');
 if(!ui().some(n=>n.text.includes(filename))){
  await tap(n=>['Show roots','显示根目录'].includes(n['content-desc']));await tap(n=>['Downloads','下载','下载内容'].includes(n.text));
 }
 await tap(n=>n.text.includes(filename),700);shot('import-draft',true);
 await boot();await tap('记录');shot('reopened-draft',true);await saveAndOpen('Colors'+stamp,'import');
 await boot();await tap('记录');await tap('拍摄视频');
 for(let i=0;i<2;i++){
  const permission=ui().find(n=>n['resource-id']?.endsWith('permission_allow_foreground_only_button'));
  if(permission)await tap(n=>n['resource-id']===permission['resource-id']);
 }
 await tap('开始拍摄',4200);shot('camera-recording',false);await tap('完成拍摄',750);shot('camera-draft',true);
 await saveAndOpen('Camera'+stamp,'camera');
 writeFileSync(path.join(out,'results.json'),JSON.stringify({serial,shots,offline:true},null,2));console.log(out);
}finally{sh('cmd','connectivity','airplane-mode',radios.includes('enabled')?'enable':'disable');await boot();}
