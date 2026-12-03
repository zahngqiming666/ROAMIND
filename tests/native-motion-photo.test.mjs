import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {inspectMedia} from '../server/journey-media-format.js';

const jpeg=readFileSync(new URL('../public/images/v13/shaxi-old-town.jpg',import.meta.url));
const clip=readFileSync(new URL('fixtures/journey-media/video.mp4.bin',import.meta.url));
function photo(marker){
 const xml=Buffer.from('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta '+marker+'/>');
 const head=Buffer.alloc(4);head[0]=255;head[1]=225;head.writeUInt16BE(xml.length+2,2);
 return Buffer.concat([jpeg.subarray(0,2),head,xml,jpeg.subarray(2),clip]);
}
const image=photo('GCamera:MicroVideoOffset="'+clip.length+'"');
function fixture(){
 const store=new Map([['/download',image]]),wx={env:{USER_DATA_PATH:'/account'},getStorageSync:()=>null};
 let denied=false,waitForWrite=null,gate=null,requests=0;
 const fs={
  readFile({filePath,success,fail}){if(store.has(filePath))success({data:Uint8Array.from(store.get(filePath)).buffer});else fail({errMsg:'missing'})},
  async writeFile({filePath,data,success}){if(gate){waitForWrite();await gate.promise}store.set(filePath,Buffer.from(data));success({})},
  unlink({filePath,success}){store.delete(filePath);success?.({})}
 };
 wx.getFileSystemManager=()=>fs;
 wx.downloadFile=({success})=>{success({statusCode:200,tempFilePath:'/download'});return {abort(){}}};
 const app={globalData:{customer:{id:'one'},token:'test',apiBase:'https://fixture.invalid'}};
 const cache=new Map();
 function load(name){
  if(cache.has(name))return cache.get(name);
  const mod={exports:{}};
  vm.runInNewContext(readFileSync(new URL('../miniprogram/utils/'+name+'.js',import.meta.url),'utf8'),{module:mod,wx,getApp:()=>app,require:n=>load(n.replace('./',''))});
  cache.set(name,mod.exports);return mod.exports;
 }
 const manager=load('journey-media')({api:{request:async path=>{
  requests++;if(denied)throw Object.assign(Error('revoked'),{status:403});
  return path==='/me'?{customer:{id:'one'}}:{item:{id:'photo',status:'ready'}};
 }},getOwner:()=>app.globalData.customer.id});
 return {load,manager,store,deny:()=>{denied=true},count:()=>requests,
  delayWrite(){let unlock,start;const promise=new Promise(r=>{unlock=r}),started=new Promise(r=>{start=r});gate={promise};waitForWrite=start;return {unlock,started}}};
}
test('native JPEG projection accepts the server motion descriptor and preserves exact MP4 bytes',()=>{
 const f=fixture(),range=f.load('motion-photo').range,project=row=>f.load('journey-gallery').projectGalleryData({moments:[row]}).moments[0];
 for(const file of [image,photo('Item:Semantic="MotionPhoto" Item:Length="'+clip.length+'"')]){
  const meta=inspectMedia(file,'image/jpeg').metadata;
  assert(meta.motion_photo);const part=range(file,meta.motion_bytes);
  assert.deepEqual(file.subarray(part.offset),clip);
  assert.equal(project({media_preview:{id:'p',kind:'image',path:'/original',metadata:meta}}).media_preview.posterPath,'/original');
 }
 assert.equal(range(jpeg),null);assert.equal(range(image,clip.length-1),null);
 assert.equal(project({media_preview:{kind:'image',path:'/still',metadata:{}}}).media_preview.kind,'image');
 const truncated=Buffer.from(image);truncated[truncated.length-clip.length+5]=0;
 assert.equal(range(truncated,clip.length),null);
});
test('derived motion file is reauthorized on replay, cleared on denial and never returned after leaving mid-write',async()=>{
 const f=fixture();const path=await f.manager.embeddedMotion('photo',clip.length);
 assert.match(path,/^\/account\/journey-[0-9a-f]+-motion-/);assert.deepEqual(f.store.get(path),clip);
 const before=f.count();f.deny();await assert.rejects(f.manager.embeddedMotion('photo',clip.length),/revoked/);assert(f.count()>before);assert(!f.store.has(path));
 const g=fixture(),delay=g.delayWrite(),pending=g.manager.embeddedMotion('photo',clip.length);
 await delay.started;g.manager.suspend();delay.unlock();
 await assert.rejects(pending,/已取消/);assert(!Array.from(g.store.keys()).some(x=>x.includes('-motion-')));
});
