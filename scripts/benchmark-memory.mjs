import {SQLiteD1} from '../server/sqlite.js';
import {Context} from '../server/core.js';
import {memorySearch} from '../server/companion.js';
import {handleApi} from '../server/api.js';
import {writeFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
const db=new SQLiteD1();try{
 db.migrate(new URL('../drizzle/',import.meta.url));
 const env={DB:db,LOCAL_DEV:'true',AUTH_MODE:'standalone'};
 async function call(path,method='GET',b){const r=await handleApi(new Request('http://test/api/v1'+path,{method,headers:{'x-local-persona':'traveler','content-type':'application/json','idempotency-key':crypto.randomUUID()},...(b?{body:JSON.stringify(b)}:{})}),env);assert.equal(r.status,200);return r.json();}
 const me=(await call('/me')).customer,j=(await call('/journeys','POST',{title:'合成压力样本'})).item;
 const m=(await call('/journeys/'+j.id+'/moments','POST',{text:'基准记录'})).item;
 const c=new Context(new Request('http://test'),env);c.user=me;
 const copies=10000,begin=performance.now(),insert=db.raw.prepare('INSERT INTO moments(id,journey_id,author_id,text,original_text,created_at,updated_at,local_date,time_precision,timezone) VALUES(?,?,?,?,?,?,?,?,?,?)');
 db.raw.exec('BEGIN IMMEDIATE');
 for(let i=0;i<copies;i++){const body=i%200===0?'在雨中的咖啡馆听窗外声音':'测试档案中的普通片刻 '+i,day=new Date(Date.UTC(2010,0,1+i%5500)).toISOString().slice(0,10);insert.run('synthetic_'+i,j.id,me.id,body,body,m.created_at,m.created_at,day,'day','Asia/Shanghai');}
 db.raw.exec('COMMIT');const indexing_ms=performance.now()-begin,samples=[];
 for(let i=0;i<12;i++){const start=performance.now(),r=await memorySearch(c,i%2?'咖啡馆':'雨中');assert.ok(r.items.length>0);samples.push(performance.now()-start);}
 samples.sort((a,b)=>a-b);
 const report={node:process.version,synthetic_moments:copies+1,backend:'in-memory SQLite, same triggers and search functions as service',indexing_ms:Math.round(indexing_ms),query_count:samples.length,p50_ms:Math.round(samples[6]),max_ms:Math.round(samples.at(-1)),process_peak_rss_mib:Math.round(process.resourceUsage().maxRSS/1024),database_mib:Math.round(db.raw.prepare('PRAGMA page_count').get().page_count*db.raw.prepare('PRAGMA page_size').get().page_size/1048576*10)/10,scope:'Synthetic text archive. Real phone memory, video upload bandwidth and cloud latency measured separately.'};
 mkdirSync(new URL('../deliverables/reports/',import.meta.url),{recursive:true});writeFileSync(new URL('../deliverables/reports/memory-benchmark.json',import.meta.url),JSON.stringify(report,null,2));console.log(report);
}finally{db.close();}

