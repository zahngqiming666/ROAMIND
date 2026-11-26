import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdir,mkdtemp,writeFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url));
const tempBase=process.env.ROAMIND_TEST_ROOT||path.join(root,'work');
await mkdir(tempBase,{recursive:true});
const dir=await mkdtemp(path.join(tempBase,'native-journey-'));
const port=Number(process.env.NATIVE_JOURNEY_TEST_PORT||47858);
const probe=createServer();await new Promise((yes,no)=>probe.once('error',no).listen(port,'127.0.0.1',yes));
await new Promise(yes=>probe.close(yes));
const child=spawn(process.execPath,['server/local.mjs','--production'],{cwd:root,windowsHide:true,env:{...process.env,PORT:String(port),LISTEN_HOST:'127.0.0.1',LOCAL_ACCOUNT_ENABLED:'true',DATABASE_PATH:path.join(dir,'db.sqlite'),PRIVATE_STORAGE_PATH:path.join(dir,'media')},stdio:['ignore','pipe','pipe']});
const base='http://127.0.0.1:'+port+'/api/v1',checks=[];
async function call(who,method,route,data,expected=200,op=crypto.randomUUID()){
 const response=await fetch(base+route,{method,headers:{'Content-Type':'application/json',...(who?{Authorization:'Bearer '+who.token}:{}),'Idempotency-Key':op},body:method==='GET'?undefined:JSON.stringify(data||{})});
 const payload=await response.json();
 assert.equal(response.status,expected,method+' '+route+' '+(payload.error?.message||''));return payload;
}
try{
 let ready=false;for(let i=0;i<80;i++){try{if((await fetch(base+'/health')).ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,100))}
 assert.ok(ready,'local server started');
 const register=username=>call(null,'POST','/auth/register',{username,password:crypto.randomUUID()});
 const owner=await register('native-owner'),guest=await register('native-guest');
 const get=(u,p)=>call(u,'GET',p),post=(u,p,b)=>call(u,'POST',p,b);
 const j=(await post(owner,'/journeys',{title:'测试私密旅程'})).item;
 const personal=(await post(owner,'/journeys/'+j.id+'/moments',{text:'PRIVATE_CANARY_ONLY_OWNER'})).item;
 const members='/journeys/'+j.id+'/members',inviteRoute='/journeys/'+j.id+'/invitations';
 const invite=async()=>{const r=(await post(owner,inviteRoute,{target_customer_id:guest.customer.id,role:'editor',expires_in_hours:48})).item;const received=(await get(guest,'/journey-invitations?direction=received')).items;assert.ok(received.some(x=>x.id===r.id));await post(guest,'/journey-invitations/'+r.id+'/accept',{version:r.version});return (await get(guest,members)).self_member;};
 let member=await invite();assert.equal(member.role,'editor');
 await call(guest,'GET','/moments/'+personal.id,null,404);
 await call(owner,'PATCH',members+'/'+member.id,{version:member.version,role:'viewer'});
 member=(await get(guest,members)).self_member;assert.equal(member.role,'viewer');
 await post(guest,'/journeys/'+j.id+'/leave',{version:member.version});await call(guest,'GET',members,null,404);
 member=await invite();await call(owner,'DELETE',members+'/'+member.id,{version:member.version});await call(guest,'GET',members,null,404);
 checks.push('真实独立账号、定向邀请/接受、私有片刻不可读、角色变更、退出、撤权');
 const plan={title:'作者的路线',destination:'大理',duration_days:2,stops:[{key:'item-a',day:1,title:'测试地点',note:'路线参考',place:{name:'测试点'}}]};
 const p=(await call(owner,'PUT','/journeys/'+j.id+'/plan',{version:0,plan})).item;
 const share=(await post(owner,'/journeys/'+j.id+'/plan/shares',{title:'演示计划分享',scope:'link'})).item;
 const sp=await post(owner,'/journey-shares/'+share.id+'/preview',{version:share.version});
 const pub=await post(owner,'/journey-shares/'+share.id+'/publish',{version:sp.item.version,preview_hash:sp.preview_hash});
 const template='/published-journeys/'+pub.token+'/copy-template',auth='/journey-shares/'+share.id+'/copy-template';
 await call(guest,'GET',template,null,404);
 const s=await post(owner,auth+'/preview',{plan_version:p.version,selection:{include:['title','destination'],stop_keys:['item-a']}});
 await post(owner,auth+'/allow',{template_id:s.item.id,version:s.item.version,preview_hash:s.preview_hash,confirm_public_plan:true});
 const allowed=(await get(guest,template)).view;assert.ok(!JSON.stringify(allowed).includes('PRIVATE_CANARY'));
 const draft={...allowed.plan,title:'我的新计划',start_date:'2030-04-01',end_date:'2030-04-02'};
 const preview=await post(guest,'/journey-copies/preview',{token:pub.token,template_version:allowed.template_version,plan:draft});
 const payload={preview_id:preview.preview_id,preview_hash:preview.preview_hash,client_id:crypto.randomUUID()},op=crypto.randomUUID();
 const saved=await call(guest,'POST','/journey-copies/confirm',payload,200,op);
 const retried=await call(guest,'POST','/journey-copies/confirm',payload,200,op);
 assert.equal(saved.item.id,retried.item.id);
 const detail=await get(guest,'/journeys/'+saved.item.id+'/plan');
 assert.equal(detail.item.plan.title,'我的新计划');assert.equal(detail.item.visibility,'private');assert.equal(detail.item.plan.start_date,'2030-04-01');
 assert.equal((await get(guest,'/journeys/'+saved.item.id+'/moments')).items.length,0);
 assert.equal((await get(guest,'/me/orders')).items.length,0);
 checks.push('未授权复制被拒、读取白名单、客户调整名称日期、创建前预览、确认和重试仅一份私有计划、无片刻和订单');
 const reports=path.join(root,'deliverables','reports');await mkdir(reports,{recursive:true});
 await writeFile(path.join(reports,'android-journey-http.json'),JSON.stringify({scope:'原生流程对应的生产模式 loopback HTTP API；不代表逐步设备 UI 验收',passed:true,checks},null,2));
 console.log('PASS',checks.join('\nPASS '));
}finally{if(child.exitCode==null){const exit=once(child,'exit');child.kill();await exit;}}

