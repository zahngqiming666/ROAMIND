import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync,spawn} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../../',import.meta.url));
const work=path.resolve(process.env.ROAMIND_QA_WORK||path.join(root,'work','multi-share-qa'));
fs.mkdirSync(work,{recursive:true});
const httpOnly=process.argv.includes('--http-only');
const port=httpOnly?14329:14319, origin='http://127.0.0.1:'+port;
const serial=process.env.ANDROID_QA_SERIAL||'emulator-5582', adb=process.env.ANDROID_QA_ADB||'adb', pkg='cn.roamind.journal';
const device=(...args)=>execFileSync(adb,['-s',serial,...args],{encoding:'utf8',timeout:35000});
const sh=(...args)=>device('shell',...args);
if(!httpOnly){assert.match(serial,/^emulator-/);assert.equal(sh('getprop','ro.boot.qemu.avd_name').trim(),'roamind-test');}
const id=randomUUID().slice(0,8), username='share'+id,password='Sample'+id+'17';
const log=fs.openSync(path.join(work,'share-'+id+'.log'),'w');
const server=spawn(process.execPath,['server/local.mjs','--production'],{cwd:root,windowsHide:true,stdio:['ignore',log,log],env:{...process.env,PORT:String(port),LOCAL_ACCOUNT_ENABLED:'true',LISTEN_HOST:'127.0.0.1',DATABASE_PATH:path.join(work,'share-'+id+'.sqlite'),PRIVATE_STORAGE_PATH:path.join(work,'media-'+id)}});
const wait=n=>new Promise(resolve=>setTimeout(resolve,n));
const checks=[],pass=msg=>{checks.push(msg);console.log('PASS',msg);};
const reports=path.join(root,'deliverables/reports'),shots=path.join(root,'deliverables/screenshots');
async function api(token,route,b,expected=200,method=b?'POST':'GET'){
 const r=await fetch(origin+'/api/v1'+route,{method,headers:{'content-type':'application/json','Idempotency-Key':randomUUID(),...(token?{Authorization:'Bearer '+token}:{})},body:b?JSON.stringify(b):undefined});
 const d=await r.json();assert.equal(r.status,expected,route+' '+(d.error?.message||''));return d;
}
function ui(){
 sh('uiautomator','dump','/sdcard/roamind-multishare.xml');
 return [...sh('cat','/sdcard/roamind-multishare.xml').matchAll(/<node\b([^>]+)>/g)].map(m=>Object.fromEntries([...m[1].matchAll(/([\w-]+)="([^"]*)"/g)].map(pair=>[pair[1],pair[2]])));
}
async function find(match){
 const wanted=typeof match==='function'?match:n=>n.text===match||n['content-desc']===match;
 let nodes=ui();let found=nodes.find(wanted);
 for(const dir of [1,-1]){
  if(found)break;
  for(let hop=0;hop<6;hop++){
   const sc=nodes.find(n=>n.class==='android.widget.ScrollView'&&n.scrollable==='true');
   if(!sc)break;
   const [l,t,r,b]=sc.bounds.match(/\d+/g).map(Number),x=String((l+r)>>1),top=String(Math.round(t+(b-t)*.16)),bottom=String(Math.round(t+(b-t)*.84));
   const old=nodes.map(n=>n.text+'@'+n.bounds).join('');
   sh('input','swipe',x,dir>0?bottom:top,x,dir>0?top:bottom,'360');await wait(220);nodes=ui();found=nodes.find(wanted);
   if(found||old===nodes.map(n=>n.text+'@'+n.bounds).join(''))break;
  }
 }
 assert.ok(found,'missing '+match+' / '+nodes.map(n=>n.text||n['content-desc']).filter(Boolean).join('|'));return found;
}
async function touch(n){
 const [x,y,r,b]=n.bounds.match(/\d+/g).map(Number);sh('input','tap',String((x+r)>>1),String((y+b)>>1));await wait(380);
}
const tap=async match=>touch(await find(match));
async function type(text){
 sh('input','text',text);await wait(240);
 if(/mInputShown=true/.test(sh('dumpsys','input_method')))sh('input','keyevent','4');
 await wait(240);
}
const shot=name=>fs.writeFileSync(path.join(shots,'android-multi-share-'+name+'.png'),execFileSync(adb,['-s',serial,'exec-out','screencap','-p'],{maxBuffer:12e6}));
async function fixture(){
 let ready=false;
 for(let i=0;i<80;i++){try{if((await fetch(origin+'/api/v1/health')).ok){ready=true;break;}}catch{} await wait(120);}
 assert.ok(ready);
 const owner=await api(null,'/auth/register',{username,password}),other=await api(null,'/auth/register',{username:'other'+id,password:'Other'+id+'19'});
 const journey=(await api(owner.token,'/journeys',{title:'ShareQA'+id})).item;
 const via='/journeys/'+journey.id+'/moments';
 const first=(await api(owner.token,via,{text:'PrivateFirst',local_date:'2032-05-02',time_precision:'day',companions:['PublicFriend'],place:{name:'SecretHouse',region:'PublicRegion'}})).item;
 const second=(await api(owner.token,via,{text:'PrivateSecond',local_date:'2032-05-03',time_precision:'day',companions:['HiddenFriend'],place:{name:'HiddenHouse',region:'HiddenRegion'}})).item;
 const invite=(await api(owner.token,'/journeys/'+journey.id+'/invitations',{role:'editor',target_customer_id:other.customer.id})).item;
 await api(other.token,'/journey-invitations/'+invite.id+'/accept',{version:invite.version});
 const foreign=(await api(other.token,via,{text:'OtherAuthorsMoment',visibility:'members'})).item;
 return {owner:owner.token,journey,first,second,foreign};
}
const sel=(m,caption)=>({moment_id:m.id,version:m.version,public_caption:caption,media_ids:[]});
const privacy={location:'region',hide_people:false,hide_time:false,hide_hotels:true,hide_prices:true,include_original_text:false,include_media:false,confirm_original_unredacted:false,confirm_public_caption:true};
async function contract(f){
 const {owner,journey,first,second,foreign}=f;
 const shares='/journeys/'+journey.id+'/shares',body={scope:'link',selection:[sel(first,'FirstCaption'),{...sel(second,'SecondCaption'),exclude_people:true,exclude_location:true}],settings:privacy};
 const visible=(await api(owner,'/journeys/'+journey.id+'/moments')).items;
 assert.ok(visible.some(m=>m.id===foreign.id));
 await api(owner,shares,{...body,selection:[...body.selection,sel(foreign,'')]},404);pass('服务端见得到同行片刻，未获发布授权的组合被拒绝');
 await api(owner,shares,{...body,settings:{...privacy,include_original_text:true}},422);
 pass('保留隐藏字段时，未经脱敏的原文请求被拒绝');
 const none=(await api(owner,shares,{scope:'link',selection:[sel(first,''),sel(second,'')]})).item;
 const defaults=await api(owner,'/journey-shares/'+none.id+'/preview',{version:none.version});
 for(const item of defaults.view.items){for(const prop of ['place','time','text','emotion','companions'])assert.equal(prop in item,false);assert.deepEqual(item.media,[]);}
 pass('两条所选片刻默认隐去原文、人物、时间、地点和媒体');
 const draft=(await api(owner,shares,body)).item,base='/journey-shares/'+draft.id;
 const preview=await api(owner,base+'/preview',{version:draft.version});
 verifyPublic(preview.view);
 const html=await api(owner,base+'/html?version='+preview.item.version+'&preview_hash='+encodeURIComponent(preview.preview_hash));
 assert.ok(html.html.includes('FirstCaption')&&html.html.includes('SecondCaption')&&html.html.includes('PublicFriend')&&!html.html.includes('HiddenFriend')&&!html.html.includes('SecretHouse'));
 pass('白名单逐条预览与单文件 HTML 仅包含已公开内容');
 const pub=await api(owner,base+'/publish',{version:preview.item.version,preview_hash:preview.preview_hash});
 const pubPath='/published-journeys/'+pub.token;
 const publicData=await api(null,pubPath);verifyPublic(publicData.view||publicData);
 await api(owner,base+'/revoke',{version:pub.item.version});await api(null,pubPath,null,404);
 pass('同一预览摘要可发布，撤销后匿名访问返回 404');
 await originals(owner);
}
async function originals(owner){
 const notebook=(await api(owner,'/journeys',{title:'原件 QA'})).item,base='/journeys/'+notebook.id;
 const buffers=['route.png','book.png'].map(name=>fs.readFileSync(path.join(root,'miniprogram/assets/ui-icons',name)));
 const uploads=[];
 for(const [i,bytes] of buffers.entries()){
  const start=(await api(owner,'/journey-media/uploads',{name:'fixture-'+i+'.png',mime:'image/png',size:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),client_id:randomUUID()})).item;
  const p='/journey-media/uploads/'+start.id;
  await api(owner,p+'/chunks/0',{base64:bytes.toString('base64')},200,'PUT');
  uploads.push((await api(owner,p+'/complete',{})).item.id);
 }
 const m=(await api(owner,base+'/moments',{text:'RawTextA',media_ids:uploads})).item;
 const n=(await api(owner,base+'/moments',{text:'RawTextB'})).item;
 const allOpen={...privacy,hide_hotels:false,hide_prices:false,location:'full',include_original_text:true,include_media:true,confirm_original_unredacted:true};
 const draft=(await api(owner,base+'/shares',{scope:'link',settings:allOpen,selection:[{...sel(m,''),exclude_text:true,media_ids:[uploads[0]]},{...sel(n,''),exclude_text:false}]})).item;
 const p='/journey-shares/'+draft.id,preview=await api(owner,p+'/preview',{version:draft.version});
 assert.equal(preview.view.items[0].text,undefined);assert.equal(preview.view.items[1].text,'RawTextB');assert.deepEqual(preview.view.items.map(i=>i.media.length),[1,0]);
 const doc=await api(owner,p+'/html?version='+preview.item.version+'&preview_hash='+encodeURIComponent(preview.preview_hash));
 assert.ok(doc.html.includes(buffers[0].toString('base64'))&&!doc.html.includes(buffers[1].toString('base64'))&&!doc.html.includes('RawTextA'));
 pass('明确确认未经脱敏并逐条选择后，离线 HTML 仅嵌入指定原件和指定原文');
 await api(owner,'/moments/'+m.id,{version:m.version,text:'changed'},200,'PATCH');
 await api(owner,p+'/publish',{version:preview.item.version,preview_hash:preview.preview_hash},409);
 pass('预览后原记录发生变更，旧摘要发布返回 409');
}
function verifyPublic(view){
 assert.equal(view.items.length,2);
 const [one,two]=view.items;assert.deepEqual(one.companions,['PublicFriend']);assert.equal(one.place.region,'PublicRegion');assert.equal(one.place.name,undefined);
 assert.equal(one.time.local_date,'2032-05-02');assert.equal(two.time.local_date,'2032-05-03');assert.equal(two.place,undefined);assert.equal(two.companions,undefined);
 const json=JSON.stringify(view);for(const text of ['PrivateFirst','PrivateSecond','SecretHouse','HiddenFriend','HiddenHouse','HiddenRegion','OtherAuthorsMoment'])assert.ok(!json.includes(text),text);
}
async function handset(f){
 const {owner,journey}=f; fs.mkdirSync(shots,{recursive:true});
 device('reverse','tcp:'+port,'tcp:'+port);sh('pm','clear',pkg);
 sh('am','start','-W','-n',pkg+'/.MainActivity');await wait(650);
 await tap('设置');await tap('连接测试服务器 / 登录');
 for(const [index,value] of [origin,username,password].entries()){
  const fields=ui().filter(n=>n.class==='android.widget.EditText');await touch(fields[index]);await type(value);
 }
 await tap('登录');await wait(750);await tap('我的');await tap('管理在线分享');await tap('组合分享');await tap(journey.title);
 await find('选择要分享的片刻');
 const candidates=ui().filter(n=>n.class==='android.widget.CheckBox');
 assert.equal(candidates.length,2);assert.ok(candidates.every(n=>n.checked==='false'));assert.ok(!ui().some(n=>n.text.includes('OtherAuthorsMoment')));
 pass('设备候选仅有自己写的两条，均未预选，过滤可见但未授权的同行片刻');
 await tap(n=>n.class==='android.widget.CheckBox'&&n.text.includes('PrivateFirst'));await tap(n=>n.class==='android.widget.CheckBox'&&n.text.includes('PrivateSecond'));await tap('继续');
 assert.equal((await find('展示同行者')).checked,'false');assert.equal((await find('展示时间')).checked,'false');assert.equal((await find('隐藏地点')).checked,'true');
 pass('设备组合默认隐藏人物、时间及地点');
 await tap(n=>n.text.startsWith('编辑 · ')&&n.text.includes('PrivateFirst'));
 await tap(n=>n.class==='android.widget.EditText');await type('FirstCaption');await tap('核对并保存');
 await tap(n=>n.text.startsWith('编辑 · ')&&n.text.includes('PrivateSecond'));
 await tap(n=>n.class==='android.widget.EditText');await type('SecondCaption');await tap('此条单独隐藏同行者');await tap('此条单独隐藏地点');await tap('核对并保存');
 await tap('展示同行者');await tap('展示时间');await tap('仅国家或地区');shot('settings');await tap('生成预览');await wait(700);await find('发布前预览');shot('preview');
 await tap('发布在线链接');await wait(550);await find('在线回忆页');
 const all=(await api(owner,'/journey-shares')).items, published=all.find(x=>x.status==='published');assert.ok(published);
 const pubPath='/published-journeys/'+published.token;
 const payload=await api(null,pubPath);verifyPublic(payload.view||payload);assert.deepEqual((payload.view||payload).items.map(v=>v.public_caption),['FirstCaption','SecondCaption']);
 pass('设备设置两条公开文案、全局地区和时间、单条隐藏人物与地点，真实匿名预览回读一致');
 await tap('关闭');await tap('我的');await tap('管理在线分享');await tap(n=>n.text.includes('管理链接'));await tap('撤销在线访问');await tap('撤销');await wait(500);await api(null,pubPath,null,404);
 pass('设备撤销后，匿名访问同一链接返回 404');
 const apk=fs.readFileSync(path.join(root,'deliverables/ROAMIND-2.0.1-local-test.apk')),sha256=createHash('sha256').update(apk).digest('hex');
 const installed=sh('pm','path',pkg).trim().replace(/^package:/,'');assert.equal(sh('toybox','sha256sum',installed).split(/\s/)[0],sha256);
 return {device:serial,api:Number(sh('getprop','ro.build.version.sdk').trim()),sha256,bytes:apk.length};
}
try{
 const f=await fixture();await contract(f);
 const result=httpOnly?{scope:'独立真实本机 HTTP / SQLite；合成账号与记录'}:{scope:'Android 专用模拟器与真实本机 HTTP / SQLite；合成账号与记录',...(await handset(f))};
 fs.mkdirSync(reports,{recursive:true});fs.writeFileSync(path.join(reports,'android-multi-share-'+(httpOnly?'http':'emulator')+'.json'),JSON.stringify({...result,passed:true,checks},null,2)+'\n');
}finally{if(!httpOnly)try{device('reverse','--remove','tcp:'+port);}catch{}server.kill();fs.closeSync(log);}

