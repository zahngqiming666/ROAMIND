import test from 'node:test';
import assert from 'node:assert/strict';
import {playbackWindow,seekMedia} from '../web/journey-media.js';

test('seek uses actual duration, clamps endpoints and never starts paused playback',()=>{
 const media={duration:10,currentTime:0,readyState:1,paused:true,play(){throw Error('Must not start playback');}};
 assert.deepEqual(playbackWindow(media),{start:0,end:10,duration:10});
 assert.equal(seekMedia(media,6.25),true);assert.equal(media.currentTime,6.25);assert.equal(media.paused,true);
 seekMedia(media,-4);assert.equal(media.currentTime,0);seekMedia(media,999);assert.equal(media.currentTime,10);
 assert.equal(seekMedia(media,NaN),false);
});
test('unknown length is not fabricated; an available seekable interval can still be used',()=>{
 const media={duration:Infinity,currentTime:0,readyState:1,seekable:{length:0}};
 assert.deepEqual(playbackWindow(media),{start:0,end:0,duration:null});assert.equal(seekMedia(media,7),false);
 media.seekable={length:1,start:()=>4,end:()=>24};
 assert.deepEqual(playbackWindow(media),{start:4,end:24,duration:null});seekMedia(media,2);assert.equal(media.currentTime,4);
 media.readyState=0;assert.equal(seekMedia(media,8),false);
});
