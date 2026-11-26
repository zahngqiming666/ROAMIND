import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {brotliDecompressSync} from 'node:zlib';
import vm from 'node:vm';
const app=new URL('../miniprogram/',import.meta.url);
test('native fallback decodes the red start of the MP4 rather than its later blue frames',async()=>{
 const clip=new Uint8Array(readFileSync(new URL('./fixtures/first-frame-red-then-blue.mp4',import.meta.url)));
 const module={exports:{}};
 const ctx={module,DataView,Uint8Array,Uint8ClampedArray,BigInt,wx:{loadSubpackage({name,success}){assert.equal(name,'memory-archive');success()}},WXWebAssembly:{
  instantiate(path,imports){const wasm=brotliDecompressSync(readFileSync(new URL(path,app)));return WebAssembly.instantiate(wasm,imports);}
 }};
 vm.runInNewContext(readFileSync(new URL('utils/avc-cover.js',app),'utf8'),ctx);
 const decoded=await module.exports.decodeAvcFrame(clip,()=>{});
 assert.equal(decoded.width,320);assert.equal(decoded.height,240);
 const pixels=new Uint8Array(decoded.data);const offset=(120*320+160)*4;
 assert.deepEqual(Array.from(pixels.slice(offset,offset+4)),[255,0,0,255]);
 assert.equal(module.exports.firstAccessUnit(new Uint8Array([0,0,0,5,65,65,65,65])),null);
});
