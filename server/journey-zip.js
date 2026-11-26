// Stored ZIP64 with data descriptors: no whole-archive buffering, Node imports,
// compression service or client-supplied file paths. Compatible with Workers.
const encoder=new TextEncoder();
const table=Uint32Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
function update(crc,bytes){for(const byte of bytes)crc=table[(crc^byte)&255]^(crc>>>8);return crc>>>0;}
export const crc32=bytes=>(update(0xffffffff,bytes)^0xffffffff)>>>0;
function record(size){const bytes=new Uint8Array(size),view=new DataView(bytes.buffer);return {bytes,u16:(at,n)=>view.setUint16(at,n,true),u32:(at,n)=>view.setUint32(at,n,true),u64:(at,n)=>view.setBigUint64(at,BigInt(n),true)};}
export async function* byteChunks(body){
 if(body instanceof Uint8Array){for(let at=0;at<body.length;at+=65536)yield body.subarray(at,at+65536);return;}
 if(body?.getReader){const reader=body.getReader();try{while(true){const item=await reader.read();if(item.done)break;yield* byteChunks(item.value);}}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}return;}
 for await(const part of body){if(!(part instanceof Uint8Array))throw Error('Invalid archive bytes');yield* byteChunks(part);}
}
export function iterableStream(iterator){
 const source=iterator[Symbol.asyncIterator]();return new ReadableStream({async pull(controller){try{const item=await source.next();if(item.done)controller.close();else controller.enqueue(item.value);}catch(error){controller.error(error);await source.return?.();}},async cancel(){await source.return?.();}},{highWaterMark:0});
}
export function zipStream(entries){return iterableStream(zipBytes(entries));}
async function* zipBytes(entries){
 let offset=0n;const central=[];
 for await(const entry of entries){
  if(typeof entry.name!=='string'||!entry.name||/[\\:\u0000-\u001f]/.test(entry.name)||entry.name.split('/').some(s=>!s||s==='.'||s==='..'))throw Error('Unsafe archive path');
  const name=encoder.encode(entry.name);if(name.length>65535)throw Error('Archive path too long');
  const start=offset,local=record(30+name.length+20);local.u32(0,0x04034b50);local.u16(4,45);local.u16(6,0x0808);local.u16(12,33);local.u32(18,0xffffffff);local.u32(22,0xffffffff);local.u16(26,name.length);local.u16(28,20);local.bytes.set(name,30);local.u16(30+name.length,1);local.u16(32+name.length,16);yield local.bytes;offset+=BigInt(local.bytes.length);
  let crc=0xffffffff,size=0n;
  for await(const chunk of byteChunks(entry.body)){crc=update(crc,chunk);size+=BigInt(chunk.length);offset+=BigInt(chunk.length);yield chunk;}
  crc=(crc^0xffffffff)>>>0;
  const descriptor=record(24);descriptor.u32(0,0x08074b50);descriptor.u32(4,crc);descriptor.u64(8,size);descriptor.u64(16,size);yield descriptor.bytes;offset+=24n;
  const header=record(46+name.length+28);header.u32(0,0x02014b50);header.u16(4,45);header.u16(6,45);header.u16(8,0x0808);header.u16(14,33);header.u32(16,crc);header.u32(20,0xffffffff);header.u32(24,0xffffffff);header.u16(28,name.length);header.u16(30,28);header.u32(42,0xffffffff);header.bytes.set(name,46);const extra=46+name.length;header.u16(extra,1);header.u16(extra+2,24);header.u64(extra+4,size);header.u64(extra+12,size);header.u64(extra+20,start);central.push(header.bytes);
 }
 const start=offset;for(const bytes of central){yield bytes;offset+=BigInt(bytes.length);}
 const end=record(56);end.u32(0,0x06064b50);end.u64(4,44);end.u16(12,45);end.u16(14,45);end.u64(24,central.length);end.u64(32,central.length);end.u64(40,offset-start);end.u64(48,start);yield end.bytes;
 const locator=record(20);locator.u32(0,0x07064b50);locator.u64(8,offset);locator.u32(16,1);yield locator.bytes;
 const tail=record(22);tail.u32(0,0x06054b50);tail.u16(8,65535);tail.u16(10,65535);tail.u32(12,0xffffffff);tail.u32(16,0xffffffff);yield tail.bytes;
}
