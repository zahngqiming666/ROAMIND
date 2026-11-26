import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inspectMedia} from '../server/journey-media-format.js';

const invalid=(bytes,mime)=>assert.throws(()=>inspectMedia(bytes,mime),error=>error.status===422);
function vintSize(value){if(value<127)return Buffer.from([128|value]);if(value<16383)return Buffer.from([64|(value>>>8),value&255]);return Buffer.from([32|(value>>>16),(value>>>8)&255,value&255]);}
function element(id,data){return Buffer.concat([Buffer.from(id,'hex'),vintSize(data.length),data]);}

test('review: untrusted EBML document type length fails with a bounded 422, not stack overflow',()=>{
 const bytes=element('1a45dfa3',element('4282',Buffer.alloc(300000,119)));
 invalid(bytes,'video/webm');
});

test('review: MP4 stsd entry count must match the actual contained sample entries',()=>{
 const bytes=Buffer.from(readFileSync(new URL('fixtures/journey-media/audio.mp4.bin',import.meta.url)));
 const at=bytes.indexOf(Buffer.from('stsd'));assert(at>0);bytes.writeUInt32BE(1000000,at+8);
 invalid(bytes,'audio/mp4');
});

test('review: relabeling audio handler as video does not turn mp4a samples into a video',()=>{
 const bytes=Buffer.from(readFileSync(new URL('fixtures/journey-media/audio.mp4.bin',import.meta.url)));
 const at=bytes.indexOf(Buffer.from('hdlr'));assert(at>0);assert.equal(bytes.toString('ascii',at+12,at+16),'soun');bytes.write('vide',at+12);
 invalid(bytes,'video/mp4');
});

test('review: a WebP frame containing only a lossless header has no image payload',()=>{
 const bytes=Buffer.alloc(26);bytes.write('RIFF');bytes.writeUInt32LE(18,4);bytes.write('WEBPVP8L',8);bytes.writeUInt32LE(5,16);bytes[20]=47;
 invalid(bytes,'image/webp');
});
