import {existsSync,mkdirSync,linkSync,unlinkSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {SQLiteD1} from '../server/sqlite.js';
import {seedDemoCatalog} from './demo-catalog.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const folder=resolve(process.env.ROAMIND_DEMO_DIR||join(root,'work','demo-market-203'));
const target=join(folder,'roamind-showcase-v203.sqlite'),dataset='roamind-showcase-v203';
if(process.argv.includes('--production')||process.argv.includes('--lan'))throw Error('演示入口仅限本地演示模式。正式环境请使用独立业务库。');
mkdirSync(folder,{recursive:true});
if(!existsSync(target)){
 const tmp=join(folder,crypto.randomUUID()+'.sqlite');
 try{
  const db=new SQLiteD1(tmp);
  try{
   db.migrate(new URL('../drizzle/',import.meta.url));
   await seedDemoCatalog(db);
   db.raw.exec('CREATE TABLE _roamind_demo_dataset (dataset TEXT PRIMARY KEY, created_at TEXT NOT NULL)');
   db.raw.prepare('INSERT INTO _roamind_demo_dataset VALUES (?,?)').run(dataset,new Date().toISOString());
   db.raw.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  }finally{db.close();}
  // Publish exactly once. Concurrent demo launches keep the first completed catalog.
  try{linkSync(tmp,target);}catch(error){if(error.code!=='EEXIST')throw error;}
 }finally{if(existsSync(tmp))unlinkSync(tmp);}
}
const inspected=new DatabaseSync(target,{readOnly:true});
try{
 if(!inspected.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='_roamind_demo_dataset'").get()||
    !inspected.prepare('SELECT dataset FROM _roamind_demo_dataset WHERE dataset=?').get(dataset))throw Error('同名数据库不属于此演示版本，已保留原文件。');
}finally{inspected.close();}
process.env.DATABASE_PATH=target;process.env.ROAMIND_DATA=folder;process.env.ROAMIND_DEMO_CONTENT='true';
process.env.PORT||='4318';
console.log('摄影旅行演示库 '+target);
if(!process.argv.includes('--seed-only'))await import('./start-local.mjs');
