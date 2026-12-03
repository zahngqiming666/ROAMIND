// Read a JPEG carrying an XMP-declared MP4 trailer. The source file stays intact.
function range(bytes, verified) {
 if(!ArrayBuffer.isView(bytes)||bytes.BYTES_PER_ELEMENT!==1||bytes.length<32||bytes[0]!==255||bytes[1]!==216)return null;
 const xmp='http://ns.adobe.com/xap/1.0/\0';
 let at=2,length=0;
 while(at+4<=bytes.length&&bytes[at]===255){
  while(bytes[at]===255)at++;
  const marker=bytes[at++];if(marker===218||marker===217)break;
  if(marker===1)continue;
  const size=(bytes[at]<<8)+bytes[at+1],end=at+size,start=at+2;
  if(size<2||end>bytes.length)return null;
  if(marker===225&&end-start>xmp.length&&Array.from(xmp).every((c,i)=>bytes[start+i]===c.charCodeAt(0))){
   let xml='';
   for(let i=start+xmp.length;i<end;i+=4096)xml+=String.fromCharCode.apply(null,bytes.subarray(i,Math.min(end,i+4096)));
   const legacy=xml.match(/(?:Camera|GCamera):MicroVideoOffset\s*=\s*["'](\d+)["']/i);
   const entry=xml.match(/<[^<>]+Item:Semantic\s*=\s*["']MotionPhoto["'][^<>]*>/i);
   const value=legacy?.[1]||entry?.[0].match(/Item:Length\s*=\s*["'](\d+)["']/i)?.[1];
   if(value){const n=Number(value);if(!Number.isSafeInteger(n)||n<=0||(length&&length!==n))return null;length=n;}
  }
  at=end;
 }
 if(verified!=null&&(!Number.isSafeInteger(verified)||verified<=0||(length&&length!==verified)))return null;
 length=verified||length;
 const offset=bytes.length-length;
 if(length<24||offset<4||bytes[offset-2]!==255||bytes[offset-1]!==217)return null;
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 let pos=offset,ftyp=false,moov=false,mdat=false;
 while(pos+8<=bytes.length){
  let size=view.getUint32(pos),head=8;
  if(size===1){if(pos+16>bytes.length||view.getUint32(pos+8)!==0)return null;size=view.getUint32(pos+12);head=16;}
  else if(!size)size=bytes.length-pos;
  if(size<head||pos+size>bytes.length)return null;
  const tag=String.fromCharCode.apply(null,bytes.subarray(pos+4,pos+8));
  if(pos===offset&&tag!=='ftyp')return null;
  if(tag==='ftyp'&&size>=head+8)ftyp=true;
  if(tag==='moov'&&size>head)moov=true;
  if(tag==='mdat'&&size>head)mdat=true;
  pos+=size;
 }
 return pos===bytes.length&&ftyp&&moov&&mdat?{offset,length}:null;
}
module.exports={range};
