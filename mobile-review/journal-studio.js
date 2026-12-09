/* Shared paper, decoration and geometry system. Drawing stays synchronous once
   assets are decoded, so dragging never rebuilds a page or waits for a font. */
var JournalStudio=(()=>{
 const W=384,H=480,hand='"Roamind Source Han","Source Han Sans CN",sans-serif',serif='"Noto Serif CJK SC","Songti SC","STSong",Georgia,serif';
 const clamp=(n,min,max)=>Math.max(min,Math.min(max,Number.isFinite(Number(n))?Number(n):min));
 const frames={
  scene:{x:192,y:186,w:322,h:228,rotation:0},magazine:{x:192,y:198,w:330,h:216,rotation:0},
  post:{x:164,y:190,w:254,h:232,rotation:-4.2},verse:{x:282,y:126,w:128,h:142,rotation:3.6},
  cute:{x:192,y:186,w:268,h:212,rotation:-2.2},diary:{x:192,y:196,w:270,h:208,rotation:1.6},
  polco:{x:192,y:188,w:244,h:214,rotation:-2.4},cafe:{x:184,y:192,w:260,h:212,rotation:-1.8},
  botanic:{x:174,y:190,w:256,h:228,rotation:0},film:{x:192,y:194,w:312,h:196,rotation:0},
  atlas:{x:218,y:188,w:244,h:212,rotation:2.4},blossom:{x:192,y:188,w:256,h:212,rotation:0},
  ledger:{x:238,y:184,w:214,h:218,rotation:0},airmail:{x:192,y:192,w:296,h:206,rotation:-1.4},
  gallery:{x:192,y:182,w:260,h:204,rotation:0}
 };
 function palette(page){return JournalDesign.pageThemes[page?.colorTheme]||JournalDesign.pageThemes.ivory}
 function inkColor(color,t){
  const light=hex=>{const rgb=String(hex).match(/[a-f\d]{2}/gi);if(rgb?.length!==3)return null;const a=rgb.map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*a[0]+.7152*a[1]+.0722*a[2]};
  const a=light(color),b=light(t.paper);return a!=null&&b!=null&&(Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.2?color:t.ink;
 }
 function shape(base,placement={}){
  const scale=clamp(placement.scale??1,.2,3);
  return {x:placement.x==null?base.x:clamp(placement.x,0,1)*W,y:placement.y==null?base.y:clamp(placement.y,0,1)*H,w:base.w*scale,h:base.h*scale,rotation:clamp(placement.rotation??base.rotation??0,-180,180),scale};
 }
 function compilationGeometry(page,has=true){
  const audio=!!page?.compilationLayout?.audio;
  return {media:audio?{x:192,y:160,w:326,h:162,rotation:0}:{...(frames[page.layout]||frames.magazine)},
   title:{x:28,y:has?(audio?258:326):88,w:328,h:has&&audio?40:48},
   body:{x:28,y:has?(audio?304:377):152,w:328,h:has?(audio?30:66):(audio?182:282)},
   audio:audio?{x:14,y:348,w:356,h:120}:null};
 }
 function mediaFrame(page){const base={...(page.compilationLayout?compilationGeometry(page).media:frames[page.layout]||frames.scene)},p=page.mediaPlacement;if(p?.baseWidth)base.w=clamp(p.baseWidth,20,768);if(p?.baseHeight)base.h=clamp(p.baseHeight,20,960);return {...shape(base,p),key:'media',label:'本页影像',fit:'cover'}}
 const kits={
  'paper-keepsakes':{name:'旅途拾物',pieces:[
   ['paper-mountains','折纸山野'],['paper-camera','旅行相机'],['paper-sprig','采来的枝叶'],['paper-tickets','一叠车票'],['paper-coffee','手冲咖啡'],['paper-seal','日落火漆']
  ]},
  'paper-town':{name:'街角风景',pieces:[
   ['paper-cabin','山间小屋'],['paper-lighthouse','海边灯塔'],['paper-window','街角花窗'],['paper-boat','小帆船'],['paper-accordion','手风琴'],['paper-bicycle','自行车']
  ]},
  'paper-desk':{name:'手边纸品',pieces:[
   ['paper-memo','撕边便签'],['paper-postage','旅行邮票'],['paper-map','折角地图'],['paper-tape','纸胶带'],['paper-tag','行李吊牌'],['paper-clip','回形针纸片']
  ]},
  'paper-badges':{name:'旅行徽章',pieces:[
   ['badge-balloon','热气球'],['badge-boot','徒步靴'],['badge-suitcase','行李箱'],['badge-compass','指南针'],['badge-soda','橘子汽水'],['badge-binoculars','观鸟望远镜']
  ]}
 };
 const keepsakes=Object.fromEntries(Object.entries(kits).flatMap(([kit,group])=>group.pieces.map(([type,name],cell)=>[type,{kit,cell,name}])));
 const atlases=new Map(),loads=new Map();
 function loadKeepsakes(kit){
  if(atlases.has(kit))return Promise.resolve(atlases.get(kit));
  if(loads.has(kit))return loads.get(kit);
  const src=typeof mediaArt!=='undefined'&&mediaArt[kit];
  if(!src)return Promise.resolve(null);
  const img=new Image();
  const load=new Promise(resolve=>{
   img.onload=()=>{atlases.set(kit,img);resolve(img)};
   img.onerror=()=>resolve(null);
   img.src=src;
  }).finally(()=>loads.delete(kit));
  loads.set(kit,load);return load;
 }
 function loadPageKeepsakes(page){
  const needed=new Set((page?.stickers||[]).map(s=>keepsakes[s.type]?.kit).filter(Boolean));
  return Promise.all([...needed].map(loadKeepsakes));
 }
 function sticker(type,places){return Object.hasOwn(keepsakes,type)?{type,fields:{}}:JournalDesign.widget(type,{},places)}
 function decorationSize(type){
  if(Object.hasOwn(keepsakes,type))return [112,112];
  return ({
   ticket:[164,62],boarding:[174,68],mark:[96,78],badge:[96,96],wax:[66,66],
   star:[94,90],sun:[104,90],cloud:[108,84],coffee:[98,96],paw:[96,92],
   memo:[124,108],smile:[118,74],heart:[102,88],flower:[108,92],leaf:[108,116],ribbon:[76,112]
  })[type]||[100,64];
 }
 function decorationFrame(s,index){const [w,h]=decorationSize(s.type);return {...shape({x:W*.78,y:H*.86,w,h},s),key:'sticker:'+index,label:keepsakes[s.type]?.name||JournalDesign.widgets[s.type]?.name||'装饰'}}
 function noteFrame(note,index){const lines=String(note.text||'').split('\n'),w=Math.min(180,Math.max(48,...lines.map(s=>Array.from(s).length*16))),h=Math.max(24,Math.min(4,Math.ceil(w/160)+lines.length-1)*21);return {...shape({x:W*(note.x??.15)+w/2,y:H*(note.y??.5)+h/2-16,w,h},{...note,x:undefined,y:undefined}),key:'note:'+index,label:'旁注'}}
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
 function text(c,value,x,y,w,h,{size=16,color='#24362e',bold=false,center=false,serif:useSerif=false,leading=1.48}={}){
  const family=useSerif?serif:hand;
  let lines=[],step;
  function wrap(){lines=[];let row='';for(const ch of String(value||'')){if(ch==='\n'){lines.push(row);row='';continue}if(row&&c.measureText(row+ch).width>w){lines.push(row);row=''}row+=ch}if(row)lines.push(row)}
  do{c.font=(bold?'600 ':'400 ')+size+'px '+family;wrap();step=size*leading;if(lines.length*step<=h||size<=9)break;size-=.5}while(size>=9);
  const count=Math.max(1,Math.floor(h/step));if(lines.length>count){lines.length=count;let last=lines[count-1];while(last&&c.measureText(last+'…').width>w)last=last.slice(0,-1);lines[count-1]=last+'…'}
  c.fillStyle=color;c.textAlign=center?'center':'left';lines.forEach((s,i)=>c.fillText(s,x+(center?w/2:0),y+size+i*step,w));c.textAlign='left';return lines.length*step;
 }
 function tornTape(c,x,y,w,h,angleDeg,swatch='cream',seed=7){
  if(window.FieldPaint?.washi&&JournalDesign.tapes?.[swatch]){
   FieldPaint.washi(c,x-w/2,y-h/2,w,h,angleDeg,swatch,seed);
   return;
  }
  const color=swatch&&swatch.startsWith('#')?swatch:'#e2d2a8cc';
  c.save();c.translate(x,y);c.rotate(angleDeg*Math.PI/180);
  c.fillStyle=color;
  c.beginPath();c.moveTo(-w/2,-h/2);c.lineTo(w/2,-h/2);
  for(let i=1;i<=4;i++)c.lineTo(w/2-(i%2?2.2:0),-h/2+h*i/4);
  c.lineTo(-w/2,h/2);
  for(let i=3;i>=1;i--)c.lineTo(-w/2+(i%2?2.2:0),-h/2+h*i/4);
  c.closePath();c.fill();
  c.save();c.clip();
  for(let px=-w/2-h;px<w/2+h;px+=7)line(c,px,-h/2,px+h,h/2,'#b59e6f44',1);
  line(c,-w/2+2,-h/2+1.2,w/2-2,-h/2+1.2,'#fff9e878',.75);
  c.restore();c.restore();
 }
 function photo(c,img,f,{frameColor='#fffefa',rounded=0,film=false,mount='corners',tape='cream',chin='',frame,cotton}={}){
  if(!img)return;c.save();c.translate(f.x,f.y);c.rotate(f.rotation*Math.PI/180);
  const x=-f.w/2,y=-f.h/2,pad=film?16:6,bot=film?16:chin?22:10;
  if(mount!=='none'&&!film)FieldPaint.mountedPaper(c,x-pad,y-pad,f.w+pad*2,f.h+pad+bot,cotton,frameColor,Math.round(f.w+f.h));
  else if(mount!=='none'){
   c.shadowColor='#16241c55';c.shadowBlur=6.5;c.shadowOffsetX=.8;c.shadowOffsetY=3.4;
   c.fillStyle=frameColor;round(c,x-(film?6:pad),y-pad,f.w+(film?12:pad*2),f.h+pad+bot,rounded);c.fill();c.shadowColor='transparent';
  }
  c.save();round(c,x,y,f.w,f.h,Math.max(0,rounded-3));c.clip();
  const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height,k=Math.max(f.w/iw,f.h/ih);
  c.drawImage(img,-iw*k/2,-ih*k/2,iw*k,ih*k);c.restore();
  frame?.(c,{cx:f.x,cy:f.y,width:f.w,height:f.h,angle:f.rotation,fit:'cover'});
  if(film&&mount!=='none'){
   c.fillStyle='#f4e9cf';
   for(let at=x+4;at<x+f.w-6;at+=18){round(c,at,y-12,9,6,1.5);c.fill();round(c,at,y+f.h+6,9,6,1.5);c.fill();}
   c.fillStyle='#e5c48c';c.font='600 6.5px Arial,sans-serif';c.fillText('ROAMIND',x+4,y-13.5);
   c.textAlign='right';c.fillText('35 mm',x+f.w-4,y+f.h+14.8);c.textAlign='left';
  }
  FieldPaint.photoMount(c,mount,x-(film?6:pad),y-pad,f.w+(film?12:pad*2),f.h+pad+bot,tape);
  if(chin&&!film&&mount!=='none'){
   c.save();c.fillStyle='#6f6250';c.font='500 8.5px '+hand;c.textAlign='center';
   c.fillText(chin,0,y+f.h+bot*.66,f.w-8);c.restore();
  }
  c.restore();
 }
 function paper(c,p,img,t){
  FieldPaint.cotton(c,img,FieldPaint.paperTone(t));
  const vig=c.createRadialGradient(W*.52,H*.48,W*.26,W*.5,H*.5,H*.72);
  vig.addColorStop(0,'rgba(0,0,0,0)');vig.addColorStop(1,'rgba(72,58,38,0.025)');
  c.fillStyle=vig;c.fillRect(0,0,W,H);
  c.save();c.strokeStyle=t.muted;c.globalAlpha=.12;
  if(p.layout==='atlas'){
   for(let x=24;x<W;x+=24)line(c,x,0,x,H,t.muted,.5);
   for(let y=24;y<H;y+=24)line(c,0,y,W,y,t.muted,.5);
   for(let x=24;x<W-12;x+=48)line(c,x,12,x,16,t.accent,.7);
   for(let y=24;y<H-12;y+=48)line(c,W-16,y,W-12,y,t.accent,.7);
  }
  else if(p.layout==='verse'||p.layout==='ledger'){for(let y=104;y<446;y+=21)line(c,24,y,360,y,t.muted,.52);line(c,23,18,23,462,t.accent,.65);line(c,25.5,18,25.5,462,t.accent,.32)}
  else if(p.layout==='cute'||p.layout==='blossom'||p.layout==='polco'){c.fillStyle=t.accent;for(let x=22;x<W-12;x+=18)for(let y=22;y<H-14;y+=18){c.beginPath();c.arc(x,y,1.15,0,Math.PI*2);c.fill()}}
  else if(p.layout==='diary'){for(let x=22;x<W-12;x+=11)line(c,x,18,x,H-18,t.muted,.38);for(let y=18;y<H-16;y+=11)line(c,22,y,W-14,y,t.muted,.38)}
  else if(p.layout==='post'||p.layout==='cafe'){for(let x=22;x<W-12;x+=16)line(c,x,20,x,H-20,t.muted,.48);for(let y=20;y<H-16;y+=16)line(c,22,y,W-14,y,t.muted,.48)}
  else if(p.layout==='scene'||p.layout==='botanic'||p.layout==='magazine'){c.fillStyle=t.muted;for(let x=22;x<W-12;x+=12.5)for(let y=22;y<H-14;y+=12.5){c.beginPath();c.arc(x,y,.58,0,Math.PI*2);c.fill()}}
  c.restore();
  if(p.postcard)return;
  const edge=c.createLinearGradient(0,0,22,0);edge.addColorStop(0,'#17291f38');edge.addColorStop(.24,'#17291f16');edge.addColorStop(.48,'#fffdf528');edge.addColorStop(1,'#17291f00');c.fillStyle=edge;c.fillRect(0,0,22,H);
  c.save();line(c,6,0,6,H,t.muted+'2c',.7);
  const cuteStyle=JournalDesign.layouts[p.layout]?.group==='cute';
  for(let y=28;y<H-20;y+=56){c.fillStyle=t.muted+'54';c.beginPath();c.arc(6,y,1.05,0,7);c.arc(6,y+16,1.05,0,7);c.fill();line(c,6,y+.6,6,y+15.4,cuteStyle?'#e7a592':t.paper,1.2)}
  c.restore();
 }
 function compassRose(c,x,y,r,color){
  c.save();c.translate(x,y);c.strokeStyle=color;c.fillStyle=color;c.lineWidth=.8;
  c.beginPath();c.arc(0,0,r,0,7);c.stroke();
  for(let i=0;i<4;i++){
   const a=i*Math.PI/2;
   c.beginPath();c.moveTo(Math.cos(a)*r*1.15,Math.sin(a)*r*1.15);c.lineTo(Math.cos(a+.45)*r*.3,Math.sin(a+.45)*r*.3);c.lineTo(0,0);c.closePath();c.fill();
   c.beginPath();c.moveTo(Math.cos(a)*r*1.15,Math.sin(a)*r*1.15);c.lineTo(Math.cos(a-.45)*r*.3,Math.sin(a-.45)*r*.3);c.lineTo(0,0);c.closePath();c.stroke();
  }
  c.font='700 6.5px Georgia,serif';c.textAlign='center';c.fillText('N',0,-r-3);c.restore();
 }
 function paint(current){
  const {ctx:c,book,page:p,index=0,paper:stock,photo:img,frame,sceneImage,cotton}=current;
  const t=palette(p),kind=p.layout||'scene',spec=JournalDesign.layouts[kind]||JournalDesign.layouts.scene;
  const isCute=spec.group==='cute',swatch=p.tape||spec.tape||'cream';
  const f=mediaFrame(p),has=!!img&&!p.hideMedia;
  if(!has&&((!p.title&&!p.text)||(sceneImage&&['scene','post','verse'].includes(kind)))){
   FieldPaint.reliefLeaf(c,{book,page:p,index,photo:null,cotton,sceneImage,palette:t});return [];
  }
  paper(c,p,cotton||stock,t);
  c.fillStyle=t.accent;
  if(kind==='scene'){
   c.fillRect(26,26,18,2.5);text(c,(p.place||'沿途游记')+(p.date?'  ·  '+p.date:''),50,19,266,22,{size:11.5,color:t.muted,serif:true});
   line(c,26,44,358,44,t.muted+'52',.75);line(c,26,46.5,358,46.5,t.muted+'24',.45);
   if(window.FieldPaint?.postageStamp)FieldPaint.postageStamp(c,316,294,6,p.place,'pine');
   if(window.FieldPaint?.cityMonumentStamp&&p.place)FieldPaint.cityMonumentStamp(c,p.place,328,412,-8);
  }
  if(kind==='post'){
   c.save();c.fillStyle=t.soft;c.translate(268,244);c.rotate(.05);round(c,-82,-116,162,222,12);c.fill();c.strokeStyle=t.accent+'46';c.lineWidth=.9;c.setLineDash([3,3]);round(c,-76,-110,150,210,9);c.stroke();c.setLineDash([]);c.restore();
   line(c,27,44,358,44,t.accent+'aa',1.5);
   text(c,[p.place,p.date].filter(Boolean).join(' · '),27,22,268,20,{size:10.5,color:t.accent,bold:true});
   if(window.FieldPaint?.cuteSparkles)FieldPaint.cuteSparkles(c,338,30,'#e59c5b',.95);
   if(window.FieldPaint?.cutePlaceSticker&&p.place)FieldPaint.cutePlaceSticker(c,p.place,322,262,9);
  }
  if(kind==='verse'){
   text(c,p.place||'',29,25,224,26,{size:13,color:t.muted,serif:true});
   text(c,p.date||'',240,27,118,20,{size:10.5,color:t.muted});
   line(c,29,55,174,55,t.accent+'88',.75);line(c,210,55,356,55,t.accent+'88',.75);
   c.fillStyle=t.accent;c.font='10px Georgia,serif';c.textAlign='center';c.fillText('✦',192,58);c.textAlign='left';
   if(window.FieldPaint?.cityMonumentStamp&&p.place)FieldPaint.cityMonumentStamp(c,p.place,300,418,-7);
   if(window.FieldPaint?.waxSeal)FieldPaint.waxSeal(c,342,422,'游');
  }
  if(kind==='cute'){
   c.save();c.fillStyle=t.soft;round(c,22,48,340,278,26);c.fill();
   c.strokeStyle=t.accent+'68';c.lineWidth=1.15;c.setLineDash([4,3.5]);round(c,27,53,330,268,22);c.stroke();c.setLineDash([]);c.restore();
   tornTape(c,192,47,114,15,0,swatch,11);
   if(window.FieldPaint?.cuteSun)FieldPaint.cuteSun(c,46,27,.95);
   if(window.FieldPaint?.cuteCloud)FieldPaint.cuteCloud(c,338,29,.95);
   text(c,[p.place,p.date].filter(Boolean).join(' · '),62,21,260,22,{size:11.5,color:t.accent,center:true,bold:true});
   if(window.FieldPaint?.cuteSparkles)FieldPaint.cuteSparkles(c,338,76,'#e59c5b',.9);
  }
  if(kind==='botanic'){
   c.save();c.strokeStyle=t.accent;c.lineWidth=1.15;c.strokeRect(21,18,342,438);
   c.lineWidth=.5;c.strokeRect(25,22,334,430);
   for(const [cx,cy,sx,sy] of [[25,22,1,1],[359,22,-1,1],[25,452,1,-1],[359,452,-1,-1]]){line(c,cx,cy,cx+sx*11,cy,t.accent,1.4);line(c,cx,cy,cx,cy+sy*11,t.accent,1.4)}
   text(c,'植物标本',34,30,290,18,{size:10,color:t.accent,bold:true});
   line(c,34,48,350,48,t.accent+'55',.6);
   for(let y=92;y<278;y+=28){line(c,332,y,351,y-11,t.accent,.95);c.fillStyle=t.soft;c.beginPath();c.ellipse(342,y-4,4,8,-.5,0,7);c.fill();c.stroke()}
   c.restore();
  }
  if(kind==='film'){
   c.fillStyle=t.soft;c.fillRect(0,0,W,60);
   line(c,24,60,360,60,t.accent+'66',1);
   text(c,'第 '+(index+1)+' 页',26,22,250,22,{size:11.5,color:t.accent,bold:true});
   text(c,p.date||'',246,24,114,20,{size:9.5,color:t.muted});
   line(c,24,332,360,332,t.muted+'77',.8);
  }
  if(kind==='atlas'){
   text(c,'行程地图',26,23,270,22,{size:12,color:t.ink,serif:true,bold:true});
   compassRose(c,343,34,13,t.accent);
   c.save();c.strokeStyle=t.accent;c.lineWidth=1.8;c.setLineDash([4,4]);c.beginPath();c.moveTo(44,92);c.bezierCurveTo(16,222,88,268,62,358);c.stroke();c.setLineDash([]);
   [[44,92,'01'],[55,220,'02'],[62,358,'03']].forEach(([wx,wy,num])=>{
    c.fillStyle=t.paper;c.beginPath();c.arc(wx,wy,6.5,0,7);c.fill();c.stroke();
    c.fillStyle=t.accent;c.font='700 6.5px Arial,sans-serif';c.textAlign='center';c.fillText(num,wx,wy+2.3);
   });c.restore();
   if(window.FieldPaint?.cityMonumentStamp&&p.place)FieldPaint.cityMonumentStamp(c,p.place,328,412,-9);
  }
  if(kind==='blossom'){
   c.save();c.fillStyle=t.soft;c.beginPath();c.roundRect?c.roundRect(28,48,328,274,[164,164,18,18]):c.ellipse(192,196,164,158,0,0,7);c.fill();
   c.strokeStyle=t.accent+'5c';c.lineWidth=1;c.setLineDash([3,3]);if(c.roundRect){c.beginPath();c.roundRect(34,54,316,262,[158,158,12,12]);c.stroke();}c.setLineDash([]);c.restore();
   text(c,[p.place,p.date].filter(Boolean).join(' · '),24,20,336,22,{size:9.8,color:t.accent,center:true,bold:true});
   if(window.FieldPaint?.cuteSparkles)FieldPaint.cuteSparkles(c,340,68,'#e59c5b',.95);
   if(window.FieldPaint?.cuteDotSticker)FieldPaint.cuteDotSticker(c,52,298,'rgba(244,185,168,0.82)',7.2);
  }
  if(kind==='ledger'){
   c.fillStyle=t.accent;c.fillRect(24,22,74,28);text(c,'NO. '+String(index+1).padStart(3,'0'),30,28,64,18,{size:10.5,color:t.paper,bold:true});
   line(c,112,22,112,430,t.accent,1.1);line(c,115,22,115,430,t.accent+'40',.5);
   text(c,(p.place||'')+'\n'+(p.date||''),26,64,78,190,{size:11,color:t.muted,serif:true});
   line(c,24,182,102,182,t.muted+'55',.6);
   if(window.FieldPaint?.waxSeal)FieldPaint.waxSeal(c,62,406,'档',t.accent);
  }
  if(kind==='diary'){
   // Hobonichi-inspired date block, checklist & bottom washi trim
   c.save();c.fillStyle=t.soft;round(c,24,18,68,54,10);c.fill();c.strokeStyle=t.accent+'70';c.lineWidth=.9;round(c,24,18,68,54,10);c.stroke();c.restore();
   const dayNum=String(p.date||'').match(/(\d{1,2})\s*$/)?.[1]||String(index+1).padStart(2,'0');
   text(c,dayNum,24,24,68,26,{size:24,color:t.accent,center:true,bold:true,serif:true});
   text(c,'日期',24,52,68,14,{size:7.5,color:t.muted,center:true,bold:true});
   text(c,p.place||'',104,24,244,18,{size:12,color:t.ink,bold:true});
   line(c,104,45,356,45,t.muted+'42',.7);
   text(c,p.date||'',104,50,248,18,{size:10.5,color:t.ink});
   tornTape(c,192,438,318,12,0,swatch,29);
  }
  if(kind==='polco'){
   // Korean Polco pastel scalloped card with twinkling sparkles & bow ribbon
   c.save();c.fillStyle=t.soft;round(c,30,44,324,284,28);c.fill();
   c.strokeStyle='#ffffff';c.lineWidth=3.5;round(c,34,48,316,276,24);c.stroke();
   c.strokeStyle=t.accent+'60';c.lineWidth=1;c.setLineDash([3,3]);round(c,38,52,308,268,21);c.stroke();c.setLineDash([]);c.restore();
   text(c,[p.place,p.date].filter(Boolean).join(' · '),26,20,332,20,{size:10.5,color:t.accent,center:true,bold:true});
   if(window.FieldPaint?.cuteSparkles){FieldPaint.cuteSparkles(c,52,68,'#e89c5b',1.05);FieldPaint.cuteSparkles(c,334,296,'#cc7d96',1.05)}
   if(window.FieldPaint?.cuteDotSticker){FieldPaint.cuteDotSticker(c,332,74,'rgba(246,192,198,0.85)',7.5);FieldPaint.cuteDotSticker(c,56,294,'rgba(186,220,236,0.88)',7)}
  }
  if(kind==='cafe'){
   // Warm cafe journal with coffee ring whisper stain & gingham banner
   c.save();c.fillStyle=t.soft;c.fillRect(24,20,336,30);
   c.fillStyle=t.accent+'28';for(let x=24;x<360;x+=14)c.fillRect(x,20,7,30);c.restore();
   text(c,[p.place,p.date].filter(Boolean).join(' · '),34,26,316,20,{size:10.5,color:t.ink,center:true,bold:true});
   c.save();c.strokeStyle='rgba(156,112,68,0.16)';c.lineWidth=3.2;c.beginPath();c.arc(332,396,30,0,Math.PI*2);c.stroke();
   c.lineWidth=1.2;c.beginPath();c.arc(334,398,27,0,Math.PI*2);c.stroke();c.restore();
   if(window.FieldPaint?.cuteSparkles)FieldPaint.cuteSparkles(c,46,66,'#c58a4b',.9);
  }
  if(kind==='magazine'){
   // Kinfolk / Monocle editorial masthead
   text(c,'ROAMIND',26,18,220,18,{size:11,color:t.ink,bold:true,serif:true});
   text(c,'第 '+(index+1)+' 页',256,19,102,16,{size:9.5,color:t.muted,bold:true});
   line(c,26,40,358,40,t.ink+'aa',1.2);line(c,26,43,358,43,t.ink+'35',.5);
   text(c,p.place||'',26,49,332,16,{size:9.5,color:t.muted});
  }
  if(kind==='airmail'){
   // Vintage Par Avion red & cobalt diagonal border stripes
   c.save();
   for(let x=18;x<W-18;x+=22){
    c.fillStyle=((x/22)&1)?'#2e5484cc':'#b84838cc';
    c.beginPath();c.moveTo(x,14);c.lineTo(x+12,14);c.lineTo(x+7,22);c.lineTo(x-5,22);c.closePath();c.fill();
    c.beginPath();c.moveTo(x,H-22);c.lineTo(x+12,H-22);c.lineTo(x+7,H-14);c.lineTo(x-5,H-14);c.closePath();c.fill();
   }
   c.strokeStyle='#2e5484aa';c.lineWidth=1;c.strokeRect(26,32,102,22);
   text(c,'航空信件',30,36,94,16,{size:9.2,color:'#2e5484',center:true,bold:true});
   c.restore();
   if(window.FieldPaint?.postageStamp)FieldPaint.postageStamp(c,312,30,4,p.place,'indigo');
  }
  if(kind==='gallery'){
   // Museum gallery serene exhibition mat & wall label
   c.save();c.fillStyle='#ffffff';c.shadowColor='rgba(20,30,24,0.12)';c.shadowBlur=12;c.shadowOffsetY=4;
   c.fillRect(34,42,316,282);c.restore();
   c.strokeStyle=t.muted+'36';c.lineWidth=.7;c.strokeRect(34,42,316,282);
   text(c,'第 '+(index+1)+' 页',34,20,316,16,{size:9,color:t.muted,center:true,bold:true});
  }
  if(window.FieldPaint){
   if(kind==='post'||kind==='atlas'||kind==='cafe')FieldPaint.tornKraft(c,f.x-f.w/2-8,f.y-f.h/2+10,f.w+14,f.h-14,2.1,kind==='post'?'#f1e1c0':'#dfc9a2',index+11);
   if(kind==='botanic'||kind==='blossom')FieldPaint.pressedLeaf(c,340,330,-18,kind==='botanic'?'fern':'ginkgo',.9);
  }
  if(sceneImage){
   if(has)FieldPaint.landscape(c,sceneImage,kind==='atlas'||kind==='ledger'?117:20,59,kind==='atlas'||kind==='ledger'?246:342,246,{seed:index+12,anchor:.58});
   else FieldPaint.landscape(c,sceneImage,24,kind==='post'?81:269,336,kind==='post'?225:163,{seed:index+17,anchor:.81});
   FieldPaint.bindingEdge(c);
  }
  const chinText=isCute&&p.place?(kind==='cute'||kind==='polco'?'♡ ':'✦ ')+p.place:'';
  const drawPhoto=ctx=>photo(ctx,img,f,{
   frameColor:kind==='film'?'#13221c':'#fffefa',
   rounded:kind==='cute'||kind==='polco'?16:kind==='blossom'?38:kind==='post'||kind==='diary'||kind==='cafe'?8:0,
   film:kind==='film',
   mount:FieldPaint.photoMountStyle(p),tape:swatch,
   chin:chinText,
   frame,cotton
  });
  if(has){
   if(current.deferMedia)current.deferredMedia={frame:f,draw:drawPhoto};
   else drawPhoto(c);
  }
  let title={x:27,y:has?326:91,w:328,h:48},body={x:28,y:has?377:155,w:328,h:68};
  if(kind==='verse'){title={x:29,y:has?214:88,w:326,h:58};body={x:31,y:has?279:164,w:322,h:154}}
  if(kind==='post'){title.y=332;body.y=382}
  if(kind==='cute'){title={x:37,y:has?338:97,w:310,h:46};body={x:37,y:has?388:164,w:310,h:54}}
  if(kind==='botanic'){title={x:36,y:has?326:94,w:284,h:46};body={x:36,y:has?377:160,w:281,h:58}}
  if(kind==='film'){title={x:27,y:has?344:111,w:328,h:44};body={x:28,y:has?392:176,w:328,h:52}}
  if(kind==='atlas'){title={x:94,y:has?323:85,w:258,h:48};body={x:94,y:has?376:150,w:258,h:68}}
  if(kind==='blossom'){title={x:37,y:has?330:102,w:310,h:48};body={x:37,y:has?384:168,w:310,h:58}}
  if(kind==='ledger'){title={x:127,y:has?318:78,w:226,h:56};body={x:127,y:has?382:152,w:226,h:64}}
  if(kind==='diary'||kind==='cafe'){title={x:34,y:has?332:96,w:316,h:44};body={x:34,y:has?378:156,w:316,h:54}}
  if(kind==='polco'){title={x:38,y:has?336:98,w:308,h:44};body={x:38,y:has?384:162,w:308,h:56}}
  if(kind==='magazine'||kind==='airmail'){title={x:28,y:has?330:92,w:328,h:46};body={x:28,y:has?380:156,w:328,h:60}}
  if(kind==='gallery'){title={x:42,y:has?338:106,w:300,h:42};body={x:42,y:has?384:166,w:300,h:56}}
  if(p.compilationLayout){const boxes=compilationGeometry(p,has);title=boxes.title;body=boxes.body;}
  if(isCute&&window.FieldPaint?.watercolorWash&&(p.title||'')){
   const washColor=kind==='blossom'||kind==='polco'?'rgba(232,198,214,0.44)':kind==='post'||kind==='diary'?'rgba(196,226,204,0.46)':'rgba(248,214,148,0.46)';
   FieldPaint.watercolorWash(c,kind==='post'||kind==='diary'||kind==='cafe'?title.x-3:title.x+56,title.y+8,Math.min(title.w,196),15,washColor,-0.8);
  }
  const centered=kind==='cute'||kind==='blossom'||kind==='polco'||kind==='gallery';
  text(c,p.title||'',title.x,title.y,title.w,title.h,{size:kind==='film'?22:kind==='verse'||kind==='magazine'?23:21,color:t.ink,bold:true,serif:!isCute&&kind!=='film',center:centered});
  if(isCute&&window.FieldPaint?.wavyUnderline&&(p.title||'')){
   const ux=centered?192-54:title.x;
   FieldPaint.wavyUnderline(c,ux,title.y+28,108,kind==='blossom'||kind==='polco'?'#c7889d':'#e5927c');
  }else if(!isCute&&kind!=='film'&&(p.title||'')){
   const lx=centered?192-21:title.x;
   line(c,lx,title.y+29,lx+42,title.y+29,t.accent+'99',1.2);
  }
  const writingHeight=p.compilationLayout?body.h:has?body.h:Math.min(280,(sceneImage?263:H-40)-body.y);
  text(c,p.text||'',body.x,body.y,body.w,Math.max(p.compilationLayout?24:36,writingHeight),{size:15,color:t.ink,serif:kind==='verse'||kind==='scene'||kind==='ledger'||kind==='magazine'||kind==='gallery',center:centered});
  if(p.compilationLayout?.audio){
   // The in-page player owns this band; no footer is printed beneath it.
  }else if(isCute){
   c.save();c.fillStyle=t.muted;c.font='500 9.2px '+hand;c.textAlign='center';
   c.fillText('✿  '+String(index+1).padStart(2,'0')+'  ✿',W/2,462);c.restore();
  }else{
   line(c,26,459,48,459,t.accent,.9);text(c,[book?.title,p.date].filter(Boolean).join(' · '),56,452,258,18,{size:8.5,color:t.muted});text(c,'P.'+String(index+1).padStart(2,'0'),332,451,32,20,{size:9.5,color:t.muted,serif:true});
  }
  return has&&!current.deferMedia?[f]:[];
 }
 function star(c,x,y,r,points=5){c.beginPath();for(let i=0;i<points*2;i++){const a=-Math.PI/2+i*Math.PI/points,k=i%2?r*.46:r;c[i?'lineTo':'moveTo'](x+Math.cos(a)*k,y+Math.sin(a)*k)}c.closePath()}
 function dieCutShadow(c){c.shadowColor='rgba(44,36,24,0.22)';c.shadowBlur=4.5;c.shadowOffsetX=.6;c.shadowOffsetY=2.2}
 function decoration(c,s,t,index=0){
  if(Object.hasOwn(keepsakes,s.type)){
   const f=decorationFrame(s,index);
   const keepsakeAtlas=atlases.get(keepsakes[s.type].kit);
   if(!keepsakeAtlas)return f;
   const col=keepsakes[s.type].cell%3,row=Math.floor(keepsakes[s.type].cell/3);
   const w=keepsakeAtlas.naturalWidth/3,h=keepsakeAtlas.naturalHeight/2;
   c.save();c.translate(f.x,f.y);c.rotate(f.rotation*Math.PI/180);
   c.drawImage(keepsakeAtlas,col*w,row*h,w,h,-f.w/2,-f.h/2,f.w,f.h);
   c.restore();return f;
  }
  const original=JournalDesign.widgets[s.type];if(!original)return null;
  const spec={...original,color:inkColor(original.color,t)},f=decorationFrame(s,index),w=f.w/f.scale,h=f.h/f.scale,fields=JournalDesign.widget(s.type,s.fields).fields;
  const drawStampCard=(hw,hh,fill,stroke)=>{
   const r=3.1,step=9.2;
   c.beginPath();
   c.moveTo(-hw,-hh);
   for(let x=-hw+step/2;x<hw-2;x+=step)c.arc(x,-hh,r,Math.PI,0,true);
   c.lineTo(hw,-hh);
   for(let y=-hh+step/2;y<hh-2;y+=step)c.arc(hw,y,r,-Math.PI/2,Math.PI/2,true);
   c.lineTo(hw,hh);
   for(let x=hw-step/2;x>-hw+2;x-=step)c.arc(x,hh,r,0,Math.PI,true);
   c.lineTo(-hw,hh);
   for(let y=hh-step/2;y>-hh+2;y-=step)c.arc(-hw,y,r,Math.PI/2,-Math.PI/2,true);
   c.closePath();
   c.fillStyle=fill;c.fill();c.shadowColor='transparent';
   c.strokeStyle=stroke;c.lineWidth=.8;c.stroke();
  };
  const paperFibreWash=(hw,hh)=>{
   c.save();c.strokeStyle='rgba(128,104,74,0.12)';c.lineWidth=.6;
   for(let k=0;k<6;k++){const fx=((k*37)%100/100-.5)*hw*1.6,fy=((k*53)%100/100-.5)*hh*1.6;c.beginPath();c.moveTo(fx,fy);c.lineTo(fx+7,fy-2.5);c.stroke()}
   c.restore();
  };
  c.save();c.translate(f.x,f.y);c.rotate(f.rotation*Math.PI/180);c.scale(f.scale,f.scale);c.lineWidth=1.2;c.strokeStyle=spec.color;c.fillStyle='#f6efe0';dieCutShadow(c);
  if(s.type==='ticket'){
   const hw=w/2,hh=h/2,b=5.2;
   c.beginPath();c.moveTo(-hw,-hh);c.lineTo(hw,-hh);c.lineTo(hw,-b);c.arc(hw,0,b,-Math.PI/2,Math.PI/2,true);c.lineTo(hw,hh);c.lineTo(-hw,hh);c.lineTo(-hw,b);c.arc(-hw,0,b,Math.PI/2,-Math.PI/2,true);c.closePath();
   c.fillStyle='#f4ead4';c.fill();c.shadowColor='transparent';paperFibreWash(hw,hh);
   c.fillStyle=spec.color;c.fillRect(-hw,-hh,6,h);
   c.setLineDash([2.4,2]);line(c,hw-25,-hh+4,hw-25,hh-4,spec.color+'b5',.85);c.setLineDash([]);
   c.strokeStyle=spec.color+'9c';c.lineWidth=.8;c.strokeRect(-hw+9,-hh+4,w-13,h-8);
   c.strokeStyle=spec.color+'38';c.lineWidth=.5;c.strokeRect(-hw+11.5,-hh+6.5,w-38,h-13);
   text(c,'沿 线 车 票  ·  '+(fields.meta||'RAIL'),-hw+15,-hh+8,w-44,12,{size:6.8,color:spec.color,bold:true});
   text(c,fields.from+' → '+fields.to,-hw+15,-3.5,w-42,21,{size:11.8,color:'#233329',bold:true,serif:true});
   c.fillStyle=spec.color+'88';for(let i=0;i<18;i++)c.fillRect(-hw+15+i*2.7,15,i%3===0?1.3:.55,5);
   c.save();c.translate(hw-9.5,12);c.rotate(-Math.PI/2);c.fillStyle=spec.color;c.font='600 7px '+serif;c.fillText('留 存',0,0);c.restore();
  }
  else if(s.type==='boarding'){
   const hw=w/2,hh=h/2,b=5;
   c.beginPath();c.moveTo(-hw+4,-hh);c.lineTo(hw-4,-hh);c.quadraticCurveTo(hw,-hh,hw,-hh+4);c.lineTo(hw,-b);c.arc(hw,0,b,-Math.PI/2,Math.PI/2,true);c.lineTo(hw,hh-4);c.quadraticCurveTo(hw,hh,hw-4,hh);c.lineTo(-hw+4,hh);c.quadraticCurveTo(-hw,hh,-hw,hh-4);c.lineTo(-hw,b);c.arc(-hw,0,b,Math.PI/2,-Math.PI/2,true);c.lineTo(-hw,-hh+4);c.quadraticCurveTo(-hw,-hh,-hw+4,-hh);c.closePath();
   c.fillStyle='#f6f0e2';c.fill();c.shadowColor='transparent';paperFibreWash(hw,hh);
   c.save();c.clip();
   c.fillStyle=spec.color;c.fillRect(-hw,-hh,w,16);
   c.restore();
   c.strokeStyle=spec.color+'88';c.lineWidth=.8;c.stroke();
   c.setLineDash([2.2,2]);line(c,hw-34,-hh+17,hw-34,hh-4,spec.color+'88',.85);c.setLineDash([]);
   text(c,'BOARDING · 登机牌',-hw+8,-hh+3.5,w-16,12,{size:6.6,color:'#f8eed9',bold:true});
   text(c,fields.from+'  ✈  '+fields.to,-hw+9,-8,w-46,20,{size:11.8,color:'#1e3240',bold:true,serif:true});
   text(c,fields.meta||'GATE 08',-hw+9,12,w-52,14,{size:8,color:spec.color,bold:true});
   c.fillStyle='#2a3f5088';for(let i=0;i<15;i++)c.fillRect(hw-29,-12+i*2.6,16,i%3===0?1.2:.5);
  }
  else if(s.type==='mark'){
   c.shadowColor='transparent';c.strokeStyle=spec.color;c.fillStyle=spec.color;
   c.beginPath();c.arc(0,0,34,0,7);c.setLineDash([2.4,2]);c.stroke();c.setLineDash([]);
   c.lineWidth=1.1;c.beginPath();c.arc(0,0,29.5,0,7);c.stroke();
   c.lineWidth=.55;c.beginPath();c.arc(0,0,26.5,0,7);c.stroke();
   for(let k=0;k<3;k++){c.beginPath();c.moveTo(22,-8+k*8);c.bezierCurveTo(32,-12+k*8,38,-4+k*8,46,-8+k*8);c.stroke();}
   text(c,fields.label,-28,-10,56,22,{size:11.5,color:spec.color,center:true,bold:true,serif:true});
   text(c,fields.sub||'',-27,12,54,12,{size:6.2,color:spec.color,center:true});
  }
  else if(s.type==='badge'){
   const place=fields.label||'沿途打卡';
   const isSnow=/雪|山|蓝月|玉龙|玉湖|丽江/.test(place);
   const isTown=/沙溪|古镇|喜洲|桥|巷/.test(place);
   const bg=isSnow?'#e8eef0':isTown?'#f2e6d6':'#e6ede3';
   const fg=isSnow?'#2f4f66':isTown?'#954834':'#2b5442';
   c.fillStyle='#f6efe0';c.beginPath();c.arc(0,0,38,0,Math.PI*2);c.fill();c.shadowColor='transparent';
   c.strokeStyle='#b69d76';c.lineWidth=1;c.stroke();
   c.fillStyle=bg;c.beginPath();c.arc(0,0,33.5,0,Math.PI*2);c.fill();
   c.strokeStyle=fg+'75';c.lineWidth=.85;c.beginPath();c.arc(0,0,30.5,0,Math.PI*2);c.stroke();
   c.setLineDash([1.6,2.2]);c.lineWidth=.65;c.beginPath();c.arc(0,0,28,0,Math.PI*2);c.stroke();c.setLineDash([]);
   if(isSnow){
    c.fillStyle='#6c8ca1';c.beginPath();c.moveTo(-20,4);c.lineTo(-4,-18);c.lineTo(8,4);c.closePath();c.fill();
    c.fillStyle='#46677d';c.beginPath();c.moveTo(-4,4);c.lineTo(10,-13);c.lineTo(21,4);c.closePath();c.fill();
    c.fillStyle='#f8f4ea';c.beginPath();c.moveTo(-9.5,-9.5);c.lineTo(-4,-18);c.lineTo(1.5,-9.5);c.lineTo(-2,-7.5);c.lineTo(-4,-9.5);c.lineTo(-6.5,-7.5);c.closePath();c.fill();
   }else if(isTown){
    c.strokeStyle=fg;c.lineWidth=1.6;c.beginPath();c.arc(0,5,13,Math.PI,0,false);c.stroke();line(c,-18,5,18,5,fg,1.3);
    c.fillStyle='#c4694a';c.beginPath();c.moveTo(-12,-10);c.quadraticCurveTo(0,-18,12,-10);c.lineTo(9,-6);c.lineTo(-9,-6);c.closePath();c.fill();
    line(c,-14,8,14,8,'#6c8d9c',1.1);
   }else{
    c.fillStyle='#e5c17d';c.beginPath();c.moveTo(-2,0);c.lineTo(-2,-19);c.lineTo(13,-1);c.closePath();c.fill();
    c.fillStyle='#b85c44';c.beginPath();c.moveTo(-14,1);c.lineTo(15,1);c.lineTo(9.5,6.5);c.lineTo(-9.5,6.5);c.closePath();c.fill();
    c.strokeStyle='#5a808d';c.lineWidth=1.1;c.beginPath();c.moveTo(-17,9.5);c.quadraticCurveTo(-8,7.5,0,9.5);c.quadraticCurveTo(8,11.5,17,9.5);c.stroke();
   }
   text(c,place,-26,10,52,13,{size:8.6,color:fg,center:true,bold:true,serif:true});
   text(c,fields.sub||'',-24,21,48,10,{size:5.8,color:fg+'bb',center:true});
  }
  else if(s.type==='wax'){
   const presetKey=JournalDesign.waxPresets?.[fields.preset]?fields.preset:'you';
   const wp=JournalDesign.waxPresets?.[presetKey]||{color:'#a93c2d',rim:'#d86c56',deep:'#722217',ink:'#fae0ce'};
   c.beginPath();
   for(let i=0;i<=28;i++){
    const a=i*Math.PI*2/28,r=26+Math.sin(i*3.1)*1.7+Math.cos(i*2.3)*1.1;
    if(!i)c.moveTo(Math.cos(a)*r,Math.sin(a)*r);else c.lineTo(Math.cos(a)*r,Math.sin(a)*r);
   }
   c.closePath();
   const g=c.createRadialGradient(-7,-7,3,0,0,28);
   g.addColorStop(0,wp.rim);g.addColorStop(.56,wp.color);g.addColorStop(1,wp.deep);
   c.fillStyle=g;c.fill();c.shadowColor='transparent';
   c.strokeStyle=wp.ink+'55';c.lineWidth=1.1;c.beginPath();c.arc(0,0,19,0,Math.PI*2);c.stroke();
   c.strokeStyle=wp.deep+'aa';c.lineWidth=1;c.beginPath();c.arc(0,0,17.2,0,Math.PI*2);c.stroke();
   c.fillStyle=wp.ink;c.strokeStyle=wp.ink;c.lineCap='round';c.lineJoin='round';
   if(presetKey==='moon'){
    c.beginPath();c.arc(-3,-5,6.2,0,Math.PI*2);c.fill();
    c.fillStyle=wp.color;c.beginPath();c.arc(-0.5,-6.5,5.4,0,Math.PI*2);c.fill();
    c.strokeStyle=wp.ink;c.lineWidth=1.5;c.beginPath();c.moveTo(-12,10);c.lineTo(-4,0);c.lineTo(2,6);c.lineTo(7,-1);c.lineTo(13,10);c.stroke();
   }else if(presetKey==='rose'){
    for(let k=0;k<5;k++){const a=k*Math.PI*2/5;c.lineWidth=1.4;c.beginPath();c.arc(Math.cos(a)*5,Math.sin(a)*5,5.5,0,Math.PI*2);c.stroke();}
    c.beginPath();c.arc(0,0,3.5,0,Math.PI*2);c.fill();
   }else if(presetKey==='clover'){
    for(const [dx,dy] of [[-5,-5],[5,-5],[-5,5],[5,5]]){c.beginPath();c.arc(dx,dy,4.6,0,Math.PI*2);c.fill()}
    c.lineWidth=1.6;c.beginPath();c.moveTo(0,4);c.quadraticCurveTo(2,11,5,13);c.stroke();
   }else if(presetKey==='wave'){
    c.lineWidth=1.6;
    for(let row=-4;row<=8;row+=6){c.beginPath();c.moveTo(-12,row);c.quadraticCurveTo(-6,row-4,0,row);c.quadraticCurveTo(6,row+4,12,row);c.stroke();}
    c.beginPath();c.arc(0,-10,3.2,0,Math.PI*2);c.fill();
   }else if(presetKey==='star'){
    star(c,0,0,12,8);c.fill();
    c.fillStyle=wp.color;c.beginPath();c.arc(0,0,2.5,0,Math.PI*2);c.fill();
   }else{
    c.textAlign='center';c.textBaseline='middle';c.font='700 20px '+serif;c.fillText('游',0,1);
   }
  }
  else if(s.type==='smile'){
   const hw=55,hh=31;
   c.beginPath();c.moveTo(-hw+10,-hh);c.lineTo(hw-4,-hh);c.quadraticCurveTo(hw,-hh,hw,-hh+4);c.lineTo(hw,hh-4);c.quadraticCurveTo(hw,hh,hw-4,hh);c.lineTo(-hw+10,hh);c.lineTo(-hw,0);c.closePath();
   c.fillStyle='#f4ebd9';c.fill();c.shadowColor='transparent';paperFibreWash(hw,hh);
   c.strokeStyle='#a8906b';c.lineWidth=.95;c.stroke();
   c.strokeStyle='#35584644';c.lineWidth=.65;round(c,-hw+17,-hh+5,hw*2-22,hh*2-10,4);c.stroke();
   c.fillStyle='#b88e50';c.beginPath();c.arc(-hw+10,0,4.8,0,Math.PI*2);c.fill();
   c.fillStyle='#243a2e';c.beginPath();c.arc(-hw+10,0,2.2,0,Math.PI*2);c.fill();
   c.strokeStyle='#436950';c.lineWidth=1.05;c.beginPath();c.moveTo(-12,-12);c.quadraticCurveTo(6,-15,24,-11);c.stroke();
   c.fillStyle='#5c8164';
   for(const [lx,ly,rot] of [[-4,-14.5,-.45],[4,-11,.4],[12,-14,-.4],[19,-10,.35]]){
    c.save();c.translate(lx,ly);c.rotate(rot);c.beginPath();c.ellipse(0,0,4.2,2.1,0,0,Math.PI*2);c.fill();c.restore();
   }
   text(c,fields.label,-hw+19,-2,hw*2-26,20,{size:10.5,color:'#274134',center:true,bold:true,serif:true});
  }
  else if(s.type==='sun'){
   drawStampCard(44,39,'#f6eedb','#c5ae86');paperFibreWash(44,39);
   c.strokeStyle='#b47c3e66';c.lineWidth=.75;c.strokeRect(-37,-32,74,64);
   c.strokeStyle='#c98541';c.lineWidth=1.1;
   for(let i=0;i<12;i++){const a=i*Math.PI/6;line(c,Math.cos(a)*15.5,-9+Math.sin(a)*15.5,Math.cos(a)*22,-9+Math.sin(a)*22,'#c98541',i%2?0.9:1.35)}
   c.fillStyle='#e5a35a';c.beginPath();c.arc(0,-9,12,0,Math.PI*2);c.fill();
   c.fillStyle='#f4cc88';c.beginPath();c.arc(-2,-11,6.5,0,Math.PI*2);c.fill();
   c.fillStyle='#7e9a78';c.beginPath();c.moveTo(-34,11);c.quadraticCurveTo(-12,3,6,9);c.quadraticCurveTo(22,4,34,10);c.lineTo(34,14);c.lineTo(-34,14);c.closePath();c.fill();
   text(c,fields.label,-34,15,68,14,{size:9,color:'#5c4223',center:true,bold:true,serif:true});
  }
  else if(s.type==='cloud'){
   drawStampCard(47,36,'#eef1ed','#9eb0b8');paperFibreWash(47,36);
   c.fillStyle='#dce5ea';c.fillRect(-40,-29,80,41);
   c.strokeStyle='#5a7b8e66';c.lineWidth=.75;c.strokeRect(-40,-29,80,58);
   c.fillStyle='#ecc084';c.beginPath();c.arc(16,-14,7.5,0,Math.PI*2);c.fill();
   c.fillStyle='#faf6ec';c.strokeStyle='#88a2b0';c.lineWidth=.85;
   c.beginPath();c.moveTo(-26,3);c.arc(-15,-3,10,Math.PI*.55,Math.PI*1.65);c.arc(-1,-10,12,Math.PI*1.05,Math.PI*1.92);c.arc(14,-4,9,Math.PI*1.25,Math.PI*.5);c.closePath();c.fill();c.stroke();
   c.fillStyle='#c4d3db';c.beginPath();c.moveTo(-34,9);c.quadraticCurveTo(-12,3,8,8);c.quadraticCurveTo(25,5,36,9);c.lineTo(36,12);c.lineTo(-34,12);c.closePath();c.fill();
   text(c,fields.label,-36,14,72,14,{size:9,color:'#345063',center:true,bold:true,serif:true});
  }
  else if(s.type==='coffee'){
   const hw=42,hh=43;
   round(c,-hw,-hh,hw*2,hh*2,8);c.fillStyle='#efe1c9';c.fill();c.shadowColor='transparent';paperFibreWash(hw,hh);
   c.strokeStyle='#8f69447a';c.lineWidth=.9;round(c,-hw+4,-hh+4,hw*2-8,hh*2-8,5);c.stroke();
   c.strokeStyle='#9c7550aa';c.lineWidth=1.05;
   for(const sx of [-7,0,7]){c.beginPath();c.moveTo(sx,-19);c.bezierCurveTo(sx-2.5,-24,sx+2.5,-28,sx,-33);c.stroke()}
   c.fillStyle='#355344';round(c,-17,-15,30,24,4);c.fill();
   c.fillStyle='#f7efe0';c.fillRect(-17,-15,30,5.5);
   c.strokeStyle='#355344';c.lineWidth=2;c.beginPath();c.arc(13.5,-4,6,-Math.PI*.48,Math.PI*.48);c.stroke();
   c.strokeStyle='#c99f65';c.lineWidth=1;line(c,-13,-4,9,-4,'#c99f65',.9);
   c.fillStyle='#b38659';c.beginPath();c.ellipse(-2,11.5,22,3.4,0,0,Math.PI*2);c.fill();
   text(c,fields.label,-34,19,68,15,{size:9,color:'#4d3622',center:true,bold:true,serif:true});
  }
  else if(s.type==='paw'){
   const hw=42,hh=40;
   round(c,-hw,-hh,hw*2,hh*2,6);c.fillStyle='#f4e9d8';c.fill();c.shadowColor='transparent';paperFibreWash(hw,hh);
   c.strokeStyle='#9f4e3c78';c.lineWidth=.95;c.strokeRect(-hw+4,-hh+4,hw*2-8,hh*2-8);
   for(const [cx,cy] of [[-hw+7,-hh+7],[hw-7,-hh+7],[-hw+7,hh-7],[hw-7,hh-7]]){c.fillStyle='#9f4e3c';c.beginPath();c.arc(cx,cy,1.1,0,Math.PI*2);c.fill()}
   c.fillStyle='#a8533f';
   c.beginPath();c.ellipse(0,-1,11.5,9,0,0,Math.PI*2);c.fill();
   for(const [px,py,r,ang] of [[-12.5,-12.5,4.2,-.32],[-4.5,-17.5,4.5,-.1],[4.5,-17.5,4.5,.1],[12.5,-12.5,4.2,.32]]){
    c.beginPath();c.ellipse(px,py,r,r*1.16,ang,0,Math.PI*2);c.fill();
   }
   c.strokeStyle='#f4e9d8';c.lineWidth=1;c.beginPath();c.arc(0,-1,5.5,Math.PI*1.1,Math.PI*1.85);c.stroke();
   text(c,fields.label,-34,16,68,15,{size:9,color:'#6f3527',center:true,bold:true,serif:true});
  }
  else if(s.type==='memo'){
   const hw=w/2,hh=h/2;
   c.fillStyle='#f6efe0';round(c,-hw,-hh+5,w,h-5,4);c.fill();c.shadowColor='transparent';paperFibreWash(hw,hh);
   c.strokeStyle='#b8a483';c.lineWidth=.85;round(c,-hw,-hh+5,w,h-5,4);c.stroke();
   c.save();c.strokeStyle='rgba(154,132,96,0.22)';c.lineWidth=.55;
   for(let y=-hh+34;y<hh-6;y+=13)line(c,-hw+9,y,hw-9,y,'rgba(154,132,96,0.24)',.6);
   c.restore();
   tornTape(c,0,-hh+6,48,12,-2.2,'kraft',19);
   text(c,fields.title||'便签',-hw+10,-hh+17,w-20,17,{size:10.2,color:'#274134',bold:true,serif:true});
   line(c,-hw+10,-hh+33,hw-10,-hh+33,'#9e4b3866',.85);
   text(c,fields.body||'',-hw+10,-hh+38,w-20,h-46,{size:9.5,color:'#34463a',leading:1.38,serif:true});
  }
  else if(s.type==='star'){
   const r=37;
   c.beginPath();
   for(let i=0;i<8;i++){const a=i*Math.PI/4+Math.PI/8;c[i?'lineTo':'moveTo'](Math.cos(a)*r,-4+Math.sin(a)*r)}
   c.closePath();
   c.fillStyle='#243d32';c.fill();c.shadowColor='transparent';
   c.strokeStyle='#dfba7c';c.lineWidth=1.2;c.stroke();
   c.beginPath();
   for(let i=0;i<8;i++){const a=i*Math.PI/4+Math.PI/8;c[i?'lineTo':'moveTo'](Math.cos(a)*(r-4.5),-4+Math.sin(a)*(r-4.5))}
   c.closePath();c.strokeStyle='#dfba7c66';c.lineWidth=.65;c.stroke();
   star(c,0,-10,16,8);c.fillStyle='#ecc480';c.fill();
   c.fillStyle='#243d32';c.beginPath();c.arc(0,-10,3.2,0,Math.PI*2);c.fill();
   text(c,fields.label,-32,12,64,15,{size:8.6,color:'#f6ebd4',center:true,bold:true,serif:true});
  }
  else if(s.type==='heart'){
   c.beginPath();c.moveTo(0,30);c.bezierCurveTo(-50,3,-49,-33,-23,-33);c.bezierCurveTo(-7,-33,0,-20,0,-13);c.bezierCurveTo(6,-39,44,-40,42,-13);c.bezierCurveTo(40,4,15,21,0,30);c.closePath();
   c.fillStyle='#d89c8d';c.fill();c.shadowColor='transparent';paperFibreWash(42,30);
   c.strokeStyle='#f6efe0';c.lineWidth=2.2;c.stroke();
   c.strokeStyle='#8d423388';c.lineWidth=.9;c.setLineDash([2.2,2]);c.stroke();c.setLineDash([]);
   text(c,fields.label,-30,-9,60,24,{size:9.8,color:'#4c2119',center:true,bold:true,serif:true});
  }
  else if(s.type==='flower'){
   const hw=46,hh=41;
   round(c,-hw,-hh,hw*2,hh*2,4);c.fillStyle='#f6efe0';c.fill();c.shadowColor='transparent';paperFibreWash(hw,hh);
   c.strokeStyle='#a9926f77';c.lineWidth=.8;c.strokeRect(-hw+4,-hh+4,hw*2-8,hh*2-8);
   c.strokeStyle='#4e6e53';c.lineWidth=1.35;c.beginPath();c.moveTo(-4,17);c.quadraticCurveTo(2,4,0,-12);c.stroke();
   c.fillStyle='#729172';
   c.save();c.translate(-8,6);c.rotate(-.7);c.beginPath();c.ellipse(0,0,7,3,0,0,Math.PI*2);c.fill();c.restore();
   c.save();c.translate(8,2);c.rotate(.65);c.beginPath();c.ellipse(0,0,7,3,0,0,Math.PI*2);c.fill();c.restore();
   for(let i=0;i<5;i++){
    const a=i*Math.PI*2/5-Math.PI/2;
    c.save();c.translate(Math.cos(a)*10,-13+Math.sin(a)*10);c.rotate(a);
    c.fillStyle=i%2?'#dfa18f':'#e8b8a8';c.beginPath();c.ellipse(0,0,8.5,5.5,0,0,Math.PI*2);c.fill();
    c.restore();
   }
   c.fillStyle='#d89c4c';c.beginPath();c.arc(0,-13,4.6,0,Math.PI*2);c.fill();
   tornTape(c,0,-hh+2,34,9,-3,'cream',23);
   text(c,fields.label,-40,21,80,15,{size:9,color:'#425645',center:true,bold:true,serif:true});
  }
  else if(s.type==='leaf'){
   c.fillStyle='#f5eee0';c.fillRect(-48,-50,96,100);c.shadowColor='transparent';paperFibreWash(48,50);
   c.strokeStyle='#4e6e5377';c.lineWidth=.8;c.strokeRect(-44,-46,88,92);
   c.strokeStyle='#4e6e5333';c.lineWidth=.5;c.strokeRect(-41,-43,82,86);
   line(c,-17,22,16,-34,'#3f6344',1.45);
   for(let i=0;i<5;i++){const y=11-i*10.2;c.save();c.translate(-10.5+i*5.6,y);c.rotate(i%2?-.78:.78);c.fillStyle=i%2?'#76966e':'#4b704e';c.beginPath();c.ellipse(i%2?-8:8,-5,5.8,15.5,i%2?-.35:.35,0,Math.PI*2);c.fill();c.restore()}
   tornTape(c,-12,18,28,9,24,'kraft',31);
   text(c,fields.label,-40,30,80,15,{size:9.2,color:'#2f4f35',center:true,bold:true,serif:true});
  }
  else if(s.type==='ribbon'){
   c.fillStyle='#2a493c';c.beginPath();c.moveTo(-30,-52);c.lineTo(30,-52);c.lineTo(30,50);c.lineTo(0,34);c.lineTo(-30,50);c.closePath();c.fill();c.shadowColor='transparent';
   c.setLineDash([2,2]);line(c,-25,-46,-25,38,'#e5c590aa',.85);line(c,25,-46,25,38,'#e5c590aa',.85);c.setLineDash([]);
   c.strokeStyle='#e5c590';c.lineWidth=1.3;c.beginPath();c.arc(0,-42,3.5,0,7);c.stroke();
   text(c,fields.label,-22,-31,44,62,{size:11.2,color:'#f7ebd2',center:true,serif:true});
  }
  c.restore();return f;
 }
 function pasted(c,item,img,key,tape='cream',mount='corners'){
  if(!img)return null;const f=materialFrame(item,img,key),isLeaf=item.src==='asset:field-sprig',paperAsset=isLeaf||item.src==='asset:field-slip';c.save();c.translate(f.x,f.y);c.rotate(f.rotation*Math.PI/180);
  c.shadowColor='#20302348';c.shadowBlur=4;c.shadowOffsetY=2.5;if(!isLeaf&&(paperAsset||mount!=='none')){c.fillStyle='#fffefa';c.fillRect(-f.w/2-3,-f.h/2-3,f.w+6,f.h+6)}if(!isLeaf)c.shadowColor='transparent';
  c.drawImage(img,-f.w/2,-f.h/2,f.w,f.h);c.shadowColor='transparent';
  if(paperAsset)tornTape(c,0,-f.h/2,Math.min(62,Math.max(28,f.w*.44)),13,-4,tape||'cream',17);
  else FieldPaint.photoMount(c,mount,-f.w/2-3,-f.h/2-3,f.w+6,f.h+6,tape);
  c.restore();return f;
 }
 function drawStrokes(c,strokes,t,highlighter){
  for(const l of strokes||[]){
   if(!l.points?.length)continue;
   const isHi=l.mode==='highlighter';
   if(isHi!==highlighter)continue;
   c.save();
   if(isHi){
    c.globalAlpha=.42;c.strokeStyle=l.color||'#f7d678';c.fillStyle=c.strokeStyle;c.lineWidth=l.width||12;
   }else{
    c.strokeStyle=inkColor(l.color||t.ink,t);c.fillStyle=c.strokeStyle;c.lineWidth=l.width||2.5;
   }
   c.lineCap='round';c.lineJoin='round';c.beginPath();
   l.points.forEach(([x,y],i)=>c[i?'lineTo':'moveTo'](x*W,y*H));c.stroke();
   if(l.points.length===1){c.beginPath();c.arc(l.points[0][0]*W,l.points[0][1]*H,(isHi?6:1.3),0,7);c.fill()}
   c.restore();
  }
 }
 function collectLayers(page,hasMedia=false){
  const list=[];
  if(hasMedia&&!page.hideMedia){const t=page.mediaPlacement||(page.mediaPlacement={});list.push({kind:'media',key:'media',item:t,z:Number.isFinite(t.z)?t.z:100})}
  if(page.scrap){const t=page.scrapPlacement||(page.scrapPlacement={});list.push({kind:'scrap',key:'scrap',item:t,z:Number.isFinite(t.z)?t.z:10})}
  for(const [i,m] of (page.materials||[]).entries())list.push({kind:'material',key:'material:'+m.id,index:i,item:m,z:Number.isFinite(m.z)?m.z:150+i});
  for(const [i,n] of (page.notes||[]).entries())list.push({kind:'note',key:'note:'+i,index:i,item:n,z:Number.isFinite(n.z)?n.z:200+i});
  for(const [i,s] of (page.stickers||[]).entries())list.push({kind:'sticker',key:'sticker:'+i,index:i,item:s,z:Number.isFinite(s.z)?s.z:300+i});
  list.sort((a,b)=>a.z-b.z);
  return list;
 }
 function reorder(page,key,action,hasMedia=false){
  const list=collectLayers(page,hasMedia);
  const pos=list.findIndex(e=>e.key===key);
  if(pos<0||list.length<2)return false;
  const [entry]=list.splice(pos,1);
  let nextPos=pos;
  if(action==='top')nextPos=list.length;
  else if(action==='bottom')nextPos=0;
  else if(action==='up')nextPos=Math.min(list.length,pos+1);
  else if(action==='down')nextPos=Math.max(0,pos-1);
  list.splice(nextPos,0,entry);
  list.forEach((e,idx)=>{e.item.z=(idx+1)*10});
  entry.item.designed=false;
  return true;
 }
 function addSticker(page,item){
  const top=collectLayers(page,true).at(-1);
  page.stickers.push({...item,z:Math.max(300,(top?.z??0)+10)});
  return 'sticker:'+(page.stickers.length-1);
 }
 function annotate(c,page,t,images={}){
  const objects=[];
  drawStrokes(c,page.strokes,t,true);
  for(const entry of collectLayers(page,!!images.media)){
   if(entry.kind==='media'&&images.media){
    images.media.draw(c);
    objects.push(images.media.frame);
   }else if(entry.kind==='scrap'&&images.scrap){
    const f=pasted(c,{src:page.scrap,...entry.item},images.scrap,'scrap',page.tape,FieldPaint.photoMountStyle(page));
    if(f)objects.push(f);
   }else if(entry.kind==='material'){
    const f=pasted(c,entry.item,images.materials?.[entry.index],entry.index,page.tape,FieldPaint.photoMountStyle(page));
    if(f){f.key=entry.key;objects.push(f)}
   }else if(entry.kind==='note'){
    const n=entry.item,f=noteFrame(n,entry.index);
    c.save();c.translate(f.x,f.y);c.rotate(f.rotation*Math.PI/180);c.scale(f.scale,f.scale);
    text(c,n.text,-f.w/f.scale/2,-f.h/f.scale/2,f.w/f.scale,f.h/f.scale,{size:16,color:inkColor(n.color||t.ink,t)});
    c.restore();objects.push(f);
   }else if(entry.kind==='sticker'){
    const f=decoration(c,entry.item,t,entry.index);
    if(f)objects.push(f);
   }
  }
  drawStrokes(c,page.strokes,t,false);
  return objects;
 }
 function selection(c,f){if(!f)return;c.save();c.translate(f.x,f.y);c.rotate(f.rotation*Math.PI/180);c.strokeStyle='#fff9df';c.lineWidth=1.5;c.setLineDash([4,3]);c.strokeRect(-f.w/2-6,-f.h/2-6,f.w+12,f.h+12);c.setLineDash([]);c.strokeStyle='#2c624b';c.lineWidth=.8;c.strokeRect(-f.w/2-7,-f.h/2-7,f.w+14,f.h+14);c.fillStyle='#fff8e3';for(const [x,y] of [[-f.w/2-6,-f.h/2-6],[f.w/2+6,f.h/2+6]]){c.beginPath();c.arc(x,y,4,0,7);c.fill();c.stroke()}c.restore()}
 return {W,H,clamp,palette,inkColor,frames,shape,mediaFrame,compilationGeometry,kits,keepsakes,loadKeepsakes,loadPageKeepsakes,sticker,addSticker,collectLayers,decorationFrame,decoration,materialFrame,noteFrame,hit,target,move,transform,reorder,paint,annotate,selection,text};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=JournalStudio;
