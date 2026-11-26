/* Read the first access unit of a non-fragmented AVC MP4. Container offsets are checked before slicing. */
function firstAccessUnit(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  function children(start, end) {
    const list = [];
    while (start + 8 <= end && list.length < 8192) {
      const size = view.getUint32(start) || end - start;
      if (size < 8 || size > end - start) return [];
      const type = String.fromCharCode(...bytes.subarray(start + 4, start + 8));
      list.push({type, start:start + 8, end:start + size});
      start += size;
    }
    return list;
  }
  function child(box, type, skip=0) {
    if (!box) return null;
    return children(box.start + skip, box.end).find(x => x.type === type);
  }
  const movie = child({start:0, end:bytes.length}, 'moov');
  if (!movie) return null;
  for (const track of children(movie.start, movie.end).filter(x => x.type === 'trak')) {
    const sampleTable = child(child(child(track, 'mdia'), 'minf'), 'stbl');
    const description = child(sampleTable, 'stsd');
    const entry = child(description, 'avc1', 8) || child(description, 'avc3', 8);
    const configuration = child(entry, 'avcC', 78);
    const offsets = child(sampleTable,'stco') || child(sampleTable,'co64');
    const sizes = child(sampleTable,'stsz');
    if (!configuration || !offsets || !sizes || sizes.start+16>sizes.end || offsets.start+12>offsets.end) continue;
    if (!view.getUint32(sizes.start+8) || !view.getUint32(offsets.start+4)) continue;
    const firstSync = child(sampleTable, 'stss');
    if (firstSync && (firstSync.start+12>firstSync.end || view.getUint32(firstSync.start+8)!==1)) continue;
    const wide = offsets.type==='co64';
    if(wide && (offsets.start+16>offsets.end || view.getUint32(offsets.start+8)!==0)) continue;
    const start = view.getUint32(offsets.start+(wide?12:8));
    const size = view.getUint32(sizes.start+4)||view.getUint32(sizes.start+12);
    if(!size || size>8*1024*1024 || start>bytes.length-size) continue;
    const avc = configuration.start, segments = [];
    if(avc+7>configuration.end || bytes[avc]!==1)continue;
    const lengthBytes=(bytes[avc+4]&3)+1;
    let p=avc+6;
    function readSets(count) {
      for(let i=0;i<count;i++){if(p+2>configuration.end)return false;const n=view.getUint16(p);p+=2;if(!n||p+n>configuration.end)return false;segments.push(bytes.subarray(p,p+n));p+=n;}return true;
    }
    if(!readSets(bytes[avc+5]&31) || p>=configuration.end || !readSets(bytes[p++]))continue;
    let idr=false;
    for(let pos=start;pos<start+size;){
      if(pos+lengthBytes>start+size)return null;
      let length=0;for(let n=0;n<lengthBytes;n++)length=length*256+bytes[pos++];
      if(!length||length>start+size-pos)return null;
      if((bytes[pos]&31)===5)idr=true;
      segments.push(bytes.subarray(pos,pos+length));pos+=length;
    }
    if(!idr)return null;
    const out=new Uint8Array(segments.reduce((n,s)=>n+s.length+4,0));let index=0;
    for(const s of segments){out.set([0,0,0,1],index);out.set(s,index+4);index+=s.length+4;}
    let rotation=0;
    const tkhd=child(track,'tkhd');
    if(tkhd){const matrix=tkhd.start+(bytes[tkhd.start]===1?52:40);if(matrix+20<=tkhd.end){const a=view.getInt32(matrix),b=view.getInt32(matrix+4);rotation=b===65536?90:b===-65536?270:a===-65536?180:0;}}
    return {bytes:out,rotation};
  }
  return null;
}
module.exports={firstAccessUnit};
/* The native decoder is unavailable in desktop DevTools. Decode the first H.264 keyframe locally. */
async function decodeAvcFrame(bytes, guard) {
  if(typeof WXWebAssembly==='undefined'||typeof BigInt!=='function')return null;
  const access=firstAccessUnit(bytes);
  if(!access)return null;
  const noop=()=>0;
  if(typeof wx.loadSubpackage==='function')await new Promise((resolve,reject)=>wx.loadSubpackage({name:'memory-archive',success:resolve,fail:reject}));
  const result=await WXWebAssembly.instantiate('pages/journey-memory/openh264/decoder.wasm.br',{
    env:{emscripten_notify_memory_growth:noop},wasi_snapshot_preview1:{fd_close:noop,fd_write:noop,fd_seek:noop,clock_time_get:noop}
  });
  guard();
  const lib=result.instance.exports;lib._initialize();
  const decoder=lib.ok_decoder_create(), sizePtr=lib.ok_alloc(4), input=lib.ok_alloc(access.bytes.length);
  try{
    if(!decoder||!sizePtr||!input)return null;
    new Uint8Array(lib.memory.buffer,input,access.bytes.length).set(access.bytes);
    lib.ok_decoder_decode(decoder,input,access.bytes.length,BigInt(0));
    if(!lib.ok_decoder_frame_ready(decoder))lib.ok_decoder_flush(decoder);
    if(!lib.ok_decoder_frame_ready(decoder))return null;
    const ptr=lib.ok_decoder_frame_blob(decoder,sizePtr);
    const memory=new Uint8Array(lib.memory.buffer),view=new DataView(lib.memory.buffer);
    const size=view.getUint32(sizePtr,true);
    if(!ptr||size<64||size>memory.length-ptr||view.getUint32(ptr,true)!==0x314b4f48)return null;
    const field=n=>view.getUint32(ptr+n*4,true);
    const width=field(2),height=field(3),sy=field(5),su=field(6),sv=field(7);
    const yLen=field(10),uLen=field(11),vLen=field(12);
    if(field(4)!==1||!width||!height||width*height>16777216||sy<width||su<Math.ceil(width/2)||sv<Math.ceil(width/2)||sy*height>yLen||su*Math.ceil(height/2)>uLen||sv*Math.ceil(height/2)>vLen||64+yLen+uLen+vLen>size)return null;
    const rotation=access.rotation,swapped=rotation===90||rotation===270;
    const dw=swapped?height:width,dh=swapped?width:height;
    const scale=Math.min(1,320/Math.max(dw,dh)),w=Math.max(1,Math.round(dw*scale)),h=Math.max(1,Math.round(dh*scale));
    const rgba=new Uint8ClampedArray(w*h*4),base=ptr+64;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const dx=Math.min(dw-1,Math.floor((x+.5)*dw/w)),dy=Math.min(dh-1,Math.floor((y+.5)*dh/h));
      const sx=rotation===90?dy:rotation===270?width-1-dy:rotation===180?width-1-dx:dx;
      const sy0=rotation===90?height-1-dx:rotation===270?dx:rotation===180?height-1-dy:dy;
      const lum=memory[base+sy0*sy+sx]-16;
      const u=memory[base+yLen+(sy0>>1)*su+(sx>>1)]-128,v=memory[base+yLen+uLen+(sy0>>1)*sv+(sx>>1)]-128;
      const i=(y*w+x)*4;rgba[i]=(298*lum+409*v+128)>>8;rgba[i+1]=(298*lum-100*u-208*v+128)>>8;rgba[i+2]=(298*lum+516*u+128)>>8;rgba[i+3]=255;
    }
    return {width:w,height:h,data:rgba.buffer};
  }finally{if(input)lib.ok_free(input);if(sizePtr)lib.ok_free(sizePtr);if(decoder)lib.ok_decoder_destroy(decoder);}
}
module.exports={firstAccessUnit,decodeAvcFrame};
