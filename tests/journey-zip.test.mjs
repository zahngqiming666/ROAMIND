import test from 'node:test';
import assert from 'node:assert/strict';
import {zipStream,crc32} from '../server/journey-zip.js';

test('ZIP64 stored archive has correct UTF-8 names, CRC, sizes and central directory offsets',async()=>{
 const text=new TextEncoder(),body=text.encode('真实的声音和文字'),bytes=new Uint8Array(await new Response(zipStream([{name:'archive.json',body:text.encode('{"schema_version":1}')},{name:'media/片刻.txt',body}])).arrayBuffer()),view=new DataView(bytes.buffer);
 assert.equal(crc32(text.encode('123456789')),0xcbf43926);assert.equal(view.getUint32(0,true),0x04034b50);assert.equal(view.getUint16(8,true),0);
 const eocd=bytes.length-22,locator=eocd-20;assert.equal(view.getUint32(locator,true),0x07064b50);const end=Number(view.getBigUint64(locator+8,true));assert.equal(view.getUint32(end,true),0x06064b50);assert.equal(Number(view.getBigUint64(end+32,true)),2);
 let at=Number(view.getBigUint64(end+48,true));const result=[];
 for(let i=0;i<2;i++){assert.equal(view.getUint32(at,true),0x02014b50);const nameLength=view.getUint16(at+28,true),extraLength=view.getUint16(at+30,true),name=new TextDecoder().decode(bytes.subarray(at+46,at+46+nameLength)),extra=at+46+nameLength,size=Number(view.getBigUint64(extra+4,true)),offset=Number(view.getBigUint64(extra+20,true));const data=offset+30+view.getUint16(offset+26,true)+view.getUint16(offset+28,true),content=bytes.subarray(data,data+size);assert.equal(crc32(content),view.getUint32(at+16,true));result.push({name,content:new TextDecoder().decode(content)});at+=46+nameLength+extraLength;}
 assert.deepEqual(result,[{name:'archive.json',content:'{"schema_version":1}'},{name:'media/片刻.txt',content:'真实的声音和文字'}]);
});

test('ZIP stream rejects unsafe paths and never closes a successful archive after a source fails',async()=>{
 for(const name of ['../x','/etc/passwd','a/../x','C:/x','a\\b','a\u0000b'])await assert.rejects(new Response(zipStream([{name,body:new Uint8Array()}])).arrayBuffer());
 async function* failure(){yield new Uint8Array([1]);throw Error('source withdrawn');}
 await assert.rejects(new Response(zipStream([{name:'media/a.wav',body:failure()}])).arrayBuffer(),/source withdrawn/);
});
