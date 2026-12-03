import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const formatModule=await import('../server/journey-media-format.js').catch(error=>{if(error.code==='ERR_MODULE_NOT_FOUND')return {};throw error;});
const inspect=(bytes,mime)=>{assert.equal(typeof formatModule.inspectMedia,'function');return formatModule.inspectMedia(bytes,mime);};
const invalid=(bytes,mime)=>assert.throws(()=>inspect(bytes,mime),error=>error.status===422);
function wav(){const bytes=Buffer.alloc(60);bytes.write('RIFF');bytes.writeUInt32LE(52,4);bytes.write('WAVEfmt ',8);bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(1,22);bytes.writeUInt32LE(8000,24);bytes.writeUInt32LE(16000,28);bytes.writeUInt16LE(2,32);bytes.writeUInt16LE(16,34);bytes.write('data',36);bytes.writeUInt32LE(16,40);return bytes;}
test('known JPEG/PNG/WebP original assets pass container parsing with actual dimensions',()=>{
 for(const [file,mime] of [['public/images/v13/shaxi-old-town.jpg','image/jpeg'],['miniprogram/assets/ui-icons/route.png','image/png'],['public/images/roamind/meili-golden-cutout.webp','image/webp']]){
  const bytes=readFileSync(new URL('../'+file,import.meta.url)),result=inspect(bytes,mime);assert.equal(result.kind,'image');assert.ok(result.metadata.width>0);assert.ok(result.metadata.height>0);
  invalid(bytes,mime==='image/png'?'image/jpeg':'image/png');invalid(bytes.subarray(0,bytes.length-7),mime);
 }
});
test('real encoded audio and video containers retain their track kind and reject MIME swaps',()=>{
 for(const kind of ['audio','video'])for(const ext of ['webm','mp4']){
  const bytes=readFileSync(new URL(`fixtures/journey-media/${kind}.${ext}.bin`,import.meta.url));const result=inspect(bytes,`${kind}/${ext};codecs=ignored`);
  assert.equal(result.kind,kind);assert.equal(result.mime,`${kind}/${ext}`);invalid(bytes,`${kind==='audio'?'video':'audio'}/${ext}`);invalid(bytes.subarray(0,Math.min(28,bytes.length)),`${kind}/${ext}`);
 }
});

test('declared JPEG motion photos require a complete still, an exact XMP boundary and a valid video track',()=>{
 const jpg=readFileSync(new URL('../public/images/v13/shaxi-old-town.jpg',import.meta.url));
 const clip=readFileSync(new URL('fixtures/journey-media/video.mp4.bin',import.meta.url));
 const audio=readFileSync(new URL('fixtures/journey-media/audio.mp4.bin',import.meta.url));
 function join(still,tail,length=tail.length){
  const xmp=Buffer.from('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta><rdf:Description GCamera:MicroVideoOffset="'+length+'"/></x:xmpmeta>');
  const marker=Buffer.alloc(4);marker.writeUInt16BE(0xffe1);marker.writeUInt16BE(xmp.length+2,2);
  return Buffer.concat([still.subarray(0,2),marker,xmp,still.subarray(2),tail]);
 }
 const full=inspect(join(jpg,clip),'image/jpeg');
 assert.equal(full.metadata.motion_photo,true);assert.equal(full.metadata.motion_bytes,clip.length);
 invalid(join(jpg,audio),'image/jpeg');invalid(join(jpg,clip,clip.length-1),'image/jpeg');
 invalid(Buffer.concat([jpg,clip]),'image/jpeg');invalid(join(jpg.subarray(0,jpg.length-2),clip),'image/jpeg');
 invalid(join(jpg,clip.subarray(0,24)),'image/jpeg');
});
test('WAV validates PCM format, alignment and RIFF sizes, without accepting renamed text',()=>{
 const bytes=wav(),result=inspect(bytes,'audio/wav');assert.equal(result.metadata.sample_rate,8000);assert.equal(result.metadata.channels,1);assert.equal(result.metadata.duration_seconds,.001);
 for(const mutate of [b=>b.writeUInt32LE(100000,40),b=>b.writeUInt16LE(0,22),b=>b.writeUInt32LE(5,4)]){const broken=Buffer.from(bytes);mutate(broken);invalid(broken,'audio/wav');}
 invalid(Buffer.from('RIFF WAVE text pretending to be audio'),'audio/wav');
});
test('container fuzz and oversized length fields fail with controlled errors, not RangeError or hangs',()=>{
 const mimes=['image/jpeg','image/png','image/webp','video/webm','audio/webm','video/mp4','audio/mp4','audio/mpeg','audio/aac','audio/ogg','audio/wav'];
 for(const mime of mimes)for(let length=0;length<48;length++){const bytes=Buffer.alloc(length,0xff);invalid(bytes,mime);}
 invalid(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),'image/svg+xml');
 const bad=Buffer.alloc(32,0xff);bad.writeUInt32BE(0xffffffff,0);bad.write('ftyp',4);invalid(bad,'video/mp4');
});

test('MPEG Layer III and ADTS require complete frame sequences instead of a sync-word disguise',()=>{
 const mp3=Buffer.alloc(417*2);for(const at of [0,417])mp3.set([255,251,144,0],at);
 assert.equal(inspect(mp3,'audio/mpeg').metadata.sample_rate,44100);invalid(mp3.subarray(0,420),'audio/mpeg');
 const aac=Buffer.from([255,241,80,128,1,63,252,0,0,255,241,80,128,1,63,252,0,0]);
 assert.equal(inspect(aac,'audio/aac').metadata.sample_rate,44100);invalid(aac.subarray(0,14),'audio/aac');invalid(aac,'audio/mpeg');
});

test('Ogg audio page framing validates CRC and rejects unsupported video identification',()=>{
 function page(payload,sequence,flags){
  const b=Buffer.alloc(28+payload.length);b.write('OggS');b[5]=flags;b.writeUInt32LE(7,14);b.writeUInt32LE(sequence,18);b[26]=1;b[27]=payload.length;b.set(payload,28);let crc=0;
  for(const value of b){crc^=value<<24;for(let bit=0;bit<8;bit++)crc=crc&0x80000000?(crc<<1)^0x04c11db7:crc<<1;}b.writeUInt32LE(crc>>>0,22);return b;
 }
 const head=Buffer.alloc(19);head.write('OpusHead');head[8]=1;head[9]=1;
 const bytes=Buffer.concat([page(head,0,2),page(Buffer.from([248,255,254]),1,4)]);
 assert.equal(inspect(bytes,'audio/ogg').metadata.codec,'opus');
 const broken=Buffer.from(bytes);broken[broken.length-1]^=1;invalid(broken,'audio/ogg');
 const video=Buffer.alloc(19);video.write('\x80theora');invalid(Buffer.concat([page(video,0,2),page(Buffer.from([1,2,3]),1,4)]),'audio/ogg');
});

