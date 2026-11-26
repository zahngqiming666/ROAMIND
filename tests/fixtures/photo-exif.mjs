export function jpegWithExif({little=true,date='2024:02:29 11:22:33',offset='+08:00',original=Uint8Array.of(255,216,255,217)}={}){
 const t=Buffer.alloc(288);
 const w16=(p,v)=>little?t.writeUInt16LE(v,p):t.writeUInt16BE(v,p),w32=(p,v)=>little?t.writeUInt32LE(v,p):t.writeUInt32BE(v,p);
 function entry(p,tag,type,count,value){w16(p,tag);w16(p+2,type);w32(p+4,count);w32(p+8,value);}
 t.write(little?'II':'MM');w16(2,42);w32(4,8);w16(8,2);
 entry(10,0x8769,4,1,40);entry(22,0x8825,4,1,88);
 w16(40,2);entry(42,0x9003,2,20,160);entry(54,0x9011,2,7,182);t.write(date,160);t.write(offset,182);
 w16(88,4);entry(90,1,2,2,0);t.write('S',98);entry(102,2,5,3,200);entry(114,3,2,2,0);t.write('W',122);entry(126,4,5,3,232);
 [12,30,0].forEach((v,i)=>{w32(200+8*i,v);w32(204+8*i,1);});
 [30,15,0].forEach((v,i)=>{w32(232+8*i,v);w32(236+8*i,1);});
 const prefix=Buffer.from([255,216,255,225,0,0,69,120,105,102,0,0]);prefix.writeUInt16BE(t.length+8,4);
 return Buffer.concat([prefix,t,original.subarray(2)]);
}
