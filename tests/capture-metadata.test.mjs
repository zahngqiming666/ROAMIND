import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const source=await readFile(new URL('../mobile-review/compose.js',import.meta.url),'utf8');
// Reach the local parser in an isolated realm without expanding the app API.
const realm={window:{},Blob,File,DataView,Uint8Array,Map,Date};
vm.runInNewContext(source.replace('return {open,mountExtras,leaveGuard,bindQuickCapture};','return {mediaMetadata};'),realm);
const read=realm.window.PhoneCapture.mediaMetadata;
function jpegExif({corrupt=false}={}){
 const t=Buffer.alloc(240);t.write('II');t.writeUInt16LE(42,2);t.writeUInt32LE(8,4);
 const entry=(at,tag,type,count,value)=>{t.writeUInt16LE(tag,at);t.writeUInt16LE(type,at+2);t.writeUInt32LE(count,at+4);t.writeUInt32LE(value,at+8)};
 t.writeUInt16LE(2,8);entry(10,0x8769,4,1,38);entry(22,0x8825,4,1,94);
 t.writeUInt16LE(2,38);entry(40,0x9003,2,20,corrupt?0xfffffff0:68);entry(52,0x9011,2,7,88);
 t.write('2021:07:18 09:35:42\0',68);t.write('+08:00\0',88);
 t.writeUInt16LE(4,96); // GPS uses its own safe IFD offset, away from the ASCII terminator.
 t.writeUInt32LE(96,30);
 entry(98,1,2,2,78);entry(110,2,5,3,150);entry(122,3,2,2,69);entry(134,4,5,3,174);
 const fractions=(at,values)=>values.forEach((n,i)=>{t.writeUInt32LE(n,at+i*8);t.writeUInt32LE(1,at+i*8+4)});
 fractions(150,[25,36,24]);fractions(174,[100,15,57]);
 const segment=Buffer.concat([Buffer.from('Exif\0\0'),t]),head=Buffer.alloc(6);head.writeUInt16BE(0xffd8,0);head.writeUInt16BE(0xffe1,2);head.writeUInt16BE(segment.length+2,4);
 return new File([head,segment,Buffer.from([0xff,0xd9])],'original.jpg',{type:'image/jpeg',lastModified:1700000000000});
}
test('JPEG source timestamp, timezone and GPS remain independent of save time',async()=>{
 const meta=await read(jpegExif());assert.equal(meta.capturedAt,Date.parse('2021-07-18T09:35:42+08:00'));assert.equal(meta.capturedAtSource,'exif-original');assert.equal(meta.exifDateTime,'2021:07:18 09:35:42');assert.equal(meta.exifOffset,'+08:00');assert.equal(meta.sourceModifiedAt,1700000000000);assert.equal(meta.location.source,'geo');assert.equal(meta.location.provenance,'exif');assert.ok(Math.abs(meta.location.latitude-25.6066666667)<1e-7);assert.ok(Math.abs(meta.location.longitude-100.2658333333)<1e-7);assert.equal(meta.location.accuracy,undefined,'EXIF cannot invent GPS accuracy');
});
test('unsupported files retain file modification time without inventing capture metadata',async()=>{
 const meta=await read(new File(['video'],'clip.mp4',{type:'video/mp4',lastModified:1600000000000}));assert.equal(meta.sourceModifiedAt,1600000000000);assert.equal(meta.capturedAt,undefined);assert.equal(meta.location,undefined);
});
test('out-of-bounds EXIF data is ignored while valid independent metadata survives',async()=>{
 const meta=await read(jpegExif({corrupt:true}));assert.equal(meta.capturedAt,undefined);assert.equal(meta.sourceModifiedAt,1700000000000);assert.ok(meta.location);const truncated=await read(new File([Buffer.from([255,216,255,225,255,255])],'bad.jpg',{type:'image/jpeg',lastModified:1600000000000}));assert.equal(truncated.capturedAt,undefined);assert.equal(truncated.sourceModifiedAt,1600000000000);
});
