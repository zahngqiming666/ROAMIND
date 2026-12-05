import test from 'node:test';
import assert from 'node:assert/strict';
import {renderProfileTravel,renderProfileTravelPage,isProfileTravelPage,profileTravelAction,profileTravelSubmit} from '../web/profile-travel.js';
import {initJourneyMedia} from '../web/journey-media.js';
import {appHeader,profilePage} from '../web/app-shell.js';
import {serviceGateway,tourBrowse} from '../web/editorial-pages.js';

let sequence=0;
function context(api){
 const calls=[],C={state:{me:{customer:{id:'profile-test-'+(++sequence),name:'旅人 <林>'}},config:{}},esc:value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),needLogin:()=>'<a href="#login">登录</a>',api:async(...args)=>{calls.push(args);return api(...args);},toast:()=>{},dialog:()=>{},render:async()=>{}};
 initJourneyMedia(C);return {C,calls};
}
async function withHash(hash,run){const previous=globalThis.location;globalThis.location={hash};try{return await run();}finally{if(previous===undefined)delete globalThis.location;else globalThis.location=previous;}}
const event=(action,extra={})=>({dataset:{action,...extra}});
const journey=(id,title='南方的旅行')=>({id,title,destination:'大理',visible_moment_count:0,cover_media:[]});

test('profile counts use the full server collection and safely render authorized media',async()=>withHash('#profile',async()=>{
 const {C}=context(async path=>path==='/journey-profile'?{journey_count:125,treasure_count:52}:{items:[{...journey('journey <one>','<script>trip</script>'),visible_moment_count:3,cover_media:[{id:'media"<id>'}]},...Array.from({length:23},(_,i)=>journey('other-'+i))],next_cursor:'next'});
 const html=await profilePage(C);
 assert.match(html,/<strong>125<\/strong> 段旅行/);assert.match(html,/<strong>52<\/strong> 份珍藏/);
 assert.match(html,/旅人 &lt;林&gt;/);assert.match(html,/&lt;script&gt;trip&lt;\/script&gt;/);assert.doesNotMatch(html,/<script>|粉丝|正在关注/);
 assert.match(html,/data-media-id="media&quot;&lt;id&gt;"/);assert.match(html,/3 个片刻/);assert.match(html,/<a href="#assistant"><img src="\/brand\/youxin-ai\.svg" alt=""><span>旅行助手<\/span><\/a>/);assert.doesNotMatch(html.replace(/<img[^>]*data-profile-avatar[^>]*>/g,'').replace(/<img src="(?:\/travel-icons\/(?:calendar|bell|van)\.png|\/brand\/youxin-ai\.svg)" alt="">/g,''),/<img[^>]*src=/);
 assert.match(html,/href="#memories">我的回忆/);assert.match(html,/href="#profile\?view=ours" aria-label="分享与同行"/);assert.doesNotMatch(html,/>我们的回忆</);assert.match(html,/data-action="pt-edit-profile"/);assert.match(html,/href="#profile-settings" aria-label="设置"/);assert.match(html,/data-action="pt-open-appearance"/);assert.match(html,/data-action="pt-more"/);assert.match(html,/data-journey-screen="profile"/);assert.doesNotMatch(html,/pt-toolbar|pt-brand-search/);
 assert.doesNotMatch(appHeader('profile',C.state),/yx-topbar/);
}));

test('zero and unavailable counts are distinct; a failed list never invents an empty collection',async()=>withHash('#profile',async()=>{
 const {C}=context(async path=>{if(path==='/journey-profile')return {journey_count:0,treasure_count:0};return {items:[],next_cursor:null};});
 let html=await renderProfileTravel(C);assert.match(html,/<strong>0<\/strong> 段旅行/);assert.match(html,/新的旅行/);assert.match(html,/从一段旅行开始/);
 C.api=async()=>{throw new Error('当前离线，稍后重试');};html=await renderProfileTravel(C);
 assert.match(html,/<strong>—<\/strong> 段旅行/);assert.match(html,/数量暂时无法读取/);assert.match(html,/当前离线，稍后重试/);assert.match(html,/role="alert"/);assert.doesNotMatch(html,/从一段旅行开始|pt-add-card/);
}));

