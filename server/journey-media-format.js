import {fail} from './core.js';

// Bounded container inspection, not a codec decoder or a transcoder. Private
// originals retain metadata; sharing must separately apply its privacy policy.
const reject=()=>fail(422,'MEDIA_CONTENT','文件内容不完整、类型不符或暂不支持此编码，请重新选择原文件');
const requireValue=value=>{if(!value)reject();};
const text=(bytes,start,length)=>{requireValue(length<=1024);return String.fromCharCode(...bytes.subarray(start,start+length));};
function reader(bytes){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const bounds=(at,size)=>requireValue(Number.isSafeInteger(at)&&at>=0&&size>=0&&at+size<=bytes.length);
 return {u16(at,le=false){bounds(at,2);return view.getUint16(at,le)},u32(at,le=false){bounds(at,4);return view.getUint32(at,le)},bounds};
}
function dimensions(width,height){requireValue(width>0&&height>0&&width<=100000&&height<=100000&&width*height<=150000000);return {width,height};}
const crcTable=Uint32Array.from({length:256},(_,i)=>{let v=i;for(let n=0;n<8;n++)v=v&1?0xedb88320^(v>>>1):v>>>1;return v>>>0;});
function crc(bytes,start,end){let value=0xffffffff;for(let i=start;i<end;i++)value=crcTable[(value^bytes[i])&255]^(value>>>8);return (value^0xffffffff)>>>0;}

