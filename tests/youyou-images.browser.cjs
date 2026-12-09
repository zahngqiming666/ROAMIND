/* Real Chromium File/Blob decoding, canvas export and cancellation. No server,
   provider, network fixture, credentials or original user image is involved. */
const {chromium}=require(process.env.ROAMIND_QA_PLAYWRIGHT||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const source=path.resolve(__dirname,'../android/client/youyou-images.js'),out=path.resolve(process.env.ROAMIND_QA_OUT||'work/qa/youyou-images');
(async()=>{
 fs.mkdirSync(out,{recursive:true});const browser=await chromium.launch({headless:true,executablePath:process.env.ROAMIND_QA_BROWSER,args:['--no-sandbox','--disable-dev-shm-usage']});
 const context=await browser.newContext(),page=await context.newPage(),network=[],pageErrors=[];
 await context.route('**/*',route=>{network.push(route.request().url().split(':')[0]);return route.abort()});page.on('pageerror',problem=>pageErrors.push(problem.message));
 let report;
 try{
  await page.setContent('<!doctype html><meta charset="utf-8"><input id="images" type="file" multiple accept="image/jpeg,image/png,image/webp">');
  await page.evaluate(()=>{
   window.__imageQA={active:new Set(),created:0,revoked:0,maxActive:0,reads:0,forbidden:[]};const qa=window.__imageQA;
   const create=URL.createObjectURL.bind(URL),revoke=URL.revokeObjectURL.bind(URL),read=FileReader.prototype.readAsArrayBuffer;
   URL.createObjectURL=blob=>{const url=create(blob);qa.active.add(url);qa.created++;qa.maxActive=Math.max(qa.maxActive,qa.active.size);return url};
   URL.revokeObjectURL=url=>{qa.active.delete(url);qa.revoked++;return revoke(url)};
   FileReader.prototype.readAsArrayBuffer=function(blob){qa.reads++;return read.call(this,blob)};
   const forbidden=name=>{qa.forbidden.push(name);throw Error('Forbidden during local image preparation: '+name)};
   window.fetch=()=>forbidden('fetch');XMLHttpRequest.prototype.open=()=>forbidden('xhr');navigator.sendBeacon=()=>forbidden('beacon');window.WebSocket=()=>forbidden('websocket');
   for(const name of ['localStorage','sessionStorage','indexedDB','caches'])Object.defineProperty(window,name,{configurable:true,get:()=>forbidden(name)});
  });
  await page.addScriptTag({content:fs.readFileSync(source,'utf8')});
  report=await page.evaluate(async()=>{
   const api=YouyouImages,qa=window.__imageQA,results=[],sizes=[],MiB=1024*1024;
   const ok=(condition,message)=>{if(!condition)throw Error(message)};
   async function rejects(work,code){try{await work();throw Error('Expected '+code)}catch(problem){if(problem.code!==code)throw Error('Expected '+code+', got '+problem.code+': '+problem.message);return problem}}
   async function run(name,work){try{await work();ok(qa.active.size===0,'Object URL remained live after operation');results.push({name,pass:true})}catch(problem){results.push({name,pass:false,error:problem.message})}}
   async function file(width=240,height=120,mime='image/png',noise=false){
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const draw=canvas.getContext('2d');
    if(noise){const image=draw.createImageData(width,height);let seed=94761;for(let i=0;i<image.data.length;i+=4){seed=(Math.imul(seed,1664525)+1013904223)>>>0;image.data[i]=seed&255;image.data[i+1]=(seed>>>8)&255;image.data[i+2]=(seed>>>16)&255;image.data[i+3]=255}draw.putImageData(image,0,0)}
    else{draw.fillStyle='#1e5943';draw.fillRect(width/2,0,width/2,height)}
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,mime,.97));canvas.width=canvas.height=0;ok(blob&&blob.type===mime,'Browser fixture export unavailable: '+mime);return new File([blob],'片刻.'+mime.split('/')[1],{type:mime});
   }
   async function decoded(url){const comma=url.indexOf(','),binary=atob(url.slice(comma+1)),bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));return createImageBitmap(new Blob([bytes],{type:url.slice(5,url.indexOf(';'))}))}
   const small=await file();
   await run('empty selection resolves locally without reading a file',async()=>{const reads=qa.reads;ok((await api.prepare([])).length===0&&qa.reads===reads,'Empty selection performed work')});
   await run('actual PNG JPEG WebP FileList produces bounded JPEG records and unique IDs',async()=>{
    const files=[small,await file(200,100,'image/jpeg'),await file(180,120,'image/webp')],transfer=new DataTransfer();files.forEach(value=>transfer.items.add(value));document.querySelector('#images').files=transfer.files;
    const rows=await api.prepare(document.querySelector('#images').files);ok(rows.length===3&&new Set(rows.map(row=>row.id)).size===3,'FileList lost items or reused IDs');
    for(const row of rows){ok(Object.keys(row).sort().join(',')==='bytes,dataUrl,id,name','Unexpected retained file or state field');ok(row.dataUrl.startsWith('data:image/jpeg;base64,')&&row.bytes<=api.LIMITS.targetBytes&&row.name.endsWith('.jpg'),'Output format or budget is wrong');const image=await decoded(row.dataUrl);ok(image.width<=240&&image.height<=120,'Small input was enlarged');image.close()}
    const valid=api.validateDataUrls(rows.map(row=>row.dataUrl));ok(valid.totalBytes===rows.reduce((sum,row)=>sum+row.bytes,0),'Encoded byte count mismatch');document.querySelector('#images').value='';
   });
   await run('PNG transparency becomes a white background without cropping or enlargement',async()=>{
    const [row]=await api.prepare([small]),image=await decoded(row.dataUrl),canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;const draw=canvas.getContext('2d');draw.drawImage(image,0,0);const rgba=draw.getImageData(10,10,1,1).data;
    ok(image.width===240&&image.height===120&&rgba[0]>248&&rgba[1]>248&&rgba[2]>248&&rgba[3]===255,'Transparency, aspect or source size changed');image.close();canvas.width=canvas.height=0;
   });
   await run('large real noisy image is rescaled and compressed inside native byte caps',async()=>{
    const input=await file(3072,3072,'image/jpeg',true);ok(input.size>api.LIMITS.targetBytes&&input.size<=api.LIMITS.maxSourceBytes,'Fixture does not exercise compression');const [row]=await api.prepare([input]),image=await decoded(row.dataUrl);
    ok([2048,1600].includes(image.width)&&image.height===image.width,'Output lost aspect or skipped resizing');ok(row.bytes<=1536*1024,'Compressed image exceeded 1.5 MiB');sizes.push({sourceBytes:input.size,outputBytes:row.bytes,width:image.width,height:image.height});image.close();
   });
   await run('EXIF orientation is honored and source metadata is not carried into the exported JPEG',async()=>{
    const original=new Uint8Array(await (await file(240,120,'image/jpeg')).arrayBuffer()),exif=new Uint8Array([255,225,0,34,69,120,105,102,0,0,73,73,42,0,8,0,0,0,1,0,18,1,3,0,1,0,0,0,6,0,0,0,0,0,0,0]);
    const marker=new TextEncoder().encode('PRIVATE_TEST_GPS_31_121'),comment=new Uint8Array([255,254,0,marker.length+2,...marker]);const input=new File([original.slice(0,2),exif,comment,original.slice(2)],'定向.jpg',{type:'image/jpeg'});
    const [row]=await api.prepare([input]),image=await decoded(row.dataUrl);ok(image.width===120&&image.height===240,'EXIF orientation was lost');ok(!atob(row.dataUrl.split(',')[1]).includes('PRIVATE_TEST_GPS_31_121'),'Source metadata was retained');image.close();
   });
   await run('missing or generic picker MIME is safely sniffed while a conflicting MIME is rejected',async()=>{
    for(const type of ['', 'application/octet-stream'])ok((await api.prepare([new File([small],'来自文件.png',{type})])).length===1,'Picker MIME fallback failed');
    const created=qa.created;await rejects(()=>api.prepare([new File([small],'bad.jpg',{type:'image/jpeg'})]),'FORMAT_MISMATCH');ok(qa.created===created,'MIME mismatch reached the decoder');
   });
   await run('five files and oversized source files are rejected before reading or decoding',async()=>{
    const reads=qa.reads,created=qa.created;await rejects(()=>api.prepare([small,small,small,small,small]),'TOO_MANY_IMAGES');await rejects(()=>api.prepare([new File([new Uint8Array(20*MiB+1)],'large.png',{type:'image/png'})]),'SOURCE_TOO_LARGE');ok(qa.reads===reads&&qa.created===created,'Oversized selection reached file IO');
   });
   await run('pixel bombs are rejected from the bounded header before image decode',async()=>{
    const header=new Uint8Array(await small.slice(0,33).arrayBuffer()),view=new DataView(header.buffer);view.setUint32(16,6000);view.setUint32(20,5000);const created=qa.created;
    await rejects(()=>api.prepare([new File([header],'huge.png',{type:'image/png'})]),'PIXEL_LIMIT');ok(qa.created===created,'Over-pixel image reached browser decode');
    view.setUint32(16,20000);view.setUint32(20,1);await rejects(()=>api.prepare([new File([header],'wide.png',{type:'image/png'})]),'PIXEL_LIMIT');ok(qa.created===created,'Over-wide image reached browser decode');
   });
   await run('HEIC has an explicit remedy and audio SVG remote URLs are not accepted',async()=>{
    const heic=await rejects(()=>api.prepare([new File(['ftypheic'],'照片.heic',{type:'image/heic'})]),'HEIC_UNSUPPORTED');ok(heic.message.includes('JPG')&&heic.message.includes('PNG'),'HEIC failure lacks export guidance');
    const header=new Uint8Array([0,0,0,24,102,116,121,112,104,101,105,99,0,0,0,0,109,105,102,49,104,101,105,99]);await rejects(()=>api.prepare([new File([header],'相册文件',{type:''})]),'HEIC_UNSUPPORTED');
    for(const type of ['audio/wav','image/svg+xml','video/mp4'])await rejects(()=>api.prepare([new File(['not-an-image'],'file',{type})]),'UNSUPPORTED_TYPE');await rejects(()=>api.prepare(['https://example.invalid/photo.jpg']),'FILES_INVALID');await rejects(()=>api.prepare('https://example.invalid/photo.jpg'),'FILES_INVALID');
   });
   await run('failed decode gives a useful error and releases its temporary object URL',async()=>{
    const broken=new File([await small.slice(0,33).arrayBuffer()],'broken.png',{type:'image/png'}),created=qa.created;const problem=await rejects(()=>api.prepare([broken]),'DECODE_FAILED');ok(qa.created===created+1&&problem.message.includes('图片'),'Failed image did not reach real decoder or did not explain the failure');
   });
   await run('four images are processed sequentially with one live decoded source',async()=>{
    qa.maxActive=0;const rows=await api.prepare([small,small,small,small]);ok(rows.length===4&&new Set(rows.map(row=>row.id)).size===4&&qa.maxActive===1,'Parallel source decoding or reused attachment IDs');ok(rows.reduce((sum,row)=>sum+row.bytes,0)<=6*MiB,'Prepared batch exceeded total budget');
   });
   await run('native data URL validator checks exact byte and total boundaries plus format signatures',async()=>{
    const png=size=>'data:image/png;base64,'+btoa('\x89PNG\r\n\x1a\n'+'\0'.repeat(size-8)),two=png(2*MiB);
    ok(api.validateDataUrls([two,two,two]).totalBytes===6*MiB,'Exact native cap was rejected');await rejects(()=>api.validateDataUrls([two,two,two,two]),'TOTAL_TOO_LARGE');await rejects(()=>api.validateDataUrls([png(2*MiB+1)]),'IMAGE_TOO_LARGE');await rejects(()=>api.validateDataUrls([two,two,two,two,two]),'TOO_MANY_IMAGES');
    await rejects(()=>api.validateDataUrls(['data:image/jpeg;base64,'+btoa('\x89PNG\r\n\x1a\n')]),'FORMAT_MISMATCH');await rejects(()=>api.validateDataUrls(['data:image/png;base64,***=']),'INVALID_ENCODING');await rejects(()=>api.validateDataUrls(['data:audio/wav;base64,AAAA']),'UNSUPPORTED_TYPE');await rejects(()=>api.validateDataUrls(['https://example.invalid/image.png']),'UNSUPPORTED_TYPE');
   });
   await run('already cancelled preparation performs no file read',async()=>{
    const controller=new AbortController();controller.abort();const reads=qa.reads,problem=await rejects(()=>api.prepare([small],{signal:controller.signal}),'ABORTED');ok(problem.name==='AbortError'&&qa.reads===reads,'Cancelled selection read source bytes');
   });
   await run('cancellation interrupts an actual FileReader operation',async()=>{
    const controller=new AbortController(),read=FileReader.prototype.readAsArrayBuffer,created=qa.created;
    FileReader.prototype.readAsArrayBuffer=function(blob){read.call(this,blob);controller.abort()};try{await rejects(()=>api.prepare([small],{signal:controller.signal}),'ABORTED');ok(qa.created===created,'Cancelled header read continued to decode')}finally{FileReader.prototype.readAsArrayBuffer=read}
   });
   await run('cancellation during image decoding releases the Blob URL and returns no attachment',async()=>{
    const controller=new AbortController(),create=URL.createObjectURL,created=qa.created;URL.createObjectURL=function(blob){const url=create(blob);queueMicrotask(()=>controller.abort());return url};
    try{await rejects(()=>api.prepare([small],{signal:controller.signal}),'ABORTED');ok(qa.created===created+1,'Cancellation did not cross a real decode boundary')}finally{URL.createObjectURL=create}
   });
   await run('cancellation while canvas encoding ignores its late callback and releases source resources',async()=>{
    const controller=new AbortController(),encode=HTMLCanvasElement.prototype.toBlob;let started=0,finished=0;
    HTMLCanvasElement.prototype.toBlob=function(callback,...args){started++;encode.call(this,value=>{finished++;callback(value)},...args);controller.abort()};
    try{await rejects(()=>api.prepare([small],{signal:controller.signal}),'ABORTED');await new Promise(resolve=>setTimeout(resolve,30));ok(started===1&&finished===1,'Real encoder callback was not exercised')}finally{HTMLCanvasElement.prototype.toBlob=encode}
   });
   await run('a later failed file rejects the whole batch and does not retain partial attachments',async()=>{
    const broken=new File([await small.slice(0,33).arrayBuffer()],'broken.png',{type:'image/png'});await rejects(()=>api.prepare([small,broken]),'DECODE_FAILED');ok(Object.keys(api).sort().join(',')==='LIMITS,prepare,validateDataUrls','Module retains attachment state');
   });
   await run('local preparation neither uploads nor touches persistent browser storage',async()=>{
    ok(qa.forbidden.length===0,'Preparation called storage or networking');ok(qa.created===qa.revoked&&qa.active.size===0,'Temporary URLs leaked');
   });
   return {results,sizes,passed:results.filter(row=>row.pass).length,failed:results.filter(row=>!row.pass).length,resources:{created:qa.created,revoked:qa.revoked,remaining:qa.active.size},forbiddenCalls:qa.forbidden};
  });
  report.scope='Production standalone image-preparation module in real Chromium: synthetic PNG/JPEG/WebP files, actual FileReader/Image/Canvas processing, exact byte and pixel caps and cancellation. No external requests, real photos, API keys or model calls.';
  report.sourceSHA256=createHash('sha256').update(fs.readFileSync(source)).digest('hex');report.networkAttempts=network;report.pageErrors=pageErrors;fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report,null,2));assert.equal(report.failed,0);assert.equal(network.length,0);assert.equal(pageErrors.length,0);
 }finally{await context.close();await browser.close()}
})().catch(problem=>{console.error(problem.stack);process.exitCode=1});
