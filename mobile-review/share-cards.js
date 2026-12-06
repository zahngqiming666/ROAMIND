/* Share images contain only the selected itinerary or the pages arranged in this book. */
window.RoamindShareCards=(()=>{
 const W=1000,H=1500,M=66,INK='#1d3c2e',MUTED='#586d60',PAPER='#f2edde';
 const string=value=>typeof value==='string'?value:'';
 const check=signal=>{if(signal?.aborted)throw new DOMException('已取消分享','AbortError')};
 function projection(value,kind){
  const result={kind,title:string(value.title),destinations:Array.isArray(value.destinations)?value.destinations.filter(v=>typeof v==='string'):[],blocks:[]};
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
   add(string(value.summary)||string(value.description),'body');add(string(value.duration),'place');add(string(value.includes),'body');add(string(value.priceHint),'body');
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
  const out=[];let line='';for(const char of Array.from(String(text||''))){if(char==='\n'){out.push(line);line='';continue}if(line&&ctx.measureText(line+char).width>width){out.push(line);line=char}else line+=char}if(line)out.push(line);return out;
 }
 function top(canvas,identity,model,index){
  const x=canvas.getContext('2d');x.fillStyle=PAPER;x.fillRect(0,0,W,H);x.fillStyle=INK;x.fillRect(0,0,W,14);
  x.drawImage(identity,M,48,66,66);x.font='600 32px sans-serif';x.fillText('游心',M+84,84);x.font='17px sans-serif';x.fillText('R O A M I N D',M+86,110);
  x.textAlign='right';x.fillStyle=MUTED;x.font='24px sans-serif';x.fillText(({journey:'旅行行程',book:'旅行手账',service:'在地服务',tour:'旅行路线'})[model.kind]||'旅行分享',W-M,88);x.textAlign='left';
  x.fillStyle=INK;x.font='600 42px sans-serif';const title=lines(x,model.title,W-M*2);let y=178;for(const line of title){x.fillText(line,M,y);y+=58}
  if(index){x.font='22px sans-serif';x.fillStyle=MUTED;x.fillText('接上一张',M,y);y+=36}
  return {x,y:y+18};
 }
 function footer(x,index,count,label=''){
  x.strokeStyle='#c7cdbd';x.lineWidth=1;x.beginPath();x.moveTo(M,H-99);x.lineTo(W-M,H-99);x.stroke();x.fillStyle=MUTED;x.font='22px sans-serif';x.fillText(label||'游心 · '+(index+1)+' / '+count,M,H-50);x.textAlign='right';x.fillText('ROAMIND',W-M,H-50);x.textAlign='left';
 }
 const canvas=()=>{const c=document.createElement('canvas');c.width=W;c.height=H;return c};
 const blob=canvas=>new Promise((yes,no)=>canvas.toBlob(value=>value?yes(value):no(Error('分享图片未能生成，请重试。')),'image/png'));
 async function textCards(value,kind,{signal,firstOnly=false}={}){
  const model=projection(value,kind),identity=await brand();check(signal);const sheets=[];let c,x,y;
  function next(){if(sheets.length>=32)throw Error('行程内容超过 32 张图片，请分享行程文件，保留全部安排。');c=canvas();({x,y}=top(c,identity,model,sheets.length));sheets.push(c)}
  next();const settings={route:[29,44,MUTED,15],day:[34,48,INK,30],date:[25,38,MUTED,0],entry:[31,45,INK,24],place:[25,38,MUTED,2],body:[26,41,MUTED,8]};
  for(const block of model.blocks){const [size,step,color,gap]=settings[block.type]||settings.body;x.font=(block.type==='day'||block.type==='entry'?'600 ':'')+size+'px sans-serif';const wrapped=lines(x,block.text,W-M*2);y+=gap;
   for(const text of wrapped){if(y+step>H-125){if(firstOnly){footer(x,0,1,'游心 · 行程图片预览');return [await blob(c)]}next();x.font=(block.type==='day'||block.type==='entry'?'600 ':'')+size+'px sans-serif'}x.fillStyle=color;x.fillText(text,M,y);y+=step}
  }
  const output=[];for(const [i,sheet] of sheets.entries()){check(signal);footer(sheet.getContext('2d'),i,sheets.length);output.push(await blob(sheet))}return output;
 }
 async function bookCards(book,{signal,firstOnly=false,report=()=>{}}={}){
  const count=book.pages.length+1;if(!firstOnly&&count>32)throw Error('这本手账共有 '+book.pages.length+' 页，请分享手账文件，保留全部书页和影音。');
  const model=projection(book,'book'),identity=await brand(),output=[];
  const choices=firstOnly?[book.pages.length?0:-1]:[-1,...book.pages.map((_,i)=>i)];
  for(const index of choices){check(signal);report(index<0?'正在生成封面图片…':'正在生成第 '+(index+1)+' / '+book.pages.length+' 页图片');
   const c=canvas(),{x,y}=top(c,identity,model,0),page=document.createElement('canvas');
   if(index<0)await XYBook.drawCover(page,book,1000);else await XYBook.drawLeaf(page,book,book.pages[index],index,1000);check(signal);
   const roomHeight=H-135-y,scale=Math.min((W-M*2)/page.width,roomHeight/page.height),w=page.width*scale,h=page.height*scale;
   x.save();x.shadowColor='#1a30282e';x.shadowBlur=22;x.shadowOffsetY=8;x.fillStyle='#fffaf0';x.fillRect((W-w)/2-8,y-8,w+16,h+16);x.restore();x.drawImage(page,(W-w)/2,y,w,h);
   footer(x,index+1,count,index<0?'封面 · 共 '+book.pages.length+' 页':'第 '+(index+1)+' / '+book.pages.length+' 页'+(book.pages[index].type==='video'?' · 影音请打开手账文件':''));output.push(await blob(c));
  }
  return output;
 }
 async function render(value,kind,options={}){check(options.signal);return kind==='book'?bookCards(value,options):textCards(value,kind,options)}
 return {projection,render,preview:async(value,kind,options={})=>(await render(value,kind,{...options,firstOnly:true}))[0]};
})();
