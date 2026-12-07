/* Shared paper, decoration and geometry system. Drawing stays synchronous once
   assets are decoded, so dragging never rebuilds a page or waits for a font. */
var JournalStudio=(()=>{
 const W=384,H=480,hand='"Roamind Source Han","Source Han Sans CN",sans-serif',serif='"Noto Serif CJK SC","Songti SC","STSong",Georgia,serif';
 const clamp=(n,min,max)=>Math.max(min,Math.min(max,Number.isFinite(Number(n))?Number(n):min));
 const frames={
  scene:{x:192,y:184,w:326,h:236,rotation:0},post:{x:164,y:192,w:260,h:246,rotation:-4.5},
  verse:{x:282,y:126,w:130,h:144,rotation:3.8},cute:{x:192,y:190,w:276,h:222,rotation:-2.6},
  botanic:{x:172,y:192,w:260,h:234,rotation:0},film:{x:192,y:194,w:312,h:198,rotation:0},
  atlas:{x:220,y:188,w:246,h:216,rotation:2.6},blossom:{x:192,y:188,w:262,h:220,rotation:0},
  ledger:{x:238,y:184,w:216,h:220,rotation:0}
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
 function text(c,value,x,y,w,h,{size=16,color='#24362e',bold=false,center=false,serif:useSerif=false,leading=1.48}={}){
  const family=useSerif?serif:hand;
  let lines=[],step;
  function wrap(){lines=[];let row='';for(const ch of String(value||'')){if(ch==='\n'){lines.push(row);row='';continue}if(row&&c.measureText(row+ch).width>w){lines.push(row);row=''}row+=ch}if(row)lines.push(row)}
  do{c.font=(bold?'600 ':'400 ')+size+'px '+family;wrap();step=size*leading;if(lines.length*step<=h||size<=10)break;size-=.5}while(size>=10);
  const count=Math.max(1,Math.floor(h/step));if(lines.length>count){lines.length=count;let last=lines[count-1];while(last&&c.measureText(last+'…').width>w)last=last.slice(0,-1);lines[count-1]=last+'…'}
  c.fillStyle=color;c.textAlign=center?'center':'left';lines.forEach((s,i)=>c.fillText(s,x+(center?w/2:0),y+size+i*step,w));c.textAlign='left';return lines.length*step;
 }
 function tornTape(c,x,y,w,h,angle,color='#e2d2a8cc',stripe='#b59e6f44'){
  c.save();c.translate(x,y);c.rotate(angle);
  c.fillStyle=color;
  c.beginPath();c.moveTo(-w/2,-h/2);c.lineTo(w/2,-h/2);
  for(let i=1;i<=4;i++)c.lineTo(w/2-(i%2?2.2:0),-h/2+h*i/4);
  c.lineTo(-w/2,h/2);
  for(let i=3;i>=1;i--)c.lineTo(-w/2+(i%2?2.2:0),-h/2+h*i/4);
  c.closePath();c.fill();
  c.save();c.clip();
  for(let px=-w/2-h;px<w/2+h;px+=7)line(c,px,-h/2,px+h,h/2,stripe,1);
  line(c,-w/2+2,-h/2+1.2,w/2-2,-h/2+1.2,'#fff9e878',.75);
  c.restore();c.restore();
 }
 function photo(c,img,f,{frameColor='#fffdf6',rounded=0,film=false,corners=false,clip=false,tape='',frame}={}){
  if(!img)return;c.save();c.translate(f.x,f.y);c.rotate(f.rotation*Math.PI/180);const x=-f.w/2,y=-f.h/2,pad=film?16:6,bot=film?16:10;
  c.shadowColor='#16241c4e';c.shadowBlur=6;c.shadowOffsetX=.8;c.shadowOffsetY=3.5;
  c.fillStyle=frameColor;round(c,x-(film?6:pad),y-pad,f.w+(film?12:pad*2),f.h+pad+bot,rounded);c.fill();c.shadowColor='transparent';
  if(!film){c.strokeStyle='rgba(164,149,122,0.34)';c.lineWidth=.7;round(c,x-pad,y-pad,f.w+pad*2,f.h+pad+bot,rounded);c.stroke();}
  c.save();round(c,x,y,f.w,f.h,Math.max(0,rounded-3));c.clip();
  const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height,k=Math.max(f.w/iw,f.h/ih);
  c.drawImage(img,-iw*k/2,-ih*k/2,iw*k,ih*k);c.restore();
  c.strokeStyle='rgba(20,30,24,0.14)';c.lineWidth=.6;round(c,x,y,f.w,f.h,Math.max(0,rounded-3));c.stroke();
  if(film){
   c.fillStyle='#f4e9cf';
   for(let at=x+4;at<x+f.w-6;at+=18){round(c,at,y-12,9,6,1.5);c.fill();round(c,at,y+f.h+6,9,6,1.5);c.fill();}
   c.fillStyle='#e5c48c';c.font='600 6.5px Arial,sans-serif';c.fillText('ROAMIND 400 · 35MM',x+4,y-13.5);
   c.textAlign='right';c.fillText('EXP 01A',x+f.w-4,y+f.h+14.8);c.textAlign='left';
  }
  if(corners){
   for(const [cx,cy,sx,sy] of [[x-pad-1,y-pad-1,1,1],[x+f.w+pad+1,y+f.h+bot+1,-1,-1]]){
    c.fillStyle='#24362e';c.beginPath();c.moveTo(cx,cy);c.lineTo(cx+sx*18,cy);c.lineTo(cx,cy+sy*18);c.closePath();c.fill();
    line(c,cx+sx*14,cy+sy*1,cx+sx*1,cy+sy*14,'#d8be89',.95);
   }
  }
  if(tape)tornTape(c,-f.w*.22,y-pad-1,Math.min(66,f.w*.38),13,-.12,tape);
  if(clip&&window.FieldPaint?.brassClip)FieldPaint.brassClip(c,f.w*.26,y-pad+2,7);
  frame?.(c,{cx:f.x,cy:f.y,width:f.w,height:f.h,angle:f.rotation,fit:'cover'});c.restore();
 }
 function paper(c,p,img,t){
  c.fillStyle=t.paper;c.fillRect(0,0,W,H);if(img){c.save();c.globalAlpha=.16;c.drawImage(img,0,0,W,H);c.restore()}
  const vig=c.createRadialGradient(W*.52,H*.48,W*.26,W*.5,H*.5,H*.72);
  vig.addColorStop(0,'rgba(0,0,0,0)');vig.addColorStop(1,'rgba(72,58,38,0.08)');
  c.fillStyle=vig;c.fillRect(0,0,W,H);
  c.save();c.strokeStyle=t.muted;c.globalAlpha=.17;
  if(p.layout==='atlas'){for(let x=24;x<W;x+=24)line(c,x,0,x,H,t.muted,.5);for(let y=24;y<H;y+=24)line(c,0,y,W,y,t.muted,.5)}
  else if(p.layout==='verse'||p.layout==='ledger'){for(let y=104;y<446;y+=21)line(c,24,y,360,y,t.muted,.52);line(c,23,18,23,462,t.accent,.65);line(c,25.5,18,25.5,462,t.accent,.32)}
  else if(p.layout==='cute'){c.fillStyle=t.accent;for(let x=20;x<W-10;x+=24)for(let y=18;y<H-10;y+=24){c.beginPath();c.arc(x,y,1.3,0,Math.PI*2);c.fill()}}
  else if(p.layout==='scene'||p.layout==='botanic'){c.fillStyle=t.muted;for(let x=22;x<W-12;x+=12.5)for(let y=22;y<H-14;y+=12.5){c.beginPath();c.arc(x,y,.6,0,Math.PI*2);c.fill()}}
  else if(p.layout==='post'){c.strokeStyle=t.muted;c.lineWidth=.7;c.strokeRect(16,14,W-30,H-28);c.lineWidth=.4;c.strokeRect(19,17,W-36,H-34)}
  c.restore();
  // 3D curved spine gutter + saddle-stitch linen thread.
  const edge=c.createLinearGradient(0,0,22,0);edge.addColorStop(0,'#17291f38');edge.addColorStop(.24,'#17291f16');edge.addColorStop(.48,'#fffdf528');edge.addColorStop(1,'#17291f00');c.fillStyle=edge;c.fillRect(0,0,22,H);
  c.save();line(c,6,0,6,H,t.muted+'2c',.7);
  for(let y=28;y<H-20;y+=56){c.fillStyle=t.muted+'54';c.beginPath();c.arc(6,y,1.05,0,7);c.arc(6,y+16,1.05,0,7);c.fill();line(c,6,y+.6,6,y+15.4,t.paper,1.2)}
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
 function paint({ctx:c,book,page:p,index=0,paper:stock,photo:img,frame}){
  const t=palette(p),kind=p.layout||'scene',f=mediaFrame(p),has=!!img&&!p.hideMedia;paper(c,p,stock,t);
  c.fillStyle=t.accent;
  if(kind==='scene'){
   c.fillRect(26,27,18,3);text(c,(p.place||'沿途的一刻')+(p.date?'  ·  '+p.date:''),52,19,264,22,{size:11.5,color:t.muted,serif:true});
   line(c,26,45,358,45,t.muted+'45',.7);
   if(window.FieldPaint?.postageStamp)FieldPaint.postageStamp(c,316,294,6,p.place,'pine');
  }
  if(kind==='post'){
   c.save();c.fillStyle=t.soft;c.translate(268,246);c.rotate(.055);c.fillRect(-84,-120,164,226);c.strokeStyle=t.accent+'42';c.lineWidth=.8;c.strokeRect(-78,-114,152,214);c.restore();
   line(c,27,44,358,44,t.accent,1.8);line(c,27,47,358,47,t.accent+'55',.5);
   text(c,'TRAVEL COLLAGE  ·  拼贴手记',27,23,280,20,{size:10.5,color:t.accent,bold:true});
   if(window.FieldPaint?.postageStamp)FieldPaint.postageStamp(c,312,56,-6,p.place,'terracotta');
  }
  if(kind==='verse'){
   text(c,'致 · 沿途的自己',29,26,230,26,{size:13,color:t.muted,serif:true});
   text(c,p.date||'',240,28,118,20,{size:10.5,color:t.muted});
   line(c,29,56,174,56,t.accent+'88',.75);line(c,210,56,356,56,t.accent+'88',.75);
   c.fillStyle=t.accent;c.font='10px Georgia,serif';c.textAlign='center';c.fillText('✦',192,59);c.textAlign='left';
   if(window.FieldPaint?.waxSeal)FieldPaint.waxSeal(c,340,420,'游');
  }
  if(kind==='cute'){
   c.save();c.fillStyle=t.soft;round(c,22,46,340,286,24);c.fill();
   c.strokeStyle=t.accent+'68';c.lineWidth=1.1;c.setLineDash([4,3]);round(c,27,51,330,276,20);c.stroke();c.setLineDash([]);c.restore();
   tornTape(c,192,45,112,16,0,t.accent+'44',t.paper+'66');
   text(c,'✦ 今天也有小小的好事 ✦',30,21,324,22,{size:11.5,color:t.accent,center:true,bold:true});
  }
  if(kind==='botanic'){
   c.save();c.strokeStyle=t.accent;c.lineWidth=1.15;c.strokeRect(21,18,342,438);
   c.lineWidth=.5;c.strokeRect(25,22,334,430);
   for(const [cx,cy,sx,sy] of [[25,22,1,1],[359,22,-1,1],[25,452,1,-1],[359,452,-1,-1]]){line(c,cx,cy,cx+sx*11,cy,t.accent,1.4);line(c,cx,cy,cx,cy+sy*11,t.accent,1.4)}
   text(c,'HERBARIUM  ·  草木采集标本',34,30,290,18,{size:10,color:t.accent,bold:true});
   line(c,34,48,350,48,t.accent+'55',.6);
   for(let y=92;y<278;y+=28){line(c,332,y,351,y-11,t.accent,.95);c.fillStyle=t.soft;c.beginPath();c.ellipse(342,y-4,4,8,-.5,0,7);c.fill();c.stroke()}
   c.restore();
  }
  if(kind==='film'){
   c.fillStyle=t.soft;c.fillRect(0,0,W,60);
   line(c,24,60,360,60,t.accent+'66',1);
   text(c,'SCENE '+String(index+1).padStart(2,'0')+'  ·  35MM JOURNAL',26,22,250,22,{size:11.5,color:t.accent,bold:true});
   text(c,'f/2.8 · ISO 400',265,24,95,20,{size:9.5,color:t.muted});
   line(c,24,332,360,332,t.muted+'77',.8);
  }
  if(kind==='atlas'){
   text(c,'沿着地图慢慢走  ·  FIELD ATLAS',26,23,270,22,{size:12,color:t.ink,serif:true,bold:true});
   compassRose(c,343,34,13,t.accent);
   c.save();c.strokeStyle=t.accent;c.lineWidth=1.9;c.setLineDash([4,4]);c.beginPath();c.moveTo(44,92);c.bezierCurveTo(16,222,88,268,62,358);c.stroke();c.setLineDash([]);
   [[44,92,'01'],[55,220,'02'],[62,358,'03']].forEach(([wx,wy,num])=>{
    c.fillStyle=t.paper;c.beginPath();c.arc(wx,wy,6.5,0,7);c.fill();c.stroke();
    c.fillStyle=t.accent;c.font='700 6.5px Arial,sans-serif';c.textAlign='center';c.fillText(num,wx,wy+2.3);
   });c.restore();
  }
  if(kind==='blossom'){
   c.save();c.fillStyle=t.soft;c.beginPath();c.roundRect?c.roundRect(28,48,328,274,[164,164,14,14]):c.ellipse(192,196,164,158,0,0,7);c.fill();
   c.strokeStyle=t.accent+'5c';c.lineWidth=1;if(c.roundRect){c.beginPath();c.roundRect(33,53,318,264,[159,159,10,10]);c.stroke();}c.restore();
   text(c,'FLOWERS ALONG THE WAY · 花间小集',24,20,336,22,{size:9.5,color:t.accent,center:true,bold:true});
  }
  if(kind==='ledger'){
   c.fillStyle=t.accent;c.fillRect(24,22,74,28);text(c,'NO. '+String(index+1).padStart(3,'0'),30,28,64,18,{size:10.5,color:t.paper,bold:true});
   line(c,112,22,112,430,t.accent,1.1);line(c,115,22,115,430,t.accent+'40',.5);
   text(c,'ARCHIVE\n'+(p.place||'沿途站')+'\n'+(p.date||''),26,64,78,190,{size:11,color:t.muted,serif:true});
   line(c,24,182,102,182,t.muted+'55',.6);
   if(window.FieldPaint?.waxSeal)FieldPaint.waxSeal(c,62,406,'档',t.accent);
  }
  if(has)photo(c,img,f,{
   frameColor:kind==='film'?'#13221c':'#fffdf7',
   rounded:kind==='cute'?16:kind==='blossom'?38:0,
   film:kind==='film',
   corners:kind==='scene'||kind==='botanic'||kind==='ledger',
   clip:kind==='scene'||kind==='verse',
   tape:kind==='post'||kind==='cute'||kind==='atlas'?'#e2d2a8cc':'',
   frame
  });
  let title={x:27,y:has?326:91,w:328,h:48},body={x:28,y:has?377:155,w:328,h:68};
  if(kind==='verse'){title={x:29,y:has?214:88,w:326,h:58};body={x:31,y:has?279:164,w:322,h:154}}
  if(kind==='post'){title.y=332;body.y=380}
  if(kind==='cute'){title={x:37,y:has?338:97,w:310,h:46};body={x:37,y:has?388:164,w:310,h:54}}
  if(kind==='botanic'){title={x:36,y:has?326:94,w:284,h:46};body={x:36,y:has?377:160,w:281,h:58}}
  if(kind==='film'){title={x:27,y:has?344:111,w:328,h:44};body={x:28,y:has?392:176,w:328,h:52}}
  if(kind==='atlas'){title={x:94,y:has?323:85,w:258,h:48};body={x:94,y:has?376:150,w:258,h:68}}
  if(kind==='blossom'){title={x:37,y:has?328:102,w:310,h:48};body={x:37,y:has?382:168,w:310,h:60}}
  if(kind==='ledger'){title={x:127,y:has?318:78,w:226,h:56};body={x:127,y:has?382:152,w:226,h:64}}
  text(c,p.title||'',title.x,title.y,title.w,title.h,{size:kind==='film'?22:kind==='verse'?23:21,color:t.ink,bold:true,serif:kind!=='cute'&&kind!=='film',center:kind==='cute'||kind==='blossom'});
  text(c,p.text||'',body.x,body.y,body.w,has?body.h:Math.min(280,H-body.y-40),{size:15,color:t.ink,serif:kind==='verse',center:kind==='cute'||kind==='blossom'});
  line(c,26,459,48,459,t.accent,.9);text(c,[book?.title,p.date].filter(Boolean).join(' · '),56,452,258,18,{size:8.5,color:t.muted});text(c,'P.'+String(index+1).padStart(2,'0'),332,451,32,20,{size:9.5,color:t.muted,serif:true});
  return has?[f]:[];
 }
 function star(c,x,y,r,points=5){c.beginPath();for(let i=0;i<points*2;i++){const a=-Math.PI/2+i*Math.PI/points,k=i%2?r*.44:r;c[i?'lineTo':'moveTo'](x+Math.cos(a)*k,y+Math.sin(a)*k)}c.closePath()}
 function decoration(c,s,t,index){
  const original=JournalDesign.widgets[s.type];if(!original)return null;const spec={...original,color:inkColor(original.color,t)},f=decorationFrame(s,index),w=f.w/f.scale,h=f.h/f.scale,fields=JournalDesign.widget(s.type,s.fields).fields;
  c.save();c.translate(f.x,f.y);c.rotate(f.rotation*Math.PI/180);c.scale(f.scale,f.scale);c.lineWidth=1.4;c.strokeStyle=spec.color;c.fillStyle='#faf1dd';c.shadowColor='#18241d38';c.shadowBlur=4;c.shadowOffsetY=2.2;
  if(s.type==='ticket'){
   const hw=w/2,hh=h/2,b=5;
   c.beginPath();c.moveTo(-hw,-hh);c.lineTo(hw,-hh);c.lineTo(hw,-b);c.arc(hw,0,b,-Math.PI/2,Math.PI/2,true);c.lineTo(hw,hh);c.lineTo(-hw,hh);c.lineTo(-hw,b);c.arc(-hw,0,b,Math.PI/2,-Math.PI/2,true);c.closePath();
   c.fill();c.shadowColor='transparent';
   c.fillStyle=spec.color;c.fillRect(-hw,-hh,5,h);
   c.setLineDash([2.5,2]);line(c,hw-22,-hh+4,hw-22,hh-4,spec.color,.85);c.setLineDash([]);
   c.strokeRect(-hw+7,-hh+4,w-11,h-8);
   text(c,'沿 线 车 票  ·  RAIL',-hw+13,-hh+7,w-38,14,{size:7.5,color:spec.color,bold:true});
   text(c,fields.from+' → '+fields.to,-hw+12,-4,w-35,24,{size:12,color:'#2a342c',bold:true,serif:true});
   c.fillStyle=spec.color+'88';for(let i=0;i<16;i++)c.fillRect(-hw+13+i*2.8,14,i%3===0?1.3:.55,4.5);
  }
  if(s.type==='mark'){
   c.shadowColor='transparent';c.fillStyle=spec.color;
   c.beginPath();c.arc(0,0,34,0,7);c.setLineDash([2.4,2]);c.stroke();c.setLineDash([]);
   c.lineWidth=1.1;c.beginPath();c.arc(0,0,29.5,0,7);c.stroke();
   c.lineWidth=.6;c.beginPath();c.arc(0,0,26.5,0,7);c.stroke();
   for(let k=0;k<3;k++){c.beginPath();c.moveTo(22,-8+k*8);c.bezierCurveTo(32,-12+k*8,38,-4+k*8,46,-8+k*8);c.stroke();}
   text(c,fields.label,-28,-9,56,24,{size:11.5,color:spec.color,center:true,bold:true,serif:true});
   text(c,'ROAMIND POST',-27,14,54,12,{size:6.2,color:spec.color,center:true});
  }
  if(s.type==='star'){
   star(c,0,-5,36);c.fillStyle='#edd59f';c.fill();c.shadowColor='transparent';c.stroke();
   star(c,0,-5,28);c.lineWidth=.6;c.stroke();
   text(c,fields.label,-42,30,84,17,{size:10,color:spec.color,center:true,serif:true});
   c.fillStyle=spec.color;c.beginPath();c.arc(34,-30,2.2,0,7);c.fill();
  }
  if(s.type==='sun'){
   c.fillStyle='#f4da9c';c.beginPath();c.arc(0,-10,19,0,7);c.fill();c.shadowColor='transparent';c.stroke();
   for(let i=0;i<12;i++){const a=i*Math.PI/6;line(c,Math.cos(a)*24,-10+Math.sin(a)*24,Math.cos(a)*32,-10+Math.sin(a)*32,spec.color,1.4)}
   text(c,fields.label,-50,27,100,17,{size:10,color:spec.color,center:true,serif:true});
  }
  if(s.type==='smile'){
   c.fillStyle='#eee4bb';round(c,-52,-33,104,64,23);c.fill();c.shadowColor='transparent';c.stroke();
   c.setLineDash([2,2]);c.lineWidth=.7;round(c,-48,-29,96,56,19);c.stroke();c.setLineDash([]);
   c.fillStyle=spec.color;for(const x of [-9,9]){c.beginPath();c.arc(x,-15,2.1,0,7);c.fill()}
   c.lineWidth=1.4;c.beginPath();c.arc(0,-14,11,.2,Math.PI-.2);c.stroke();
   text(c,fields.label,-44,8,88,18,{size:10.5,color:spec.color,center:true});
  }
  if(s.type==='heart'){
   c.beginPath();c.moveTo(0,29);c.bezierCurveTo(-55,0,-53,-37,-25,-37);c.bezierCurveTo(-8,-37,0,-23,0,-15);c.bezierCurveTo(7,-44,48,-45,45,-15);c.bezierCurveTo(43,3,16,21,0,29);c.closePath();
   c.fillStyle='#ecbac3';c.fill();c.shadowColor='transparent';c.stroke();
   text(c,fields.label,-35,-9,70,28,{size:10.8,color:'#633140',center:true,serif:true});
  }
  if(s.type==='flower'){
   c.fillStyle='#e2b1bf';for(let i=0;i<6;i++){const a=i*Math.PI/3;c.beginPath();c.ellipse(Math.cos(a)*17,-8+Math.sin(a)*17,12,19,a,0,7);c.fill()}
   c.shadowColor='transparent';c.fillStyle='#ebd28b';c.beginPath();c.arc(0,-8,10,0,7);c.fill();
   tornTape(c,0,15,34,9,-.08,'#e2d2a8cc');
   text(c,fields.label,-50,32,100,16,{size:10,color:spec.color,center:true,serif:true});
  }
  if(s.type==='leaf'){
   c.fillStyle='#f3ecda';c.fillRect(-48,-50,96,100);c.shadowColor='transparent';
   c.strokeStyle='#4e6e4a88';c.lineWidth=.8;c.strokeRect(-44,-46,88,92);
   line(c,-18,22,16,-35,'#486b45',1.6);
   for(let i=0;i<5;i++){const y=10-i*10.5;c.save();c.translate(-11+i*5.8,y);c.rotate(i%2?-.8:.8);c.fillStyle=i%2?'#76966b':'#547952';c.beginPath();c.ellipse(i%2?-8.5:8.5,-5.5,6.5,16.5,i%2?-.4:.4,0,7);c.fill();c.restore()}
   tornTape(c,-12,18,26,8,.42,'#e2d2a8cc');
   text(c,fields.label,-42,30,84,16,{size:9.5,color:'#355739',center:true,serif:true});
  }
  if(s.type==='ribbon'){
   c.fillStyle='#5c7b90';c.beginPath();c.moveTo(-30,-52);c.lineTo(30,-52);c.lineTo(30,50);c.lineTo(0,34);c.lineTo(-30,50);c.closePath();c.fill();c.shadowColor='transparent';
   c.setLineDash([2,2]);line(c,-25,-46,-25,38,'#f2ebd6aa',.85);line(c,25,-46,25,38,'#f2ebd6aa',.85);c.setLineDash([]);
   c.strokeStyle='#ebd5a2';c.lineWidth=1.3;c.beginPath();c.arc(0,-42,3.5,0,7);c.stroke();
   text(c,fields.label,-22,-31,44,62,{size:11.5,color:'#fff7e3',center:true,serif:true});
  }
  c.restore();return f;
 }
 function pasted(c,item,img,key,tape='cream'){
  if(!img)return null;const f=materialFrame(item,img,key),isLeaf=item.src==='asset:field-sprig';c.save();c.translate(f.x,f.y);c.rotate(f.rotation*Math.PI/180);
  c.shadowColor='#20302348';c.shadowBlur=4;c.shadowOffsetY=2.5;if(!isLeaf){c.fillStyle='#fffdf5';c.fillRect(-f.w/2-4,-f.h/2-4,f.w+8,f.h+8);c.shadowColor='transparent';c.strokeStyle='#dfd4bc';c.lineWidth=.6;c.strokeRect(-f.w/2-4,-f.h/2-4,f.w+8,f.h+8)}
  c.drawImage(img,-f.w/2,-f.h/2,f.w,f.h);c.shadowColor='transparent';
  const tw=Math.min(60,Math.max(28,f.w*.44)),th=12;
  const tone=({cream:'#e2d2a8cc',mint:'#b2cbb8cc',rose:'#e2b8b5cc'})[tape]||'#e2d2a8cc';
  tornTape(c,0,-f.h/2,tw,th,-.08,tone);
  c.restore();return f;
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
