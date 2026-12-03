import {connect,sleep} from './device-cdp.mjs';
const q=await connect();
try{
 const screen=(name)=>q.shot(name);
 await screen('01-回忆首页');
 const pt=await q.evaluate('(()=>{const r=liteAdd.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()');
 await q.call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pt]});await screen('01b-金属键按下');
 await q.call('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});await sleep(250);
 await q.tap('[data-area="service"]');await screen('02-在地行家');
 await q.tap('[data-svc-project="stay"]');await screen('03-住宿选址');await q.tap('[data-place-id="dianxi"]');await q.tap('[data-svc-offer]');await screen('04-住宿详情');await q.tap('#ltClose');
 await q.tap('[data-area="tour"]');await screen('05-旅行社线路');await q.tap('[data-tour="lake-story"]');await screen('06-线路图文详情');await q.tap('#ltClose');
 await q.tap('#liteAdd');await screen('07-记录片刻');await q.tap('#ltClose');await q.tap('[data-area="memory"]');await q.tap('[data-rm-library]');await screen('08-手账书架');
 await q.tap('[data-jr-open-book="dianxi"]');await sleep(1000);await screen('09-摊开手账');await q.tap('[data-jr-play="video"]');await screen('10-手账内播放视频');
 const media=await q.evaluate('[...document.querySelectorAll("video")].find(v=>!v.paused)?.currentTime');if(!(media>0))throw Error('Video clock did not advance');
 console.log('Reader video:',media);await q.tap('[data-rr-menu]');await q.tap('[data-client-edition]');await screen('11-接收方封面');
 await q.tap('[data-wxf-open]');await screen('12-接收方书页');await q.tap('[data-wxf-play="video"]');await sleep(850);
 console.log('Recipient video:',await q.evaluate('document.querySelector("#wxfReader video").currentTime'));
 await q.tap('[data-wxf-copy]');await screen('13-复制行程回执');await q.tap('[data-wxf-open-own]');await screen('14-我复制的行程');
 console.log('Copied:',await q.evaluate('({name:main.querySelector("h1")?.textContent,days:main.querySelectorAll("[data-it-day]").length,items:main.querySelectorAll("[data-it-entry]").length})'),q.errors);
 if(q.errors.length)throw Error(q.errors.join('; '));
}finally{q.close()}
