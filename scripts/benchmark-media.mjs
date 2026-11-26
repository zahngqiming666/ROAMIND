import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, mkdir, readFile, readdir, rm, stat, unlink, writeFile } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';

const root=fileURLToPath(new URL('../',import.meta.url));
const filename=fileURLToPath(import.meta.url);
const mib=1024*1024;
const round=n=>Math.round(n*100)/100;
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');

async function instrumentServer() {
  process.argv.push('--production');
  await import('../server/local.mjs');
  const {SQLiteD1}=await import('../server/sqlite.js');
  const {runJourneyMediaMaintenance}=await import('../server/journey-media.js');
  process.on('message',async ({action,id})=>{
    try {
      let result;
      if(action==='rss') result={rss:process.memoryUsage.rss(),high_water_rss:process.resourceUsage().maxRSS*1024};
      if(action==='cleanup'){
        const db=new SQLiteD1(process.env.DATABASE_PATH);
        const directory=path.resolve(process.env.PRIVATE_STORAGE_PATH);
        try {
          result=await runJourneyMediaMaintenance({DB:db,BUCKET:{async delete(key){
            const target=path.resolve(directory,key);
            assert.ok(target.startsWith(directory+path.sep));
            await unlink(target).catch(e=>{if(e.code!=='ENOENT')throw e});
          }}});
        }finally{db.close()}
      }
      if(action==='stop'){process.emit('SIGTERM');return}
      process.send({id,result});
    }catch(e){process.send({id,error:String(e)})}
  });
}

