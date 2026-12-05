/* Shared paper, decoration and geometry system. Drawing stays synchronous once
   assets are decoded, so dragging never rebuilds a page or waits for a font. */
var JournalStudio=(()=>{
 const W=384,H=480,hand='"Roamind Source Han","Source Han Sans CN",sans-serif';
 const clamp=(n,min,max)=>Math.max(min,Math.min(max,Number.isFinite(Number(n))?Number(n):min));
 const frames={
  scene:{x:192,y:182,w:330,h:244,rotation:0},post:{x:163,y:190,w:264,h:252,rotation:-5},
  verse:{x:282,y:123,w:132,h:146,rotation:4},cute:{x:192,y:188,w:280,h:226,rotation:-3},
  botanic:{x:171,y:190,w:266,h:240,rotation:0},film:{x:192,y:194,w:314,h:202,rotation:0},
  atlas:{x:220,y:188,w:250,h:218,rotation:3},blossom:{x:192,y:188,w:266,h:224,rotation:0},
  ledger:{x:238,y:182,w:220,h:224,rotation:0}
 };
 function palette(page){return JournalDesign.pageThemes[page?.colorTheme]||JournalDesign.pageThemes[JournalDesign.layouts[page?.layout]?.theme]||JournalDesign.pageThemes.ivory}
 function inkColor(color,t){
  const light=hex=>{const rgb=String(hex).match(/[a-f\d]{2}/gi);if(rgb?.length!==3)return null;const a=rgb.map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*a[0]+.7152*a[1]+.0722*a[2]};
  const a=light(color),b=light(t.paper);return a!=null&&b!=null&&(Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5?color:t.ink;
 }
 function shape(base,placement={}){
  const scale=clamp(placement.scale??1,.2,3);
  return {x:placement.x==null?base.x:clamp(placement.x,0,1)*W,y:placement.y==null?base.y:clamp(placement.y,0,1)*H,w:base.w*scale,h:base.h*scale,rotation:clamp(placement.rotation??base.rotation??0,-180,180),scale};
 }
 function mediaFrame(page){const base={...(frames[page.layout]||frames.scene)},p=page.mediaPlacement;if(p?.baseWidth)base.w=clamp(p.baseWidth,20,768);if(p?.baseHeight)base.h=clamp(p.baseHeight,20,960);return {...shape(base,p),key:'media',label:'本页影像',fit:'cover'}}
 function decorationSize(type){return ({ticket:[156,58],mark:[94,76],star:[94,88],sun:[102,86],smile:[110,76],heart:[102,88],flower:[110,90],leaf:[108,116],ribbon:[76,112]})[type]||[100,60]}
 function decorationFrame(s,index){const [w,h]=decorationSize(s.type);return {...shape({x:W*.78,y:H*.87,w,h},s),key:'sticker:'+index,label:JournalDesign.widgets[s.type]?.name||'装饰'}}
 function noteFrame(note,index){const lines=String(note.text||'').split('\n'),w=Math.min(180,Math.max(48,...lines.map(s=>Array.from(s).length*16))),h=Math.max(24,Math.min(4,Math.ceil(w/160)+lines.length-1)*21);return {...shape({x:W*(note.x??.15)+w/2,y:H*(note.y??.5)+h/2-16,w,h}, {...note,x:undefined,y:undefined}),key:'note:'+index,label:'旁注'}}
 function materialFrame(item,image,index){
  const max=({small:[87,115],medium:[136,171],large:[210,253]})[item.size]||[136,171],iw=image?.naturalWidth||image?.width||136,ih=image?.naturalHeight||image?.height||171,k=Math.min(max[0]/iw,max[1]/ih);
  return {...shape({x:W*.68,y:H*.68,w:iw*k,h:ih*k},item),key:index==='scrap'?'scrap':'material:'+item.id,label:item.name||'贴入素材'};
 }
 function hit(objects,x,y){
  for(let i=objects.length-1;i>=0;i--){const o=objects[i],a=-o.rotation*Math.PI/180,dx=x*W-o.x,dy=y*H-o.y,u=dx*Math.cos(a)-dy*Math.sin(a),v=dx*Math.sin(a)+dy*Math.cos(a);if(Math.abs(u)<=o.w/2+7&&Math.abs(v)<=o.h/2+7)return o}
  return null;
 }
 function target(page,key,create=false){
  if(key==='media')return page.mediaPlacement||(create?(page.mediaPlacement={}):null);if(key==='scrap')return page.scrapPlacement||(create?(page.scrapPlacement={}):null);
  const [kind,id]=String(key).split(':');return kind==='material'?page.materials?.find(m=>m.id===id):kind==='sticker'?page.stickers?.[+id]:kind==='note'?page.notes?.[+id]:null;
 }
 function move(page,key,frame,dx,dy){const t=target(page,key,true);if(!t)return;if(key.startsWith('note:')){t.x=clamp((t.x??.15)+dx,0,.95);t.y=clamp((t.y??.5)+dy,.02,.98)}else{t.x=clamp(frame.x/W+dx,0,1);t.y=clamp(frame.y/H+dy,0,1)}t.designed=false}
 function transform(page,key,values){const t=target(page,key,true);if(!t)return false;if(values.scale!=null)t.scale=clamp(values.scale,.2,3);if(values.rotation!=null)t.rotation=clamp(values.rotation,-180,180);t.designed=false;return true}
 function line(c,x,y,x2,y2,color,width=1){c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.strokeStyle=color;c.lineWidth=width;c.stroke()}
 function round(c,x,y,w,h,r=8){c.beginPath();if(c.roundRect)c.roundRect(x,y,w,h,r);else c.rect(x,y,w,h)}
 function text(c,value,x,y,w,h,{size=16,color='#293c31',bold=false,center=false,serif=false,leading=1.48}={}){
  const family=serif?'"Noto Serif SC",Songti SC,serif':hand;
  let lines=[],step;
  function wrap(){lines=[];let row='';for(const ch of String(value||'')){if(ch==='\n'){lines.push(row);row='';continue}if(row&&c.measureText(row+ch).width>w){lines.push(row);row=''}row+=ch}if(row)lines.push(row)}
  do{c.font=(bold?'600 ':'400 ')+size+'px '+family;wrap();step=size*leading;if(lines.length*step<=h||size<=10)break;size-=.5}while(size>=10);
  const count=Math.max(1,Math.floor(h/step));if(lines.length>count){lines.length=count;let last=lines[count-1];while(last&&c.measureText(last+'…').width>w)last=last.slice(0,-1);lines[count-1]=last+'…'}
  c.fillStyle=color;c.textAlign=center?'center':'left';lines.forEach((s,i)=>c.fillText(s,x+(center?w/2:0),y+size+i*step,w));c.textAlign='left';return lines.length*step;
 }
 function photo(c,img,f,{frameColor='#fffdf4',rounded=0,film=false,frame}={}){
  if(!img)return;c.save();c.translate(f.x,f.y);c.rotate(f.rotation*Math.PI/180);const x=-f.w/2,y=-f.h/2;
  c.shadowColor='#17251d4d';c.shadowBlur=4;c.shadowOffsetY=3;c.fillStyle=frameColor;round(c,x-5,y-5,f.w+10,f.h+10,rounded);c.fill();c.shadowColor='transparent';
  c.save();round(c,x,y,f.w,f.h,rounded);c.clip();const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height,k=Math.max(f.w/iw,f.h/ih);c.drawImage(img,-iw*k/2,-ih*k/2,iw*k,ih*k);c.restore();
  if(film){c.fillStyle='#f3e6c5';for(let at=x;at<x+f.w;at+=20){c.fillRect(at,y-15,10,6);c.fillRect(at,y+f.h+9,10,6)}}
  frame?.(c,{cx:f.x,cy:f.y,width:f.w,height:f.h,angle:f.rotation,fit:'cover'});c.restore();
 }
 function paper(c,p,img,t){
  c.fillStyle=t.paper;c.fillRect(0,0,W,H);if(img){c.save();c.globalAlpha=.12;c.drawImage(img,0,0,W,H);c.restore()}
  c.save();c.strokeStyle=t.muted;c.globalAlpha=.14;
  if(p.layout==='atlas'){for(let x=24;x<W;x+=24)line(c,x,0,x,H,t.muted,.5);for(let y=24;y<H;y+=24)line(c,0,y,W,y,t.muted,.5)}
  if(p.layout==='verse'||p.layout==='ledger'){for(let y=108;y<445;y+=22)line(c,24,y,360,y,t.muted,.5)}
  if(p.layout==='cute'){c.fillStyle=t.accent;for(let x=18;x<W;x+=28)for(let y=16;y<H;y+=28){c.beginPath();c.arc(x,y,1.6,0,Math.PI*2);c.fill()}}
  c.restore();const edge=c.createLinearGradient(0,0,13,0);edge.addColorStop(0,'#17291f22');edge.addColorStop(1,'#17291f00');c.fillStyle=edge;c.fillRect(0,0,13,H);
 }
 function paint({ctx:c,book,page:p,index=0,paper:stock,photo:img,frame}){
  const t=palette(p),kind=p.layout||'scene',f=mediaFrame(p),has=!!img&&!p.hideMedia;paper(c,p,stock,t);
  c.fillStyle=t.accent;
  if(kind==='scene'){c.fillRect(25,29,24,3);text(c,p.place||'沿途的一刻',58,20,255,24,{size:12,color:t.muted});}
  if(kind==='post'){c.fillStyle=t.soft;c.save();c.translate(267,250);c.rotate(.06);c.fillRect(-82,-122,160,230);c.restore();line(c,27,44,358,44,t.accent,2);text(c,'TRAVEL NOTES',27,24,250,20,{size:11,color:t.accent,bold:true});}
  if(kind==='verse'){text(c,'致 · 沿途的自己',26,27,270,30,{size:13,color:t.muted,serif:true});line(c,26,66,357,66,t.accent,.7)}
  if(kind==='cute'){c.fillStyle=t.soft;round(c,19,43,346,296,22);c.fill();text(c,'今天也有小小的好事',30,23,324,25,{size:12,color:t.accent,center:true})}
  if(kind==='botanic'){c.strokeStyle=t.accent;c.lineWidth=1;c.strokeRect(20,20,344,436);text(c,'FIELD COLLECTION',35,32,290,20,{size:10,color:t.accent});for(let y=92;y<281;y+=31){line(c,333,y,354,y-12,t.accent,1);line(c,343,y-1,343,y+15,t.accent,1)}}
  if(kind==='film'){c.fillStyle=t.soft;c.fillRect(0,0,W,63);text(c,'SCENE '+String(index+1).padStart(2,'0'),25,23,330,25,{size:12,color:t.accent,bold:true});line(c,24,330,360,330,t.muted,.8)}
  if(kind==='atlas'){text(c,'沿着地图慢慢走',24,25,330,25,{size:13,color:t.ink});c.save();c.strokeStyle=t.accent;c.lineWidth=2;c.setLineDash([4,5]);c.beginPath();c.moveTo(42,93);c.bezierCurveTo(14,225,91,270,63,357);c.stroke();c.setLineDash([]);for(const [x,y] of [[42,93],[54,221],[63,357]]){c.fillStyle=t.paper;c.beginPath();c.arc(x,y,5,0,7);c.fill();c.stroke()}c.restore()}
  if(kind==='blossom'){c.fillStyle=t.soft;c.beginPath();c.ellipse(192,201,169,168,0,0,7);c.fill();text(c,'FLOWERS ALONG THE WAY',24,22,336,26,{size:9.5,color:t.accent,center:true})}
  if(kind==='ledger'){c.fillStyle=t.accent;c.fillRect(21,22,70,30);text(c,'NO. '+String(index+1).padStart(3,'0'),27,29,62,18,{size:10,color:t.paper,bold:true});line(c,110,22,110,424,t.accent,1);text(c,[p.place,p.date].filter(Boolean).join('\n'),23,78,72,190,{size:12,color:t.muted});}
  if(has)photo(c,img,f,{frameColor:kind==='film'?'#101d18':'#fffaf0',rounded:kind==='cute'?16:kind==='blossom'?42:0,film:kind==='film',frame});
  let title={x:27,y:has?326:91,w:328,h:48},body={x:28,y:has?377:155,w:328,h:74};
  if(kind==='verse'){title={x:27,y:has?215:88,w:328,h:60};body={x:29,y:has?281:165,w:326,h:164}}
  if(kind==='post'){title.y=334;body.y=382}
  if(kind==='cute'){title={x:37,y:has?336:97,w:310,h:48};body={x:37,y:has?389:166,w:310,h:57}}
  if(kind==='botanic'){title={x:36,y:has?328:94,w:284,h:47};body={x:36,y:has?379:162,w:281,h:61}}
  if(kind==='film'){title={x:27,y:has?344:111,w:328,h:45};body={x:28,y:has?395:179,w:328,h:54}}
  if(kind==='atlas'){title={x:94,y:has?323:85,w:258,h:49};body={x:94,y:has?378:151,w:258,h:72}}
  if(kind==='blossom'){title={x:37,y:has?327:102,w:310,h:50};body={x:37,y:has?384:170,w:310,h:63}}
  if(kind==='ledger'){title={x:127,y:has?318:78,w:226,h:58};body={x:127,y:has?384:155,w:226,h:65}}
  text(c,p.title||'',title.x,title.y,title.w,title.h,{size:kind==='film'?23:kind==='verse'?23:21,color:t.ink,bold:kind!=='verse',serif:kind==='verse',center:kind==='cute'||kind==='blossom'});
  text(c,p.text||'',body.x,body.y,body.w,has?body.h:Math.min(285,H-body.y-38),{size:15,color:t.ink,serif:kind==='verse',center:kind==='cute'||kind==='blossom'});
  line(c,25,460,50,460,t.accent,.8);text(c,[book?.title,p.date].filter(Boolean).join(' · '),58,453,266,18,{size:8.5,color:t.muted});text(c,String(index+1).padStart(2,'0'),341,452,22,20,{size:10,color:t.muted});
  return has?[f]:[];
 }
 function star(c,x,y,r,points=5){c.beginPath();for(let i=0;i<points*2;i++){const a=-Math.PI/2+i*Math.PI/points,k=i%2?r*.44:r;c[i?'lineTo':'moveTo'](x+Math.cos(a)*k,y+Math.sin(a)*k)}c.closePath()}
 function decoration(c,s,t,index){
  const original=JournalDesign.widgets[s.type];if(!original)return null;const spec={...original,color:inkColor(original.color,t)},f=decorationFrame(s,index),w=f.w/f.scale,h=f.h/f.scale,fields=JournalDesign.widget(s.type,s.fields).fields;
  c.save();c.translate(f.x,f.y);c.rotate(f.rotation*Math.PI/180);c.scale(f.scale,f.scale);c.lineWidth=1.5;c.strokeStyle=spec.color;c.fillStyle='#f8ecd1';c.shadowColor='#18241d33';c.shadowBlur=3;c.shadowOffsetY=2;
  if(s.type==='ticket'){c.fillRect(-w/2,-h/2,w,h);c.shadowColor='transparent';c.setLineDash([3,2]);line(c,w/2-20,-h/2+4,w/2-20,h/2-4,spec.color,.8);c.setLineDash([]);c.strokeRect(-w/2+4,-h/2+4,w-8,h-8);text(c,'沿 线 车 票',-w/2+11,-h/2+8,w-31,14,{size:8,color:spec.color});text(c,fields.from+' → '+fields.to,-w/2+10,-3,w-23,25,{size:12,color:'#3c4032',bold:true})}
  if(s.type==='mark'){c.shadowColor='transparent';c.fillStyle=spec.color;c.beginPath();c.arc(0,0,35,0,7);c.setLineDash([2,2]);c.stroke();c.setLineDash([]);c.beginPath();c.arc(0,0,31,0,7);c.stroke();text(c,fields.label,-30,-10,60,30,{size:12,color:spec.color,center:true});text(c,'ROAMIND',-27,18,54,12,{size:7,color:spec.color,center:true})}
  if(s.type==='star'){star(c,0,-6,37);c.fillStyle='#e0c48a';c.fill();c.shadowColor='transparent';c.stroke();text(c,fields.label,-42,30,84,17,{size:10,color:spec.color,center:true});c.fillStyle=spec.color;c.beginPath();c.arc(35,-31,2.3,0,7);c.fill()}
  if(s.type==='sun'){c.fillStyle='#f0d291';c.beginPath();c.arc(0,-10,20,0,7);c.fill();c.shadowColor='transparent';for(let i=0;i<12;i++){const a=i*Math.PI/6;line(c,Math.cos(a)*27,-10+Math.sin(a)*27,Math.cos(a)*34,-10+Math.sin(a)*34,spec.color,1.5)}text(c,fields.label,-50,29,100,17,{size:10,color:spec.color,center:true})}
  if(s.type==='smile'){c.fillStyle='#e4d9a9';round(c,-52,-33,104,64,23);c.fill();c.shadowColor='transparent';c.stroke();c.fillStyle=spec.color;for(const x of [-9,9]){c.beginPath();c.arc(x,-15,2.2,0,7);c.fill()}c.beginPath();c.arc(0,-14,12,.2,Math.PI-.2);c.stroke();text(c,fields.label,-44,9,88,18,{size:10.5,color:spec.color,center:true})}
  if(s.type==='heart'){c.beginPath();c.moveTo(0,29);c.bezierCurveTo(-55,0,-53,-37,-25,-37);c.bezierCurveTo(-8,-37,0,-23,0,-15);c.bezierCurveTo(7,-44,48,-45,45,-15);c.bezierCurveTo(43,3,16,21,0,29);c.closePath();c.fillStyle='#e6b0ba';c.fill();c.shadowColor='transparent';c.stroke();text(c,fields.label,-35,-9,70,28,{size:11,color:'#693746',center:true})}
  if(s.type==='flower'){c.fillStyle='#d9a6b5';for(let i=0;i<6;i++){const a=i*Math.PI/3;c.beginPath();c.ellipse(Math.cos(a)*18,-8+Math.sin(a)*18,13,20,a,0,7);c.fill()}c.shadowColor='transparent';c.fillStyle='#e5cc86';c.beginPath();c.arc(0,-8,11,0,7);c.fill();text(c,fields.label,-50,33,100,16,{size:10,color:spec.color,center:true})}
  if(s.type==='leaf'){c.fillStyle='#e2d9be';c.fillRect(-49,-52,98,104);c.shadowColor='transparent';c.strokeStyle='#52724b';line(c,-19,24,16,-37,'#52724b',1.6);for(let i=0;i<5;i++){const y=12-i*11;c.save();c.translate(-12+i*6,y);c.rotate(i%2?-.8:.8);c.fillStyle=i%2?'#75946b':'#587d55';c.beginPath();c.ellipse(i%2?-9:9,-6,7,18,i%2?-.4:.4,0,7);c.fill();c.restore()}text(c,fields.label,-43,31,86,16,{size:9.5,color:'#3e603e',center:true})}
  if(s.type==='ribbon'){c.fillStyle='#698397';c.beginPath();c.moveTo(-31,-54);c.lineTo(31,-54);c.lineTo(31,52);c.lineTo(0,36);c.lineTo(-31,52);c.closePath();c.fill();c.shadowColor='transparent';c.setLineDash([2,2]);line(c,-26,-48,-26,40,'#e4e3cf',.8);line(c,26,-48,26,40,'#e4e3cf',.8);c.setLineDash([]);text(c,fields.label,-22,-34,44,65,{size:12,color:'#fff5df',center:true})}
  c.restore();return f;
 }
 function pasted(c,item,img,key,tape='cream'){
  if(!img)return null;const f=materialFrame(item,img,key),isLeaf=item.src==='asset:field-sprig';c.save();c.translate(f.x,f.y);c.rotate(f.rotation*Math.PI/180);
  c.shadowColor='#20302344';c.shadowBlur=3;c.shadowOffsetY=2;if(!isLeaf){c.fillStyle='#fffbed';c.fillRect(-f.w/2-3,-f.h/2-3,f.w+6,f.h+6)}c.drawImage(img,-f.w/2,-f.h/2,f.w,f.h);c.shadowColor='transparent';
  c.fillStyle=({cream:'#d6c694bf',mint:'#afc6aebf',rose:'#d5b1b8bf'})[tape]||'#d6c694bf';c.save();c.translate(0,-f.h/2);c.rotate(-.08);c.fillRect(-Math.min(28,f.w*.2),-6,Math.min(56,f.w*.4),12);c.restore();c.restore();return f;
 }
 function annotate(c,page,t,images={}){
  const objects=[];
  if(page.scrap&&images.scrap){const f=pasted(c,{src:page.scrap,...page.scrapPlacement},images.scrap,'scrap',page.tape);if(f)objects.push(f)}
  for(const [i,m] of (page.materials||[]).entries()){const f=pasted(c,m,images.materials?.[i],i,page.tape);if(f){f.key='material:'+m.id;objects.push(f)}}
  for(const [i,n] of (page.notes||[]).entries()){
   const f=noteFrame(n,i);c.save();c.translate(f.x,f.y);c.rotate(f.rotation*Math.PI/180);c.scale(f.scale,f.scale);text(c,n.text,-f.w/f.scale/2,-f.h/f.scale/2,f.w/f.scale,f.h/f.scale,{size:16,color:inkColor(n.color||t.ink,t)});c.restore();objects.push(f);
  }
  for(const [i,s] of (page.stickers||[]).entries()){const f=decoration(c,s,t,i);if(f)objects.push(f)}
  for(const l of page.strokes||[]){if(!l.points?.length)continue;c.strokeStyle=inkColor(l.color||t.ink,t);c.fillStyle=c.strokeStyle;c.lineWidth=2.6;c.lineCap='round';c.lineJoin='round';c.beginPath();l.points.forEach(([x,y],i)=>c[i?'lineTo':'moveTo'](x*W,y*H));c.stroke();if(l.points.length===1){c.beginPath();c.arc(l.points[0][0]*W,l.points[0][1]*H,1.3,0,7);c.fill()}}
  return objects;
 }
 function selection(c,f){if(!f)return;c.save();c.translate(f.x,f.y);c.rotate(f.rotation*Math.PI/180);c.strokeStyle='#fff9df';c.lineWidth=1.5;c.setLineDash([4,3]);c.strokeRect(-f.w/2-6,-f.h/2-6,f.w+12,f.h+12);c.setLineDash([]);c.strokeStyle='#2c624b';c.lineWidth=.8;c.strokeRect(-f.w/2-7,-f.h/2-7,f.w+14,f.h+14);c.fillStyle='#fff8e3';for(const [x,y] of [[-f.w/2-6,-f.h/2-6],[f.w/2+6,f.h/2+6]]){c.beginPath();c.arc(x,y,4,0,7);c.fill();c.stroke()}c.restore()}
 return {W,H,clamp,palette,inkColor,frames,shape,mediaFrame,decorationFrame,materialFrame,noteFrame,hit,target,move,transform,paint,annotate,selection,text};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=JournalStudio;
