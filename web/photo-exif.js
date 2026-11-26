// Only inspect JPEG headers. The caller keeps candidates on the originating device.
export const EXIF_READ_LIMIT=512*1024;

function parseTiff(bytes){
 if(bytes.length<8)return null;
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const little=bytes[0]===73&&bytes[1]===73;
 if(!little&&!(bytes[0]===77&&bytes[1]===77))return null;
 const u16=p=>view.getUint16(p,little),u32=p=>view.getUint32(p,little);
 const fits=(p,n)=>Number.isSafeInteger(p)&&p>=0&&n>=0&&p<=bytes.length-n;
 if(u16(2)!==42)return null;
 function entries(offset){
  const fields=new Map();
  if(offset<8||!fits(offset,2))return fields;
  const count=u16(offset);if(count>256||!fits(offset+2,count*12))return fields;
  for(let i=0;i<count;i++){const p=offset+2+i*12;fields.set(u16(p),p);}
  return fields;
 }
 function field(dir,tag,type,count,size){
  const p=dir.get(tag);if(p===undefined||u16(p+2)!==type||u32(p+4)!==count)return null;
  const start=size<=4?p+8:u32(p+8);return fits(start,size)?start:null;
 }
 function pointer(dir,tag){const p=field(dir,tag,4,1,4);return p===null?new Map():entries(u32(p));}
 function ascii(dir,tag,count){
  const p=field(dir,tag,2,count,count);if(p===null||bytes[p+count-1]!==0)return '';
  return String.fromCharCode(...bytes.subarray(p,p+count-1));
 }
 function coordinate(dir,tag,refTag,positive,negative,max){
  const ref=ascii(dir,refTag,2),p=field(dir,tag,5,3,24);
  if(p===null||![positive,negative].includes(ref))return null;
  const degrees=[];
  for(let i=0;i<3;i++){const divisor=u32(p+8*i+4);if(!divisor)return null;degrees.push(u32(p+8*i)/divisor);}
  const [d,m,s]=degrees,magnitude=d+m/60+s/3600;
  if(m>=60||s>=60||magnitude>max)return null;
  return Math.round((ref===positive?1:-1)*magnitude*1e7)/1e7;
 }
 const root=entries(u32(4)),exif=pointer(root,0x8769),gps=pointer(root,0x8825);
 const result={};
 const date=ascii(exif,0x9003,20).match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})$/);
 if(date){
  const [,y,m,d,h,i,s]=date,year=+y;
  const days=[31,year%4===0&&(year%100!==0||year%400===0)?29:28,31,30,31,30,31,31,30,31,30,31];
  if(year>0&&+m>=1&&+m<=12&&+d>=1&&+d<=days[+m-1]&&+h<24&&+i<60&&+s<60){
   result.date=y+'-'+m+'-'+d;result.clock=h+':'+i+':'+s;
   const offset=ascii(exif,0x9011,7);
   if(/^[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00)$/.test(offset))result.offset=offset;
  }
 }
 const latitude=coordinate(gps,2,1,'N','S',90),longitude=coordinate(gps,4,3,'E','W',180);
 if(latitude!==null&&longitude!==null){result.latitude=latitude;result.longitude=longitude;}
 return Object.keys(result).length?result:null;
}
export function jpegCandidates(input){
 if(!input)return null;
 const source=input instanceof Uint8Array?input:new Uint8Array(input),bytes=source.subarray(0,EXIF_READ_LIMIT);
 if(bytes[0]!==255||bytes[1]!==216)return null;
 for(let p=2;p+4<=bytes.length;){
  if(bytes[p++]!==255)return null;
  while(bytes[p]===255)p++;
  const marker=bytes[p++];
  if(marker===218||marker===217||marker===0||p+2>bytes.length)return null;
  if(marker===1||(marker>=208&&marker<=215))continue;
  const length=bytes[p]*256+bytes[p+1];
  if(length<2||p+length>bytes.length)return null;
  if(marker===225&&length>=16&&bytes[p+2]===69&&bytes[p+3]===120&&bytes[p+4]===105&&bytes[p+5]===102&&bytes[p+6]===0&&bytes[p+7]===0){
   const value=parseTiff(bytes.subarray(p+8,p+length));if(value)return value;
  }
  p+=length;
 }
 return null;
}

// A numeric offset identifies an instant. Check the selected IANA zone against its wall clock.
export function candidateClock(candidate,zone){
 if(!candidate?.date||!candidate.clock||!candidate.offset||!zone)return null;
 const at=new Date(candidate.date+'T'+candidate.clock+candidate.offset);if(!Number.isFinite(at.getTime()))return null;
 try{
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(at).map(p=>[p.type,p.value]));
  const wall=parts.year+'-'+parts.month+'-'+parts.day+'T'+parts.hour+':'+parts.minute+':'+parts.second;
  return wall===candidate.date+'T'+candidate.clock?at.toISOString():null;
 }catch{return null;}
}
