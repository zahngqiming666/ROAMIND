/* Explicit chat attachments, held only by the caller. Local decoding and JPEG
   export do not upload, persist, or retain the chosen files after completion. */
(function(root){
 'use strict';
 const MiB=1024*1024,LIMITS=Object.freeze({maxImages:4,maxSourceBytes:20*MiB,maxPixels:24000000,maxDimension:16384,maxEdge:2048,targetBytes:1536*1024,maxImageBytes:2*MiB,maxTotalBytes:6*MiB,headerBytes:MiB,timeoutMs:15000});
 const accepted=new Set(['image/jpeg','image/png','image/webp']),sof=new Set([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf]);
 let sequence=0;
 const error=(code,message)=>Object.assign(new Error(message),{code});
 const abortError=()=>Object.assign(error('ABORTED','已取消选图。'),{name:'AbortError'});
 const fail=(code,message)=>{throw error(code,message)};
 function check(signal){if(signal?.aborted)throw abortError();}
 function cancellable(signal,start){
  return new Promise((resolve,reject)=>{
   let settled=false;const cleanups=[];
   const cleanup=fn=>{if(settled){try{fn()}catch{}}else cleanups.push(fn)};
   const finish=(problem,value)=>{if(settled)return;settled=true;for(const fn of cleanups.splice(0)){try{fn()}catch{}}problem?reject(problem):resolve(value)};
   const cancel=()=>finish(abortError());
   if(signal){signal.addEventListener('abort',cancel,{once:true});cleanup(()=>signal.removeEventListener('abort',cancel));if(signal.aborted){cancel();return;}}
   const timer=setTimeout(()=>finish(error('PROCESSING_TIMEOUT','图片处理超时，请换一张较小的图片再试。')),LIMITS.timeoutMs);cleanup(()=>clearTimeout(timer));
   try{start(value=>finish(null,value),problem=>finish(problem),cleanup)}catch(problem){finish(problem)}
  });
 }
 function read(blob,mode,signal){
  return cancellable(signal,(resolve,reject,cleanup)=>{
   const reader=new FileReader();
   cleanup(()=>{reader.onload=reader.onerror=reader.onabort=null;if(reader.readyState===1)reader.abort()});
   reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(error('READ_FAILED','这张图片暂时无法读取，请重新选择。'));reader.onabort=()=>reject(abortError());
   if(mode==='url')reader.readAsDataURL(blob);else reader.readAsArrayBuffer(blob);
  });
 }
 function ascii(bytes,start,length){return String.fromCharCode(...bytes.subarray(start,start+length))}
 function format(bytes){
  if(bytes.length>=8&&bytes[0]===137&&ascii(bytes,1,3)==='PNG'&&bytes[4]===13&&bytes[5]===10&&bytes[6]===26&&bytes[7]===10)return 'image/png';
  if(bytes.length>=3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg';
  if(bytes.length>=12&&ascii(bytes,0,4)==='RIFF'&&ascii(bytes,8,4)==='WEBP')return 'image/webp';
  return '';
 }
 function dimensions(bytes,mime,fileSize){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(mime==='image/png'){
   if(bytes.length<33||view.getUint32(8)!==13||ascii(bytes,12,4)!=='IHDR')fail('DECODE_FAILED','PNG 图片不完整，请换一张图片。');
   return [view.getUint32(16),view.getUint32(20)];
  }
  if(mime==='image/jpeg'){
   let offset=2;
   while(offset+1<bytes.length){
    if(bytes[offset++]!==255)break;while(offset<bytes.length&&bytes[offset]===255)offset++;
    const marker=bytes[offset++];if(marker===0xd9||marker===0xda)break;if(marker===0xd8||marker===1||marker>=0xd0&&marker<=0xd7)continue;
    if(offset+2>bytes.length)break;const size=view.getUint16(offset);if(size<2)break;
    if(sof.has(marker)){if(size<8||offset+7>bytes.length)break;return [view.getUint16(offset+5),view.getUint16(offset+3)]}
    offset+=size;
   }
  }else if(mime==='image/webp'){
   if(bytes.length<20||view.getUint32(4,true)+8>fileSize)fail('DECODE_FAILED','WebP 图片不完整，请换一张图片。');
   let offset=12;
   while(offset+8<=bytes.length){
    const kind=ascii(bytes,offset,4),size=view.getUint32(offset+4,true),data=offset+8;
    if(data+size>fileSize)break;
    if(kind==='VP8X'&&size>=10&&data+10<=bytes.length)return [1+bytes[data+4]+(bytes[data+5]<<8)+(bytes[data+6]<<16),1+bytes[data+7]+(bytes[data+8]<<8)+(bytes[data+9]<<16)];
    if(kind==='VP8L'&&size>=5&&data+5<=bytes.length&&bytes[data]===0x2f){const packed=view.getUint32(data+1,true);return [1+(packed&0x3fff),1+((packed>>>14)&0x3fff)]}
    if(kind==='VP8 '&&size>=10&&data+10<=bytes.length&&bytes[data+3]===0x9d&&bytes[data+4]===1&&bytes[data+5]===0x2a)return [view.getUint16(data+6,true)&0x3fff,view.getUint16(data+8,true)&0x3fff];
    offset=data+size+(size&1);
   }
  }
  fail('DECODE_FAILED',fileSize>LIMITS.headerBytes?'图片头信息过大，暂时无法安全读取，请另存为 JPG 或 PNG 后再选。':'图片不完整或无法解码，请换一张图片。');
 }
 function checkDimensions(width,height){
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1)fail('DECODE_FAILED','图片尺寸无效，请换一张图片。');
  if(width>LIMITS.maxDimension||height>LIMITS.maxDimension||width*height>LIMITS.maxPixels)fail('PIXEL_LIMIT','原图最多支持 2400 万像素，请先缩小图片后再选择。');
 }
 function selected(files){
  if(files==null)return [];
  if(!Array.isArray(files)&&!(typeof FileList!=='undefined'&&files instanceof FileList))fail('FILES_INVALID','请从相册或文件选择器选择图片。');
  if(files.length>LIMITS.maxImages)fail('TOO_MANY_IMAGES','一次最多选择 4 张图片。');
  const list=Array.from(files);
  for(const file of list){
   if(!(file instanceof Blob))fail('FILES_INVALID','请从相册或文件选择器选择图片。');
   if(!file.size)fail('EMPTY_IMAGE','这张图片是空文件，请重新选择。');
   if(file.size>LIMITS.maxSourceBytes)fail('SOURCE_TOO_LARGE','单张原图不能超过 20 MiB，请先缩小图片。');
   const mime=file.type.toLowerCase();
   if(/image\/(?:heic|heif)(?:-sequence)?/.test(mime))fail('HEIC_UNSUPPORTED','暂不支持 HEIC / HEIF，请在相册中导出为 JPG 或 PNG 后再选。');
   if(mime&&!accepted.has(mime)&&mime!=='application/octet-stream')fail('UNSUPPORTED_TYPE','只支持 JPG、PNG、WebP 图片，不接受音频、视频或链接。');
  }
  return list;
 }
 async function inspect(file,signal){
  const bytes=new Uint8Array(await read(file.slice(0,LIMITS.headerBytes),'bytes',signal));check(signal);const mime=format(bytes);
  if(!mime){
   const brands=ascii(bytes,0,Math.min(64,bytes.length));
   if(/\.(?:heic|heif)$/i.test(file.name||'')||ascii(bytes,4,4)==='ftyp'&&/(?:heic|heix|hevc|hevx|mif1|msf1)/.test(brands))fail('HEIC_UNSUPPORTED','暂不支持 HEIC / HEIF，请在相册中导出为 JPG 或 PNG 后再选。');
   fail('UNSUPPORTED_TYPE','图片内容不是有效的 JPG、PNG 或 WebP，请重新选择。');
  }
  if(accepted.has(file.type.toLowerCase())&&file.type.toLowerCase()!==mime)fail('FORMAT_MISMATCH','图片内容与文件格式不一致，请在相册中重新导出后再选。');
  const [width,height]=dimensions(bytes,mime,file.size);checkDimensions(width,height);return {mime,width,height};
 }
 async function decode(file,signal){
  check(signal);const image=new Image(),url=URL.createObjectURL(file);let released=false;
  const release=()=>{if(released)return;released=true;image.onload=image.onerror=null;image.removeAttribute('src');URL.revokeObjectURL(url)};
  try{
   await cancellable(signal,(resolve,reject,cleanup)=>{cleanup(()=>{image.onload=image.onerror=null});image.onload=()=>resolve();image.onerror=()=>reject(error('DECODE_FAILED','这张图片无法解码，请换一张或重新导出后再选。'));image.src=url});
   check(signal);checkDimensions(image.naturalWidth,image.naturalHeight);return {image,release};
  }catch(problem){release();throw problem}
 }
 async function jpeg(image,signal){
  const canvas=document.createElement('canvas');
  try{
   const context=canvas.getContext('2d',{alpha:false});if(!context)fail('UNSUPPORTED_BROWSER','当前系统无法处理图片，请更新系统 WebView 后重试。');
   let previous='';
   for(const edge of [LIMITS.maxEdge,1600]){
    check(signal);const scale=Math.min(1,edge/Math.max(image.naturalWidth,image.naturalHeight)),width=Math.max(1,Math.round(image.naturalWidth*scale)),height=Math.max(1,Math.round(image.naturalHeight*scale)),size=width+'x'+height;
    if(size===previous)continue;previous=size;canvas.width=width;canvas.height=height;context.fillStyle='#ffffff';context.fillRect(0,0,width,height);context.drawImage(image,0,0,width,height);
    for(const quality of [.88,.76,.64,.52]){
     check(signal);const blob=await cancellable(signal,(resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(error('ENCODE_FAILED','图片压缩未完成，请换一张图片。')),'image/jpeg',quality));
     check(signal);if(blob.type!=='image/jpeg')fail('ENCODE_FAILED','当前系统无法导出 JPG，请更新系统 WebView 后重试。');
     if(blob.size>0&&blob.size<=LIMITS.targetBytes)return blob;
    }
   }
   fail('IMAGE_TOO_LARGE','图片压缩后仍然较大，请先裁小一些再选择。');
  }finally{canvas.width=canvas.height=0}
 }
 function validateDataUrls(urls){
  if(!Array.isArray(urls))fail('FILES_INVALID','图片参数无效，请重新选择。');
  if(urls.length>LIMITS.maxImages)fail('TOO_MANY_IMAGES','一次最多选择 4 张图片。');
  const bytes=[];let totalBytes=0;
  for(const url of urls){
   if(typeof url!=='string'||url.length>Math.ceil(LIMITS.maxImageBytes/3)*4+64)fail('IMAGE_TOO_LARGE','单张图片不能超过 2 MiB，请重新选择。');
   const match=/^data:image\/(jpeg|png|webp);base64,/.exec(url);if(!match)fail('UNSUPPORTED_TYPE','图片须为本次选择的 JPG、PNG 或 WebP，不接受音频或远程链接。');
   const encoded=url.slice(match[0].length);
   if(!encoded||encoded.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(encoded))fail('INVALID_ENCODING','图片编码无效，请重新选择。');
   const size=encoded.length/4*3-(encoded.endsWith('==')?2:encoded.endsWith('=')?1:0);
   if(size<1||size>LIMITS.maxImageBytes)fail('IMAGE_TOO_LARGE','单张图片不能超过 2 MiB，请重新选择。');
   let header;try{header=Uint8Array.from(atob(encoded.slice(0,64)),c=>c.charCodeAt(0))}catch{fail('INVALID_ENCODING','图片编码无效，请重新选择。')}
   if(format(header)!=='image/'+match[1])fail('FORMAT_MISMATCH','图片内容与文件格式不一致，请重新选择。');
   totalBytes+=size;if(totalBytes>LIMITS.maxTotalBytes)fail('TOTAL_TOO_LARGE','图片合计不能超过 6 MiB，请减少图片后重试。');bytes.push(size);
  }
  return {count:urls.length,totalBytes,bytes};
 }
 function filename(file){const value=(file.name||'图片').replace(/[\u0000-\u001f\u007f/\\]/g,' ').replace(/\.[^.\s]+$/,'').trim();return (Array.from(value||'图片').slice(0,100).join(''))+'.jpg'}
 async function prepare(files,{signal}={}){
  if(signal!==undefined&&(!signal||typeof signal.aborted!=='boolean'||typeof signal.addEventListener!=='function'||typeof signal.removeEventListener!=='function'))fail('INVALID_SIGNAL','取消信号无效，请重新选择图片。');
  check(signal);const list=selected(files),output=[];
  try{
   // Decode sequentially: at most one source bitmap is alive, even with four files.
   for(const file of list){
    check(signal);await inspect(file,signal);const decoded=await decode(file,signal);
    try{
     const blob=await jpeg(decoded.image,signal),dataUrl=await read(blob,'url',signal);check(signal);
     const info=validateDataUrls([dataUrl]);if(info.bytes[0]!==blob.size)fail('INVALID_ENCODING','图片导出不完整，请重新选择。');
     const id='image-'+(root.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+(++sequence).toString(36));output.push({id,name:filename(file),dataUrl,bytes:blob.size});
    }finally{decoded.release()}
   }
   check(signal);validateDataUrls(output.map(row=>row.dataUrl));return output;
  }catch(problem){output.length=0;throw problem}
 }
 root.YouyouImages=Object.freeze({prepare,validateDataUrls,LIMITS});
})(typeof window==='undefined'?globalThis:window);
