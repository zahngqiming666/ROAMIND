import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function load(name,wx){const nativeModule={exports:{}};vm.runInNewContext(fs.readFileSync(new URL('../miniprogram/utils/'+name+'.js',import.meta.url),'utf8'),{module:nativeModule,require:n=>load(n.replace('./',''),wx),wx,Intl,Date,console,getApp:()=>wx.__app});return nativeModule.exports;}
function fixture(){
 const store=new Map(),calls=[];let serial=0,role='editor';
 const wx={__app:{globalData:{token:'session-u1',customer:{id:'u1'}}},getStorageSync:k=>store.get(k),setStorageSync:(k,v)=>store.set(k,JSON.parse(JSON.stringify(v))),removeStorageSync:k=>store.delete(k),showModal:o=>o.success({confirm:true})};
 const api={key:()=>`key-${++serial}`,request:async(path,method='GET',body,auth,retry,key,options)=>{calls.push({path,method,body,auth,retry,key,options});if(path==='/me')return {customer:{id:wx.__app.globalData.customer.id}};if(path==='/journeys/j1')return {item:{id:'j1',customer_id:'u2',title:'共同旅程',version:1,timezone:'UTC'},role};if(path.startsWith('/journeys?'))return {items:[{id:'j1',customer_id:'u2',title:'共同旅程',version:1,timezone:'UTC',role}],next_cursor:null};if(path.includes('moments'))return {items:[]};throw Error('Unexpected '+method+' '+path)}};
 const page=load('journeys',wx)('journeys',api);page.data=JSON.parse(JSON.stringify(page.data));page.setData=function(patch){for(const [key,value]of Object.entries(patch)){const parts=key.split('.');let target=this.data;for(const part of parts.slice(0,-1))target=target[part];target[parts.at(-1)]=value}};page.options={};
 return {page,wx,api,calls,store,role:v=>role=v,load:name=>load(name,wx)};
}
const event=(field,value)=>({currentTarget:{dataset:{field}},detail:{value}});
test('native member editor chooses visibility independently and defaults each new Moment private',async()=>{
 const f=fixture(),p=f.page;await p.load();await p.openJourney({currentTarget:{dataset:{id:'j1'}}});p.newMoment();assert.equal(p.data.form.visibility,'private');assert.equal(typeof p.pickVisibility,'function');p.pickVisibility({detail:{value:'members'}});p.input(event('text','仅这条给同行看'));p.setData({offline:true});await p.saveMoment();const row=p.offline().items('moment')[0];assert.equal(row.visibility,'members');assert.equal(row.text,'仅这条给同行看');p.newMoment();assert.equal(p.data.form.visibility,'private');
});
test('viewer cannot open a new Moment in a shared Journey or select it from the composer',async()=>{
 const f=fixture(),p=f.page;f.role('viewer');await p.load();await p.openJourney({currentTarget:{dataset:{id:'j1'}}});p.newMoment();assert.equal(p.data.view,'detail');assert.match(p.data.error,/查看|只读/);
 p.setData({view:'library'});p.newMoment();p.pickJourney({detail:{value:1}});assert.equal(p.draft.journeyId,null);assert.match(p.data.error,/查看|只读/);
});
test('revocation drops remote shared cache, keeps personal originals and retains unsent own content',()=>{
 const f=fixture(),p=f.page;p.setData({accountId:'u1'});const q=p.offline();q.remember('journey',[{id:'j1',customer_id:'u2',version:1,_role:'editor'}]);q.remember('moment',[{id:'other',journey_id:'j1',author_id:'u2',text:'别人的记录',version:1},{id:'own',journey_id:'j1',author_id:'u1',text:'本人原文',original_text:'本人原文',version:1}]);q.enqueue('moment',{text:'未提交的原文',visibility:'members'},{localId:'pending',journeyRef:'j1'});
 assert.equal(typeof q.revokeJourney,'function');q.revokeJourney('j1');assert.equal(q.items('journey').length,0);assert.equal(q.items('moment').some(x=>x.id==='other'),false);assert.equal(q.items('moment').find(x=>x.id==='own').original_text,'本人原文');assert(q.status().jobs.some(x=>x.payload.text==='未提交的原文'&&x.status==='gone'));
 q.remember('moment',[{id:'other',journey_id:'j1',author_id:'u2',text:'迟到响应',version:2}]);assert.equal(q.items('moment').some(x=>x.id==='other'),false);
});
test('offline personal archive does not mix another author cached from a shared timeline',()=>{
 const f=fixture(),p=f.page;p.setData({accountId:'u1',view:'library'});p.offline().remember('moment',[{id:'own',author_id:'u1',text:'我的'}, {id:'other',author_id:'u2',journey_id:'j1',text:'别人的'}]);p.renderLocal();assert.deepEqual(Array.from(p.data.moments,x=>x.id),['own']);
});
test('controller clears revoked remote display and downloads, while a personal original remains available',async()=>{
 const f=fixture(),p=f.page;await p.load();p.offline().remember('moment',[{id:'other',journey_id:'j1',author_id:'u2',text:'撤权的内容',version:1},{id:'own',journey_id:'j1',author_id:'u1',text:'自己的话',version:1}]);let disposed=false,stopped=false;p.mediaManager={stopPlayback:()=>{stopped=true},dispose:()=>{disposed=true}};p.setData({view:'moment',journey:{id:'j1',customer_id:'u2'},selectedMoment:{id:'other',journey_id:'j1',author_id:'u2'},detailMedia:[{path:'private-download'}]});
 f.api.request=async()=>{throw Object.assign(Error('没有权限'),{status:404})};await assert.rejects(p.request('/journeys/j1'),/权限/);assert.equal(disposed,true);assert.equal(stopped,true);assert.equal(p.data.selectedMoment,null);assert.equal(p.data.detailMedia.length,0);assert.equal(p.data.view,'library');assert.equal(p.offline().items('moment')[0].text,'自己的话');
});
test('lost membership queued text can be deliberately copied to a personal Journey without retrying the revoked operation',()=>{
 const f=fixture(),p=f.page;p.setData({accountId:'u1'});const q=p.offline();q.enqueue('moment',{text:'未传到云端的原话',visibility:'members'},{localId:'old-local',journeyRef:'j1',opId:'old-operation'});q.revokeJourney('j1');const localId=q.recoverGone('old-operation','personal');assert(localId);assert.equal(q.items('moment').find(x=>x.local_id===localId).visibility,'private');assert.equal(q.status().jobs[0].journeyRef,'personal');assert.notEqual(q.status().jobs[0].opId,'old-operation');assert.equal(q.status().jobs[0].payload.text,'未传到云端的原话');
});
test('collaboration module exists for explicit online invitations and bilateral identity links',()=>{assert.equal(fs.existsSync(new URL('../miniprogram/utils/journey-collaboration.js',import.meta.url)),true)});
test('invitation retry preserves the mutation key, version and expected owner without pretending offline success',async()=>{
 const f=fixture();let offline=false,fail=true;f.api.request=async(...args)=>{f.calls.push(args);if(fail)throw Error('网络中断');return {item:{id:'invite-1',status:'pending',version:1}}};const c=f.load('journey-collaboration')({api:f.api,getOwner:()=>f.wx.__app.globalData.customer.id,isOffline:()=>offline});
 offline=true;await assert.rejects(c.invite('j1','u2','editor',24),/联网/);assert.equal(f.calls.length,0);offline=false;await assert.rejects(c.invite('j1','u2','editor',24),/网络/);const remounted=f.load('journey-collaboration')({api:f.api,getOwner:()=>f.wx.__app.globalData.customer.id,isOffline:()=>false});fail=false;await remounted.invite('j1','u2','editor',24);assert.equal(f.calls[0][4],false);assert.equal(f.calls[0][5],f.calls[1][5]);assert.equal(f.calls[1][6].owner,'u1');assert.equal(f.calls[1][2].target_customer_id,'u2');await c.respond('invite-1','decline',4);assert.equal(f.calls.at(-1)[2].version,4);assert.match(f.calls.at(-1)[0],/invite-1\/decline$/);
});
test('a late collaboration response from another session never becomes an accepted invitation',async()=>{
 const f=fixture();let release;f.api.request=()=>new Promise(resolve=>release=resolve);const c=f.load('journey-collaboration')({api:f.api,getOwner:()=>f.wx.__app.globalData.customer.id,isOffline:()=>false});const result=c.respond('i1','accept',1);f.wx.__app.globalData.customer.id='u2';release({item:{id:'i1',status:'accepted'}});await assert.rejects(result,/账号/);
});
test('account association uses separate known-member request and mutual response APIs',async()=>{
 const f=fixture();f.api.request=async(...args)=>{f.calls.push(args);return {item:{id:'c1'}}};const c=f.load('journey-collaboration')({api:f.api,getOwner:()=>f.wx.__app.globalData.customer.id,isOffline:()=>false});await c.createCompanion('j1','妈妈','u2',48);assert.equal(f.calls[0][0],'/journeys/j1/companions');assert.equal(f.calls[0][2].name,'妈妈');assert.equal(f.calls[0][2].target_customer_id,'u2');await c.companionAction('c1','accept',2);assert.equal(f.calls.at(-1)[0],'/journey-companions/c1/accept');assert.equal(f.calls.at(-1)[2].version,2);
});
test('native member panel sends a target invitation only after ACK and keeps pending distinct from membership',async()=>{
 const f=fixture(),p=f.page;await p.load();await p.openJourney({currentTarget:{dataset:{id:'j1'}}});p.setData({role:'owner',inviteTarget:'u3',inviteRole:'viewer',inviteHours:24});let sent=0;p.collaboration=()=>({invite:async(j,target,role,hours)=>{assert.equal(j,'j1');assert.equal(target,'u3');assert.equal(role,'viewer');assert.equal(hours,24);sent++;return {item:{id:'i1',status:'pending',version:1,target_customer_id:target}}}});
 assert.equal(typeof p.sendInvitation,'function');await p.sendInvitation();assert.equal(sent,1);assert.match(p.data.notice,/等待.*接受/);assert.equal(p.data.invitations[0].status,'pending');assert.equal(p.data.members.length,0);
 p.setData({offline:true,notice:''});await p.sendInvitation();assert.equal(sent,1);assert.match(p.data.error,/联网/);assert.equal(p.data.notice,'');
});
test('non-owner cannot manage another member and an owner cannot leave an ownerless container',async()=>{
 const f=fixture(),p=f.page;await p.load();p.setData({journey:{id:'j1'},role:'viewer',members:[{id:'m2',customer_id:'u2',role:'editor',version:3}]});assert.equal(typeof p.removeMember,'function');await p.removeMember({currentTarget:{dataset:{id:'m2'}}});assert.match(p.data.error,/创建者|所有者/);p.setData({role:'owner',error:''});await p.leaveJourney();assert.match(p.data.error,/创建者|删除容器/);
});
test('rejoining reopens only the Journey access gate and preserves genuine personal deletion tombstones',()=>{
 const f=fixture(),p=f.page;p.setData({accountId:'u1'});const q=p.offline();q.remember('journey',[{id:'j1',customer_id:'u2',version:1}]);q.remember('moment',[{id:'deleted-own',author_id:'u1',journey_id:'j1',version:1}]);q.invalidate('moment','deleted-own');q.revokeJourney('j1');q.remember('journey',[{id:'j1',customer_id:'u2',version:2}]);assert.equal(q.items('journey').length,0);q.authorizeJourney('j1');q.remember('journey',[{id:'j1',customer_id:'u2',version:2}]);q.remember('moment',[{id:'deleted-own',author_id:'u1',journey_id:'j1',version:2}]);assert.equal(q.items('journey')[0].id,'j1');assert.equal(q.items('moment').length,0);
});
test('revocation epoch rejects a late successful shared read even after another invitation was accepted',async()=>{
 const f=fixture(),p=f.page;await p.load();let release;f.api.request=()=>new Promise(resolve=>release=resolve);const pending=p.request('/moments/other');p.revokeAccess('j1');p.offline().authorizeJourney('j1');release({item:{id:'other',author_id:'u2',journey_id:'j1',text:'旧权限在途响应'}});await assert.rejects(pending,/权限|访问/);
});
test('409 copy starts private rather than inheriting the source member visibility',async()=>{
 const f=fixture(),p=f.page;p.setData({accountId:'u1'});const q=p.offline();f.api.request=async path=>{if(path==='/me')return {customer:{id:'u1'}};if(path==='/journeys/sync')throw Object.assign(Error('版本冲突'),{status:409});return {item:{id:'m1',author_id:'u1',journey_id:'j1',version:2,text:'云端',visibility:'members'}}};q.enqueue('moment',{text:'本机',version:1,visibility:'members'},{localId:'m1',serverId:'m1',journeyRef:'j1',opId:'conflict'});await q.sync();q.resolve('conflict','copy');assert.equal(q.status().jobs[0].payload.visibility,'private');
});
test('another native page revoking then reauthorizing access invalidates the first page in-flight read',async()=>{
 const f=fixture(),p=f.page;await p.load();let release;f.api.request=()=>new Promise(resolve=>release=resolve);const old=p.request('/moments/other');const second=f.load('journey-offline')({api:f.api,getOwner:()=> 'u1',media:()=>({})});second.revokeJourney('j1');second.authorizeJourney('j1');release({item:{id:'other',author_id:'u2',journey_id:'j1'}});await assert.rejects(old,/访问|权限/);
});
test('an expired invitation rejection does not mark it accepted or authorize its Journey',async()=>{
 const f=fixture(),p=f.page;await p.load();p.setData({view:'invitations',invitations:[{id:'expired',journey_id:'locked',status:'pending',version:1,target_customer_id:'u1'}]});p.collaboration=()=>({respond:async()=>{throw Object.assign(Error('邀请已过期'),{status:409})}});await p.invitationAction({currentTarget:{dataset:{id:'expired',action:'accept'}}});assert.equal(p.data.invitations[0].status,'pending');assert.match(p.data.error,/过期/);assert.equal(p.offline().items('journey').some(x=>x.id==='locked'),false);assert.equal(p.data.notice,'');
});
test('a formerly shared Moment changed to private clears its open content after an authoritative 404',async()=>{
 const f=fixture(),p=f.page;await p.load();p.offline().remember('moment',[{id:'hidden-now',author_id:'u2',journey_id:'j1',text:'过去共享的内容',version:1}]);p.setData({view:'moment',selectedMoment:{id:'hidden-now',author_id:'u2',text:'过去共享的内容'},detailMedia:[{path:'download'}]});f.api.request=async()=>{throw Object.assign(Error('无法读取'),{status:404})};await assert.rejects(p.request('/moments/hidden-now'));assert.equal(p.data.selectedMoment,null);assert.equal(p.data.detailMedia.length,0);assert.equal(p.offline().items('moment').length,0);
});
