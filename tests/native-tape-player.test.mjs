import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// Mock only the device boundary; run the actual page mixin and media controller.
function fixture(){
 const app={globalData:{customer:{id:'owner'}}},players=[],videos=new Map(),states=[];
 const wx={getStorageSync:()=>null,createInnerAudioContext(){const events={};const player={currentTime:0,duration:0,paused:true,seeks:[],plays:0,stops:0,destroyed:false,play(){this.plays++;this.paused=false},pause(){this.paused=true;events.Pause?.()},stop(){this.stops++;this.paused=true;events.Stop?.()},destroy(){this.destroyed=true},seek(value){this.seeks.push(value);this.currentTime=value},emit(name){events[name]?.()},onError(fn){events.Error=fn}};for(const name of ['Play','Pause','Stop','Ended','Waiting','Seeking','Seeked','TimeUpdate','Canplay'])player['on'+name]=fn=>events[name]=fn;players.push(player);return player},createVideoContext(id){if(!videos.has(id))videos.set(id,{seeks:[],pauses:0,seek(value){this.seeks.push(value)},pause(){this.pauses++}});return videos.get(id)}};
 const cache=new Map();function load(name){if(cache.has(name))return cache.get(name);const box={exports:{}};vm.runInNewContext(readFileSync(new URL('../miniprogram/utils/'+name+'.js',import.meta.url),'utf8'),{module:box,require:n=>load(n.replace('./','')),wx,getApp:()=>app,console});cache.set(name,box.exports);return box.exports}
 const mixin=load('journey-inline-media'),page={...mixin,data:{...structuredClone(mixin.data),accountId:'owner'},setData(patch){Object.assign(this.data,patch)}};
 const media=load('journey-media')({api:{},getOwner:()=>page.data.accountId,onChange:(_items,state)=>{states.push(state);page.inlinePlaybackState(state)}});page.media=()=>media;page.mediaManager=media;
 const event=(id,kind='audio',detail={})=>({currentTarget:{dataset:{id,kind,path:'/local/'+id}},detail});
 return {page,media,players,videos,states,app,event};
}

test('native tape waits for playback events and seeking a paused tape never starts it',async()=>{
 const f=fixture();await f.page.inlineMedia(f.event('one'));const player=f.players[0];
 assert.equal(f.page.data.audioPlaying,false);player.duration=80;player.emit('Canplay');player.emit('Play');
 assert.equal(f.page.data.audioPlaying,true);assert.equal(f.page.data.audioSeekMax,80);
 player.currentTime=12.6;player.emit('TimeUpdate');assert.equal(f.page.data.audioElapsedLabel,'0:12');
 await f.page.inlineMedia(f.event('one'));assert.equal(f.page.data.audioPlaying,false);
 f.page.inlineAudioSeek(f.event('one','audio',{value:387.5}));assert.deepEqual(player.seeks,[31]);assert.equal(player.plays,1);assert.equal(player.paused,true);
 f.page.inlineAudioSeek(f.event('one','audio',{value:10000}));assert.deepEqual(player.seeks,[31,80]);
});

test('unknown durations disable seek and buffering or seeking stops the reel',async()=>{
 const f=fixture();await f.page.inlineMedia(f.event('one'));const player=f.players[0];player.duration=Infinity;player.emit('Canplay');
 assert.equal(f.page.data.audioSeekMax,0);assert.equal(f.page.data.audioDurationLabel,'--:--');
 f.page.inlineAudioSeek(f.event('one','audio',{value:8}));assert.equal(player.seeks.length,0);
 player.duration=24;player.emit('Play');player.emit('Waiting');assert.equal(f.page.data.audioReelPlaying,false);
 player.emit('TimeUpdate');assert.equal(f.page.data.audioReelPlaying,true);
 player.emit('Seeking');assert.equal(f.page.data.audioReelPlaying,false);player.emit('Seeked');assert.equal(f.page.data.audioReelPlaying,true);
});

test('changing recordings resets timing and rejects stale slider events and player callbacks',async()=>{
 const f=fixture();await f.page.inlineMedia(f.event('one'));const first=f.players[0];first.duration=120;first.currentTime=72;first.emit('TimeUpdate');
 await f.page.inlineMedia(f.event('two'));const second=f.players[1];
 assert.equal(first.destroyed,true);assert.equal(f.page.data.audioSeekMax,0);assert.equal(f.page.data.audioElapsedLabel,'0:00');assert.equal(f.page.data.audioDurationLabel,'--:--');
 first.emit('TimeUpdate');assert.equal(f.page.data.audioSeekMax,0);
 second.duration=10;second.emit('Canplay');f.page.inlineAudioSeek(f.event('one','audio',{value:9}));assert.equal(second.seeks.length,0);
 f.page.stopInlineMedia();second.emit('Play');assert.equal(f.page.data.audioPlaying,false);assert.equal(f.page.data.inlineAudioId,'');
});

test('video metadata and scrubbing are scoped to the loaded video and preserve paused state',async()=>{
 const f=fixture();await f.page.inlineMedia(f.event('film','video'));assert.equal(f.page.data.videoSeekMax,0);
 f.page.inlineVideoMetadata(f.event('film','video',{duration:90}));f.page.inlineVideoTimeUpdate(f.event('film','video',{currentTime:13.9,duration:90}));
 assert.equal(f.page.data.videoElapsedLabel,'0:13');assert.equal(f.page.data.videoDurationLabel,'1:30');
 f.page.inlineVideoSeek(f.event('film','video',{value:32000/90}));assert.deepEqual(f.videos.get('jx-video-film').seeks,[32]);
 await f.page.inlineMedia(f.event('next','video'));assert.equal(f.videos.get('jx-video-film').pauses,1);assert.equal(f.page.data.videoSeekMax,0);assert.equal(f.page.data.videoElapsedLabel,'0:00');
 f.page.inlineVideoTimeUpdate(f.event('film','video',{currentTime:88,duration:90}));f.page.inlineVideoSeek(f.event('film','video',{value:12}));assert.equal(f.page.data.videoSeekMax,0);
});

test('audio and video replace each other without mixing or carrying progress across cards',async()=>{
 const f=fixture();await f.page.inlineMedia(f.event('sound'));const audio=f.players[0];audio.duration=28;audio.emit('Play');
 await f.page.inlineMedia(f.event('film','video'));assert.ok(audio.stops>0);assert.equal(f.page.data.audioPlaying,false);assert.equal(f.page.data.inlineAudioId,'');
 await f.page.inlineMedia(f.event('next-sound'));assert.equal(f.videos.get('jx-video-film').pauses,1);assert.equal(f.page.data.inlineVideoId,'');
});

test('account changes prevent old seek and late events from exposing media state',async()=>{
 const f=fixture();await f.page.inlineMedia(f.event('private'));const player=f.players[0];player.duration=90;player.emit('Canplay');
 f.app.globalData.customer.id='new-owner';const before=JSON.stringify(f.page.data);f.page.inlineAudioSeek(f.event('private','audio',{value:45}));player.emit('TimeUpdate');assert.equal(player.seeks.length,0);assert.equal(JSON.stringify(f.page.data),before);assert.equal(player.destroyed,true);
});
