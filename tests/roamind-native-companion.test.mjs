import {miniReplyRequire} from './miniprogram-reply-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { randomBytes } from 'node:crypto';
import { SQLiteD1 } from '../server/sqlite.js';
import { handleApi } from '../server/api.js';

test('native companion settings, alias and recall controls use authenticated SQLite routes and never persist a model key on device',async()=>{
 const db=new SQLiteD1();
 try{
  db.migrate(new URL('../drizzle/',import.meta.url));
  const env={DB:db,AUTH_MODE:'standalone',LOCAL_ACCOUNT_ENABLED:'true',ROAMIND_MASTER_KEY:randomBytes(32).toString('base64')};
  const app={globalData:{token:'',customer:null,apiBase:'http://192.168.2.3:4317'}};
  const paths=[];
  const request=async(path,method='GET',body)=>{
   paths.push(path);
   const res=await handleApi(new Request('http://localhost/api/v1'+path,{
    method,headers:{'content-type':'application/json','idempotency-key':crypto.randomUUID(),authorization:'Bearer '+app.globalData.token},
    ...(body?{body:JSON.stringify(body)}:{})
   }),env);
   const result=await res.json();if(!res.ok)throw Error(result.error.message);return result;
  };
  const auth=await request('/auth/register','POST',{username:'原生伴侣',password:crypto.randomUUID()});
  Object.assign(app.globalData,{token:auth.token,customer:auth.customer});
  const j=(await request('/journeys','POST',{title:'旅行'})).item;
  const m=(await request('/journeys/'+j.id+'/moments','POST',{text:'雨天在咖啡馆坐了一会儿',companions:['妈妈']})).item;
  let page;
  const routing=[];
  const wx={getDeviceInfo:()=>({platform:'devtools'}),showModal:o=>o.success({confirm:true}),navigateTo:o=>routing.push(o.url)};
  runInNewContext(readFileSync(new URL('../miniprogram/pages/companion/settings.js',import.meta.url),'utf8'),{
   require:n=>n.endsWith('/api')?{request}:{registerPage:p=>page=p},getApp:()=>app,wx
  });
  page.data=structuredClone(page.data);page.setData=patch=>Object.assign(page.data,patch);
  page.onLoad({mode:'settings'});await page.onShow();assert.equal(page.data.ready,true);
  const key='test-'+crypto.randomUUID();page.key({detail:{value:key}});
  const before=paths.length;await page.save();assert.equal(paths.length,before);assert.match(page.data.notice,/HTTPS/);
  app.globalData.apiBase='http://127.0.0.1:4317';page.consent({detail:{value:true}});
  await page.save();assert.equal(page.data.hasKey,true);assert.equal(page.secret,'');assert(!JSON.stringify(page.data).includes(key));
  page.setData({alias:'海棠',canonical:'妈妈'});await page.saveAlias();assert.equal(page.data.aliases[0].canonical,'妈妈');
  page.setData({query:'海棠'});await page.search();assert.equal(page.data.rows[0].id,m.id);
  page.open({currentTarget:{dataset:{id:m.id}}});assert.equal(routing[0],'/pages/journey-record/journey-record?moment_id='+m.id);
  await page.removeAlias({currentTarget:{dataset:{id:page.data.aliases[0].id}}});assert.equal(page.data.aliases.length,0);
  await page.removeKey();assert.equal(page.data.hasKey,false);await page.testConnection();assert.match(page.data.notice,/尚未配置/);
  page.onHide();assert.deepEqual(Array.from(page.data.rows),[]);assert.equal(page.owner,null);assert.equal(page.token,'');
 }finally{db.close();}
});
test('assistant transcript restores moment links, opens only current-account sources and excludes grounded answers from device cache',async()=>{
 const code=readFileSync(new URL('../miniprogram/utils/dialogue.js',import.meta.url),'utf8');
 const app={globalData:{customer:{id:'owner-a'},token:'token-a'}};
 const storage=new Map(),routes=[];
 const wx={getStorageSync:k=>storage.get(k),setStorageSync:(k,v)=>storage.set(k,structuredClone(v)),navigateTo:o=>routes.push(o.url)};
 const module={exports:{}};
 runInNewContext(code,{module,wx,getApp:()=>app,require:miniReplyRequire});
 const conversation={item:{id:'c',slots:{}},messages:[{id:'reply',content:'独立原话',role:'assistant',sources:[{type:'moment',id:'m-one'},{type:'moment',id:'m-one'},{type:'order',id:'excluded'}]}]};
 const api={request:async()=>conversation,key:()=>crypto.randomUUID()};
 const page=module.exports(api);page.setData=patch=>Object.assign(page.data,patch);page.dialogueIdentity={owner:'owner-a',token:'token-a'};
 await page.loadConversation('c');assert.equal(page.data.messages[0].sources.length,1);
 assert(!JSON.stringify(storage.get('youxin-dialogue-v2:owner-a')).includes('独立原话'));
 const event=id=>({currentTarget:{dataset:{id}}});page.openMomentSource(event('excluded'));page.openMomentSource(event('m-one'));assert.equal(routes.length,1);
 app.globalData.token='token-b';page.openMomentSource(event('m-one'));assert.equal(routes.length,1);
});
