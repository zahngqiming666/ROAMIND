import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createServer} from 'node:net';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../build'),folder=await mkdtemp(join(tmpdir(),'roamind-review-api-')),portFinder=createServer();
portFinder.listen(0,'127.0.0.1');await once(portFinder,'listening');const port=portFinder.address().port;await new Promise(r=>portFinder.close(r));
const origin='http://127.0.0.1:'+port;
async function start(){const child=spawn(process.execPath,[join(root,'review-server.mjs'),'--port',String(port),'--db',join(folder,'local.sqlite')],{windowsHide:true,stdio:['ignore','pipe','pipe']});await once(child.stdout,'data');return child}
async function stop(child){const done=once(child,'exit');child.kill();await done}
let server=await start();
try{
 const demo=await fetch(origin+'/demo/chat',{redirect:'manual'});assert.equal(demo.status,302);const path=demo.headers.get('location').split('?')[0],id=path.split('/').pop();
 const sample=JSON.parse(await readFile(join(root,'demo-share.json'),'utf8'));
 const published=await fetch(origin+'/api/shares/'+id).then(r=>r.json());
 assert.deepEqual(published.pages.map(p=>p.title),sample.pages.map(p=>p.title));
 assert.deepEqual(published.pages.map(p=>p.credit),sample.pages.map(p=>p.credit));
 assert.deepEqual(published.pages.slice(0,3).map(p=>p.motion?.kind||(p.audio?'audio':'photo')),['video','audio','live']);
 assert.equal(published.plan.services.length,2);
 const audioResponse=await fetch(origin+published.pages[1].audio);
 assert.equal(audioResponse.status,200);
 const wave=Buffer.from(await audioResponse.arrayBuffer()),offset=wave.indexOf('data',12);
 assert.equal(wave.toString('ascii',0,4),'RIFF');assert(offset>=12);
 const length=wave.readUInt32LE(offset+4);assert(length>=32000);
 let peak=0;
 for(let at=offset+8;at+1<Math.min(wave.length,offset+8+length);at+=2)peak=Math.max(peak,Math.abs(wave.readInt16LE(at)));
 assert(peak>256,'书页录音必须含有可听信号');
 const video=origin+published.pages.find(p=>p.motion).motion.src,cover=origin+published.cover;
 const head=await fetch(video,{method:'HEAD'});assert.equal(head.headers.get('accept-ranges'),'bytes');const size=Number(head.headers.get('content-length'));assert(size>1024);
 for(const range of ['bytes=0-127','bytes=-128']){const r=await fetch(video,{headers:{Range:range}});assert.equal(r.status,206);assert.equal((await r.arrayBuffer()).byteLength,128)}
 assert.equal((await fetch(video,{headers:{Range:'bytes='+size+'-'}})).status,416);
 assert.match((await fetch(cover)).headers.get('content-type'),/image/);
 const html=await fetch(origin+path).then(r=>r.text());assert(html.includes('og:image')&&html.includes('朋友分享的手账'));assert(!html.includes('id="liteData"')&&Buffer.byteLength(html)<200000);
 assert.equal((await fetch(origin+'/api/wechat/signature').then(r=>r.json())).configured,false);
 const input=JSON.parse(await readFile(join(root,'demo-share.json'),'utf8'));input.plan.privateDraft='private field';input.pages[0].localFilePath='private field';input.plan.routes[0].privateContact='private field';
 const made=await fetch(origin+'/api/shares',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});assert.equal(made.status,201);
 const newId=(await made.json()).id;assert(!JSON.stringify(await fetch(origin+'/api/shares/'+newId).then(r=>r.json())).includes('private field'));
 await stop(server);server=await start();assert.equal((await fetch(origin+'/demo/read',{redirect:'manual'})).headers.get('location'),path);assert.equal((await fetch(origin+'/api/shares/'+newId)).status,200);
 console.log('Passed persisted recipient link, standalone reader, whitelisted snapshot, local H5, image and video Range/HEAD/416 across restart.');
}finally{await stop(server)}
