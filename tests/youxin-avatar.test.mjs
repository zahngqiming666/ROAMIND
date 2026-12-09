import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const api=runInNewContext(await readFile(new URL('../android/client/youxin-avatar.js',import.meta.url),'utf8')+';YouXinAvatar;');
function fixture(){
 let now=0,id=0;const jobs=new Map(),changes=[];
 const state=api.createState({changed:value=>changes.push({...value}),schedule:(fn,wait)=>{jobs.set(++id,{at:now+wait,fn});return id;},unschedule:key=>jobs.delete(key)});
 function advance(ms){now+=ms;for(const [key,job]of [...jobs])if(job.at<=now){jobs.delete(key);job.fn();}}
 return {state,changes,advance,jobs};
}

test('the avatar follows visible reply progress and acknowledges a real result once',()=>{
 const {state,advance,jobs}=fixture();
 assert.equal(state.snapshot().state,'idle');advance(60_000);assert.equal(jobs.size,0);
 state.input(true);assert.equal(state.snapshot().state,'listening');state.input(false);
 state.begin('trip-1');assert.equal(state.snapshot().state,'thinking');
 state.chunk('trip-1',false);assert.equal(state.snapshot().state,'thinking','hidden reasoning is not a visible reply');
 state.chunk('trip-1',true);assert.equal(state.snapshot().state,'responding');
 state.complete('trip-1',{insight:true});assert.equal(state.snapshot().state,'aha');assert.equal(jobs.size,1);
 advance(3999);assert.equal(state.snapshot().state,'aha');advance(1);assert.equal(state.snapshot().state,'idle');
 advance(60_000);assert.equal(state.snapshot().state,'idle');assert.equal(jobs.size,0,'no random state carousel');
});

test('stop, retry and stale completions cannot revive an earlier turn or clear a newer one',()=>{
 const {state,advance,jobs}=fixture();
 state.begin('old');state.chunk('old',true);state.cancel('old');assert.equal(state.snapshot().state,'idle');
 state.begin('new');state.chunk('old',true);state.complete('old',{insight:true});state.cancel('old');
 assert.equal(state.snapshot().state,'thinking');assert.equal(state.snapshot().requestId,'new');assert.equal(jobs.size,0);
 state.complete('new',{insight:true});state.begin('retry');assert.equal(jobs.size,0);
 advance(5000);assert.equal(state.snapshot().state,'thinking','an old acknowledgment timer must not end the retry');
 state.cancel('retry');assert.equal(state.snapshot().state,'idle');assert.equal(state.snapshot().requestId,null);
});

test('hidden pages and reduced motion do not queue delayed gestures, but keep actual request state',()=>{
 const {state,advance,jobs}=fixture();
 state.begin('one');state.complete('one',{insight:true});state.visibility(false);
 assert.equal(jobs.size,0);assert.equal(state.snapshot().state,'idle');
 state.begin('two');state.chunk('two',true);assert.equal(state.snapshot().visible,false);assert.equal(state.snapshot().state,'responding');
 state.complete('two',{insight:true});state.visibility(true);assert.equal(state.snapshot().state,'idle');
 state.reduced(true);state.begin('three');assert.equal(state.snapshot().motion,false);assert.equal(state.snapshot().state,'thinking');
 state.complete('three',{insight:true});assert.equal(jobs.size,0);assert.equal(state.snapshot().state,'idle');
 state.reduced(false);advance(5000);assert.equal(state.snapshot().state,'idle');
});

test('only confirmed recognition indicates microphone listening; permission and stopped recording do not',()=>{
 const {state}=fixture();
 for(const phase of ['checking','preparing','starting']){state.voice(phase);assert.equal(state.snapshot().state,'idle',phase);}
 state.voice('listening');assert.equal(state.snapshot().state,'listening');assert.equal(state.snapshot().label,'正在听你说');
 state.voice('holding');assert.equal(state.snapshot().state,'idle','the recognizer has stopped while waiting for release');
 state.voice('transcribing');assert.equal(state.snapshot().state,'thinking');assert.equal(state.snapshot().label,'正在转成文字');
 state.voice('idle');state.input(true);assert.equal(state.snapshot().label,'慢慢写，我在');state.input(false);assert.equal(state.snapshot().state,'idle');
});

test('leaving a room cancels the acknowledgment and ignores late input and provider callbacks',()=>{
 const {state,changes,advance,jobs}=fixture();
 state.begin('one');state.complete('one',{insight:true});state.dispose();const count=changes.length;
 assert.equal(jobs.size,0);state.begin('two');state.chunk('one',true);state.input(true);state.voice('listening');state.visibility(true);state.reduced(false);advance(5000);
 assert.equal(changes.length,count);assert.equal(state.snapshot().disposed,true);assert.equal(state.snapshot().requestId,null);
});