function pngChunk(type,data) {
  const out=Buffer.alloc(data.length+12);out.writeUInt32BE(data.length);out.write(type,4);
  data.copy(out,8);out.writeUInt32BE(crc32(out.subarray(4,-4)),out.length-4);return out;
}
function makeImage(index){
  const width=152+(index%13),height=160,stride=1+3*width,raw=Buffer.alloc(stride*height);
  let seed=index+1;
  for(let y=0;y<height;y++)for(let x=1;x<stride;x++){
    seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;raw[y*stride+x]=seed&255;
  }
  const header=Buffer.alloc(13);header.writeUInt32BE(width);header.writeUInt32BE(height,4);header[8]=8;header[9]=2;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),pngChunk('IHDR',header),pngChunk('IDAT',deflateSync(raw)),pngChunk('IEND',Buffer.alloc(0))]);
}
function makeAudio(index) {
  const rate=8000,samples=rate*(5+index%4),b=Buffer.alloc(44+samples*2);
  b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);
  b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(samples*2,40);
  for(let j=0;j<samples;j++)b.writeInt16LE(Math.round(12000*Math.sin(2*Math.PI*(160+index)*j/rate)),44+2*j);
  return b;
}
function sourceFile(index,video) {
  if(index%10<6)return {mime:'image/png',ext:'png',bytes:makeImage(index)};
  if(index%10<9)return {mime:'audio/wav',ext:'wav',bytes:makeAudio(index)};
  const tag=Buffer.alloc(12);tag.writeUInt32BE(12);tag.write('free',4);tag.writeUInt32BE(index,8);
  return {mime:'video/mp4',ext:'mp4',bytes:Buffer.concat([video,tag])};
}
function stats(values){
  assert.ok(values.length);const ordered=[...values].sort((a,b)=>a-b);
  const p=q=>round(ordered[Math.ceil(ordered.length*q)-1]);
  return {count:ordered.length,p50_ms:p(.5),p95_ms:p(.95),max_ms:round(ordered.at(-1))};
}
async function pool(list,concurrency,fn){
  let next=0;
  const result=await Promise.allSettled(Array.from({length:concurrency},async()=>{
    while(next<list.length){const task=list[next++];await fn(task)}
  }));
  const failure=result.find(r=>r.status==='rejected');if(failure)throw failure.reason;
}
async function inventory(dir){
  let files=0,bytes=0;
  const entries=await readdir(dir,{withFileTypes:true}).catch(e=>{if(e.code==='ENOENT')return [];throw e});
  for(const entry of entries){
    const item=path.join(dir,entry.name);
    if(entry.isDirectory()){const child=await inventory(item);files+=child.files;bytes+=child.bytes}
    else {const file=await stat(item).catch(e=>{if(e.code==='ENOENT')return null;throw e});if(file){files++;bytes+=file.size}}
  }
  return {files,bytes};
}
async function freePort(){
  const probe=net.createServer();probe.listen(0,'127.0.0.1');await once(probe,'listening');
  const port=probe.address().port;await new Promise(r=>probe.close(r));return port;
}
async function benchmark(){
  const directory=await mkdtemp(path.join(os.tmpdir(),'roamind-media-bench-'));
  const objects=path.join(directory,'objects'),database=path.join(directory,'db.sqlite');
  const port=await freePort(),base='http://127.0.0.1:'+port+'/api/v1';
  const child=fork(filename,['--serve'],{cwd:root,stdio:['ignore','pipe','pipe','ipc'],windowsHide:true,env:{
    SystemRoot:process.env.SystemRoot||'',PATH:process.env.PATH,PORT:String(port),LISTEN_HOST:'127.0.0.1',DATABASE_PATH:database,PRIVATE_STORAGE_PATH:objects,LOCAL_ACCOUNT_ENABLED:'true'
  }});
  let serverLog='';const capture=chunk=>{serverLog=(serverLog+String(chunk)).slice(-1600)};
  child.stdout.on('data',capture);child.stderr.on('data',capture);
  const exited=once(child,'exit');let ipcId=0;
  function ipc(action){
    return new Promise((resolve,reject)=>{
      const id=++ipcId;
      const timer=setTimeout(()=>done(Error('Server measurement timeout')),20000);
      function done(error,result){clearTimeout(timer);child.off('message',onMessage);error?reject(error):resolve(result)}
      function onMessage(m){if(m.id===id)done(m.error?Error(m.error):null,m.result)}
      child.on('message',onMessage);child.send({id,action},err=>{if(err)done(err)});
    });
  }
  const samples={},report={started_at:new Date().toISOString(),environment:{node:process.version,os:os.platform(),release:os.release(),arch:os.arch(),cpu:os.cpus()[0]?.model,logical_cpus:os.cpus().length,system_memory_mib:round(os.totalmem()/mib)},storage:[],batches:[]};
  const duration=(name,at)=>{(samples[name]??=[]).push(performance.now()-at)};
  let passed=false;
  async function request(token,route,method='GET',data,extra={}){
    return fetch(base+route,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(data?{'Content-Type':'application/json','Idempotency-Key':randomUUID()}:{}),...extra},...(data?{body:JSON.stringify(data)}:{}),signal:AbortSignal.timeout(45000)});
  }
  async function json(token,route,method,data){
    const res=await request(token,route,method,data);const body=await res.json();
    assert.equal(res.status,200,method+' '+route+' '+JSON.stringify(body.error));return body;
  }
  async function snapshot(phase){
    const store=await inventory(objects);
    let dbBytes=0;for(const suffix of ['','-wal','-shm']){const f=await stat(database+suffix).catch(e=>{if(e.code==='ENOENT')return null;throw e});dbBytes+=f?.size||0}
    report.storage.push({phase,private_object_files:store.files,private_object_bytes:store.bytes,sqlite_including_wal_shm_bytes:dbBytes,...await ipc('rss')});
    return store;
  }
  try {
    let ready=false;for(let i=0;i<120;i++){
      assert.ok(child.exitCode===null,'Server exited '+serverLog);
      try{ready=(await request(null,'/health')).ok}catch{}
      if(ready)break;await sleep(100);
    }
    assert.ok(ready,'Server startup '+serverLog);
    const video=await readFile(path.join(root,'tests/fixtures/journey-media/video.mp4.bin'));
    const tokens=[];for(let i=0;i<16;i++)tokens.push((await json(null,'/auth/register','POST',{username:'bench-media-'+i,password:randomUUID()})).token);
    await snapshot('empty_after_migrations_and_accounts');
    const media=[],expectedHashes=new Set(),uniqueIds=new Set(),types={};let totalBytes=0,totalChunks=0;
    const runStart=performance.now();
    for(const [batchIndex,concurrency] of [1,2,4,8].entries()){
      const batchStart=performance.now(),fileTimes=[],chunkStart=totalChunks;
      await pool(Array.from({length:80},(_,i)=>batchIndex*80+i),concurrency,async index=>{
        const {mime,ext,bytes}=sourceFile(index,video),hash=sha(bytes),owner=index%tokens.length,token=tokens[owner],start=performance.now();
        assert.ok(!expectedHashes.has(hash));expectedHashes.add(hash);
        const opened=await json(token,'/journey-media/uploads','POST',{client_id:randomUUID(),name:'benchmark-'+index+'.'+ext,mime,size:bytes.length,sha256:hash});
        assert.equal(opened.item.status,'uploading');assert.equal(opened.deduplicated,false);assert.equal(opened.chunk_size,32768);
        const route='/journey-media/uploads/'+opened.item.id;
        const chunks=Math.ceil(bytes.length/opened.chunk_size);
        for(let i=0;i<chunks;i++){
          const at=performance.now(),part=bytes.subarray(i*opened.chunk_size,(i+1)*opened.chunk_size);
          const ack=await json(token,route+'/chunks/'+i,'PUT',{base64:part.toString('base64')});duration('put_one_chunk',at);assert.equal(ack.index,i);
        }
        const finish=performance.now(),saved=(await json(token,route+'/complete','POST',{})).item;
        duration('complete_file',finish);assert.equal(saved.status,'ready');assert.equal(saved.sha256,hash);
        assert.ok(!uniqueIds.has(saved.id));uniqueIds.add(saved.id);
        media.push({id:saved.id,version:saved.version,owner,hash,size:bytes.length,range_hash:sha(bytes.subarray(1024,5120))});
        (types[mime]??={files:0,bytes:0,chunks:0}).files++;types[mime].bytes+=bytes.length;types[mime].chunks+=chunks;
        totalBytes+=bytes.length;totalChunks+=chunks;duration('upload_one_file',start);fileTimes.push(performance.now()-start);
      });
      report.batches.push({concurrency,files:fileTimes.length,chunks:totalChunks-chunkStart,elapsed_ms:round(performance.now()-batchStart),upload_file_latency:stats(fileTimes)});
      await snapshot('upload_batch_'+(batchIndex+1));console.log('Uploaded '+media.length+' files');
    }
    const uploadWall=performance.now()-runStart;
    assert.equal(media.length,320);const lists=[];
    let pages=0;
    for(const [owner,token] of tokens.entries()){
      let cursor='',bytes=0;const ids=[];
      do{
        const at=performance.now(),list=await json(token,'/journey-media?limit=7'+(cursor?'&cursor='+encodeURIComponent(cursor):''),'GET');
        duration('list_library_page',at);pages++;ids.push(...list.items.map(i=>i.id));bytes+=list.items.reduce((n,i)=>n+i.size,0);cursor=list.next_cursor;
      }while(cursor);
      const own=media.filter(m=>m.owner===owner);
      assert.deepEqual(ids.sort(),own.map(m=>m.id).sort());assert.equal(bytes,own.reduce((s,m)=>s+m.size,0));
      lists.push(ids.length);
    }
    const readStart=performance.now();let fullReads=0,ranges=0;
    await pool(media,8,async m=>{
      const route='/journey-media/'+m.id+'/content',token=tokens[m.owner],at=performance.now();
      const r=await request(token,route);assert.equal(r.status,200);assert.match(r.headers.get('cache-control'),/no-store/);
      const content=new Uint8Array(await r.arrayBuffer());duration('read_full_file',at);assert.equal(content.length,m.size);assert.equal(sha(content),m.hash);fullReads++;
      const begin=performance.now(),part=await request(token,route,'GET',undefined,{Range:'bytes=1024-5119'});
      assert.equal(part.status,206);assert.equal(part.headers.get('content-range'),'bytes 1024-5119/'+m.size);
      const bytes=new Uint8Array(await part.arrayBuffer());duration('read_4k_range',begin);assert.equal(sha(bytes),m.range_hash);ranges++;
    });
    const readWall=performance.now()-readStart;let deleteDenied=0;
    await pool(media,8,async m=>{
      const token=tokens[m.owner],route='/journey-media/'+m.id,at=performance.now();
      const gone=await json(token,route,'DELETE',{version:m.version});duration('delete_file',at);assert.equal(gone.released_bytes,m.size);
      const denied=await request(token,route+'/content');assert.equal(denied.status,404);await denied.arrayBuffer();deleteDenied++;
    });
    for(const token of tokens){
      const q=(await json(token,'/journey-media/quota','GET')).quota;assert.equal(q.used_bytes,0);assert.equal(q.reserved_bytes,0);
      assert.equal((await json(token,'/journey-media','GET')).items.length,0);
    }
    await snapshot('after_logical_delete');let cleaned=0,passes=0;
    for(let i=0;i<40;i++){
      const at=performance.now(),job=await ipc('cleanup');duration('maintenance_pass',at);passes++;assert.equal(job.cleanup_failed,0);cleaned+=job.cleaned;if(!job.cleaned)break;
    }
    const remaining=await snapshot('after_physical_cleanup');assert.deepEqual(remaining,{files:0,bytes:0});
    report.workload={files:media.length,unique_sha256:expectedHashes.size,accounts:tokens.length,formatted_content:types,original_bytes:totalBytes,chunks:totalChunks,chunk_bytes:32768,upload_wall_ms:round(uploadWall),read_and_verify_wall_ms:round(readWall),read_delete_concurrency:8};
    report.results={full_sha256_verified:fullReads,range_hashes_verified:ranges,full_integrity_fraction:fullReads/media.length,owner_libraries_checked:lists.length,pages_checked:pages,post_delete_read_404:deleteDenied,accounts_with_zero_quota_and_empty_library:tokens.length,explicit_cleanup_passes:passes,objects_cleaned_by_explicit_job:cleaned,private_object_files_remaining:remaining.files};
    report.latency=Object.fromEntries(Object.entries(samples).map(([key,values])=>[key,stats(values)]));
    report.memory={server_peak_rss_mib:round((await ipc('rss')).high_water_rss/mib),load_generator_peak_rss_mib:round(process.resourceUsage().maxRSS/1024)};
    report.scope=['Real localhost HTTP and bearer accounts, server/local.mjs --production, application rate and size limits, SQLite WAL and private filesystem objects. No provider calls or external storage.','File bytes are synthetic. PNG pixels and PCM tones vary per item. MP4 items reuse the same bundled CC0 clip with a valid unique free box. All 320 files have distinct hashes.','Client file generation and SHA calculation are excluded from individual upload latency. Full-read and range timing includes response body consumption; the independent client digest check follows. Nearest-rank percentiles, no warm-up exclusion.','Storage snapshots count logical bytes in regular files, including original and retired chunk objects until maintenance runs. SQLite sizes include WAL and SHM; tombstones remain after logical deletion. Default service maintenance and extra calls to the same real cleanup job can both delete retired bytes.','The OS page cache is warm. These measurements cover this machine and workload; mobile decode/render, slow networks, maximum-size video, S3 and multi-host deployment need separate measurements.'];
    passed=true;
  } finally{
    if(child.exitCode===null&&child.signalCode===null){
      if(child.connected)child.send({action:'stop',id:0});
      const timer=setTimeout(()=>child.kill(),5000);try{await exited}finally{clearTimeout(timer)}
    }
    assert.equal(path.dirname(directory),path.resolve(os.tmpdir()));assert.match(path.basename(directory),/^roamind-media-bench-/);
    await rm(directory,{recursive:true,force:true,maxRetries:4,retryDelay:100});
    const gone=await stat(directory).catch(e=>{if(e.code==='ENOENT')return null;throw e});
    assert.equal(gone,null);
  }
  assert.ok(passed);report.temporary_directory_removed=true;report.completed_at=new Date().toISOString();
  const destination=path.join(root,'deliverables','reports','media-benchmark.json');
  await mkdir(path.dirname(destination),{recursive:true});await writeFile(destination,JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({files:report.workload.files,integrity:report.results.full_integrity_fraction,server_peak_rss_mib:report.memory.server_peak_rss_mib,private_object_files_remaining:report.results.private_object_files_remaining}));
}
if(process.argv.includes('--serve'))await instrumentServer();else await benchmark();