test('load more preserves the visible window while following real server cursors',async()=>withHash('#profile',async()=>{
 const {C,calls}=context(async path=>path==='/journey-profile'?{journey_count:50,treasure_count:0}:path.includes('cursor=second')?{items:Array.from({length:24},(_,i)=>journey('second-'+i)),next_cursor:'third'}:{items:Array.from({length:24},(_,i)=>journey('first-'+i)),next_cursor:'second'});
 let html=await renderProfileTravel(C);assert.equal((html.match(/<article class="pt-card"/g)||[]).length,24);
 C.render=async()=>{html=await renderProfileTravel(C);};await profileTravelAction(event('pt-more',{list:'journeys'}),C);
 assert.equal((html.match(/<article class="pt-card"/g)||[]).length,48);assert.ok(calls.some(([path])=>path==='/journeys?limit=24&cursor=second'));
 // A later ordinary render retains the expanded window.
 html=await renderProfileTravel(C);assert.equal((html.match(/<article class="pt-card"/g)||[]).length,48);
}));

test('later-page failure retains real loaded items and exposes a retry',async()=>withHash('#profile',async()=>{
 const {C}=context(async path=>{if(path==='/journey-profile')return {journey_count:40,treasure_count:0};if(path.includes('cursor='))throw new Error('下一页暂时无法读取');return {items:Array.from({length:24},(_,i)=>journey('first-'+i)),next_cursor:'second'};});
 await renderProfileTravel(C);let html;C.render=async()=>{html=await renderProfileTravel(C);};await profileTravelAction(event('pt-more',{list:'journeys'}),C);
 assert.equal((html.match(/<article class="pt-card"/g)||[]).length,24);assert.match(html,/下一页暂时无法读取/);assert.match(html,/data-action="pt-retry"/);
}));

test('treasure picker posts the chosen Journey and removes only its versioned private bookmark',async()=>withHash('#profile?tab=treasures',async()=>{
 let saved=false;
 const {C,calls}=context(async(path,method,body)=>{
  if(method==='POST'){assert.deepEqual(body,{journey_id:'j1'});saved=true;return {item:{id:'t1'}};}
  if(method==='DELETE'){assert.deepEqual(body,{version:4});saved=false;return {deleted:true};}
  if(path==='/journey-profile')return {journey_count:1,treasure_count:saved?1:0};
  if(path.startsWith('/journey-treasures'))return {items:saved?[{id:'t1',version:4,journey_id:'j1',journey:journey('j1')}]:[],total:saved?1:0,next_cursor:null};
  return {items:[journey('j1')],next_cursor:null};
 });
 let html=await renderProfileTravel(C);C.render=async()=>{html=await renderProfileTravel(C);};
 await profileTravelAction(event('pt-pick'),C);assert.match(html,/选择一段旅行/);assert.match(html,/data-action="pt-save" data-id="j1"/);
 await profileTravelAction(event('pt-save',{id:'j1'}),C);assert.match(html,/<strong>1<\/strong> 份珍藏/);assert.match(html,/data-action="pt-remove" data-id="t1" data-version="4"/);assert.match(html,/只对你可见/);
 await profileTravelAction(event('pt-remove',{id:'t1',version:'4'}),C);assert.match(html,/<strong>0<\/strong> 份珍藏/);
 assert.ok(calls.some(([path,method])=>path==='/journey-treasures/t1'&&method==='DELETE'));assert.ok(!calls.some(([path,method])=>path.startsWith('/journeys/')&&method==='DELETE'));
 assert.equal(await profileTravelAction(event('tc-city-revoke'),C),false);assert.equal(await profileTravelSubmit({},C),false);
}));

