import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {momentMediaMetadata,recordedAudioContextIssue} from '../web/journey-media-metadata.js';
import {initJourneyMedia,mediaMarkup,localMediaMarkup} from '../web/journey-media.js';
test('media labels preserve year/month/day/unknown precision without treating uploads as the event',()=>{
 const item={local_date:'2024-02-29',recorded_at:'2026-11-07T00:00:00Z',created_at:'2026-11-07T00:00:00Z'};
 for(const [precision,time] of [['year','2024年'],['month','2024年2月'],['day','2024.02.29'],['unknown','时间待补充']])assert.equal(momentMediaMetadata({...item,time_precision:precision}).time,time);
 assert.equal(momentMediaMetadata({time_precision:'exact',local_date:'2024-02-29',occurred_at:'invalid',timezone:'Asia/Shanghai'}).time,'2024.02.29');
});
test('exact time uses the recorded location timezone, including date crossings and DST',()=>{
 assert.equal(momentMediaMetadata({time_precision:'exact',occurred_at:'2024-02-29T20:10:00Z',timezone:'Asia/Shanghai'}).time,'2024.03.01 04:10');
 assert.equal(momentMediaMetadata({time_precision:'exact',occurred_at:'2024-07-01T00:10:00Z',timezone:'America/New_York'}).time,'2024.06.30 20:10');
});
test('location preserves useful source labels and never invents an address from GPS',()=>{
 assert.equal(momentMediaMetadata({place:{name:'洱海',city:'大理'}}).place,'洱海');
 assert.equal(momentMediaMetadata({place:{province:'云南',city:'大理'}}).place,'云南 · 大理');
 assert.equal(momentMediaMetadata({place:{latitude:0,longitude:0}}).place,'已记录坐标');
 for(const place of [null,{}, {name:' '},{latitude:100,longitude:2}])assert.equal(momentMediaMetadata({place}).place,'地点待补充');
});
test('new recordings need explicit people and place; remarks never substitute for cassette labels',()=>{
 assert.match(recordedAudioContextIssue({text:'海边的声音',companions:['自己']}),/地点/);
 assert.match(recordedAudioContextIssue({place:{name:'海边'},text:'和朋友聊天'}),/人物/);
 assert.equal(recordedAudioContextIssue({place:{latitude:0,longitude:0},companions:['自己']}),'');
 assert.equal(momentMediaMetadata({place:{name:'海边'},companions:['小陈','自己'],text:'不会显示在标签的原文'}).people,'小陈、自己');
});
test('native and web labels match and media metadata stays scoped to its owning moment',()=>{
 const nativeModule={exports:{}};vm.runInNewContext(readFileSync(new URL('../miniprogram/utils/journey-media-metadata.js',import.meta.url),'utf8'),{module:nativeModule,Intl,Date});
 const item={id:'moment',media_ids:['image'],_media_draft:'draft',place:{name:'<海边>'},time_precision:'month',local_date:'2024-02'};
 assert.equal(JSON.stringify(nativeModule.exports.momentMediaMetadata(item)),JSON.stringify(momentMediaMetadata(item)));
 const esc=value=>String(value??'').replace(/[&<>\"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c]));
 initJourneyMedia({state:{me:{customer:{id:'a'}}},esc});
 for(const html of [mediaMarkup(item),mediaMarkup(item,true),localMediaMarkup(item,true)]){assert.match(html,/data-media-place="&lt;海边&gt;"/);assert.match(html,/data-media-time="2024年2月"/);}
 assert.doesNotMatch(mediaMarkup({media_ids:['cover']}),/data-media-place/);
});
