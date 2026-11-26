import {existsSync,mkdirSync,linkSync,unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {SQLiteD1} from '../server/sqlite.js';
import {handleApi} from '../server/api.js';
import {fixture} from '../tests/v12-fixture.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const folder=join(root,'work','demo');mkdirSync(folder,{recursive:true});
const target=join(folder,'demo.sqlite');
if(!existsSync(target)){
 const tmp=join(folder,crypto.randomUUID()+'.sqlite'),db=new SQLiteD1(tmp);
 try{
  db.migrate(new URL('../drizzle/',import.meta.url));
  const env={DB:db,AUTH_MODE:'standalone',LOCAL_DEV:'true'};
  async function call(persona,path,method='GET',body){
   const r=await handleApi(new Request('http://127.0.0.1/api/v1'+path,{method,headers:{'content-type':'application/json','x-local-persona':persona,'idempotency-key':crypto.randomUUID()},...(body?{body:JSON.stringify(body)}:{})}),env);
   const data=await r.json();if(!r.ok)throw Error(path+' '+JSON.stringify(data.error));return data;
  }
  await fixture((...args)=>call('admin',...args));
  const j=(await call('traveler','/journeys','POST',{title:'演示手账 · 城市散步'})).item;
  await call('traveler','/journeys/'+j.id+'/moments','POST',{text:'演示片刻：过桥后，雨停了。',place:{name:'河边'},local_date:'2026-10-01',time_precision:'day'});
 }finally{db.close();}
 // Publish only a fully initialized database. An existing demo is never overwritten.
 try{linkSync(tmp,target);}catch(e){if(e.code!=='EEXIST')throw e;}finally{unlinkSync(tmp);}
}
process.env.DATABASE_PATH=target;process.env.ROAMIND_DATA=folder;
process.env.PORT||='4318';
console.log('独立演示库，仅有标明演示的旅程与测试团期。');
await import('./start-local.mjs');

