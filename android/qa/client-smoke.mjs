import {execFileSync} from 'node:child_process';
import {connect,sleep,adb,device} from './device-cdp.mjs';
const q=await connect();
try{
 const screen=(name)=>q.shot(name);
 await screen('01-回忆首页');
 const shell=(...args)=>execFileSync(adb,['-s',device,'shell',...args],{encoding:'utf8'});
 shell('uiautomator','dump','--compressed','/data/local/tmp/roamind-app.xml');
 const node=shell('cat','/data/local/tmp/roamind-app.xml').match(/<node[^>]*class="android\.webkit\.WebView"[^>]*>/)?.[0];
 const bounds=node?.match(/bounds="\[(\d+),(\d+)\]/);
 if(!bounds)throw Error('Cannot locate the device WebView');
 const [cx,cy]=await q.evaluate('(()=>{const r=liteAdd.getBoundingClientRect();return[(r.x+r.width/2)*devicePixelRatio,(r.y+r.height/2)*devicePixelRatio]})()');
 const point=[String(Math.round(cx+Number(bounds[1]))),String(Math.round(cy+Number(bounds[2])))];
 shell('input','touchscreen','motionevent','DOWN',...point);
 try{
   await sleep(180);
   if(!await q.evaluate('liteAdd.matches(":active")&&getComputedStyle(liteAdd,"::before").transform==="matrix(1, 0, 0, 1, 0, 1)"'))throw Error('Android did not depress the record key');
   await screen('01b-金属键按下');
 }finally{shell('input','touchscreen','motionevent','UP',...point)}
 await sleep(250);if(await q.evaluate('panel.open'))await q.tap('#ltClose');
 await q.tap('[data-area="service"]');await screen('02-在地行家');
 await q.tap('[data-svc-project="stay"]');await screen('03-住宿选址');await q.tap('[data-place-id="dianxi"]');await q.tap('[data-svc-offer]');await screen('04-住宿详情');await q.tap('#ltClose');
 await q.tap('[data-area="tour"]');await screen('05-旅行社线路');await q.tap('[data-tour="lake-story"]');await screen('06-线路图文详情');await q.tap('#ltClose');
 await q.tap('#liteAdd');await screen('07-记录片刻');await q.tap('#ltClose');await q.tap('[data-area="memory"]');await q.tap('#ltTabs :is([data-view=books],[data-rm-scope=book])');await screen('08-手账书架');
 await q.tap('[data-jr-open-book="dianxi"]');await sleep(1000);await screen('09-摊开手账');await q.tap('[data-jr-play="video"]');await screen('10-手账内播放视频');
 const media=await q.evaluate('[...document.querySelectorAll("video")].find(v=>!v.paused)?.currentTime');if(!(media>0))throw Error('Video clock did not advance');
 console.log('Reader video:',media);await q.tap('[data-rr-menu]');await q.tap('[data-client-edition]');await screen('11-接收方封面');
 await q.tap('[data-wxf-open]');await screen('12-接收方书页');await q.tap('[data-wxf-play="video"]');await sleep(850);
 console.log('Recipient video:',await q.evaluate('document.querySelector("#wxfReader video").currentTime'));
 await q.tap('[data-wxf-copy]');
 if(await q.evaluate('!!document.querySelector("[data-wxf-open-own]")')){
   await screen('13-复制行程回执');
   await q.tap('[data-wxf-open-own]');
 }
 if(!await q.evaluate('!!main.querySelector(".it-pane")'))throw Error('Copy or reopen did not reach the saved itinerary');
 await screen('14-我复制的行程');
 const scroll=await q.evaluate(`(()=>{const pane=main.querySelector('.it-pane'),dock=document.querySelector('#liteDock');
   const box=pane.getBoundingClientRect(),bar=dock.getBoundingClientRect();
   return {height:pane.clientHeight,total:pane.scrollHeight,bottom:box.bottom,bar:bar.top,x:(box.left+box.width*.55)*devicePixelRatio,y1:(box.bottom-22)*devicePixelRatio,y2:(box.top+24)*devicePixelRatio};})()`);
 if(scroll.bottom>scroll.bar+1)throw Error('Copied itinerary extends below the bottom navigation');
 if(scroll.total>scroll.height+2){
   const x=String(Math.round(scroll.x+Number(bounds[1])));
   shell('input','swipe',x,String(Math.round(scroll.y1+Number(bounds[2]))),x,String(Math.round(scroll.y2+Number(bounds[2]))),'350');
   await sleep(350);
   if(!await q.evaluate("main.querySelector('.it-pane').scrollTop>0"))throw Error('Copied itinerary did not respond to a vertical swipe');
 }
 console.log('Copied:',await q.evaluate('({name:main.querySelector("h1")?.textContent,days:main.querySelectorAll("[data-it-day]").length,items:main.querySelectorAll("[data-it-entry]").length})'),q.errors);
 if(q.errors.length)throw Error(q.errors.join('; '));
}finally{q.close()}