test('settings keep account preferences while profile retains business entries outside settings',async()=>withHash('#profile',async()=>{
 const {C}=context(async path=>path==='/me/deletion'?{request:null,can_cancel:false,retention_notice:'必要交易最小保留',support_phone:''}:{items:[]});C.state.me.staff={roles:['admin']};C.state.config.local_dev=true;
 const html=await renderProfileTravelPage(C,'profile-settings');
 assert.ok(html.includes('href="#privacy"'));const profile=await renderProfileTravel(C);
 for(const route of ['journey-services','travel-records','trips','service-orders','tour-records','messages','tickets','reviews','my-discoveries','rewards','media-library','service-provider','journey-share-moderation','admin','profile-support']){assert.ok(!html.includes('href="#'+route+'"'),route+' must stay outside settings');assert.ok(profile.includes('href="#'+route+'"'),route+' remains reachable');}
 assert.doesNotMatch(html,/回忆与年度|旅行助手|服务问题与投诉/);assert.match(html,/data-appearance-choice="system"/);
 assert.match(html,/data-action="tc-city-revoke"/);assert.match(html,/本地开发身份/);assert.match(html,/客户编号/);
 assert.match(html,/data-action="logout"/);assert.match(html,/15 天等待期/);assert.match(html,/必要交易最小保留/);assert.doesNotMatch(html,/href="tel:/);
}));

test('account switches reject late results and stale actions before they can leak or mutate',async()=>withHash('#profile',async()=>{
 let release;const wait=new Promise(resolve=>{release=resolve;});
 const {C,calls}=context(async path=>{await wait;return path==='/journey-profile'?{journey_count:99,treasure_count:1}:{items:[journey('private-old-owner')]};});
 const pending=renderProfileTravel(C),previous=C.state.me.customer.id;C.state.me={customer:{id:'new-owner',name:'另一位旅行者'}};release();
 await assert.rejects(pending,/账号已变化/);const before=calls.length;
 await assert.rejects(profileTravelAction({...event('pt-save',{id:'private-old-owner'}),closest:()=>({dataset:{profileOwner:previous}})},C),/账号已变化/);
 assert.equal(calls.length,before);
 C.api=async path=>path==='/journey-profile'?{journey_count:0,treasure_count:0}:{items:[]};const html=await renderProfileTravel(C);assert.doesNotMatch(html,/private-old-owner/);assert.match(html,/另一位旅行者/);
}));

test('sign-out clears account state and does not request private data',async()=>{
 const {C,calls}=context(async()=>{throw new Error('should not fetch');});C.state.me=null;
 const html=await renderProfileTravel(C);assert.match(html,/href="#login"/);assert.equal(calls.length,0);
});

test('shared memories expose actual collaboration and sharing destinations',async()=>withHash('#profile?view=ours',async()=>{
 const {C}=context(async path=>path==='/journey-profile'?{journey_count:0,treasure_count:0}:{items:[]});const html=await renderProfileTravel(C);
 for(const route of ['journey-invites','journeys','journey-shares'])assert.ok(html.includes('href="#'+route+'"'));
 assert.match(html,/aria-labelledby="pt-ours-title"/);assert.doesNotMatch(html,/class="pt-tabs"/);
}));

test('unified orders preserve chronological server order, exact filters, and legacy detail actions',async()=>withHash('#my-orders?kind=services',async()=>{
 const {C,calls}=context(async()=>({items:[{id:'legacy',source:'orders',kind:'services',title:'定制旅程 <订单>',price_cents:10050,status:'confirmed',created_at:'2026-11-07T02:00:00Z',web_route:'#travel-records'},{id:'service',source:'service_bookings',kind:'services',title:'旅拍',price_cents:null,status:'pending',created_at:'2026-11-06T02:00:00Z',web_route:'#service-order/service'}],next_cursor:null}));
 const html=await renderProfileTravelPage(C,'my-orders');assert.ok(isProfileTravelPage('my-orders'));assert.ok(isProfileTravelPage('profile-settings'));
 assert.equal(calls[0][0],'/journey-orders?kind=services&limit=24');assert.ok(html.indexOf('定制旅程 &lt;订单&gt;')<html.indexOf('旅拍'));
 assert.match(html,/data-action="order" data-id="legacy"/);assert.match(html,/href="#service-order\/service"/);assert.match(html,/¥100.50/);assert.match(html,/金额待确认/);assert.match(html,/href="#my-orders\?kind=services" aria-current="page"/);
}));

async function withFormData(run){const Previous=globalThis.FormData;globalThis.FormData=class{constructor(form){this.values=form.values;}get(key){return this.values[key]??null;}has(key){return key in this.values;}};try{return await run();}finally{globalThis.FormData=Previous;}}
test('profile editing saves the actual server name and checks the original account',async()=>withFormData(async()=>{
 const {C,calls}=context(async(path,method,body)=>{assert.equal(path,'/me/profile');assert.equal(method,'PATCH');assert.deepEqual(body,{name:'新昵称'});return {customer:{name:'新昵称'}};});
 const form={id:'pt-profile-form',dataset:{owner:C.state.me.customer.id},values:{name:' 新昵称 '}};
 assert.equal(await profileTravelSubmit(form,C),true);assert.equal(C.state.me.customer.name,'新昵称');assert.equal(calls.length,1);
 form.values.name='a'.repeat(81);await assert.rejects(profileTravelSubmit(form,C),/1–80/);assert.equal(calls.length,1);
 form.dataset.owner='old-owner';await assert.rejects(profileTravelSubmit(form,C),/账号已变化/);
}));

test('deletion reasons do not create support requests and a pending request is explicitly cancellable',async()=>withHash('#profile-settings',()=>withFormData(async()=>{
 const pending={request:{id:'delete-1',version:2,status:'pending',delete_after:'2026-11-22T04:00:00Z'},can_cancel:true,retention_notice:'必要交易最小保留',support_phone:''};
 const {C,calls}=context(async()=>pending),form={id:'pt-deletion-form',dataset:{owner:C.state.me.customer.id},values:{confirm:'注销账号',reason:'mood'}};
 await profileTravelSubmit(form,C);assert.deepEqual(calls[0],['/me/deletion','POST',{confirm:'注销账号',reason:'mood'}]);assert.ok(!calls.some(([path])=>path==='/tickets'));
 const html=await renderProfileTravelPage(C,'profile-settings');assert.match(html,/注销申请已登记/);assert.match(html,/data-action="pt-cancel-deletion" data-version="2"/);assert.match(html,/必要交易最小保留/);
 await profileTravelAction(event('pt-cancel-deletion',{version:'2'}),C);assert.ok(calls.some(([path,method,body])=>path==='/me/deletion/cancel'&&method==='POST'&&body.version===2));
}))); 

test('a failed support submission stays a failure rather than claiming delivered',async()=>withFormData(async()=>{
 const {C}=context(async()=>{const e=new Error('当前没有可接待的客服');e.status=503;throw e;});let notified=false;C.toast=()=>{notified=true;};
 await assert.rejects(profileTravelSubmit({id:'pt-support-form',dataset:{owner:C.state.me.customer.id},values:{category:'complaint',description:'预约没有得到回复'}},C),/没有可接待/);assert.equal(notified,false);
}));

test('persistent service and tour searches use existing real query APIs and preserve filters',async()=>withHash('#services?q=旅拍',async()=>{
 const calls=[],C={esc:value=>String(value??''),icon:()=>'',money:String,api:async path=>{calls.push(path);return {items:[],total:0};}};
 const html=await serviceGateway(C);assert.equal(calls[0],'/catalog/search?q=%E6%97%85%E6%8B%8D');assert.match(html,/rm-discovery-top/);assert.match(html,/id="pt-service-search"/);assert.match(html,/暂时没有符合条件/);
 globalThis.location.hash='#tours?q=湖泊&destination=大理&budget_cents=100000';const tours=await tourBrowse(C);assert.match(tours,/id="pt-tour-search"/);assert.match(tours,/name="budget"[^>]*value="1000"/);
 await withFormData(async()=>{await profileTravelSubmit({id:'pt-tour-search',values:{q:'山谷'}},{render:async()=>{}});});
 const q=new URLSearchParams(globalThis.location.hash.split('?')[1]);assert.equal(q.get('q'),'山谷');assert.equal(q.get('destination'),'大理');assert.equal(q.get('budget_cents'),'100000');
}));

test('assistant bubble uses only a supplied true unread count',()=>{
 const empty=appHeader('moments',{});assert.match(empty,/游心 · 搜索记录/);assert.doesNotMatch(empty,/sx-assistant-unread|m14 1-12 15/);
 const unread=appHeader('moments',{assistantUnreadCount:3});assert.match(unread,/有 3 条未读消息/);assert.match(unread,/class="sx-assistant-unread"/);
});
