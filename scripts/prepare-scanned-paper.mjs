// Application asset preparation only: crop/resize photographs, never synthesize grain.
// Sources and licenses are recorded in public/textures/SCANNED-PAPER.md.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';
const root=fileURLToPath(new URL('../',import.meta.url));
const source=path.join(root,'work/paper-scan-source'),out=path.join(root,'public/textures');
const stock=path.join(source,'kiwihug-paper-scan.jpg');
const cardboard=path.join(source,'cardboard/CardboardSet001_4K-JPG_Color.jpg');
const opacity=path.join(source,'cardboard/CardboardSet001_4K-JPG_Opacity.jpg');
fs.mkdirSync(out,{recursive:true});
const meta=await sharp(cardboard).metadata();
const factor=meta.width/1600;
const region=(x,y,w,h)=>({left:Math.round(x*factor),top:Math.round(y*factor),width:Math.round(w*factor),height:Math.round(h*factor)});
// Neutralize the photographic illumination so the two app stock colours can
// be applied with soft-light. Every fibre remains a pixel from the scan.
const neutral=await sharp(stock).resize({width:512}).grayscale().normalize().toBuffer();
const grainMean=(await sharp(neutral).stats()).channels[0].mean;
await sharp(neutral).linear(.72,128-grainMean*.72).jpeg({quality:78}).toFile(path.join(out,'paper-scan-grain.jpg'));
// The folds and torn contours below come from a surface-photogrammetry atlas.
// The smooth inner paper facing is used, not the corrugated cardboard core.
const handled=await sharp(cardboard).extract(region(1225,880,285,220)).resize(420,460,{fit:'fill'}).grayscale().normalize().toBuffer();
const handledMean=(await sharp(handled).stats()).channels[0].mean;
await sharp(handled).linear(.40,128-handledMean*.40).jpeg({quality:76}).toFile(path.join(out,'paper-scan-handled.jpg'));
async function mask(name,box,depth){
 const {data,info}=await sharp(opacity).extract(box).resize(600,760,{fit:'fill'}).grayscale().raw().toBuffer({resolveWithObject:true});
 const {width:w,height:h}=info;
 // Compress the broad bends of the photographed fragment into the safe
 // margin of a letter sheet. The fine contour is sampled from the real tear;
 // no random path/noise is introduced. This also excludes detached scraps.
 const left=[],right=[],top=[],bottom=[];
 for(let y=0;y<h;y++){let a=0,b=w-1;while(a<w&&data[y*w+a]<180)a++;while(b>0&&data[y*w+b]<180)b--;left.push(a);right.push(w-1-b);}
 for(let x=0;x<w;x++){let a=0,b=h-1;while(a<h&&data[a*w+x]<180)a++;while(b>0&&data[b*w+x]<180)b--;top.push(a);bottom.push(h-1-b);}
 const normalize=(values,max)=>{const valid=values.filter(v=>v<max*.45),lo=Math.min(...valid),hi=Math.max(...valid);return values.map(v=>2+Math.min(1,Math.max(0,(v-lo)/(hi-lo||1)))*depth);};
 const l=normalize(left,w),r=normalize(right,w),t=normalize(top,h),b=normalize(bottom,h);
 const rgba=Buffer.alloc(w*h*4,255);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const distance=Math.min(x-l[y],w-1-x-r[y],y-t[x],h-1-y-b[x]);
  rgba[(y*w+x)*4+3]=Math.round(Math.min(1,Math.max(0,distance+.5))*255);
 }
 await sharp(rgba,{raw:{width:info.width,height:info.height,channels:4}}).png({palette:true,colours:64}).toFile(path.join(out,name));
}
await mask('paper-scan-edge-fresh.png',region(1170,850,370,305),9);
await mask('paper-scan-edge-worn.png',region(116,64,285,359),18);
// Genuine packing-tape photograph. Crop a strip with its photographed edge;
// alpha below separates the tape pigment from the backing paper photograph.
const tapeBox=region(131,104,252,145);
const {data:tape,info}=await sharp(cardboard).extract(tapeBox).resize(300,120,{fit:'fill'}).raw().toBuffer({resolveWithObject:true});
const tapePixels=Buffer.alloc(info.width*info.height*4);
for(let i=0;i<info.width*info.height;i++){
 const r=tape[i*info.channels],g=tape[i*info.channels+1],b=tape[i*info.channels+2];
 const pigment=Math.max(0,Math.min(1,(r-g-5)/38));
 const tone=(r+g+b)/3;
 tapePixels[i*4]=Math.min(255,tone*.75+105);
 tapePixels[i*4+1]=Math.min(255,tone*.70+99);
 tapePixels[i*4+2]=Math.min(255,tone*.57+75);
 tapePixels[i*4+3]=Math.round(pigment*225);
}
await sharp(tapePixels,{raw:{width:info.width,height:info.height,channels:4}}).png({palette:true,colours:128}).toFile(path.join(out,'tape-scan.png'));
console.log('Prepared five photographic paper/tape assets. No procedural noise or AI generation.');
