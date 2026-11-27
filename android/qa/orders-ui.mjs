import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync, spawn} from 'node:child_process';
import {createHash, randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const scratch = path.resolve(process.env.ROAMIND_QA_WORK || path.join(root, 'work/android-orders-ui'));
const adb = process.env.ANDROID_QA_ADB || 'adb';
const serial = process.env.ANDROID_QA_SERIAL || 'emulator-5582';
const device = (...args) => execFileSync(adb, ['-s', serial, ...args], {encoding:'utf8', timeout:35000});
const sh = (...args) => device('shell', ...args);
assert.match(serial, /^emulator-/);
const avd=sh('getprop','ro.boot.qemu.avd_name').trim();
assert.ok(['roamind-test','roamind-203-market-qa'].includes(avd),'需要游心隔离验收模拟器');
const testUser=process.env.ANDROID_QA_USER || sh('am','get-current-user').trim();
assert.equal(sh('am','get-current-user').trim(),testUser);
assert.match(testUser,/^\d+$/);
fs.mkdirSync(scratch, {recursive:true});
const id = randomUUID().slice(0,8);
const env = {...process.env, PORT:'14318', DATABASE_PATH:path.join(scratch,'travel-'+id+'.sqlite'),
    PRIVATE_STORAGE_PATH:path.join(scratch,'travel-media-'+id), AI_MODEL_ENABLED:'false'};
const fd = fs.openSync(path.join(scratch,'travel-'+id+'.log'),'w');
const server = spawn(process.execPath,['server/local.mjs'],{cwd:root,env,windowsHide:true,stdio:['ignore',fd,fd]});
const wait = n => new Promise(resolve => setTimeout(resolve,n));
const checks = [];
const pass = msg => { checks.push(msg); console.log('PASS',msg); };
const username = 'travel'+id, password = 'QaTravel'+id;
const origin = 'http://127.0.0.1:14318';
const shots = path.join(root,'deliverables/screenshots/android-2.0.4');
fs.mkdirSync(shots,{recursive:true});
const shot = name => fs.writeFileSync(path.join(shots,'21-旅行事务-'+name+'.png'),
    execFileSync(adb,['-s',serial,'exec-out','screencap','-p'],{maxBuffer:12e6}));
let buyer, admin;
async function api(endpoint,body,token = buyer) {
    const response = await fetch(origin+'/api/v1'+endpoint,{
        method:body ? 'POST' : 'GET', headers:{Authorization:'Bearer '+(token||''),'Content-Type':'application/json','Idempotency-Key':randomUUID()},
        body:body ? JSON.stringify(body) : undefined
    });
    const data = await response.json();
    assert.ok(response.ok,endpoint+' '+response.status+' '+JSON.stringify(data));
    return data;
}
async function fixture(request) {
    const boss = (p,b) => api(p,b,admin);
    const future = n => new Date(Date.now()+n*86400000).toISOString();
    const reason = '本地设备验收样本';
    const supplier = (await boss('/admin/suppliers',{name:'Android QA 工坊（测试）',legal_name:'隔离样本',destination:'Dali',contact:'TEST'})).item;
    await boss('/admin/suppliers/'+supplier.id+'/qualifications',{type:'TEST',evidence:'TEST',expires_at:future(90),reason});
    await boss('/admin/suppliers/'+supplier.id+'/verify',{expires_at:future(90),authorization_confirmed:true,legal_operation_confirmed:true,reason});
    const sku = (await boss('/admin/skus',{supplier_id:supplier.id,title:'设备验收工坊',destination:'Dali',category:'手工艺',description:'非真实供给',duration_minutes:60,capacity:4,details:{cancellation_policy:'按验收条款核对',safety_notes:'TEST',audience:'TEST',booking_requirements:'TEST',pay_on_arrival:true,image_url:'/images/erhai.jpg',image_source:'TEST'}})).item;
    await boss('/admin/skus/'+sku.id+'/publish',{status:'bookable',expires_at:future(60),reason});
    const date = future(20).slice(0,10);
    const booking = (await api('/bookings',{request_id:request.id,sku_id:sku.id,date,people:1})).item;
    await boss('/admin/skus/'+sku.id+'/availability',{date,capacity:4,status:'available',reason});
    await boss('/admin/bookings/'+booking.id+'/confirm',{status:'awaiting_supplier',reason});
    await boss('/admin/bookings/'+booking.id+'/confirm',{status:'confirmed',confirmed_price_cents:20000,expires_at:future(30),evidence:'合成确认',reason});
    return (await boss('/admin/quotes',{request_id:request.id,expires_at:future(5),payment_mode:'pay_on_arrival',items:[{booking_id:booking.id}],terms:'合成条款，现场付款，退款申请须核对。',reason})).item;
}
function ui() {
    sh('uiautomator','dump','/data/local/tmp/roamind204-orders.xml');
    const xml = sh('cat','/data/local/tmp/roamind204-orders.xml');
    return [...xml.matchAll(/<node\b([^>]+)>/g)].map(m =>
        Object.fromEntries([...m[1].matchAll(/([\w-]+)="([^"]*)"/g)].map(x=>[x[1],x[2]])));
}
const asPredicate = match => typeof match === 'function' ? match : n=>n.text===match || n['content-desc']===match;
function swipe(direction,nodes) {
    const container=nodes.find(n=>n.scrollable==='true' && n.class==='android.widget.ScrollView');
    if (!container) return false;
    const [left,top,right,bottom]=container.bounds.match(/\d+/g).map(Number);
    const high=Math.round(top+(bottom-top)*.15),low=Math.round(top+(bottom-top)*.85),x=String((left+right)>>1);
    sh('input','swipe',x,String(direction==='down'?low:high),x,String(direction==='down'?high:low),'400');
    return true;
}
async function locate(match) {
    const accepts=asPredicate(match);
    let nodes=ui(),found=nodes.find(accepts);
    const initial=nodes.map(n=>n.text||n['content-desc']).filter(Boolean).join('|');
    for (const direction of ['down','up']) {
        if (found) break;
        for(let i=0;i<6;i++) {
            const prev=nodes.map(n=>n.text+'@'+n.bounds).join('');
            if (!swipe(direction,nodes)) break;
            await wait(300);
            nodes=ui(); found=nodes.find(accepts);
            if(found || prev===nodes.map(n=>n.text+'@'+n.bounds).join('')) break;
        }
    }
    if (!found) throw Error('找不到 '+match+'。起始页面 '+initial+'。当前页面 '+nodes.map(n=>n.text||n['content-desc']).filter(Boolean).join('|'));
    return found;
}
async function tap(match) {
    let node=await locate(match);
    const r=node.bounds.match(/\d+/g).map(Number);
    sh('input','tap',String((r[0]+r[2])>>1),String((r[1]+r[3])>>1));
    await wait(450);
}
async function fill(hint,value) {
    await tap(n=>n.class==='android.widget.EditText' && n.text===hint);
    sh('input','text',value); await wait(350);
    if (/mInputShown=true/.test(sh('dumpsys','input_method'))) sh('input','keyevent','4');
    await wait(350);
}
async function signin() {
    sh('am','force-stop','--user',testUser,'cn.roamind.journal');
    sh('am','start','-W','--user',testUser,'-n','cn.roamind.journal/.MainActivity'); await wait(700);
    await tap(n=>['设置','我的'].includes(n['content-desc']));
    if (!ui().some(asPredicate('连接测试服务器 / 登录'))) {
        await tap('退出当前账号'); await tap('设置');
    }
    await tap('连接测试服务器 / 登录');
    for (const [i,text] of [origin,username,password].entries()) {
        const fields=ui().filter(n=>n.class==='android.widget.EditText');
        const node=fields[i]; assert.ok(node,'登录输入 '+i);
        const r=node.bounds.match(/\d+/g).map(Number);
        sh('input','tap',String((r[0]+r[2])>>1),String((r[1]+r[3])>>1));
        sh('input','keycombination','113','29'); sh('input','text',text); sh('input','keyevent','4'); await wait(280);
    }
    await tap('登录'); await wait(700); await tap('游心服务'); await tap('我的需求及订单');
}
async function run() {
    for(let i=0;i<60;i++) {try {await fetch(origin+'/api/v1/health');break;}catch {await wait(300);}}
    const boot=execFileSync(process.execPath,['scripts/bootstrap-staff.mjs','--external-id','qa:android-travel','--issue-session'],{cwd:root,env,encoding:'utf8'});
    admin=boot.match(/(ses_[A-Za-z0-9_-]+key_[A-Za-z0-9_-]+)/)?.[1] || boot.trim().split('：').at(-1).trim();
    await api('/admin/trip-requests',null,admin);
    buyer=(await api('/auth/register',{username,password})).token;
    device('reverse','tcp:14318','tcp:14318');
    await signin();
    pass('三加一导航进入 Android 原生旅行事务');
    await tap('编辑私人行程'); await tap('新建私人行程');
    await fill('给行程起一个名字','QA-'+id); await tap('创建行程');
    await fill('想去哪里','Dali'); await tap('添加日程项');
    await fill('例如，晨间市集','Walk'); await fill('可选','PrivateQA-'+id);
    await tap('保存私人计划'); await locate('已保存的私人计划');
    const journeys=(await api('/journeys')).items;
    const journey=journeys.find(x=>x.title==='QA-'+id);
    const plan=(await api('/journeys/'+journey.id+'/plan')).item;
    assert.equal(plan.plan.destination,'Dali'); assert.equal(plan.plan.stops[0].note,'PrivateQA-'+id);
    shot('plan'); pass('设备创建日程和私人备注，按版本保存至本人计划 API');
    await tap('编辑日程'); await fill('Walk','Again');
    await tap('保存私人计划'); await locate('已保存的私人计划');
    const revised=(await api('/journeys/'+journey.id+'/plan')).item;
    assert.equal(revised.version,plan.version+1);
    assert.match(revised.plan.stops[0].title,/Again/);
    pass('已存计划重新打开、编辑并保存，服务端版本递增');
    await tap('转为定制咨询'); await fill('可选，只写愿意告诉顾问的内容','ClientNotes');
    shot('consultation'); await tap('确认提交咨询'); await locate('咨询已提交');
    const request=(await api('/me/trip-requests')).items[0];
    assert.equal(request.details.notes,'ClientNotes'); assert.ok(!JSON.stringify(request).includes('PrivateQA'));
    pass('设备显式提交咨询，只上传已展示的基础字段及另写说明');
    const quote=await fixture(request);
    await tap('返回'); await tap('返回'); await tap('返回');
    await tap('我的报价'); await tap(n=>n.text?.includes(quote.id)); await locate('退改政策 · 按验收条款核对');
    const zone=sh('getprop','persist.sys.timezone').trim() || 'UTC';
    const stamp=new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(quote.expires_at));
    await locate('有效至 · '+stamp);
    pass('报价有效至与服务端同一时刻精确匹配设备时区 '+zone);
    shot('quote'); await tap('阅读并确认报价'); await tap('确认生成订单');
    await locate('定制订单详情');
    const order=(await api('/me/orders')).items[0]; assert.equal(order.quote_id,quote.id); assert.equal(order.status,'confirmed');
    const orderData=await api('/orders/'+order.id);
    assert.equal(orderData.payments.length,0);
    await api('/admin/order-items/'+orderData.items[0].id+'/status',{status:'preparing',reason:'合成备货进度'},admin);
    await tap('刷新进度'); await locate(n=>n.text?.includes('preparing')||n.text?.includes('准备中'));
    await locate(n=>/^登记时间 · \d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(n['content-desc']));
    shot('order'); pass('设备阅读条款并确认报价，新建正式订单、回读履约，付款笔数为零');
    await tap('申请退款'); await fill('填写原因或需要协助的情况','RefundQA'); await tap('提交申请');
    await locate('定制售后工单详情');
    let tickets=(await api('/me/tickets')).items;
    assert.equal(tickets[0].order_id,order.id); assert.equal(tickets[0].category,'refund'); assert.equal(tickets[0].status,'new');
    shot('refund-ticket'); pass('设备退款说明生成绑定原订单的工单，显示受理状态');
    await tap('返回'); await tap('返回'); await tap('定制订单');
    await tap(n=>n.text?.includes(order.id)); await tap('申请取消'); await fill('填写原因或需要协助的情况','CancelQA');
    await tap('提交申请'); await locate('当前状态 · 取消办理中');
    assert.equal((await api('/orders/'+order.id)).item.status,'cancelling');
    shot('cancel'); pass('设备申请取消并显示取消办理中，服务端确认同一状态');
    const artifact=fs.readFileSync(path.join(root,'deliverables/ROAMIND-2.0.4-rc1.apk'));
    const sha256=createHash('sha256').update(artifact).digest('hex');
    const installed=sh('pm','path','--user',testUser,'cn.roamind.journal').trim().replace(/^package:/,'');
    assert.equal(sh('toybox','sha256sum',installed).split(/\s/)[0],sha256);
    fs.writeFileSync(path.join(root,'deliverables/reports/android-2.0.4-orders.json'),JSON.stringify({device:serial,android:sh('getprop','ro.build.version.sdk').trim(),sha256,bytes:artifact.length,checks,external_payment:false,synthetic_supply:true},null,2));
}
try { await run(); } finally { try{device('reverse','--remove','tcp:14318');}catch{} server.kill(); fs.closeSync(fd); }