function png(bytes){
 const r=reader(bytes);requireValue(bytes.length>=57&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v));
 let at=8,header=null,dataSize=0,ended=false,palette=false,metadata=false;
 for(let chunks=0;at<bytes.length&&chunks<100000;chunks++){
  r.bounds(at,12);const size=r.u32(at),kind=text(bytes,at+4,4),data=at+8,end=data+size;r.bounds(data,size+4);
  requireValue(/^[A-Za-z]{4}$/.test(kind)&&r.u32(end)===crc(bytes,at+4,end));
  if(!header){requireValue(kind==='IHDR'&&size===13);header={...dimensions(r.u32(data),r.u32(data+4)),color:bytes[data+9]};const depth=bytes[data+8];requireValue(({0:[1,2,4,8,16],2:[8,16],3:[1,2,4,8],4:[8,16],6:[8,16]})[header.color]?.includes(depth)&&bytes[data+10]===0&&bytes[data+11]===0&&bytes[data+12]<=1);}
  else if(kind==='IHDR')reject();
  if(kind==='PLTE'){requireValue(size>0&&size%3===0&&size<=768&&!dataSize);palette=true;}
  if(kind==='IDAT')dataSize+=size;
  if(['eXIf','tEXt','iTXt','zTXt'].includes(kind))metadata=true;
  at=end+4;
  if(kind==='IEND'){requireValue(size===0&&at===bytes.length);ended=true;break;}
 }
 requireValue(header&&ended&&dataSize>2&&(header.color!==3||palette));return {width:header.width,height:header.height,has_embedded_metadata:metadata};
}
function jpeg(bytes){
 const r=reader(bytes);requireValue(bytes.length>=20&&bytes[0]===255&&bytes[1]===216);
 let at=2,header=null,scans=0,payload=0,metadata=false,ended=false,motionLength=0,motion=null;
 while(at<bytes.length){
  requireValue(bytes[at++]===255);while(bytes[at]===255)at++;r.bounds(at,1);const marker=bytes[at++];
  if(marker===217){
   ended=true;
   if(at!==bytes.length){
    requireValue(motionLength>0&&at+motionLength===bytes.length&&text(bytes,at+4,4)==='ftyp');
    const track=mp4(bytes.subarray(at),'video');
    motion={motion_photo:true,motion_bytes:motionLength,motion_has_audio:track.has_audio};
   }
   break;
  }
  requireValue(marker!==0&&marker!==216&&!(marker>=208&&marker<=215));
  if(marker===1)continue;
  const size=r.u16(at);requireValue(size>=2);r.bounds(at,size);const data=at+2,end=at+size;
  if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)){
   requireValue(!header&&size>=11);const components=bytes[data+5];requireValue(components>0&&components<=4&&size===8+components*3);header=dimensions(r.u16(data+3),r.u16(data+1));
  }
  if(marker===225||marker===237||marker===254)metadata=true;
  const xmpHeader='http://ns.adobe.com/xap/1.0/\0';
  if(marker===225&&end-data>xmpHeader.length&&text(bytes,data,xmpHeader.length)===xmpHeader){
   const xmp=new TextDecoder().decode(bytes.subarray(data+xmpHeader.length,end));
   const legacy=xmp.match(/(?:Camera|GCamera):MicroVideoOffset\s*=\s*["'](\d+)["']/i)?.[1];
   const entry=xmp.match(/<[^<>]+Item:Semantic\s*=\s*["']MotionPhoto["'][^<>]*>/i)?.[0];
   const value=legacy||entry?.match(/Item:Length\s*=\s*["'](\d+)["']/i)?.[1];
   if(value){const length=Number(value);requireValue(Number.isSafeInteger(length)&&(!motionLength||motionLength===length));motionLength=length;}
  }
  at=end;
  if(marker===218){
   requireValue(header&&size>=6&&size===6+bytes[data]*2);scans++;
   const start=at;
   while(at<bytes.length){if(bytes[at]!==255){at++;continue;}let next=at+1;while(bytes[next]===255)next++;r.bounds(next,1);if(bytes[next]===0||(bytes[next]>=208&&bytes[next]<=215)){at=next+1;continue;}break;}
   payload+=at-start;
  }
 }
 requireValue(header&&ended&&scans>0&&payload>0);return {...header,has_embedded_metadata:metadata,...motion};
}
function riff(bytes,type){const r=reader(bytes);requireValue(bytes.length>=12&&text(bytes,0,4)==='RIFF'&&text(bytes,8,4)===type&&r.u32(4,true)+8===bytes.length);return r;}
function riffChunks(bytes,start,end,callback){const r=reader(bytes);let at=start,count=0;while(at<end){requireValue(++count<100000&&at+8<=end);const size=r.u32(at+4,true),data=at+8,next=data+size+(size%2);requireValue(next<=end);callback(text(bytes,at,4),data,size);at=next;}requireValue(at===end);}
function webp(bytes){
 const r=riff(bytes,'WEBP');let result=null,frames=0,extended=false,metadata=false,animation=false;
 const u24=at=>bytes[at]+bytes[at+1]*256+bytes[at+2]*65536;
 const frame=(kind,at,size)=>{
  if(kind==='VP8 '){requireValue(size>10&&(bytes[at]&1)===0&&text(bytes,at+3,3)==='\x9d\x01\x2a');const dim=dimensions(r.u16(at+6,true)&16383,r.u16(at+8,true)&16383);result||=dim;frames++;}
  if(kind==='VP8L'){requireValue(size>5&&bytes[at]===47);const bits=r.u32(at+1,true);requireValue((bits>>>29)===0);const dim=dimensions((bits&16383)+1,((bits>>>14)&16383)+1);result||=dim;frames++;}
 };
 riffChunks(bytes,12,bytes.length,(kind,at,size)=>{
  if(kind==='VP8X'){requireValue(!extended&&size===10&&frames===0);result=dimensions(u24(at+4)+1,u24(at+7)+1);extended=true;animation=!!(bytes[at]&2);}
  if(kind==='ANMF'){requireValue(extended&&animation&&size>16);riffChunks(bytes,at+16,at+size,frame);}
  frame(kind,at,size);if(kind==='EXIF'||kind==='XMP ')metadata=true;
 });requireValue(result&&frames>0);return {...result,has_embedded_metadata:metadata,animated:animation};
}
function wav(bytes){
 const r=riff(bytes,'WAVE');let format=null,dataSize=0;
 riffChunks(bytes,12,bytes.length,(kind,at,size)=>{
  if(kind==='fmt '){requireValue(!format&&size>=16);const code=r.u16(at,true),channels=r.u16(at+2,true),rate=r.u32(at+4,true),byteRate=r.u32(at+8,true),align=r.u16(at+12,true),bits=r.u16(at+14,true);
   requireValue([1,3,65534].includes(code)&&channels>=1&&channels<=32&&rate>=1000&&rate<=384000&&[8,16,24,32,64].includes(bits)&&align===channels*bits/8&&byteRate===rate*align);if(code===65534)requireValue(size>=40);
   format={sample_rate:rate,channels,bits_per_sample:bits,byte_rate:byteRate,block_align:align};
  }
  if(kind==='data'){requireValue(format&&size>0);dataSize+=size;}
 });requireValue(format&&dataSize>0&&dataSize%format.block_align===0);return {sample_rate:format.sample_rate,channels:format.channels,bits_per_sample:format.bits_per_sample,duration_seconds:dataSize/format.byte_rate};
}
function mp4(bytes,wanted){
 const r=reader(bytes);let fileType=false,movie=false,dataBytes=0,samples=0,boxes=0;const handlers=new Set(),sampleKinds=new Set();
 const containers=new Set(['moov','trak','mdia','minf','stbl','moof','traf','mvex']);
 function walk(start,end,parent='',depth=0){requireValue(depth<12);let at=start;while(at<end){requireValue(++boxes<100000&&at+8<=end);let size=r.u32(at),head=8;const kind=text(bytes,at+4,4);requireValue(/^[\x20-\x7e]{4}$/.test(kind));
   if(size===1){r.bounds(at,16);size=r.u32(at+8)*4294967296+r.u32(at+12);head=16;requireValue(Number.isSafeInteger(size));}else if(size===0)size=end-at;
   requireValue(size>=head&&at+size<=end);const data=at+head,stop=at+size;
   if(kind==='ftyp'&&parent===''){requireValue(!fileType&&size>=16);const brand=text(bytes,data,4);requireValue(/^(?:isom|iso[2-9]|mp4[12]|M4[AVB] |avc1|dash|MSNV|qt  )$/.test(brand));fileType=true;}
   if(kind==='moov'&&parent==='')movie=true;
   if(kind==='mdat'&&parent==='')dataBytes+=stop-data;
   if(kind==='hdlr'&&parent==='mdia'){requireValue(stop-data>=24);handlers.add(text(bytes,data+8,4));}
   if(kind==='stsd'&&parent==='stbl'){
    requireValue(stop-data>=16);const count=r.u32(data+4);requireValue(count>0&&count<=1024);let offset=data+8;
    for(let i=0;i<count;i++){requireValue(offset+8<=stop);const sampleSize=r.u32(offset),codec=text(bytes,offset+4,4);requireValue(sampleSize>=8&&offset+sampleSize<=stop);
     if(['avc1','avc3','hvc1','hev1','vp08','vp09','av01','mp4v'].includes(codec)){requireValue(sampleSize>=86);sampleKinds.add('video');}
     if(['mp4a','Opus','fLaC','ac-3','ec-3','alac','samr','sawb','lpcm','sowt','twos'].includes(codec)){requireValue(sampleSize>=36);sampleKinds.add('audio');}
     offset+=sampleSize;
    }requireValue(offset===stop);samples+=count;
   }
   if(containers.has(kind))walk(data,stop,kind,depth+1);at=stop;
  }requireValue(at===end);
 }
 walk(0,bytes.length);requireValue(fileType&&movie&&dataBytes>0&&samples>0);
 const video=handlers.has('vide')&&sampleKinds.has('video'),audio=handlers.has('soun')&&sampleKinds.has('audio');requireValue(wanted==='video'?video:audio&&!handlers.has('vide')&&!sampleKinds.has('video'));return {container:'mp4',has_video:video,has_audio:audio};
}
function ebml(bytes,wanted){
 const r=reader(bytes);let elements=0,docType='',tracks=[],blocks=0,current=null;const masters=new Set([0x1a45dfa3,0x18538067,0x1654ae6b,0xae,0xe0,0xe1,0x1f43b675,0xa0]);
 function vint(at,id=false){r.bounds(at,1);let mask=128,length=1;while(length<=8&&!(bytes[at]&mask)){mask>>=1;length++;}requireValue(length<=8&&(!id||length<=4));r.bounds(at,length);let value=id?bytes[at]:bytes[at]&mask-1,unknown=!id&&value===mask-1;for(let i=1;i<length;i++){value=value*256+bytes[at+i];unknown=unknown&&bytes[at+i]===255;}requireValue(unknown||Number.isSafeInteger(value));return {value,length,unknown};}
 function uint(at,length){requireValue(length>0&&length<=6);let value=0;for(let i=0;i<length;i++)value=value*256+bytes[at+i];return value;}
 function walk(start,end,depth=0,parent=0){requireValue(depth<16);let at=start;while(at<end){requireValue(++elements<100000);const id=vint(at,true);at+=id.length;const size=vint(at);at+=size.length;
   requireValue(!size.unknown||[0x18538067,0x1f43b675].includes(id.value));const stop=size.unknown?end:at+size.value;requireValue(stop<=end&&stop>=at);
   if(id.value===0x4282&&parent===0x1a45dfa3)docType=text(bytes,at,stop-at);
   if(id.value===0xae){const prior=current;current={type:0,codec:''};walk(at,stop,depth+1,id.value);tracks.push(current);current=prior;}
   else if(masters.has(id.value))walk(at,stop,depth+1,id.value);
   else if(current&&parent===0xae&&id.value===0x83)current.type=uint(at,stop-at);
   else if(current&&parent===0xae&&id.value===0x86)current.codec=text(bytes,at,stop-at);
   else if(current&&parent===0xe0&&id.value===0xb0)current.width=uint(at,stop-at);
   else if(current&&parent===0xe0&&id.value===0xba)current.height=uint(at,stop-at);
   else if([0xa3,0xa1].includes(id.value)&&[0x1f43b675,0xa0].includes(parent)){const track=vint(at);requireValue(stop-at>track.length+3);blocks++;}
   at=stop;
  }requireValue(at===end);
 }
 requireValue(bytes.length>32&&r.u32(0)===0x1a45dfa3);walk(0,bytes.length);requireValue(docType==='webm'&&tracks.length>0&&blocks>0);
 const video=tracks.some(t=>t.type===1&&['V_VP8','V_VP9','V_AV1'].includes(t.codec)),audio=tracks.some(t=>t.type===2&&['A_OPUS','A_VORBIS'].includes(t.codec));requireValue(wanted==='video'?video:audio&&!tracks.some(t=>t.type===1));
 const track=tracks.find(t=>t.type===1);return {container:'webm',has_video:video,has_audio:audio,...(track?.width&&track?.height?dimensions(track.width,track.height):{})};
}
function mp3(bytes){
 let at=0,frames=0,duration=0,sampleRate=0;
 if(text(bytes,0,3)==='ID3'){requireValue(bytes.length>=10&&bytes[3]>=2&&bytes[3]<=4&&[6,7,8,9].every(i=>bytes[i]<128));at=10+bytes[6]*2097152+bytes[7]*16384+bytes[8]*128+bytes[9]+(bytes[5]&16?10:0);requireValue(at<bytes.length);}
 while(at<bytes.length){
  if(bytes.length-at===128&&text(bytes,at,3)==='TAG'){at+=128;break;}
  requireValue(at+4<=bytes.length&&bytes[at]===255&&(bytes[at+1]&224)===224);const version=(bytes[at+1]>>3)&3,layer=(bytes[at+1]>>1)&3,bitrate=bytes[at+2]>>4,rateIndex=(bytes[at+2]>>2)&3,pad=(bytes[at+2]>>1)&1;
  requireValue(version!==1&&layer===1&&bitrate>0&&bitrate<15&&rateIndex<3);
  const rates=[44100,48000,32000],table=version===3?[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320]:[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160];
  const rate=rates[rateIndex]/(version===3?1:version===2?2:4),size=Math.floor((version===3?144:72)*table[bitrate]*1000/rate)+pad;requireValue(size>4&&at+size<=bytes.length&&(!sampleRate||sampleRate===rate));sampleRate=rate;duration+=(version===3?1152:576)/rate;at+=size;frames++;
 }requireValue(frames>=2);return {container:'mp3',sample_rate:sampleRate,duration_seconds:duration};
}
function aac(bytes){
 let at=0,frames=0,duration=0,rate=0;const rates=[96000,88200,64000,48000,44100,32000,24000,22050,16000,12000,11025,8000,7350];
 while(at<bytes.length){requireValue(at+7<=bytes.length&&bytes[at]===255&&(bytes[at+1]&246)===240);const index=(bytes[at+2]>>2)&15,currentRate=rates[index],channels=((bytes[at+2]&1)<<2)|(bytes[at+3]>>6),size=((bytes[at+3]&3)<<11)|(bytes[at+4]<<3)|(bytes[at+5]>>5),header=bytes[at+1]&1?7:9;
  requireValue(currentRate&&channels>0&&size>header&&at+size<=bytes.length&&(!rate||rate===currentRate));rate=currentRate;duration+=1024*((bytes[at+6]&3)+1)/rate;at+=size;frames++;
 }requireValue(frames>=2);return {container:'adts',sample_rate:rate,duration_seconds:duration};
}
function ogg(bytes){
 const r=reader(bytes);let at=0,pages=0,codec='',payload=0;const serials=new Set();
 while(at<bytes.length){r.bounds(at,27);requireValue(text(bytes,at,4)==='OggS'&&bytes[at+4]===0);const segments=bytes[at+26];r.bounds(at+27,segments);let length=0;for(let i=0;i<segments;i++)length+=bytes[at+27+i];const data=at+27+segments,end=data+length;r.bounds(data,length);let checksum=0;
  for(let i=at;i<end;i++){checksum^=(i>=at+22&&i<at+26?0:bytes[i])<<24;for(let bit=0;bit<8;bit++)checksum=(checksum&0x80000000)?(checksum<<1)^0x04c11db7:checksum<<1;}
  requireValue((checksum>>>0)===r.u32(at+22,true));serials.add(r.u32(at+14,true));requireValue(serials.size===1);
  if(!pages){requireValue((bytes[at+5]&2)!==0);if(text(bytes,data,8)==='OpusHead'&&length>=19)codec='opus';else if(text(bytes,data,7)==='\x01vorbis'&&length>=30)codec='vorbis';else reject();}
  else payload+=length;
  at=end;pages++;
 }requireValue(pages>=2&&payload>0);return {container:'ogg',codec};
}

export function inspectMedia(input,declared){
 requireValue(input instanceof Uint8Array&&input.length>0&&typeof declared==='string');
 const mime=declared.split(';')[0].trim().toLowerCase(),kind=mime.split('/')[0];let metadata;
 if(mime==='image/jpeg')metadata=jpeg(input);else if(mime==='image/png')metadata=png(input);else if(mime==='image/webp')metadata=webp(input);
 else if(['video/mp4','audio/mp4'].includes(mime))metadata=mp4(input,kind);else if(['video/webm','audio/webm'].includes(mime))metadata=ebml(input,kind);
 else if(mime==='audio/wav')metadata=wav(input);else if(mime==='audio/mpeg')metadata=mp3(input);else if(mime==='audio/aac')metadata=aac(input);else if(mime==='audio/ogg')metadata=ogg(input);else reject();
 return {kind,mime,metadata:{...metadata,validation:'container-structure',metadata_policy:'original-retained'}};
}
