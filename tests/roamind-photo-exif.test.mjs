import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {jpegWithExif} from './fixtures/photo-exif.mjs';
import {jpegCandidates,candidateClock,EXIF_READ_LIMIT} from '../web/photo-exif.js';
import {confirmedImportPayload,initialImportValues} from '../web/journey-memory.js';

test('both clients parse only bounded JPEG time and position candidates in either byte order',()=>{
 const module={exports:{}};
 runInNewContext(readFileSync(new URL('../miniprogram/utils/photo-exif.js',import.meta.url),'utf8'),{module,Uint8Array,DataView,Intl,Date});
 for(const little of [true,false]){
  const input=jpegWithExif({little}),c=jpegCandidates(input);
  assert.deepEqual(c,{date:'2024-02-29',clock:'11:22:33',offset:'+08:00',latitude:-12.5,longitude:-30.25});
  assert.deepEqual(JSON.parse(JSON.stringify(module.exports.jpegCandidates(input))),c);
  assert.equal(candidateClock(c,'Asia/Shanghai'),'2024-02-29T03:22:33.000Z');assert.equal(candidateClock(c,'UTC'),null);
  assert.equal(jpegCandidates(input.subarray(0,80)),null);
 }
 const nonsense=jpegWithExif({date:'2024:02:31 12:22:00',offset:'?'});assert.equal(jpegCandidates(nonsense).date,undefined);
 const noZone=jpegCandidates(jpegWithExif({offset:'bad'}));assert.equal(noZone.offset,undefined);assert.equal(candidateClock(noZone,'Asia/Shanghai'),null);
 const broken=jpegWithExif();broken.writeUInt32LE(0xfffffff0,12+102+8);assert.equal(jpegCandidates(broken).latitude,undefined);
 const zero=jpegWithExif();zero.writeUInt32LE(0,12+204);assert.equal(jpegCandidates(zero).longitude,undefined);
 const late=Buffer.alloc(EXIF_READ_LIMIT+300);late.set([255,216,255,218]);late.set(jpegWithExif().subarray(2),EXIF_READ_LIMIT-2);assert.equal(jpegCandidates(late),null);
 const pristine=initialImportValues(null,'UTC');assert.equal(pristine.time_precision,'unknown');assert.equal(pristine.latitude,undefined);
 const value=confirmedImportPayload({...pristine,confirmed:true,media_ids:['photo'],latitude:'-12.5',longitude:'-30.25'});
 assert.equal(value.time_precision,'unknown');assert.equal(value.place.latitude,-12.5);assert.deepEqual(value.companions,[]);
});
