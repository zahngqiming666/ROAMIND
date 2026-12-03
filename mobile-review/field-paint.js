/* Logical drawing coordinates are millimetre-independent. The same drawing
   is used in the editor, the shelf proof and the high-resolution print. */
window.FieldPaint=(()=>{
  const W=384,H=480;
  const ink='#2c3b46',pencil='#686b61',umber='#936344',red='#a4533d';
  const hand='"Roamind Source Han","Source Han Sans CN",sans-serif';
  const mono=hand,sans=hand;
  const tapes={cream:['#d6be83','#b2a478'],mint:['#a5bfab','#8f9d89'],rose:['#d7aca5','#b6837e']};
  function noise(v){const f=Math.sin(v*12.9898+17.71)*43758.5453;return f-Math.floor(f)}
  function line(c,x,y,x2,y2,color,width=.8){
    c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.strokeStyle=color;c.lineWidth=width;c.stroke();
  }
  function path(c,points,close=false){
    c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));if(close)c.closePath();
  }
  function rotate(c,x,y,deg,fn){
    c.save();c.translate(x,y);c.rotate(deg*Math.PI/180);fn();c.restore();
  }
  function font(c,size,family=hand,weight=400){
    c.font=weight+' '+size+'px '+hand;
  }
  function wrap(c,value,width){
    const rows=[];let row='';
    for(const ch of String(value||'').replace(/\r/g,'')){
      if(ch==='\n'){rows.push(row);row='';continue}
      if(row&&c.measureText(row+ch).width>width && !'，。、！？；：）】”.!?,'.includes(ch)){rows.push(row);row=''}
      row+=ch;
    }
    if(row)rows.push(row);
    return rows;
  }
  function textBox(c,value,x,y,w,h,style={}){
    const family=style.family||hand;
    let size=style.size||18,step,rows,source=String(value||'');
    do{
      font(c,size,family,style.weight||400);rows=wrap(c,source,w-2);
      step=size*(style.leading||1.36);
      if((rows.length-1)*step+size<=h)break;
      if(size<=9&&source.includes('\n')){
        source=source.replace(/\s*\n+\s*/g,' ');size=style.size||18;continue;
      }
      if(size<=7)break;
      size-=.5;
    }while(size>0);
    c.fillStyle=style.color||ink;
    rows.forEach((row,i)=>{
      const slack=style.center?(w-c.measureText(row).width)/2:0;
      c.fillText(row,x+slack,y+size+i*step+(style.natural?Math.sin(i*1.3)*.65:0),w);
    });
    return rows.length?y+size+(rows.length-1)*step:y;
  }
  function crop(c,img,x,y,w,h,safe=false,detail=null){
    if(!img?.naturalWidth&&!img?.width)return;
    const iw=img.naturalWidth||img.width, ih=img.naturalHeight||img.height;
    if(detail){
      const [u,v,uw,vh]=detail,sx=iw*u,sy=ih*v,sw=iw*uw,sh=ih*vh;
      const s=Math.max(w/sw,h/sh),dw=w/s,dh=h/s;
      c.drawImage(img,sx+(sw-dw)*.5,sy+(sh-dh)*.5,dw,dh,x,y,w,h);return;
    }
    const scale=safe?Math.min(w/iw,h/ih):Math.max(w/iw,h/ih);
    const dw=iw*scale,dh=ih*scale;
    c.save();c.beginPath();c.rect(x,y,w,h);c.clip();c.drawImage(img,x+(w-dw)/2,y+(h-dh)*.5,dw,dh);c.restore();
  }
  function sheet(c,image,kind){
    c.fillStyle='#f9f5e9';c.fillRect(0,0,W,H);
    if(image){c.drawImage(image,0,0,W,H)}
    else{
      c.fillStyle='#75684612';
      for(let i=0;i<2400;i++)c.fillRect(noise(i+4)*W,noise(i*2+7)*H,noise(i+3)*1.2,.46);
      if(kind!=='post'){
        for(let y=9;y<H;y+=kind==='verse'?19:9.4)line(c,0,y,W,y,'#a29c7a39',.43);
        if(kind==='scene')for(let x=4;x<W;x+=9.4)line(c,x,0,x,H,'#a29c7a38',.43);
      }
    }
    // Quiet paper grain behind the handwriting. The coloured ruling is still visible.
    c.fillStyle=kind==='verse'?'#f3f1e540':kind==='scene'?'#fff9e431':'#f7eedb24';c.fillRect(0,0,W,H);
    const spine=c.createLinearGradient(0,0,16,0);
    spine.addColorStop(0,'#675f4e36');spine.addColorStop(.25,'#8e82711d');spine.addColorStop(1,'#fff8e100');
    c.fillStyle=spine;c.fillRect(0,0,16,H);
  }
  function loosePaper(c,x,y,w,h,color,seed=3){
    const points=[[0,0]];
    for(let i=0;i<16;i++)points.push([(i+1)*w/16,noise(seed+i)*.9-.4]);
    points.push([w+.4,h]);
    for(let i=0;i<=24;i++)points.push([w-i*w/24,h-(noise(seed+i*3)*2)]);
    points.push([0,0]);
    c.save();c.translate(x,y);path(c,points,true);c.fillStyle=color;c.shadowColor='#4b493734';c.shadowBlur=1.55;c.shadowOffsetY=1.25;c.fill();
    c.shadowColor='transparent';c.clip();c.fillStyle='#9b91633c';
    for(let i=0;i<Math.round(w*h/30);i++)c.fillRect(noise(i+seed)*w,noise(32+i*5)*h,.8,.42);
    c.restore();
  }
  function washi(c,x,y,w,h,angle,swatch='cream',seed=1){
    const [color,fiber]=tapes[swatch]||tapes.cream;
    rotate(c,x,y,angle,()=>{
      const points=[[1,0],[w,0]];
      for(let i=1;i<=7;i++)points.push([w-(noise(seed+i)*2.9),h*i/7]);
      points.push([0,h]);for(let i=6;i>=1;i--)points.push([noise(seed+i*2)*2.7,h*i/7]);
      c.save();path(c,points,true);c.fillStyle=color;c.globalAlpha=.75;c.fill();c.clip();c.globalAlpha=.28;
      for(let i=0;i<100;i++){const px=noise(i+9)*w,py=noise(i+3)*h;line(c,px,py,px+noise(i+11)*5+.8,py-.3,fiber,.45)}
      c.globalAlpha=.58;line(c,2,1,w,1,'#f8efda',.75);
      line(c,0,h-.6,w,h-.6,'#84765b',.48);c.restore();
    });
  }
  function photograph(c,img,x,y,w,h,angle,opt={}){
    if(!img)return;
    rotate(c,x+w/2,y+h/2,angle,()=>{
      const left=-w/2,top=-h/2,mat=opt.mat??4,bottom=opt.bottom??mat;
      c.save();c.shadowColor='#36302a54';c.shadowBlur=2.7;c.shadowOffsetX=.55;c.shadowOffsetY=2.3;
      c.fillStyle='#fffcf2';c.fillRect(left,top,w,h);c.restore();
      c.fillStyle='#eae5d7';c.fillRect(left+mat,top+mat,w-2*mat,h-mat-bottom);
      crop(c,img,left+mat,top+mat,w-2*mat,h-mat-bottom,opt.safe,opt.detail);
      if(opt.frame){
        const shift=(mat-bottom)/2,radians=angle*Math.PI/180;
        opt.frame(c,{cx:x+w/2-Math.sin(radians)*shift,cy:y+h/2+Math.cos(radians)*shift,
          width:w-2*mat,height:h-mat-bottom,angle,fit:opt.safe?'contain':'cover'});
      }
      line(c,left+1,top+.4,left+w-1,top+.4,'#fffdfc',.65);
      if(opt.corner){
        [[left+1,top+1],[left+w-1,top+h-1]].forEach(([a,b],i)=>{
          const sign=i?-1:1;path(c,[[a,b],[a+sign*19,b],[a,b+sign*19]],true);
          c.fillStyle='#56564a';c.fill();line(c,a+sign*15,b,a,b+sign*15,'#b0a68c',.8);
        });
      }
      if(opt.tape)washi(c,-w*.20,top-6,Math.min(68,w*.39),15,-4,opt.tape,6);
      if(opt.cornerTape)washi(c,left-7,top+10,45,14,-31,opt.cornerTape,4);
    });
  }
  function inkStamp(c,place,x,y,maxW,color=umber){
    if(!place)return;
    rotate(c,x,y,-5,()=>{
      font(c,11,hand);const w=Math.min(maxW,Math.max(41,c.measureText(place).width+14));
      c.strokeStyle=color;c.lineWidth=1.1;c.globalAlpha=.78;
      path(c,[[1,0],[w,-.3],[w+.4,16.4],[.2,16.9]],true);c.stroke();
      line(c,3,2.2,w-2,2.1,color,.48);line(c,3,15,w-1,14.8,color,.45);
      c.textAlign='center';c.fillStyle=color;c.fillText(place,w/2,12.7,w-6);
    });
  }
  function dateParts(s){
    const value=String(s||'');
    const m=value.match(/(?:(\d{4})[-年\/.])?(\d{1,2})[-月\/.](\d{1,2})(?:日)?/);
    return {month:m&&+m[2],day:m&&+m[3],time:value.match(/\b\d{1,2}:\d{2}\b/)?.[0]||'',raw:value};
  }
  function dayHeading(c,p,options={}){
    const d=dateParts(p.date),x=options.x||25,y=options.y||14,small=options.small;
    const size=small?30:47;
    c.fillStyle=ink;
    if(d.day){
      font(c,size,'Georgia,"Times New Roman",serif',400);
      const day=String(d.day).padStart(2,'0');c.fillText(day,x,y+size*.81);
      const dx=x+c.measureText(day).width+7;
      font(c,small?10:12,sans);c.fillStyle='#5f665b';c.fillText(d.month+'月',dx,y+(small?11:17));
      if(d.time){font(c,small?10:12,mono);c.fillStyle=pencil;c.fillText(d.time,dx,y+(small?24:35));}
    }else if(d.raw){
      textBox(c,d.raw,x,y,154,30,{size:18,color:pencil});
    }
  }
  function inkPath(c,points,color,w=1){
    path(c,points);c.strokeStyle=color;c.lineWidth=w;c.lineCap='round';c.lineJoin='round';c.stroke();
  }
  function waveJot(c,x,y){
    rotate(c,x,y,-5,()=>{
      const strokes=[[[0,18],[9,20],[23,20],[34,13]],[[3,19],[11,23],[23,22],[31,17]],[[14,18],[16,8],[26,11],[28,16]],[[16,8],[16,2]],[[4,15],[3,18]],[[2,27],[13,26],[22,28]],[[25,25],[33,24],[42,25]],[[6,31],[16,30]]];
      strokes.forEach((s,i)=>inkPath(c,s,i>4?'#718588ad':'#4c6472b8',i<4?1.1:.8));
    });
  }
  function tag(c,p,x,y,w,swatch){
    rotate(c,x,y,3.4,()=>{
      loosePaper(c,0,0,w,49,'#e8dbc1',22);
      c.lineWidth=.7;line(c,8,25,w-8,25,'#a49a8366',.6);
      const date=dateParts(p.date);textBox(c,p.place||'',9,3,w-17,20,{size:16,color:ink});
      c.fillStyle=pencil;font(c,10,mono);c.fillText(date.time||date.raw,10,38,w-15);
      washi(c,w*.54,-4,35,10,9,swatch,9);
    });
  }
  function folio(c,index){
    c.fillStyle='#857d66';font(c,9.5,mono);c.textAlign='right';
    line(c,323,458,342,458,'#9a8e706c',.65);
    c.fillText(String(index+1).padStart(2,'0'),362,461);c.textAlign='left';
  }
  function bookName(c,v,x,y,width){
    const name=v.book?.title;
    if(!name)return;
    c.save();font(c,11,sans);c.fillStyle='#6c7263';c.textAlign='right';
    c.fillText(name,x,y,width);const n=Math.min(width,c.measureText(name).width); 
    line(c,x-n-22,y-4,x-n-6,y-4,'#ab795d',1.2);c.restore();
  }
  // A tear-off label carries solely the location and time of the source moment.
  function keepStub(c,p,x,y,w,angle,tone){
    if(!p.place&&!p.date)return;
    rotate(c,x,y,angle,()=>{
      const h=46,bite=4.3,stub=w-24;
      c.beginPath();c.moveTo(0,0);c.lineTo(w,0);c.lineTo(w,h/2-bite);
      c.arc(w,h/2,bite,-Math.PI/2,Math.PI/2,true);c.lineTo(w,h);c.lineTo(0,h);
      c.lineTo(0,h/2+bite);c.arc(0,h/2,bite,Math.PI/2,-Math.PI/2,true);c.closePath();
      c.save();c.fillStyle=tone==='sage'?'#d5ddcb':'#edd9b7';c.shadowColor='#4a422c45';c.shadowBlur=2.2;c.shadowOffsetY=1.5;c.fill();c.restore();
      c.save();c.clip();
      c.fillStyle='#8c785433';
      for(let i=0;i<500;i++){const a=noise(i*3+21)*w,b=noise(i+8)*h;c.fillRect(a,b,noise(i+4)*1.3+.2,.55)}
      c.strokeStyle=tone==='sage'?'#59715c8f':'#a97f5a9f';c.lineWidth=.6;c.strokeRect(3,3,w-6,h-6);
      c.setLineDash([1.8,2]);line(c,stub,4,stub,h-4,'#876e53ae',.65);c.setLineDash([]);
      c.fillStyle=tone==='sage'?'#3e5c4c':'#70533c';font(c,13,hand);c.fillText(p.place||'',8,20,stub-14);
      const d=dateParts(p.date);font(c,8.7,mono);const stamp=[d.month&&d.day?String(d.month).padStart(2,'0')+'.'+String(d.day).padStart(2,'0'):'',d.time].filter(Boolean).join('  ');
      c.fillText(stamp||d.raw||'',8,33,stub-13);
      c.save();c.translate(w-8,36);c.rotate(-Math.PI/2);font(c,8,sans);c.fillText('留 存',0,0);c.restore();
      c.restore();
    });
  }
  function scenic(c,v){
    const {page:p,photo,accentPhoto,family}=v,swatch=p.tape||'cream';
    const pic=photo||accentPhoto;if(!pic)return writing(c,v);
    const iw=pic.naturalWidth||pic.width,ih=pic.naturalHeight||pic.height;
    const upright=ih>iw*1.18;
    dayHeading(c,p,{x:25,y:12});bookName(c,v,357,36,156);
    let bottom;
    if(upright){
      const h=234,w=Math.max(58,Math.min(180,(h-12)*iw/ih+10));
      const x=30+(170-w)/2;photograph(c,pic,x,78,w,h,-2.4,{mat:4,bottom:9,cornerTape:swatch,safe:true,frame:v.frame});
      const right=Math.max(210,x+w+13);
      const t=textBox(c,p.title,right,106,357-right,130,{family,size:26,leading:1.18,color:ink});
      if(p.place)inkStamp(c,p.place,right,Math.min(275,t+26),Math.min(108,358-right));
      bottom=326;
    }else{
      // Let the panorama carry the page; the white photographic edge is only a few millimetres.
      const x=23,y=76,w=338,h=175;
      photograph(c,pic,x,y,w,h,-1.9,{mat:4,bottom:7,corner:true,frame:v.frame});
      washi(c,56,71,65,12,-7.4,swatch,31);
      const titleEnd=textBox(c,p.title,28,269,327,67,{family,size:33,leading:1.1,color:ink});
      bottom=titleEnd+12;
    }
    const hasStub=p.place||p.date;
    const body=String(p.text||'');
    const stop=textBox(c,body,32,bottom,317,Math.max(58,422-bottom),{family,size:20,leading:1.38,color:'#364b55',natural:true});
    if(hasStub&&stop<=388)keepStub(c,p,220,394,136,2.5,'sage');
    if(v.sample&&p.momentId==='lake-film'&&stop<378&&p.text?.includes('靠岸'))waveJot(c,153,397);
  }
  function letterLinework(c,text,left,top,width,height,color){
    let size=21,rows=[];
    // Paragraph gaps are slightly shorter than written lines, as on a ruled page.
    while(size>=7){
      font(c,size,hand);rows=[];let baseline=size;
      for(const paragraph of String(text||'').split(/\r?\n/)){
        if(!paragraph.trim()){baseline+=size*.55;continue}
        for(const row of wrap(c,paragraph,width)){
          rows.push({text:row,y:baseline});baseline+=size*1.42;
        }
      }
      if(!rows.length||rows.at(-1).y<=height||size===7)break;
      size=Math.max(7,size-.5);
    }
    c.fillStyle=color;
    rows.forEach((row,i)=>c.fillText(row.text,left,top+row.y+Math.sin(i)*.5,width));
    return top+(rows.at(-1)?.y||0);
  }
  function writing(c,v){
    const {page:p,family,photo,accentPhoto}=v,pic=accentPhoto||photo;
    dayHeading(c,p,{x:27,y:14,small:true});bookName(c,v,354,31,142);
    if(pic){
      photograph(c,pic,212,61,131,120,4.3,{mat:4,bottom:9,tape:p.tape||'cream',safe:pic.naturalHeight>pic.naturalWidth,frame:v.frame});
      const titleEnd=textBox(c,p.title,29,89,168,98,{family,size:28,leading:1.21,color:ink});
      const top=Math.max(193,titleEnd+9);
      letterLinework(c,p.text,33,top,316,429-top,'#334b56');
      return;
    }
    const wear=v.paperAge||{paper:'#f3e8d1',ink:'#344955',edge:.12,line:'#9fac9b'};
    const paras=String(p.text||'');const short=paras.length<50;
    const h=short?218:Math.min(334,Math.max(285,paras.length*2.8)),w=323;
    const y=short?104:83;
    rotate(c,32,y,-1.15,()=>{
      // Cut the notebook perforations through the loose paper so they reveal the actual leaf below.
      const edge=new Path2D();edge.moveTo(0,1);
      for(let i=1;i<=18;i++)edge.lineTo(i*w/18,noise(i+2)*1.2);
      edge.lineTo(w-.4,h-2);
      for(let i=1;i<=46;i++)edge.lineTo(w-i*w/46,h-2+noise(i+71)*2.9);
      edge.closePath();
      for(let r=0;r<Math.floor((h-20)/22);r++){
        const cy=14+r*22;edge.moveTo(12.6,cy);edge.arc(9.7,cy,2.9,0,Math.PI*2);edge.closePath();
      }
      c.save();c.shadowColor='#54473042';c.shadowBlur=3.3;c.shadowOffsetX=1;c.shadowOffsetY=2.6;
      c.fillStyle=wear.paper;c.fill(edge,'evenodd');c.restore();
      c.save();c.clip(edge,'evenodd');
      const shade=c.createLinearGradient(0,0,w,0);shade.addColorStop(0,'rgba(128,93,51,'+wear.edge+')');shade.addColorStop(.035,'transparent');shade.addColorStop(.944,'transparent');shade.addColorStop(1,'rgba(144,106,55,'+wear.edge+')');
      c.fillStyle=shade;c.fillRect(0,0,w,h);
      c.save();c.globalAlpha=.31;
      for(let ry=69;ry<h-12;ry+=24)line(c,18,ry,w-10,ry,wear.line,.65);
      line(c,22,0,22,h,'#b96e65',.6);c.restore();
      c.fillStyle='#99754824';
      for(let i=0;i<1600;i++)c.fillRect(noise(i+1)*w,noise(i+72)*h,.7+noise(i+47)*1.2,.4);
      // Subtle fold catches light in the paper itself without drawing through the ink.
      const f=Math.round(h*.61);const fold=c.createLinearGradient(0,f-4,0,f+6);
      fold.addColorStop(0,'transparent');fold.addColorStop(.42,'#89745113');fold.addColorStop(.56,'#fffdf090');fold.addColorStop(1,'transparent');
      c.fillStyle=fold;c.fillRect(0,f-4,w,10);
      font(c,30,family);
      const titleWidth=269,titleLength=c.measureText(p.title||'').width;
      const titleSize=titleLength<1.38*titleWidth?Math.min(30,Math.floor(30*titleWidth/Math.max(1,titleLength))):30;
      const titleEnd=textBox(c,p.title,32,18,272,65,{family,size:titleSize,leading:1.18,color:wear.ink});
      const start=Math.max(73,titleEnd+14);
      letterLinework(c,p.text,32,start,269,h-start-20,wear.ink);
      c.restore();
      washi(c,31,-6,61,12,-5.3,p.tape||'cream',36);
    });
    if(p.place)inkStamp(c,p.place,249,y+h+6,100,'#9f5544');
  }
  function glassine(c,x,y,w,h){
    c.save();c.translate(x,y);
    const cut=()=>{c.beginPath();c.moveTo(0,5);c.lineTo(w*.43,3);c.bezierCurveTo(w*.47,3,w*.48,10,w*.54,10);c.bezierCurveTo(w*.60,10,w*.61,2,w*.64,2);c.lineTo(w,0);c.lineTo(w-1,h);c.lineTo(1,h+2);c.closePath()};
    cut();c.shadowColor='#5a513537';c.shadowBlur=1.8;c.shadowOffsetY=2;
    c.fillStyle='rgba(211,202,168,.58)';c.fill();c.shadowColor='transparent';c.save();c.clip();
    const glow=c.createLinearGradient(0,0,w,h);glow.addColorStop(0,'#fffdf660');glow.addColorStop(.3,'#faf8ea06');glow.addColorStop(.74,'#fffef12a');glow.addColorStop(1,'#8e8a6b1e');
    c.fillStyle=glow;c.fillRect(0,0,w,h+2);
    path(c,[[0,0],[7,9],[7,h-8],[0,h]],true);c.fillStyle='#a39b794c';c.fill();
    path(c,[[w,0],[w-7,9],[w-8,h-9],[w,h]],true);c.fill();
    path(c,[[0,h],[11,h-8],[w-10,h-8],[w,h]],true);c.fillStyle='#b7b2974d';c.fill();
    for(let i=0;i<850;i++){c.fillStyle=i%3?'#fbf9ee36':'#8b8b7226';c.fillRect(noise(i+8)*w,noise(i+13)*h,1,.4)}
    c.restore();cut();c.strokeStyle='#9f987b6b';c.lineWidth=.72;c.stroke();
    line(c,7,9,7,h-8,'#fffdf699',.8);line(c,9,h-8,w-10,h-8,'#fbfaed99',.8);
    c.setLineDash([1.8,2.6]);line(c,4,13,4,h-5,'#93897091',.6);line(c,6,h-4,w-5,h-4,'#90866e91',.6);line(c,w-4,8,w-4,h-4,'#93897091',.6);
    c.restore();
  }
  function pocket(c,v){
    const {page:p,photo,accentPhoto,family}=v,base=photo||accentPhoto;
    dayHeading(c,p,{x:27,y:13,small:true});bookName(c,v,356,31,139);
    const slip=p.scrap==='asset:field-slip',textWidth=slip?207:318;
    const titleEnd=textBox(c,p.title,31,66,textWidth,67,{family,size:32,leading:1.13,color:ink});
    const bodyStart=titleEnd+9;
    const bodyEnd=textBox(c,p.text,32,bodyStart,textWidth,Math.max(66,198-bodyStart),{family,size:20,leading:1.38,color:'#354b5a',natural:true});
    if(base){
      const iw=base.naturalWidth||base.width,ih=base.naturalHeight||base.height,tall=ih>iw*1.18;
      const y=tall?174:Math.min(218,Math.max(153,bodyEnd+32));
      const h=tall?202:Math.min(195,362-y),w=tall?Math.max(62,Math.min(171,(h-15)*iw/ih+9)):277;
      const x=tall?45:33;
      photograph(c,base,x,y,w,h,-4.3,{mat:4,bottom:11,cornerTape:p.tape||'cream',safe:tall,frame:v.frame});
    }
    keepStub(c,p,234,318,112,7,'paper');
    glassine(c,22,333,338,87);
    washi(c,28,405,38,10,7,p.tape||'cream',13);
  }
  function coverFace(c,v){
    const {book,cover,theme}=v;
    const mountain=book.template==='snow',alley=book.template==='town';
    const color=theme.coverInk||(mountain?'#172953':'#ffefd6');
    c.fillStyle=theme.ground||(mountain?'#f1e2bf':alley?'#782e21':'#053d40');
    c.fillRect(0,0,W,H);
    if(cover)c.drawImage(cover,0,0,W,H);

    // Bookcloth hinge catches a little light even on a full-bleed printed cover.
    const hinge=c.createLinearGradient(0,0,11,0);
    hinge.addColorStop(0,'#10202148');hinge.addColorStop(.38,'#f8e7bc19');
    hinge.addColorStop(.67,'#161f2520');hinge.addColorStop(1,'transparent');
    c.fillStyle=hinge;c.fillRect(0,0,11,H);

    const title=book.title||'未命名手账';
    const places=[...new Set((book.pages||[]).map(p=>p.place).filter(Boolean))];
    const location=(book.destinations?.length?book.destinations:places).slice(0,2).join(' · ')||book.place||'';
    const left=27,right=W-25,start=alley?322:29;
    c.fillStyle=color;
    font(c,11.5,'Arial, sans-serif',700);c.fillText('R O A M I N D',left,start+7);
    c.textAlign='right';font(c,11.5,sans);c.fillText('旅行手账',right,start+7);c.textAlign='left';
    line(c,left,start+15,right,start+15,color+'82',.8);
    const sansTitle=mountain||theme.type==='sans';
    const titleFace=sansTitle?sans:'"Songti SC","STSong","SimSun",serif';
    const end=textBox(c,title,left-2,start+20,right-left+3,85,{family:titleFace,size:sansTitle?58:61,leading:1.03,color,weight:700});
    const factsY=Math.min(H-19,Math.max(start+110,end+20));
    const date=/^\d{4}-\d{2}-\d{2}$/.test(book.startDate||'')?book.startDate.replaceAll('-','.'):'';
    const details=[date,(book.pages||[]).length+' 页'].filter(Boolean).join('  ·  ');
    font(c,12,sans);const metaWidth=c.measureText(details).width+12;
    if(location){font(c,13,sans);c.fillStyle=color;c.fillText(location,left,factsY,right-left-metaWidth)}
    c.textAlign='right';font(c,12,sans);c.fillText(details,right,factsY);c.textAlign='left';
  }
  const layout={scene:scenic,verse:writing,post:pocket};
  function paint(options){
    const c=options.ctx;const v={...options,family:options.handFont||hand};
    c.save();c.textAlign='left';c.textBaseline='alphabetic';c.lineJoin='round';c.lineCap='round';
    if(!v.page)coverFace(c,v);
    else{sheet(c,v.paper,v.page.layout);(layout[v.page.layout]||scenic)(c,v);folio(c,v.index||0)}
    c.restore();
  }
  return {paint};
})();
