/* Share images contain only the selected itinerary or the pages arranged in this book. */
window.RoamindShareCards=(()=>{
 const W=1000,H=1500,M=68,INK='#1C352B',MUTED='#4D6257',PAPER='#F6EFE2',BRASS='#C9A673',CINNABAR='#B8523E',MAT='#FFFDF8';
 const SERIF='"Noto Serif CJK SC","Songti SC","STSong",Georgia,serif';
 const SANS='"Roamind Source Han","Source Han Sans CN",system-ui,sans-serif';
 const string=value=>typeof value==='string'?value:'';
 const check=signal=>{if(signal?.aborted)throw new DOMException('已取消分享','AbortError')};
 const noise=v=>{const f=Math.sin(v*12.9898+19.37)*43758.5453;return f-Math.floor(f)};
 const numberFace='Roboto,Arial,sans-serif';
 function priceParts(value){
  const raw=typeof value==='number'?RoamindUI.money(value):String(value??'').trim();
  if(/[¥￥]\s*(?:null|undefined|NaN)\b/.test(raw))return {label:'待报价'};
  const match=/^(?:(约|参考(?:价)?)\s*)?[¥￥]\s*(-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?)\s*(起)?(?:\s*[/／]\s*([^\s/／]{1,12}))?$/.exec(raw);
  if(!match)return {label:raw||'待报价'};
  const [whole,decimal]=match[2].replaceAll(',','').split('.');
  return {lead:match[1]||'',digits:whole.replace(/\B(?=(\d{3})+(?!\d))/g,',')+(decimal?'.'+decimal.padEnd(2,'0'):''),unit:[match[3],match[4]?'/ '+match[4]:''].filter(Boolean).join(' ')};
 }
 function catalogPrice(value,kind){
  const isTour=kind==='tour',raw=isTour?(value.rate??value.yuan):value.price;
  if(isTour&&value.rate===null)return '暂无可订班期';
  if(!isTour&&['project','site'].includes(value.type))return '按项目答复';
  if(!isTour&&value.type==='custom')return '行程 DIY 功能免费';
  if(raw==null||String(raw).trim()===''||!Number.isFinite(Number(raw))||Number(raw)<0)return value.priceHint||'待报价';
  const unit=isTour?(window.TourPosters?.measure?.(value)||value.priceUnit||'人'):(value.unit||'次');
  return (isTour?'':'参考 ')+RoamindUI.money(Number(raw))+' 起 / '+unit;
 }
 function priceMetrics(ctx,parts,size){
  const digitsFont='700 '+size+'px '+numberFace,smallFont='600 '+Math.round(size*.65)+'px '+numberFace;
  ctx.font=smallFont;
  const gap=Math.max(3,Math.round(size*.14)),lead=parts.lead?ctx.measureText(parts.lead).width+gap:0;
  const prefix=parts.label?0:lead+ctx.measureText('¥').width+gap;
  const tail=parts.unit?gap+ctx.measureText(parts.unit).width:0;
  ctx.font=parts.label?smallFont:digitsFont;
  const digits=ctx.measureText(parts.label||parts.digits).width;
  return {width:prefix+digits+tail,prefix,digits,tail,gap,smallFont,digitsFont};
 }
 // The price column ends at the last digit. Units sit beyond it on the same baseline.
 function drawPrice(ctx,parts,size,numberRight,baseline){
  ctx.save();
  const m=priceMetrics(ctx,parts,size);
  ctx.textBaseline='alphabetic';ctx.textAlign='right';
  if(parts.label){ctx.fillText(parts.label,numberRight,baseline);ctx.restore();return}
  ctx.font=m.digitsFont;ctx.fillText(parts.digits,numberRight,baseline);
  ctx.font=m.smallFont;const prefixRight=numberRight-m.digits-m.gap;
  ctx.fillText('¥',prefixRight,baseline);
  if(parts.lead)ctx.fillText(parts.lead,prefixRight-ctx.measureText('¥').width-m.gap,baseline);
  if(parts.unit){ctx.textAlign='left';ctx.fillText(parts.unit,numberRight+m.gap,baseline)}
  ctx.restore();
 }
 function fitPrices(ctx,parts,preferred,available){
  let size=preferred;
  while(size>1){
   const widths=parts.map(price=>priceMetrics(ctx,price,size));
   if(Math.max(0,...widths.map(m=>m.prefix+m.digits))+Math.max(0,...widths.map(m=>m.tail))<=available)break;
   size--;
  }
  return size;
 }
 const printPrice={parts:priceParts,catalog:catalogPrice,metrics:priceMetrics,fit:fitPrices,draw:drawPrice};
 function projection(value,kind){
  const result={kind,title:string(value.title),startDate:string(value.startDate),destinations:Array.isArray(value.destinations)?value.destinations.filter(v=>typeof v==='string'):[],blocks:[]};
  const add=(text,type='body')=>{if(text)result.blocks.push({text:string(text),type})};
  if(kind==='journey'){
   const plan=ItineraryModel.read(value);result.days=plan.days.length;result.entries=plan.entries.length;
   add(result.destinations.join(' → '),'route');
   const entries=items=>{for(const e of items){add([e.time,e.title].filter(Boolean).join('  '),'entry');add(e.place,'place');add(e.note,'body')}};
   plan.days.forEach((day,i)=>{add('第 '+(i+1)+' 天'+(day.title&&!/^第\s*\d+\s*天$/.test(day.title)?' · '+day.title:''),'day');add(ItineraryModel.dateFor(value.startDate,i)||'出发日期待定','date');const list=plan.entries.filter(e=>e.dayId===day.id);if(list.length)entries(list);else add('这一天还没有安排','body')});
   const pending=plan.entries.filter(e=>!plan.days.some(d=>d.id===e.dayId));if(pending.length){add('待安排项目','day');entries(pending)}
   if(!plan.days.length&&!pending.length)add('行程安排还在准备中','body');
  }else if(kind==='book'){
   result.pages=Array.isArray(value.pages)?value.pages.length:0;add(result.destinations.join(' → '),'route');add(string(value.summary),'body');
  }else{
   add([string(value.place),string(value.provider)||string(value.supplier?.name)].filter(Boolean).join(' · '),'route');
   add(string(value.summary)||string(value.description),'body');add(string(value.duration),'place');add(string(value.includes),'body');
   if(kind==='service'||kind==='tour'){
    const price=catalogPrice(value,kind);
    add(price,priceParts(price).label&&price===value.priceHint?'body':'price');
    if(value.priceHint&&value.priceHint!==price&&priceParts(value.priceHint).label)add(value.priceHint);
   }
   for(const seg of value.segments||[])if(seg&&typeof seg==='object')add([string(seg.when),string(seg.where),string(seg.note)].filter(Boolean).join(' · '),'body');
  }
  return result;
 }
 async function brand(){
  const source=typeof mediaArt!=='undefined'?(mediaArt['brand-mark']||mediaArt.brand):'';
  if(!source)throw Error('游心标识未能读取，请重新打开应用后分享。');
  const img=new Image();img.src=source;await img.decode();return img;
 }
 function lines(ctx,text,width){
  const out=[];let line='';for(const char of Array.from(String(text||''))){if(char==='\n'){out.push(line);line='';continue}if(line&&ctx.measureText(line+char).width>width&&!'，。、！？；：）】”.!?,'.includes(char)){out.push(line);line=char}else line+=char}if(line)out.push(line);return out;
 }
 function stationeryFrame(x){
  x.fillStyle=PAPER;x.fillRect(0,0,W,H);
  x.fillStyle='#8A7B5C12';
  for(let i=0;i<900;i++)x.fillRect(noise(i+3)*W,noise(i*2+11)*H,1.1+noise(i+5)*1.5,.8);
  x.fillStyle=INK;x.fillRect(0,0,W,12);
  x.fillStyle='#F2C59F';x.fillRect(0,12,W,4);
  x.save();
  x.strokeStyle='rgba(28,53,43,0.28)';x.lineWidth=1.6;x.strokeRect(30,32,W-60,H-62);
  x.strokeStyle='rgba(201,166,115,0.58)';x.lineWidth=1;x.strokeRect(38,40,W-76,H-78);
  for(const [cx,cy,sx,sy] of [[38,40,1,1],[W-38,40,-1,1],[38,H-38,1,-1],[W-38,H-38,-1,-1]]){
   x.strokeStyle=BRASS;x.lineWidth=2;x.beginPath();x.moveTo(cx,cy+sy*22);x.lineTo(cx,cy);x.lineTo(cx+sx*22,cy);x.stroke();
  }
  x.restore();
 }
 function sealBadge(x,label,right,topY){
  x.save();
  x.font='600 20px '+SERIF;
  const w=Math.max(118,x.measureText(label).width+34),h=42,left=right-w;
  x.strokeStyle=CINNABAR;x.lineWidth=1.8;x.strokeRect(left,topY,w,h);
  x.lineWidth=.9;x.strokeRect(left+4,topY+4,w-8,h-8);
  x.fillStyle=CINNABAR;x.textAlign='center';x.fillText(label,left+w/2,topY+28);
  x.restore();
 }
 function washiCorner(x,cx,cy,angle,tone='#E2D2A8CC'){
  x.save();x.translate(cx,cy);x.rotate(angle);
  x.fillStyle=tone;
  x.beginPath();x.moveTo(-54,-14);x.lineTo(54,-14);
  for(let i=1;i<=4;i++)x.lineTo(54-(i%2?4.5:0),-14+28*i/4);
  x.lineTo(-54,14);
  for(let i=3;i>=1;i--)x.lineTo(-54+(i%2?4.5:0),-14+28*i/4);
  x.closePath();x.fill();
  x.save();x.clip();
  x.strokeStyle='rgba(155,126,78,0.28)';x.lineWidth=2;
  for(let px=-72;px<72;px+=14){x.beginPath();x.moveTo(px,-14);x.lineTo(px+28,14);x.stroke();}
  x.restore();
  x.strokeStyle='rgba(255,250,236,0.62)';x.lineWidth=1.3;
  x.beginPath();x.moveTo(-48,-11);x.lineTo(48,-11);x.stroke();
  x.restore();
 }
 function posterClip(x,cx,cy){
  x.save();x.translate(cx,cy);x.rotate(0.11);
  x.shadowColor='rgba(28,22,14,0.32)';x.shadowBlur=6;x.shadowOffsetX=2;x.shadowOffsetY=4;
  const g=x.createLinearGradient(-12,-34,14,42);
  g.addColorStop(0,'#f9e8be');g.addColorStop(.45,'#c89e5d');g.addColorStop(1,'#835f2f');
  x.strokeStyle=g;x.lineWidth=4.2;x.lineCap='round';x.lineJoin='round';
  x.beginPath();
  x.moveTo(-10,30);x.lineTo(-10,-24);x.arc(0,-24,10,Math.PI,0,false);
  x.lineTo(10,36);x.arc(1.5,36,8.5,0,Math.PI,false);
  x.lineTo(-7,-17);x.arc(-1, -17, 6, Math.PI, 0, false);x.lineTo(5,20);
  x.stroke();x.restore();
 }
 function posterWaxSeal(x,cx,cy,ch='游'){
  x.save();x.translate(cx,cy);
  x.shadowColor='rgba(44,20,14,0.3)';x.shadowBlur=8;x.shadowOffsetY=4;
  x.beginPath();
  for(let i=0;i<=24;i++){const a=i*Math.PI*2/24,r=28+Math.sin(i*3.1)*1.9+Math.cos(i*2.3)*1.2;if(!i)x.moveTo(Math.cos(a)*r,Math.sin(a)*r);else x.lineTo(Math.cos(a)*r,Math.sin(a)*r)}
  x.closePath();
  const g=x.createRadialGradient(-8,-8,4,0,0,30);
  g.addColorStop(0,'#d46953');g.addColorStop(.55,'#b24735');g.addColorStop(1,'#7c2b1e');
  x.fillStyle=g;x.fill();x.shadowColor='transparent';
  x.strokeStyle='rgba(249,218,200,0.4)';x.lineWidth=1.5;x.beginPath();x.arc(0,0,20,0,Math.PI*2);x.stroke();
  x.fillStyle='#fae0ce';x.textAlign='center';x.textBaseline='middle';
  x.font='700 21px '+SERIF;x.fillText(ch,0,1);
  x.restore();
 }
 function top(canvas,identity,model,index){
  const x=canvas.getContext('2d');
  stationeryFrame(x);
  x.save();
  x.fillStyle='#182E26';
  if(x.roundRect){x.beginPath();x.roundRect(M,60,58,58,12);x.fill();}else x.fillRect(M,60,58,58);
  x.drawImage(identity,M+7,67,44,44);
  x.restore();
  x.fillStyle=INK;x.font='700 29px '+SERIF;x.fillText('游心',M+74,89);
  x.fillStyle=MUTED;x.font='600 14px '+SANS;x.fillText('ROAMIND',M+75,112);
  const badge=({journey:'旅行行程',book:'旅行手账',service:'在地行家',tour:'精选路线'})[model.kind]||'分享图片';
  sealBadge(x,badge,W-M,66);
  x.fillStyle=INK;x.font='700 42px '+SERIF;
  const title=lines(x,model.title||'未命名手账',W-M*2).slice(0,2);
  let y=174;for(const line of title){x.fillText(line,M,y);y+=56}
  const route=model.destinations.join('  ·  ');
  if(route&&model.kind==='book'){
   x.font='500 22px '+SERIF;x.fillStyle=MUTED;
   const sub=lines(x,route,W-M*2)[0];if(sub){x.fillText(sub,M,y-6);y+=28}
  }
  if(index){x.font='500 20px '+SANS;x.fillStyle=CINNABAR;x.fillText('续页',M,y-4);y+=28}
  x.save();x.strokeStyle='rgba(201,166,115,0.65)';x.lineWidth=1.1;
  x.beginPath();x.moveTo(M,y+4);x.lineTo(W/2-18,y+4);x.moveTo(W/2+18,y+4);x.lineTo(W-M,y+4);x.stroke();
  x.fillStyle=BRASS;x.textAlign='center';x.font='14px Georgia,serif';x.fillText('✦',W/2,y+9);x.restore();
  return {x,y:y+32};
 }
 function footer(x,index,count,label='',meta=''){
  const fy=H-106;
  x.save();
  x.strokeStyle='rgba(187,169,138,0.85)';x.lineWidth=1.2;x.setLineDash([7,6]);
  x.beginPath();x.moveTo(M,fy);x.lineTo(W-M,fy);x.stroke();x.setLineDash([]);
  x.fillStyle=PAPER;
  x.beginPath();x.arc(30,fy,10,-Math.PI/2,Math.PI/2);x.fill();
  x.beginPath();x.arc(W-30,fy,10,Math.PI/2,-Math.PI/2);x.fill();
  x.strokeStyle='rgba(28,53,43,0.28)';x.lineWidth=1.4;
  x.beginPath();x.arc(30,fy,10,-Math.PI/2,Math.PI/2);x.stroke();
  x.beginPath();x.arc(W-30,fy,10,Math.PI/2,-Math.PI/2);x.stroke();
  x.fillStyle=INK;x.font='600 21px '+SERIF;
  x.fillText(label||'分享图片 · '+(index+1)+' / '+count,M,H-58);
  x.textAlign='right';x.fillStyle=MUTED;x.font='500 18px '+SANS;
  x.fillText(meta||'游心 ROAMIND',W-M,H-58);
  x.restore();
 }
 const canvas=()=>{const c=document.createElement('canvas');c.width=W;c.height=H;return c};
 const blob=c=>new Promise((yes,no)=>c.toBlob(value=>value?yes(value):no(Error('分享图片未能生成，请重试。')),'image/png'));
 async function buildTextSheets(value,kind,{signal,limit=32}={}){
  const model=projection(value,kind),identity=await brand();check(signal);const sheets=[];let c,x,y;
  function next(){if(sheets.length>=32)throw Error('行程内容超过 32 张图片，请分享行程文件，保留全部安排。');c=canvas();({x,y}=top(c,identity,model,sheets.length));sheets.push(c)}
  next();
  const settings={route:[26,40,MUTED,6],day:[32,48,INK,26],date:[22,34,MUTED,0],entry:[29,43,INK,20],place:[23,35,MUTED,2],body:[24,39,MUTED,6]};
  for(const block of model.blocks){
   if(block.type==='price'){
    if(y+78>H-134){if(sheets.length>=limit)break;next()}
    const price=priceParts(block.text);
    if(price.lead==='参考'||price.lead==='参考价')price.lead='';
    const size=fitPrices(x,[price],36,W-2*M-160),measure=priceMetrics(x,price,size),base=y+38;
    x.fillStyle=MUTED;x.font='600 22px '+SANS;x.fillText('参考价',M+26,base);
    x.fillStyle=INK;drawPrice(x,price,size,W-M-measure.tail,base);y=base+42;
    continue;
   }
   const [size,step,color,gap]=settings[block.type]||settings.body;
   const face=block.type==='day'||block.type==='route'?SERIF:SANS;
   const weight=block.type==='day'||block.type==='entry'?'600 ':'400 ';
   x.font=weight+size+'px '+face;
   const indent=block.type==='entry'||block.type==='place'||block.type==='body'?26:0;
   const wrapped=lines(x,block.text,W-M*2-indent);y+=gap;
   if(block.type==='day'&&y+step<=H-140){
    x.save();x.fillStyle='#EDE4D1';
    if(x.roundRect){x.beginPath();x.roundRect(M-8,y-size+4,W-M*2+16,step+6,8);x.fill();}else x.fillRect(M-8,y-size+4,W-M*2+16,step+6);
    x.fillStyle=CINNABAR;x.fillRect(M-8,y-size+4,5,step+6);x.restore();
   }
   for(const [li,text] of wrapped.entries()){
    if(y+step>H-134){
     if(sheets.length>=limit){footer(x,0,1,'第 1 张');return sheets}
     next();x.font=weight+size+'px '+face;
    }
    if(block.type==='entry'&&li===0){
     x.save();x.fillStyle=BRASS;x.beginPath();x.arc(M+8,y-10,4.5,0,Math.PI*2);x.fill();x.restore();
    }
    x.fillStyle=color;x.fillText(text,M+indent,y);y+=step;
   }
  }
  for(const [i,sheet] of sheets.entries()){check(signal);footer(sheet.getContext('2d'),i,sheets.length,'第 '+(i+1)+' / '+sheets.length+' 张 · '+({journey:'行程',service:'服务',tour:'路线'}[kind]||'分享图片'))}
  return sheets;
 }
 async function textCards(value,kind,{signal,firstOnly=false,cardIndex}={}){
  const sheets=await buildTextSheets(value,kind,{signal,limit:firstOnly&&cardIndex==null?1:32});
  if(cardIndex!=null){
   const idx=Math.max(0,Math.min(sheets.length-1,Number(cardIndex)||0));
   return [await blob(sheets[idx])];
  }
  const output=[];for(const sheet of sheets){check(signal);output.push(await blob(sheet))}return output;
 }
 function bookChoices(book){
  const list=[{cardIndex:0,pageIndex:-1,label:'封面',title:book.title||'手账封面'}];
  (book.pages||[]).forEach((p,i)=>list.push({cardIndex:i+1,pageIndex:i,label:'第 '+(i+1)+' 页',title:p?.title||'手账内页'}));
  return list;
 }
 async function bookCards(book,{signal,firstOnly=false,cardIndex,report=()=>{}}={}){
  const pages=book.pages||[],count=pages.length+1;
  if(!firstOnly&&cardIndex==null&&count>32)throw Error('这本手账共有 '+pages.length+' 页，请分享手账文件，保留全部书页和影音。');
  const model=projection(book,'book'),identity=await brand(),output=[];
  let choices;
  if(cardIndex!=null){
   const clamped=Math.max(0,Math.min(count-1,Number(cardIndex)||0));
   choices=[clamped-1];
  }else if(firstOnly){
   choices=[pages.length?0:-1];
  }else{
   choices=[-1,...pages.map((_,i)=>i)];
  }
  for(const index of choices){
   check(signal);report(index<0?'正在生成封面图片…':'正在绘制第 '+(index+1)+' / '+pages.length+' 页图片…');
   const c=canvas(),{x,y}=top(c,identity,model,0),page=document.createElement('canvas');
   if(index<0)await XYBook.drawCover(page,book,1000);else await XYBook.drawLeaf(page,book,pages[index],index,1000);check(signal);
   const note=index<0?string(book.summary).trim():[string(pages[index]?.place),string(pages[index]?.date)].filter(Boolean).join('  ·  ');
   const quoteSpace=note?58:14;
   const roomHeight=H-148-quoteSpace-y,scale=Math.min((W-M*2-36)/page.width,roomHeight/page.height),w=page.width*scale,h=page.height*scale;
   const px=(W-w)/2,py=y+Math.max(6,(roomHeight-h)/2);
   x.save();
   x.shadowColor='rgba(16,33,27,0.24)';x.shadowBlur=34;x.shadowOffsetY=14;
   x.fillStyle='#EFE5D2';x.fillRect(px-6,py-6,w+26,h+26);
   x.fillStyle=MAT;x.fillRect(px-14,py-14,w+28,h+28);
   x.restore();
   x.strokeStyle='#DDD2BC';x.lineWidth=1.2;x.strokeRect(px-14,py-14,w+28,h+28);
   x.drawImage(page,px,py,w,h);
   const tapeTone=({mint:'#B2CBB8CC',rose:'#E2B8B5CC'})[pages[index]?.tape]||'#E2D2A8CC';
   washiCorner(x,px+16,py-10,-0.52,tapeTone);
   washiCorner(x,px+w-16,py+h+10,-0.52,tapeTone);
   posterClip(x,px+w-92,py-10);
   posterWaxSeal(x,W-M-34,H-148,'游');
   if(note){
    x.save();x.fillStyle=MUTED;x.font='500 22px '+SERIF;x.textAlign='center';
    const caption=lines(x,'「 '+note+' 」',W-M*2-20)[0]||'';
    x.fillText(caption,W/2,py+h+46);x.restore();
   }
   const date=/^\d{4}-\d{2}-\d{2}$/.test(book.startDate||'')?book.startDate.replaceAll('-','.'):'';
   footer(
    x,index+1,count,
    index<0?'手账封面 · 全册共 '+pages.length+' 页':'第 '+String(index+1).padStart(2,'0')+' / '+String(pages.length).padStart(2,'0')+' 页'+(pages[index]?.type==='video'?' · 含影音':''),
    [date,'游心 ROAMIND'].filter(Boolean).join(' · ')
   );
   output.push(await blob(c));
  }
  return output;
 }
 async function drawPostcardFace(book,pageIndex,side,{message='',signal}={}){
  check(signal);
  const PW=1050,PH=720;
  const c=document.createElement('canvas');c.width=PW;c.height=PH;
  const x=c.getContext('2d');
  const pages=book?.pages||[],idx=Number.isInteger(pageIndex)&&pageIndex>=0&&pageIndex<pages.length?pageIndex:-1;
  const pg=idx>=0?pages[idx]:null;
  const place=[pg?.place,(book?.destinations||[]).join(' · '),book?.place].find(Boolean)||'';
  const date=pg?.date||(book?.startDate?book.startDate.replaceAll('-','.'):'');
  const colors=window.XYBook?.palette?await XYBook.palette(book):['#182E26','#2B4A3D','#C8644E','#C9A673','#F6EFE2'];
  check(signal);

  /* Cardstock base with warm fiber grain & hairline border */
  x.fillStyle='#F8F2E4';x.fillRect(0,0,PW,PH);
  x.fillStyle='#8A7B5C10';
  for(let i=0;i<500;i++)x.fillRect(noise(i+7)*PW,noise(i*2+13)*PH,1.4,.9);
  x.strokeStyle='rgba(28,53,43,0.22)';x.lineWidth=1.5;x.strokeRect(20,20,PW-40,PH-40);
  x.strokeStyle='rgba(201,166,115,0.48)';x.lineWidth=1;x.strokeRect(27,27,PW-54,PH-54);

  if(side==='front'){
   const leaf=document.createElement('canvas');
   if(idx<0)await XYBook.drawCover(leaf,book,900);else await XYBook.drawLeaf(leaf,book,pg,idx,900);
   check(signal);
   const fx=48,fy=48,fw=500,fh=624;
   x.save();
   x.shadowColor='rgba(16,33,27,0.22)';x.shadowBlur=22;x.shadowOffsetY=8;
   x.fillStyle='#FFFDF8';x.fillRect(fx-8,fy-8,fw+16,fh+16);
   x.restore();
   x.drawImage(leaf,fx,fy,fw,fh);
   washiCorner(x,fx+18,fy-4,-0.48,'#E2D2A8CC');

   const rx=588,rw=PW-rx-52;
   x.fillStyle=MUTED;x.font='600 14px '+SANS;x.fillText('明信片',rx,80);
   x.strokeStyle='rgba(201,166,115,0.65)';x.lineWidth=1.1;x.beginPath();x.moveTo(rx,96);x.lineTo(rx+rw,96);x.stroke();

   /* Perforated stamp block top-right */
   const sx=PW-166,sy=114,sw=114,sh=132;
   x.save();x.fillStyle='#EFE5D0';x.fillRect(sx,sy,sw,sh);
   x.strokeStyle='#B8523E88';x.lineWidth=1.2;x.setLineDash([4,4]);x.strokeRect(sx,sy,sw,sh);x.setLineDash([]);
   x.fillStyle='#182E26';x.fillRect(sx+10,sy+10,sw-20,sh-38);
   x.fillStyle='#F2C59F';x.textAlign='center';x.font='700 22px '+SERIF;x.fillText('游心',sx+sw/2,sy+54);
   x.font='500 11px '+SANS;x.fillText('ROAMIND',sx+sw/2,sy+74);
   x.fillStyle='#4D6257';x.font='600 11px '+SANS;x.fillText('纪念邮票',sx+sw/2,sy+sh-10);
   /* Wavy cancellation postmark */
   x.strokeStyle='rgba(28,53,43,0.45)';x.lineWidth=1.3;
   x.beginPath();x.arc(sx-12,sy+66,28,0,Math.PI*2);x.stroke();
   x.font='600 10px '+SANS;x.fillStyle='rgba(28,53,43,0.65)';x.fillText(place.slice(0,5),sx-12,sy+70);
   for(let w=0;w<3;w++){
    x.beginPath();const wy=sy+52+w*14;
    for(let t=0;t<=84;t+=6){const py=wy+Math.sin(t*.22)*3;if(!t)x.moveTo(sx+18+t,py);else x.lineTo(sx+18+t,py)}
    x.stroke();
   }
   x.restore();

   /* Title & route caption */
   x.fillStyle=INK;x.font='700 34px '+SERIF;
   const tLines=lines(x,pg?.title||book?.title||'旅途明信片',rw).slice(0,2);
   let ty=306;for(const l of tLines){x.fillText(l,rx,ty);ty+=46}
   x.fillStyle=MUTED;x.font='500 19px '+SERIF;
   const subLines=lines(x,place,rw).slice(0,2);
   ty+=8;for(const l of subLines){x.fillText(l,rx,ty);ty+=30}
   if(date){x.fillStyle=CINNABAR;x.font='600 16px '+SANS;x.fillText(date,rx,ty+14);}

   /* Trip palette strip at bottom-right */
   x.fillStyle=MUTED;x.font='600 12px '+SANS;x.fillText('手账配色',rx,PH-112);
   const swW=(rw-24)/5;
   colors.forEach((hex,i)=>{
    const bx=rx+i*(swW+6);
    x.fillStyle=hex;x.fillRect(bx,PH-98,swW,32);
    x.strokeStyle='rgba(28,53,43,0.18)';x.lineWidth=1;x.strokeRect(bx,PH-98,swW,32);
   });

  }else{
   /* Back of postcard */
   const mid=Math.round(PW*0.54);
   x.fillStyle=INK;x.font='700 18px '+SERIF;x.fillText('留言',54,74);
   x.strokeStyle='rgba(201,166,115,0.65)';x.lineWidth=1.1;x.beginPath();x.moveTo(54,90);x.lineTo(PW-54,90);x.stroke();
   /* Vertical center divider */
   x.save();x.strokeStyle='rgba(28,53,43,0.22)';x.lineWidth=1.2;x.setLineDash([6,6]);
   x.beginPath();x.moveTo(mid,112);x.lineTo(mid,PH-52);x.stroke();x.restore();

   /* Left message area */
   const note=string(message).trim()||string(book?.summary).trim()||string(pg?.text).trim()||'';
   x.fillStyle=INK;x.font='500 26px '+SERIF;
   const bodyLines=lines(x,note,mid-108).slice(0,7);
   let my=164;
   for(const l of bodyLines){
    x.fillText(l,56,my);
    x.strokeStyle='rgba(201,166,115,0.28)';x.lineWidth=.9;x.beginPath();x.moveTo(56,my+12);x.lineTo(mid-44,my+12);x.stroke();
    my+=52;
   }
   posterWaxSeal(x,104,PH-102,'游');
   x.fillStyle=MUTED;x.font='500 17px '+SERIF;
   if(place)x.fillText('寄自 '+place,152,PH-106);
   if(date){x.font='500 14px '+SANS;x.fillText(date,152,PH-80);}

   /* Right side: postal code boxes + stamp placeholder + address lines */
   const rx=mid+42,rw=PW-rx-54;
   for(let i=0;i<6;i++){
    x.strokeStyle=CINNABAR;x.lineWidth=1.4;x.strokeRect(rx+i*40,124,30,36);
   }
   const stx=PW-168,sty=116;
   x.save();x.strokeStyle='rgba(28,53,43,0.34)';x.lineWidth=1.2;x.setLineDash([4,4]);x.strokeRect(stx,sty,110,126);x.setLineDash([]);
   x.fillStyle=MUTED;x.textAlign='center';x.font='500 14px '+SERIF;x.fillText('贴邮票处',stx+55,sty+60);
   x.restore();

   const addrs=[book?.title||'',place,date||''];
   for(let i=0;i<3;i++){
    const ay=330+i*86;
    x.fillStyle=i===0?INK:MUTED;x.font=(i===0?'600 24px ':'500 19px ')+SERIF;
    x.fillText(lines(x,addrs[i],rw)[0]||'',rx,ay);
    x.strokeStyle='rgba(28,53,43,0.25)';x.lineWidth=1.1;x.beginPath();x.moveTo(rx,ay+14);x.lineTo(rx+rw,ay+14);x.stroke();
   }
   x.fillStyle=MUTED;x.font='500 13px '+SANS;x.fillText('游心 ROAMIND',rx,PH-52);
  }
  return c;
 }
 async function postcardFace(book,pageIndex,side,options={}){
  const c=await drawPostcardFace(book,pageIndex,side,options);
  return blob(c);
 }
 async function postcardPair(book,pageIndex,{message='',signal}={}){
  check(signal);
  const [front,back]=await Promise.all([
   drawPostcardFace(book,pageIndex,'front',{message,signal}),
   drawPostcardFace(book,pageIndex,'back',{message,signal})
  ]);
  check(signal);
  const c=canvas(),x=c.getContext('2d');
  stationeryFrame(x);
  x.fillStyle=INK;x.font='700 26px '+SERIF;x.fillText('游心 · 双面明信片',M,94);
  sealBadge(x,'正反面',W-M,60);
  const pw=W-M*2,ph=Math.round(pw*(720/1050));
  const y1=130,y2=y1+ph+94;
  x.save();x.shadowColor='rgba(16,33,27,0.2)';x.shadowBlur=24;x.shadowOffsetY=8;
  x.drawImage(front,M,y1,pw,ph);
  x.drawImage(back,M,y2,pw,ph);
  x.restore();
  const foldY=y1+ph+47;
  x.save();x.strokeStyle='rgba(184,82,62,0.55)';x.lineWidth=1.3;x.setLineDash([8,6]);
  x.beginPath();x.moveTo(M,foldY);x.lineTo(W-M,foldY);x.stroke();x.setLineDash([]);
  x.fillStyle=PAPER;x.fillRect(W/2-128,foldY-14,256,28);
  x.fillStyle=MUTED;x.textAlign='center';x.font='500 16px '+SERIF;x.fillText('沿虚线对折',W/2,foldY+6);x.restore();
  footer(x,0,1,book?.title||'游心纪念明信片','游心 ROAMIND');
  return blob(c);
 }
 async function items(value,kind,{signal}={}){
  check(signal);
  if(kind==='book')return bookChoices(value);
  const sheets=await buildTextSheets(value,kind,{signal});
  return sheets.map((_,i)=>({cardIndex:i,pageIndex:i,label:'第 '+(i+1)+' 张',title:string(value.title)}));
 }
 async function render(value,kind,options={}){check(options.signal);return kind==='book'?bookCards(value,options):textCards(value,kind,options)}
 async function renderAt(value,kind,cardIndex,options={}){check(options.signal);return (await render(value,kind,{...options,cardIndex}))[0]}
 return {projection,items,render,renderAt,postcardFace,postcardPair,printPrice,preview:async(value,kind,options={})=>(await render(value,kind,{...options,firstOnly:options.cardIndex==null}))[0]};
})();
