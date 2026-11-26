// Frame zero is pulled from a new decoder before any seek or playback.
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const crcTable=Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0});
const word=n=>[n>>>24,(n>>>16)&255,(n>>>8)&255,n&255];
function chunk(type,bytes){
 const name=Array.from(type,x=>x.charCodeAt(0));let crc=0xffffffff;
 for(const input of [name,bytes])for(const b of input)crc=crcTable[(crc^b)&255]^(crc>>>8);
 return [Uint8Array.from([...word(bytes.length),...name]),bytes,Uint8Array.from(word(~crc))];
}
function thumbnail(frame){
 const {width:w,height:h}=frame;
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<=0||h<=0||w*h>16777216||frame.data?.byteLength!==w*h*4)throw Error('视频帧不可用');
 const scale=Math.min(1,320/Math.max(w,h)),width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale));
 const rgb=new Uint8Array((1+width*3)*height),rgba=new Uint8Array(frame.data);let i=0;
 for(let y=0;y<height;y++){i++;const row=Math.min(h-1,Math.floor((y+.5)*h/height))*w;for(let x=0;x<width;x++){const p=(row+Math.min(w-1,Math.floor((x+.5)*w/width)))*4;rgb[i++]=rgba[p];rgb[i++]=rgba[p+1];rgb[i++]=rgba[p+2];}}
 // PNG RGB, unfiltered scanlines with bounded stored zlib blocks.
 let a=1,b=0;for(const v of rgb){a=(a+v)%65521;b=(b+a)%65521;}
 const deflate=new Uint8Array(6+rgb.length+5*Math.ceil(rgb.length/65535));deflate.set([0x78,1]);let out=2;
 for(let p=0;p<rgb.length;){const n=Math.min(65535,rgb.length-p);deflate.set([p+n===rgb.length?1:0,n&255,n>>>8,(~n)&255,(~n>>>8)&255],out);out+=5;deflate.set(rgb.subarray(p,p+n),out);out+=n;p+=n;}
 deflate.set(word((b<<16)|a),out);
 const parts=[Uint8Array.from([137,80,78,71,13,10,26,10]),...chunk('IHDR',Uint8Array.from([...word(width),...word(height),8,2,0,0,0])),...chunk('IDAT',deflate),...chunk('IEND',new Uint8Array(0))];
 const png=new Uint8Array(parts.reduce((n,v)=>n+v.length,0));let offset=0;for(const part of parts){png.set(part,offset);offset+=part.length;}return png.buffer;
}
async function nativeFrame(source,guard){
 if(typeof wx.createVideoDecoder!=='function')return null;
 let decoder,timer;
 try{
  decoder=wx.createVideoDecoder();
  await Promise.race([decoder.start({source,mode:1,abortAudio:true}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('视频解码超时')),3500)})]);clearTimeout(timer);
  for(let i=0;i<45;i++){guard();const frame=decoder.getFrameData();if(frame?.data)return thumbnail(frame);await sleep(30);}
  return null;
 }catch{return null}finally{clearTimeout(timer);if(decoder)try{await decoder.remove()}catch{}}
}
async function firstFrame(source,guard,bytes){
 const native=await nativeFrame(source,guard);guard();if(native)return native;
 try{const buffer=bytes||new Uint8Array(wx.getFileSystemManager().readFileSync(source));const frame=await require('./avc-cover').decodeAvcFrame(buffer,guard);guard();return frame?thumbnail(frame):null;}catch{return null;}
}
module.exports={firstFrame,thumbnail};
