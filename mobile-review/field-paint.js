/* Logical drawing coordinates are millimetre-independent. The same drawing
   is used in the editor, the shelf proof and the high-resolution print. */
window.FieldPaint=(()=>{
  const W=384,H=480;
  const ink='#24362e',pencil='#636a5c',umber='#8f5f42',red='#b24e3b',brass='#b9925a';
  const hand='"Roamind Source Han","Source Han Sans CN",sans-serif';
  const serif='"Noto Serif CJK SC","Songti SC","STSong",Georgia,serif';
  const mono=hand,sans=hand;
  const tapes={
    cream:['#f5dfa6','#d6aa5e','gingham'],
    mint:['#c4dfc8','#83b08e','dot'],
    rose:['#f4c7c4','#d88885','stripe'],
    kraft:['#dfc397','#967141','kraft']
  };
  function noise(v){const f=Math.sin(v*12.9898+17.71)*43758.5453;return f-Math.floor(f)}
  function hashText(s){let h=7;for(const ch of String(s||''))h=(h*31+ch.charCodeAt(0))%997;return h}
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
    c.font=weight+' '+size+'px '+family;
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
      c.fillText(row,x+slack,y+size+i*step+(style.natural?Math.sin(i*1.3)*.55:0),w);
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
  function stitchGutter(c,thread='#f3ead8',hole='#544a3958',x=6){
    c.save();
    line(c,x,0,x,H,'#6d624f26',.7);
    for(let y=26;y<H-18;y+=54){
      c.fillStyle=hole;
      c.beginPath();c.arc(x,y,1.1,0,Math.PI*2);c.arc(x,y+17,1.1,0,Math.PI*2);c.fill();
      line(c,x,y+.6,x,y+16.4,thread,1.25);
    }
    c.restore();
  }
  function cuteSun(c,x,y,scale=1){
    c.save();c.translate(x,y);c.scale(scale,scale);
    c.strokeStyle='#e89c4f';c.lineWidth=1.35;c.lineCap='round';
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4+.18,r1=9.2,r2=13.2+(i%2?1.2:0);
      c.beginPath();c.moveTo(Math.cos(a)*r1,Math.sin(a)*r1);c.lineTo(Math.cos(a)*r2,Math.sin(a)*r2);c.stroke();
    }
    c.fillStyle='#fde293';c.beginPath();c.arc(0,0,7.5,0,Math.PI*2);c.fill();c.stroke();
    c.fillStyle='#f49a90';c.beginPath();c.arc(-3.6,1.2,1.3,0,Math.PI*2);c.arc(3.6,1.2,1.3,0,Math.PI*2);c.fill();
    c.fillStyle='#5c432e';c.beginPath();c.arc(-2.2,-1,0.85,0,Math.PI*2);c.arc(2.2,-1,0.85,0,Math.PI*2);c.fill();
    c.strokeStyle='#5c432e';c.lineWidth=.95;c.beginPath();c.arc(0,.4,2.1,0.2,Math.PI-0.2);c.stroke();
    c.restore();
  }
  function cuteCloud(c,x,y,scale=1){
    c.save();c.translate(x,y);c.scale(scale,scale);
    c.fillStyle='#fffef9';c.strokeStyle='#88a7b8';c.lineWidth=1.2;c.lineJoin='round';
    c.beginPath();
    c.arc(-7,2,5.5,Math.PI*.5,Math.PI*1.65);
    c.arc(-1,-2.5,6.8,Math.PI*1.05,Math.PI*1.92);
    c.arc(6.5,.5,5.2,Math.PI*1.3,Math.PI*.5);
    c.closePath();c.fill();c.stroke();
    c.fillStyle='#f3a29c';c.beginPath();c.arc(-3.5,2.5,1,0,Math.PI*2);c.arc(3.5,2.5,1,0,Math.PI*2);c.fill();
    c.fillStyle='#586e7a';c.beginPath();c.arc(-2,1,0.75,0,Math.PI*2);c.arc(2,1,0.75,0,Math.PI*2);c.fill();
    c.restore();
  }
  function cuteSparkles(c,x,y,color='#e29a62',scale=1){
    c.save();c.translate(x,y);c.scale(scale,scale);c.fillStyle=color;
    const star4=(sx,sy,r)=>{
      c.beginPath();c.moveTo(sx,sy-r);c.quadraticCurveTo(sx,sy,sx+r,sy);
      c.quadraticCurveTo(sx,sy,sx,sy+r);c.quadraticCurveTo(sx,sy,sx-r,sy);
      c.quadraticCurveTo(sx,sy,sx,sy-r);c.fill();
    };
    star4(0,0,5.2);star4(9,-6,3.1);
    c.beginPath();c.arc(-7,6,1.4,0,Math.PI*2);c.arc(7,7,1.1,0,Math.PI*2);c.fill();
    c.restore();
  }
  function wavyUnderline(c,x,y,w,color='#e08c75'){
    c.save();c.strokeStyle=color;c.lineWidth=1.65;c.lineCap='round';
    c.beginPath();
    for(let px=0;px<=w;px+=5){
      const py=Math.sin(px*.38)*2.1;
      if(!px)c.moveTo(x+px,y+py);else c.lineTo(x+px,y+py);
    }
    c.stroke();c.restore();
  }
  function cuteDotSticker(c,x,y,color='rgba(244,185,168,0.76)',r=7.2){
    c.save();c.translate(x,y);
    c.shadowColor='rgba(70,56,42,0.16)';c.shadowBlur=2;c.shadowOffsetY=1;
    c.fillStyle=color;c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.fill();
    c.shadowColor='transparent';
    c.strokeStyle='rgba(255,255,255,0.55)';c.lineWidth=.8;c.beginPath();c.arc(-r*.22,-r*.22,r*.45,Math.PI*1.1,Math.PI*1.7);c.stroke();
    c.restore();
  }
  function moodSticker(c,x,y,seed=0,angle=5){
    const moods=[
      ['☀ 好心情','#fff0c4','#c27c38'],
      ['〰 吹吹风','#e2f0e6','#3f7556'],
      ['✿ 慢半拍','#fce5e2','#bf5e52'],
      ['☁ 云很软','#e6eff7','#496e8c']
    ];
    const [label,bg,fg]=moods[Math.abs(seed)%moods.length];
    rotate(c,x,y,angle,()=>{
      c.save();
      font(c,9.5,hand,700);
      const w=Math.max(54,c.measureText(label).width+16),h=21;
      c.shadowColor='rgba(66,52,36,0.18)';c.shadowBlur=3.5;c.shadowOffsetY=1.8;
      /* Die-cut white sticker rim */
      c.fillStyle='#ffffff';
      if(c.roundRect){c.beginPath();c.roundRect(-2,-2,w+4,h+4,12);c.fill();}else c.fillRect(-2,-2,w+4,h+4);
      c.shadowColor='transparent';
      c.fillStyle=bg;
      if(c.roundRect){c.beginPath();c.roundRect(0,0,w,h,10);c.fill();}else c.fillRect(0,0,w,h);
      c.strokeStyle=fg+'55';c.lineWidth=.8;c.setLineDash([2,2]);
      if(c.roundRect){c.beginPath();c.roundRect(2,2,w-4,h-4,8);c.stroke();}c.setLineDash([]);
      c.fillStyle=fg;c.textAlign='center';c.fillText(label,w/2,14.2);
      c.restore();
    });
  }
  function cutePlaceSticker(c,place,x,y,angle=-7){
    const text=String(place||'');
    const isSnow=/雪|山|蓝月|玉龙|玉湖|丽江/.test(text);
    const isTown=/沙溪|古镇|喜洲|桥|巷/.test(text);
    const bg=isSnow?'#e8f1f8':isTown?'#fdebe2':'#e4f2eb';
    const fg=isSnow?'#3d6484':isTown?'#b45946':'#356c58';
    rotate(c,x,y,angle,()=>{
      c.save();
      c.shadowColor='rgba(64,52,38,0.22)';c.shadowBlur=4.5;c.shadowOffsetY=2;
      /* Cute die-cut round vinyl sticker with white border */
      c.fillStyle='#ffffff';c.beginPath();c.arc(0,0,26.5,0,Math.PI*2);c.fill();
      c.shadowColor='transparent';
      c.fillStyle=bg;c.beginPath();c.arc(0,0,23.5,0,Math.PI*2);c.fill();
      c.strokeStyle=fg+'66';c.lineWidth=.9;c.setLineDash([2.2,2.2]);c.beginPath();c.arc(0,0,21,0,Math.PI*2);c.stroke();c.setLineDash([]);
      if(isSnow){
        /* Smiling snow peak with rosy cheeks */
        c.fillStyle='#89adc9';path(c,[[-13,7],[-1,-12],[13,7]],true);c.fill();
        c.fillStyle='#ffffff';path(c,[[-5.5,-5],[-1,-12],[4,-5],[1.5,-3],[-1,-5],[-3.5,-3]],true);c.fill();
        c.fillStyle='#f4a29b';c.beginPath();c.arc(-4.5,2,1.4,0,Math.PI*2);c.arc(4.5,2,1.4,0,Math.PI*2);c.fill();
        c.fillStyle='#2f485e';c.beginPath();c.arc(-2.4,0,.85,0,Math.PI*2);c.arc(2.4,0,.85,0,Math.PI*2);c.fill();
        c.strokeStyle='#2f485e';c.lineWidth=.85;c.beginPath();c.arc(0,1.4,1.9,.2,Math.PI-.2);c.stroke();
      }else if(isTown){
        /* Cozy lantern & little stone arch bridge */
        c.strokeStyle=fg;c.lineWidth=1.4;c.beginPath();c.arc(0,8,10,Math.PI,0,false);c.stroke();
        line(c,-13,8,13,8,fg,1.3);
        c.fillStyle='#f49974';c.beginPath();c.ellipse(0,-6.5,6,5,0,0,Math.PI*2);c.fill();
        c.strokeStyle=fg;c.lineWidth=.85;c.stroke();
        line(c,0,-13.5,0,-11.5,fg,1.1);line(c,0,-1.5,0,1.5,'#e5a255',1.1);
      }else{
        /* Cute little sailboat on soft mint waves */
        c.fillStyle='#f7d996';path(c,[[-1,4],[-1,-10],[9,3]],true);c.fill();
        c.strokeStyle=fg;c.lineWidth=1.05;c.stroke();
        c.fillStyle='#e58e76';path(c,[[-9,4],[10,4],[6.5,8.5],[-6,8.5]],true);c.fill();
        c.strokeStyle='#63a39b';c.lineWidth=1.1;c.beginPath();c.moveTo(-12,10.5);c.quadraticCurveTo(-6,8.5,0,10.5);c.quadraticCurveTo(6,12.5,12,10.5);c.stroke();
      }
      c.fillStyle=fg;c.textAlign='center';font(c,6.8,hand,700);
      c.fillText((text||'游心打卡').slice(0,4),0,17.2);
      c.restore();
    });
  }
  function weatherGlyph(c,x,y,seed){
    const mode=seed%3;
    if(mode===0)cuteSun(c,x,y,.92);
    else if(mode===1)cuteCloud(c,x,y,.95);
    else cuteSparkles(c,x,y,'#df9462',1);
  }
  function sheet(c,image,kind,seed=1){
    /* Warm creamy milk-vanilla notebook paper instead of dull dark parchment */
    c.fillStyle='#fffbf1';c.fillRect(0,0,W,H);
    if(image){c.save();c.globalAlpha=.36;c.drawImage(image,0,0,W,H);c.restore()}
    c.fillStyle='rgba(168,146,112,0.06)';
    for(let i=0;i<900;i++)c.fillRect(noise(i+4)*W,noise(i*2+7)*H,noise(i+3)*1.1,.45);
    const vig=c.createRadialGradient(W*.52,H*.48,W*.3,W*.5,H*.5,H*.75);
    vig.addColorStop(0,'rgba(255,253,248,0)');vig.addColorStop(1,'rgba(218,198,166,0.16)');
    c.fillStyle=vig;c.fillRect(0,0,W,H);
    if(kind==='verse'){
      for(let y=66;y<H-26;y+=20)line(c,26,y,W-18,y,'rgba(196,176,146,0.34)',.65);
      line(c,26,18,26,H-18,'rgba(232,148,132,0.42)',.9);
    }else if(kind==='scene'){
      c.fillStyle='rgba(182,164,136,0.46)';
      for(let y=64;y<H-22;y+=13)for(let x=24;x<W-16;x+=13){c.beginPath();c.arc(x,y,.72,0,Math.PI*2);c.fill()}
    }else{
      /* Soft pastel notebook grid */
      c.strokeStyle='rgba(194,178,150,0.22)';c.lineWidth=.55;
      for(let x=24;x<W-16;x+=16){c.beginPath();c.moveTo(x,58);c.lineTo(x,H-24);c.stroke()}
      for(let y=58;y<H-24;y+=16){c.beginPath();c.moveTo(24,y);c.lineTo(W-16,y);c.stroke()}
    }
    const spine=c.createLinearGradient(0,0,22,0);
    spine.addColorStop(0,'rgba(120,104,80,0.22)');spine.addColorStop(.3,'rgba(255,253,246,0.38)');spine.addColorStop(1,'rgba(255,250,240,0)');
    c.fillStyle=spine;c.fillRect(0,0,22,H);
    stitchGutter(c,'#e7a592','rgba(130,108,86,0.32)',7);
    weatherGlyph(c,W-32,32,seed);
  }
  function loosePaper(c,x,y,w,h,color,seed=3){
    const points=[[0,0]];
    for(let i=0;i<16;i++)points.push([(i+1)*w/16,noise(seed+i)*.9-.4]);
    points.push([w+.4,h]);
    for(let i=0;i<=24;i++)points.push([w-i*w/24,h-(noise(seed+i*3)*2)]);
    points.push([0,0]);
    c.save();c.translate(x,y);path(c,points,true);c.fillStyle=color;c.shadowColor='#4b493734';c.shadowBlur=1.8;c.shadowOffsetY=1.35;c.fill();
    c.shadowColor='transparent';c.clip();c.fillStyle='#9b91633c';
    for(let i=0;i<Math.round(w*h/30);i++)c.fillRect(noise(i+seed)*w,noise(32+i*5)*h,.8,.42);
    c.restore();
  }
  function washi(c,x,y,w,h,angle,swatch='cream',seed=1){
    const [color,fiber,pattern]=tapes[swatch]||tapes.cream;
    rotate(c,x,y,angle,()=>{
      const points=[[1,0],[w,0]];
      for(let i=1;i<=7;i++)points.push([w-(noise(seed+i)*3.1),h*i/7]);
      points.push([0,h]);for(let i=6;i>=1;i--)points.push([noise(seed+i*2)*2.9,h*i/7]);
      c.save();path(c,points,true);c.fillStyle=color;c.globalAlpha=.8;c.fill();c.clip();
      if(pattern==='gingham'){
        c.globalAlpha=.34;c.fillStyle=fiber;
        for(let px=0;px<w;px+=8)c.fillRect(px,0,4,h);
        for(let py=0;py<h;py+=7)c.fillRect(0,py,w,3.2);
      }else if(pattern==='stripe'){
        c.globalAlpha=.34;for(let px=-h;px<w+h;px+=7)line(c,px,0,px+h,h,fiber,1.6);
      }else if(pattern==='dot'){
        c.globalAlpha=.55;c.fillStyle='#fffef9';for(let px=5;px<w-3;px+=8)for(let py=3.5;py<h-2;py+=6){c.beginPath();c.arc(px+(py>6?3:0),py,1.45,0,Math.PI*2);c.fill()}
      }else{
        c.globalAlpha=.26;for(let px=4;px<w;px+=7)line(c,px,0,px,h,fiber,.8);for(let py=4;py<h;py+=5)line(c,0,py,w,py,fiber,.65);
      }
      c.globalAlpha=.22;
      for(let i=0;i<60;i++){const px=noise(i+9)*w,py=noise(i+3)*h;line(c,px,py,px+noise(i+11)*4.5+.8,py-.3,fiber,.42)}
      c.globalAlpha=.62;line(c,2,1,w,1,'#fff7e4',.8);
      line(c,0,h-.6,w,h-.6,'#7a6d52',.5);c.restore();
    });
  }
  /* Hand-torn fibrous kraft paper scrap with organic white-core deckled edges. */
  function tornKraft(c,x,y,w,h,angle=-2.5,tone='#d8c19a',seed=7){
    rotate(c,x,y,angle,()=>{
      const topPts=[[0,0]],botPts=[];
      const steps=Math.max(12,Math.round(w/8));
      for(let i=1;i<=steps;i++)topPts.push([w*i/steps,(noise(seed+i*1.7)-.5)*3.4]);
      for(let i=steps;i>=0;i--)botPts.push([w*i/steps,h+(noise(seed+41+i*2.1)-.5)*3.8]);
      const pts=[...topPts,...botPts];
      /* White torn paper fiber core showing slightly along torn edges */
      c.save();
      c.shadowColor='rgba(44,34,20,0.26)';c.shadowBlur=4;c.shadowOffsetX=1;c.shadowOffsetY=2.4;
      path(c,pts.map(([px,py])=>[px,py+.7]),true);c.fillStyle='#f4ecdc';c.fill();
      c.shadowColor='transparent';
      path(c,pts,true);c.fillStyle=tone;c.fill();
      c.clip();
      /* Subtle kraft wood fibers */
      c.fillStyle='rgba(104,76,44,0.16)';
      for(let i=0;i<Math.min(480,Math.round(w*h/14));i++){
        c.fillRect(noise(i+seed)*w,noise(i*2+seed+9)*h,1.2+noise(i+3)*2.2,.45);
      }
      c.restore();
    });
  }
  /* Translucent watercolor highlighter sweep behind titles or pull-quotes. */
  function watercolorWash(c,x,y,w,h,color='rgba(232,191,134,0.34)',angle=-1.1){
    rotate(c,x,y,angle,()=>{
      c.save();
      const grad=c.createLinearGradient(0,0,w,0);
      grad.addColorStop(0,color.replace(/[\d.]+\)$/,'.14)'));
      grad.addColorStop(.12,color);
      grad.addColorStop(.86,color);
      grad.addColorStop(1,color.replace(/[\d.]+\)$/,'.1)'));
      c.fillStyle=grad;
      c.beginPath();
      c.moveTo(2,h*.18);
      c.bezierCurveTo(w*.28,-1,w*.72,h*.22,w-2,h*.12);
      c.lineTo(w,h*.88);
      c.bezierCurveTo(w*.68,h+1.5,w*.32,h*.78,0,h*.92);
      c.closePath();c.fill();
      c.restore();
    });
  }
  /* Translucent pressed botanical specimen (ginkgo / fern / pine sprig) taped onto the page. */
  function pressedLeaf(c,x,y,angle=18,kind='ginkgo',scale=1){
    rotate(c,x,y,angle,()=>{
      c.save();c.scale(scale,scale);
      if(kind==='ginkgo'){
        c.strokeStyle='#7a6a4499';c.lineWidth=1.1;
        c.beginPath();c.moveTo(0,22);c.quadraticCurveTo(1,10,0,2);c.stroke();
        const g=c.createRadialGradient(0,-4,2,0,-6,22);
        g.addColorStop(0,'rgba(218,186,108,0.62)');g.addColorStop(.68,'rgba(194,154,78,0.52)');g.addColorStop(1,'rgba(148,112,56,0.38)');
        c.fillStyle=g;
        c.beginPath();c.moveTo(0,3);
        c.bezierCurveTo(-16,-2,-20,-16,-11,-22);
        c.bezierCurveTo(-5,-25,-2,-19,0,-14);
        c.bezierCurveTo(2,-19,6,-25,12,-21);
        c.bezierCurveTo(20,-15,16,-2,0,3);
        c.closePath();c.fill();
        c.strokeStyle='rgba(128,96,46,0.36)';c.lineWidth=.55;
        for(let a=-14;a<=14;a+=3.5){c.beginPath();c.moveTo(0,2);c.lineTo(a,-17+Math.abs(a)*.25);c.stroke();}
      }else{
        c.strokeStyle='rgba(78,104,76,0.65)';c.lineWidth=1;
        c.beginPath();c.moveTo(0,22);c.quadraticCurveTo(-2,0,2,-22);c.stroke();
        for(let i=-16;i<=14;i+=5){
          c.fillStyle='rgba(104,132,96,0.48)';
          c.beginPath();c.ellipse(-6,i,6,2.2,-.4,0,Math.PI*2);c.fill();
          c.beginPath();c.ellipse(6,i-2,6,2.2,.4,0,Math.PI*2);c.fill();
        }
      }
      c.restore();
    });
  }
  /* 35mm vintage film sprocket strip accent along photo edges. */
  function filmSprocketBar(c,x,y,w,angle=-1.5,frameCode='24A'){
    rotate(c,x,y,angle,()=>{
      c.save();
      c.fillStyle='#1f231f';c.fillRect(0,0,w,14);
      c.fillStyle='#f4ecdc';
      for(let sx=7;sx<w-8;sx+=14)c.fillRect(sx,3.2,6.5,7.6);
      c.fillStyle='#e2b46a';font(c,6,'Arial,sans-serif',700);
      c.fillText('ROAMIND 400   ▸ '+frameCode,10,-2.5);
      c.restore();
    });
  }
  /* Commemorative Japanese-station-style line-art stamp matched to Yunnan/travel destinations. */
  function cityMonumentStamp(c,place,x,y,angle=-8){
    const text=String(place||'');
    const isSnow=/雪|山|蓝月|玉龙|玉湖|丽江/.test(text);
    const isTown=/沙溪|古镇|喜洲|桥|巷/.test(text);
    const isLake=/洱海|湖|岸|码头|船|滇西/.test(text);
    const color=isSnow?'#335472':isTown?'#9c4534':'#28594c';
    rotate(c,x,y,angle,()=>{
      c.save();c.globalAlpha=.78;c.strokeStyle=color;c.fillStyle=color;
      c.lineWidth=1.5;c.beginPath();c.arc(0,0,25,0,Math.PI*2);c.stroke();
      c.lineWidth=.65;c.setLineDash([2.2,2]);c.beginPath();c.arc(0,0,21.5,0,Math.PI*2);c.stroke();c.setLineDash([]);
      if(isSnow){
        /* Snow peaks + altitude line */
        c.lineWidth=1.15;path(c,[[-14,6],[-5,-11],[1,-2],[7,-13],[15,6]],false);c.stroke();
        line(c,-12,9,12,9,color,.7);
        c.textAlign='center';font(c,6.4,serif,700);c.fillText((text||'玉龙雪山').slice(0,4),0,16.8);
        font(c,5,'Arial,sans-serif',700);c.fillText('4680M · PEAK',0,-14.5);
      }else if(isTown){
        /* Stone arch bridge + eaves */
        c.lineWidth=1.1;c.beginPath();c.arc(0,8,12,Math.PI,0,false);c.stroke();
        path(c,[[-14,8],[14,8]],false);c.stroke();
        path(c,[[-11,-5],[0,-11],[11,-5]],false);c.stroke();
        c.textAlign='center';font(c,6.4,serif,700);c.fillText((text||'沙溪古镇').slice(0,4),0,17);
        font(c,5,'Arial,sans-serif',700);c.fillText('OLD TOWN',0,-14.5);
      }else{
        /* Erhai sailboat + waves */
        c.lineWidth=1.1;path(c,[[-2,4],[-2,-10],[8,3],[-2,4]],true);c.stroke();
        path(c,[[-11,5],[11,5],[7,9],[-7,9]],true);c.stroke();
        line(c,-13,11.5,13,11.5,color,.65);
        c.textAlign='center';font(c,6.4,serif,700);c.fillText((text||(isLake?'洱海行纪':'游心纪念')).slice(0,4),0,17.5);
        font(c,5,'Arial,sans-serif',700);c.fillText('ROAMIND STAMP',0,-14.5);
      }
      c.restore();
    });
  }
  function brassClip(c,x,y,angle=8){
    rotate(c,x,y,angle,()=>{
      c.save();
      c.shadowColor='rgba(36,28,16,0.34)';c.shadowBlur=2.2;c.shadowOffsetX=.8;c.shadowOffsetY=1.5;
      const grad=c.createLinearGradient(-5,-14,6,18);
      grad.addColorStop(0,'#f6e3b6');grad.addColorStop(.45,'#c79d5d');grad.addColorStop(1,'#846233');
      c.strokeStyle=grad;c.lineWidth=1.7;c.lineCap='round';c.lineJoin='round';
      c.beginPath();
      c.moveTo(-4,12);c.lineTo(-4,-10);c.arc(0,-10,4,Math.PI,0,false);
      c.lineTo(4,15);c.arc(.5,15,3.5,0,Math.PI,false);
      c.lineTo(-3,-7);c.arc(-.5,-7,2.5,Math.PI,0,false);c.lineTo(2,8);
      c.stroke();
      c.shadowColor='transparent';
      line(c,-3.6,-9,-3.6,8,'#fff8e075',.55);
      c.restore();
    });
  }
  function postageStamp(c,x,y,angle,place,tone='pine'){
    const w=46,h=56,r=2.1,step=6.5;
    const palette={
      pine:{bg:'#f6efdd',ink:'#244b3c',wash:'#cadbc8',accent:'#b24e3b'},
      terracotta:{bg:'#f7ecdf',ink:'#7e3c2d',wash:'#ebd0bd',accent:'#295443'},
      indigo:{bg:'#eef1f4',ink:'#284361',wash:'#cad7e4',accent:'#b4553d'}
    }[tone]||{bg:'#f6efdd',ink:'#244b3c',wash:'#cadbc8',accent:'#b24e3b'};
    rotate(c,x,y,angle,()=>{
      c.save();
      c.shadowColor='rgba(44,36,24,0.28)';c.shadowBlur=3;c.shadowOffsetX=.8;c.shadowOffsetY=1.8;
      c.fillStyle=palette.bg;
      c.beginPath();c.rect(0,0,w,h);
      for(let px=step;px<w-2;px+=step){c.moveTo(px+r,0);c.arc(px,0,r,0,Math.PI*2);c.moveTo(px+r,h);c.arc(px,h,r,0,Math.PI*2)}
      for(let py=step;py<h-2;py+=step){c.moveTo(0+r,py);c.arc(0,py,r,0,Math.PI*2);c.moveTo(w+r,py);c.arc(w,py,r,0,Math.PI*2)}
      c.fill('evenodd');c.shadowColor='transparent';
      c.strokeStyle=palette.ink+'88';c.lineWidth=.6;c.strokeRect(4.5,4.5,w-9,h-9);
      c.fillStyle=palette.wash;c.fillRect(7,12,w-14,24);
      // Linocut sun + mountain ridge inside stamp.
      c.fillStyle=palette.accent+'aa';c.beginPath();c.arc(w-14,18.5,3.5,0,Math.PI*2);c.fill();
      c.fillStyle=palette.ink+'bb';path(c,[[7,36],[17,22],[25,30],[31,24],[w-7,36]],true);c.fill();
      c.fillStyle=palette.ink;c.textAlign='center';
      font(c,5.5,'Arial,sans-serif',700);c.fillText('ROAMIND POST',w/2,10.2);
      font(c,7.2,serif,600);c.fillText((place||'游心').slice(0,4),w/2,44.8,w-12);
      font(c,5.5,'Georgia,serif',400);c.fillStyle=palette.accent;c.fillText('80¢',w/2,50.5);
      // Cancelation postmark waves sweeping over the bottom-left corner.
      c.strokeStyle='#4e483c66';c.lineWidth=.55;
      for(let k=0;k<3;k++){
        c.beginPath();c.moveTo(-14,34+k*4.2);c.bezierCurveTo(-5,31+k*4.2,2,37+k*4.2,11,34+k*4.2);c.stroke();
      }
      c.restore();
    });
  }
  function waxSeal(c,x,y,char='游',color='#b14836'){
    c.save();c.translate(x,y);
    c.shadowColor='rgba(44,24,18,0.34)';c.shadowBlur=3.4;c.shadowOffsetX=.8;c.shadowOffsetY=1.8;
    c.beginPath();
    for(let i=0;i<=24;i++){
      const a=i*Math.PI*2/24,r=14.2+Math.sin(i*3.1)*.95+Math.cos(i*2.3)*.65;
      if(!i)c.moveTo(Math.cos(a)*r,Math.sin(a)*r);else c.lineTo(Math.cos(a)*r,Math.sin(a)*r);
    }
    c.closePath();
    const g=c.createRadialGradient(-4,-4,2,0,0,16);
    g.addColorStop(0,'#d36a55');g.addColorStop(.55,color);g.addColorStop(1,'#7d2c20');
    c.fillStyle=g;c.fill();c.shadowColor='transparent';
    c.strokeStyle='#f5c4b144';c.lineWidth=.8;c.beginPath();c.arc(0,0,10.4,0,Math.PI*2);c.stroke();
    c.strokeStyle='#63201688';c.lineWidth=.75;c.beginPath();c.arc(0,0,9.4,0,Math.PI*2);c.stroke();
    c.fillStyle='#f9dccb';c.textAlign='center';c.textBaseline='middle';
    font(c,10.5,serif,700);c.fillText(char,0,.6);
    c.restore();
  }
  function photograph(c,img,x,y,w,h,angle,opt={}){
    if(!img)return;
    rotate(c,x+w/2,y+h/2,angle,()=>{
      const left=-w/2,top=-h/2,mat=opt.mat??5,bottom=opt.bottom??(mat+4);
      c.save();c.shadowColor='#2d261e4a';c.shadowBlur=5.5;c.shadowOffsetX=.9;c.shadowOffsetY=3.2;
      c.fillStyle='#fffdf6';c.fillRect(left,top,w,h);c.restore();
      c.strokeStyle='#dfd4be';c.lineWidth=.65;c.strokeRect(left+.3,top+.3,w-.6,h-.6);
      c.fillStyle='#ebe5d6';c.fillRect(left+mat,top+mat,w-2*mat,h-mat-bottom);
      crop(c,img,left+mat,top+mat,w-2*mat,h-mat-bottom,opt.safe,opt.detail);
      c.strokeStyle='rgba(44,38,28,0.16)';c.lineWidth=.6;c.strokeRect(left+mat,top+mat,w-2*mat,h-mat-bottom);
      if(opt.frame){
        const shift=(mat-bottom)/2,radians=angle*Math.PI/180;
        opt.frame(c,{cx:x+w/2-Math.sin(radians)*shift,cy:y+h/2+Math.cos(radians)*shift,
          width:w-2*mat,height:h-mat-bottom,angle,fit:opt.safe?'contain':'cover'});
      }
      line(c,left+1,top+.5,left+w-1,top+.5,'#ffffff',.75);
      if(opt.corner){
        [[left-1,top-1,1,1],[left+w+1,top+h+1,-1,-1],[left+w+1,top-1,-1,1],[left-1,top+h+1,1,-1]].slice(0,2).forEach(([a,b,sx,sy])=>{
          path(c,[[a,b],[a+sx*20,b],[a,b+sy*20]],true);
          c.fillStyle='#2a3730';c.fill();
          line(c,a+sx*16,b+sy*1,a+sx*1,b+sy*16,'#d8be89',.95);
          line(c,a+sx*12,b+sy*1,a+sx*1,b+sy*12,'#d8be8958',.5);
        });
      }
      if(opt.tape)washi(c,-w*.22,top-6.5,Math.min(72,w*.42),15,-4,opt.tape,6);
      if(opt.cornerTape)washi(c,left-8,top+10,48,14,-31,opt.cornerTape,4);
      if(opt.dot)cuteDotSticker(c,left+w-8,top+4,opt.dot,7);
      if(opt.caption&&bottom>=15){
        c.save();c.fillStyle='#6c6252';font(c,8.2,hand,500);c.textAlign='center';
        c.fillText(opt.caption,0,top+h-bottom*.32,w-16);c.restore();
      }
      if(opt.clip)brassClip(c,w*.26,top+1,6);
    });
  }
  function inkStamp(c,place,x,y,maxW,color=red){
    if(!place)return;
    rotate(c,x,y,-4.5,()=>{
      font(c,11,serif,600);const w=Math.min(maxW,Math.max(48,c.measureText(place).width+20));
      c.strokeStyle=color;c.lineWidth=1.2;c.globalAlpha=.84;
      path(c,[[1,0],[w,-.3],[w+.4,19],[.2,19.4]],true);c.stroke();
      c.lineWidth=.55;c.strokeRect(2.7,2.3,w-5,14.6);
      c.textAlign='center';c.fillStyle=color;c.fillText(place,w/2,13.6,w-12);
      c.beginPath();c.arc(5.5,9.6,.9,0,Math.PI*2);c.arc(w-5.5,9.6,.9,0,Math.PI*2);c.fill();
    });
  }
  function dateParts(s){
    const value=String(s||'');
    const m=value.match(/(?:(\d{4})[-年\/.])?(\d{1,2})[-月\/.](\d{1,2})(?:日)?/);
    return {month:m&&+m[2],day:m&&+m[3],time:value.match(/\b\d{1,2}:\d{2}\b/)?.[0]||'',raw:value};
  }
  function dayHeading(c,p,options={}){
    const d=dateParts(p.date),x=options.x||27,y=options.y||12,small=options.small;
    const size=small?30:44;
    c.fillStyle=ink;
    if(d.day){
      font(c,size,'Georgia,"Times New Roman",serif',400);
      const day=String(d.day).padStart(2,'0');c.fillText(day,x,y+size*.82);
      const dx=x+c.measureText(day).width+8;
      line(c,dx-4,y+6,dx-4,y+(small?27:38),'#b9925a68',.75);
      font(c,small?10:11.5,serif,600);c.fillStyle='#556256';c.fillText(d.month+' 月',dx+2,y+(small?13:18));
      if(d.time){font(c,small?9.5:11,mono);c.fillStyle=pencil;c.fillText(d.time,dx+2,y+(small?26:35));}
    }else if(d.raw){
      textBox(c,d.raw,x,y+4,154,30,{size:16,color:pencil,family:serif});
    }
  }
  function inkPath(c,points,color,w=1){
    path(c,points);c.strokeStyle=color;c.lineWidth=w;c.lineCap='round';c.lineJoin='round';c.stroke();
  }
  function waveJot(c,x,y){
    rotate(c,x,y,-5,()=>{
      const strokes=[[[0,18],[9,20],[23,20],[34,13]],[[3,19],[11,23],[23,22],[31,17]],[[14,18],[16,8],[26,11],[28,16]],[[16,8],[16,2]],[[4,15],[3,18]],[[2,27],[13,26],[22,28]],[[25,25],[33,24],[42,25]],[[6,31],[16,30]]];
      strokes.forEach((s,i)=>inkPath(c,s,i>4?'#6a8286b8':'#3d5a68c4',i<4?1.15:.82));
    });
  }
  function folio(c,index){
    c.save();
    c.fillStyle='#96846d';font(c,9.5,hand,500);c.textAlign='center';
    c.fillText('✿   '+String(index+1).padStart(2,'0')+'   ✿',W/2,463);
    c.restore();
  }
  function bookName(c,v,x,y,width){
    const name=v.book?.title;
    if(!name)return;
    c.save();font(c,10.5,serif,600);c.fillStyle='#5c6658';c.textAlign='right';
    c.fillText(name,x,y,width);const n=Math.min(width,c.measureText(name).width);
    line(c,x-n-20,y-4,x-n-6,y-4,'#b8634d',1.15);
    c.fillStyle='#b9925a';c.beginPath();c.arc(x-n-24,y-4,1.3,0,Math.PI*2);c.fill();
    c.restore();
  }
  // A tear-off label carries solely the location and time of the source moment.
  function keepStub(c,p,x,y,w,angle,tone){
    if(!p.place&&!p.date)return;
    rotate(c,x,y,angle,()=>{
      const h=48,bite=4.5,stub=w-24;
      c.beginPath();c.moveTo(0,0);c.lineTo(w,0);c.lineTo(w,h/2-bite);
      c.arc(w,h/2,bite,-Math.PI/2,Math.PI/2,true);c.lineTo(w,h);c.lineTo(0,h);
      c.lineTo(0,h/2+bite);c.arc(0,h/2,bite,Math.PI/2,-Math.PI/2,true);c.closePath();
      c.save();c.fillStyle=tone==='sage'?'#d8e2cf':'#f0dec0';c.shadowColor='#3f362248';c.shadowBlur=3;c.shadowOffsetY=1.8;c.fill();c.restore();
      c.save();c.clip();
      c.fillStyle='#8c78542e';
      for(let i=0;i<420;i++){const a=noise(i*3+21)*w,b=noise(i+8)*h;c.fillRect(a,b,noise(i+4)*1.2+.2,.5)}
      c.fillStyle=tone==='sage'?'#3b5e4b':'#9c503a';c.fillRect(0,0,4,h);
      c.strokeStyle=tone==='sage'?'#4e6d5699':'#a97650a6';c.lineWidth=.65;c.strokeRect(5.5,3,w-8.5,h-6);
      c.setLineDash([1.8,2]);line(c,stub,4,stub,h-4,'#7c6548b5',.7);c.setLineDash([]);
      c.fillStyle=tone==='sage'?'#2d4e3e':'#65442e';font(c,12.5,serif,600);c.fillText(p.place||'',10,20,stub-15);
      const d=dateParts(p.date);font(c,8.2,mono);const stamp=[d.month&&d.day?String(d.month).padStart(2,'0')+'.'+String(d.day).padStart(2,'0'):'',d.time].filter(Boolean).join('  ');
      c.fillText(stamp||d.raw||'',10,33,stub-14);
      // Tiny ticket barcode lines.
      c.fillStyle=tone==='sage'?'#45645088':'#805b4288';
      for(let i=0;i<16;i++)c.fillRect(10+i*2.4,37.5,i%3===0?1.3:.55,4.2);
      c.save();c.translate(w-8,37);c.rotate(-Math.PI/2);font(c,7.8,serif,600);c.fillText('留 存',0,0);c.restore();
      c.restore();
    });
  }
  function scenic(c,v){
    const {page:p,photo,accentPhoto,family}=v,swatch=p.tape||'cream';
    const pic=photo||accentPhoto;if(!pic)return writing(c,v);
    const iw=pic.naturalWidth||pic.width,ih=pic.naturalHeight||pic.height;
    const upright=ih>iw*1.18;
    const seed=hashText((p.title||'')+(p.place||'')+(v.index||0));
    const polaroidNote=[p.place,dateParts(p.date).time].filter(Boolean).join(' · ');
    dayHeading(c,p,{x:27,y:12});
    moodSticker(c,184,18,seed,4);
    let bottom;
    if(upright){
      const h=232,w=Math.max(72,Math.min(182,(h-18)*iw/ih+12));
      const x=28+(172-w)/2;
      tornKraft(c,x-8,92,w+16,h-28,2.2,'#f2e2c2',13);
      photograph(c,pic,x,76,w,h,-2.6,{mat:6,bottom:22,cornerTape:swatch,dot:'rgba(244,185,168,0.82)',caption:polaroidNote?'✦ '+polaroidNote:'',safe:true,frame:v.frame});
      const right=Math.max(214,x+w+14);
      watercolorWash(c,right-4,104,Math.min(136,354-right),18,'rgba(248,214,148,0.44)',-1.4);
      const t=textBox(c,p.title,right,98,356-right,114,{family,weight:700,size:22,leading:1.25,color:'#34473d'});
      wavyUnderline(c,right,Math.min(220,t+6),Math.min(92,350-right),'#e5927c');
      cutePlaceSticker(c,p.place,right+44,Math.min(270,t+48),-8);
      cuteSparkles(c,340,88,'#e59c5b',.95);
      bottom=326;
    }else{
      const x=28,y=74,w=328,h=184;
      tornKraft(c,20,66,188,186,1.8,'#f3e3c4',21);
      photograph(c,pic,x,y,w,h,-1.8,{mat:6,bottom:22,tape:swatch,dot:'rgba(182,216,189,0.86)',caption:polaroidNote?'♡ '+polaroidNote:'',frame:v.frame});
      washi(c,268,242,56,12,11,swatch==='mint'?'rose':'mint',44);
      cuteSparkles(c,346,84,'#e59c5b',1);
      watercolorWash(c,26,274,218,16,'rgba(248,214,148,0.44)',-.8);
      const titleEnd=textBox(c,p.title,29,268,258,60,{family,weight:700,size:25,leading:1.2,color:'#34473d'});
      wavyUnderline(c,30,titleEnd+6,Math.min(156,220),'#e5927c');
      cutePlaceSticker(c,p.place,328,284,8);
      bottom=Math.max(titleEnd+20,320);
    }
    const hasStub=p.place||p.date;
    const body=String(p.text||'');
    const stop=textBox(c,body,31,bottom,314,Math.max(58,414-bottom),{family,size:17.5,leading:1.48,color:'#425249',natural:true});
    if(hasStub&&stop<=384){
      keepStub(c,p,218,390,136,2.4,'sage');
      cuteDotSticker(c,218,394,'rgba(244,185,168,0.8)',6.5);
    }
    if(v.sample&&p.momentId==='lake-film'&&stop<378&&p.text?.includes('靠岸'))waveJot(c,148,395);
  }
  function letterLinework(c,text,left,top,width,height,color){
    let size=20,rows=[];
    while(size>=7){
      font(c,size,hand);rows=[];let baseline=size;
      for(const paragraph of String(text||'').split(/\r?\n/)){
        if(!paragraph.trim()){baseline+=size*.55;continue}
        for(const row of wrap(c,paragraph,width)){
          rows.push({text:row,y:baseline});baseline+=size*1.44;
        }
      }
      if(!rows.length||rows.at(-1).y<=height||size===7)break;
      size=Math.max(7,size-.5);
    }
    c.fillStyle=color;
    rows.forEach((row,i)=>c.fillText(row.text,left,top+row.y+Math.sin(i)*.45,width));
    return top+(rows.at(-1)?.y||0);
  }
  function writing(c,v){
    const {page:p,family,photo,accentPhoto}=v,pic=accentPhoto||photo;
    dayHeading(c,p,{x:27,y:14,small:true});bookName(c,v,342,30,140);
    if(pic){
      photograph(c,pic,210,64,132,122,4.1,{mat:5,bottom:10,tape:p.tape||'cream',clip:true,safe:pic.naturalHeight>pic.naturalWidth,frame:v.frame});
      const titleEnd=textBox(c,p.title,30,86,168,98,{family:serif,weight:600,size:26,leading:1.22,color:ink});
      const top=Math.max(198,titleEnd+10);
      letterLinework(c,p.text,33,top,314,424-top,'#304752');
      waxSeal(c,340,428,'游');
      return;
    }
    const wear=v.paperAge||{paper:'#f5ebd7',ink:'#2e444f',edge:.12,line:'#9ca998'};
    const paras=String(p.text||'');const short=paras.length<50;
    const h=short?216:Math.min(326,Math.max(280,paras.length*2.8)),w=320;
    const y=short?102:82;
    rotate(c,34,y,-1.05,()=>{
      const edge=new Path2D();edge.moveTo(0,1);
      for(let i=1;i<=18;i++)edge.lineTo(i*w/18,noise(i+2)*1.2);
      edge.lineTo(w-.4,h-2);
      for(let i=1;i<=46;i++)edge.lineTo(w-i*w/46,h-2+noise(i+71)*2.9);
      edge.closePath();
      for(let r=0;r<Math.floor((h-20)/22);r++){
        const cy=14+r*22;edge.moveTo(12.6,cy);edge.arc(9.7,cy,2.9,0,Math.PI*2);edge.closePath();
      }
      c.save();c.shadowColor='#4c402a46';c.shadowBlur=4.4;c.shadowOffsetX=1.2;c.shadowOffsetY=3;
      c.fillStyle=wear.paper;c.fill(edge,'evenodd');c.restore();
      c.save();c.clip(edge,'evenodd');
      const shade=c.createLinearGradient(0,0,w,0);shade.addColorStop(0,'rgba(128,93,51,'+wear.edge+')');shade.addColorStop(.035,'transparent');shade.addColorStop(.944,'transparent');shade.addColorStop(1,'rgba(144,106,55,'+wear.edge+')');
      c.fillStyle=shade;c.fillRect(0,0,w,h);
      c.save();c.globalAlpha=.34;
      for(let ry=69;ry<h-12;ry+=24)line(c,18,ry,w-10,ry,wear.line,.65);
      line(c,22,0,22,h,'#b96e65',.65);c.restore();
      c.fillStyle='#99754822';
      for(let i=0;i<1400;i++)c.fillRect(noise(i+1)*w,noise(i+72)*h,.7+noise(i+47)*1.2,.4);
      const f=Math.round(h*.61);const fold=c.createLinearGradient(0,f-4,0,f+6);
      fold.addColorStop(0,'transparent');fold.addColorStop(.42,'#89745114');fold.addColorStop(.56,'#fffdf096');fold.addColorStop(1,'transparent');
      c.fillStyle=fold;c.fillRect(0,f-4,w,10);
      font(c,28,serif,600);
      const titleWidth=266,titleLength=c.measureText(p.title||'').width;
      const titleSize=titleLength<1.38*titleWidth?Math.min(28,Math.floor(28*titleWidth/Math.max(1,titleLength))):28;
      const titleEnd=textBox(c,p.title,32,18,268,62,{family:serif,weight:600,size:titleSize,leading:1.18,color:wear.ink});
      const start=Math.max(72,titleEnd+14);
      letterLinework(c,p.text,32,start,266,h-start-20,wear.ink);
      c.restore();
      washi(c,30,-6.5,66,13,-5.3,p.tape||'cream',36);
      brassClip(c,w-38,2,8);
    });
    if(p.place)cityMonumentStamp(c,p.place,296,Math.min(416,y+h+14),-8);
    waxSeal(c,340,Math.min(426,y+h+14),'游');
  }
  function glassine(c,x,y,w,h){
    c.save();c.translate(x,y);
    const cut=()=>{c.beginPath();c.moveTo(0,5);c.lineTo(w*.43,3);c.bezierCurveTo(w*.47,3,w*.48,10,w*.54,10);c.bezierCurveTo(w*.60,10,w*.61,2,w*.64,2);c.lineTo(w,0);c.lineTo(w-1,h);c.lineTo(1,h+2);c.closePath()};
    cut();c.shadowColor='#5a513537';c.shadowBlur=2.2;c.shadowOffsetY=2.2;
    c.fillStyle='rgba(222,213,184,.58)';c.fill();c.shadowColor='transparent';c.save();c.clip();
    const glow=c.createLinearGradient(0,0,w,h);glow.addColorStop(0,'#fffdf674');glow.addColorStop(.3,'#faf8ea10');glow.addColorStop(.74,'#fffef134');glow.addColorStop(1,'#8e8a6b22');
    c.fillStyle=glow;c.fillRect(0,0,w,h+2);
    path(c,[[0,0],[7,9],[7,h-8],[0,h]],true);c.fillStyle='#a39b794c';c.fill();
    path(c,[[w,0],[w-7,9],[w-8,h-9],[w,h]],true);c.fill();
    path(c,[[0,h],[11,h-8],[w-10,h-8],[w,h]],true);c.fillStyle='#b7b2974d';c.fill();
    for(let i=0;i<800;i++){c.fillStyle=i%3?'#fbf9ee38':'#8b8b7226';c.fillRect(noise(i+8)*w,noise(i+13)*h,1,.4)}
    c.restore();cut();c.strokeStyle='#9f987b70';c.lineWidth=.75;c.stroke();
    line(c,7,9,7,h-8,'#fffdf699',.8);line(c,9,h-8,w-10,h-8,'#fbfaed99',.8);
    c.setLineDash([2,2.4]);line(c,4,13,4,h-5,'#8d836b99',.65);line(c,6,h-4,w-5,h-4,'#8b816999',.65);line(c,w-4,8,w-4,h-4,'#8d836b99',.65);
    c.restore();
  }
  function pocket(c,v){
    const {page:p,photo,accentPhoto,family}=v,base=photo||accentPhoto;
    const seed=hashText((p.title||'')+(p.place||'')+(v.index||0));
    const polaroidNote=[p.place,dateParts(p.date).time].filter(Boolean).join(' · ');
    dayHeading(c,p,{x:27,y:13,small:true});moodSticker(c,184,18,seed+1,-3);
    const slip=p.scrap==='asset:field-slip',textWidth=slip?205:316;
    watercolorWash(c,28,74,Math.min(textWidth,210),16,'rgba(194,224,200,0.46)',-1);
    const titleEnd=textBox(c,p.title,31,66,textWidth,64,{family,weight:700,size:24,leading:1.2,color:'#34473d'});
    wavyUnderline(c,32,titleEnd+5,Math.min(120,textWidth-20),'#e6967e');
    const bodyStart=titleEnd+14;
    const bodyEnd=textBox(c,p.text,32,bodyStart,textWidth,Math.max(66,198-bodyStart),{family,size:17.5,leading:1.45,color:'#425249',natural:true});
    if(base){
      const iw=base.naturalWidth||base.width,ih=base.naturalHeight||base.height,tall=ih>iw*1.18;
      const y=tall?174:Math.min(216,Math.max(154,bodyEnd+26));
      const h=tall?204:Math.min(194,362-y),w=tall?Math.max(66,Math.min(172,(h-20)*iw/ih+12)):276;
      const x=tall?42:33;
      tornKraft(c,x-9,y+10,w+20,h-14,2.6,'#f2e2c2',39);
      photograph(c,base,x,y,w,h,-3.8,{mat:6,bottom:20,cornerTape:p.tape||'cream',dot:'rgba(244,185,168,0.82)',caption:polaroidNote?'✦ '+polaroidNote:'',safe:tall,frame:v.frame});
    }
    cutePlaceSticker(c,p.place,322,226,9);
    cuteSparkles(c,292,188,'#e59c5b',.9);
    keepStub(c,p,232,318,114,6.5,'paper');
    glassine(c,24,334,336,88);
    washi(c,30,404,46,12,7,p.tape||'cream',13);
    washi(c,306,400,44,12,-9,p.tape==='mint'?'rose':'mint',21);
  }
  function coverFace(c,v){
    const {book,cover,theme}=v;
    const mountain=book.template==='snow',alley=book.template==='town';
    const color=theme.coverInk||(mountain?'#172953':'#fff3de');
    c.fillStyle=theme.ground||(mountain?'#f1e2bf':alley?'#782e21':'#053d40');
    c.fillRect(0,0,W,H);
    if(cover)c.drawImage(cover,0,0,W,H);

    // Subtle atmospheric readability gradient at title zone.
    c.save();
    const scrim=c.createLinearGradient(0,alley?280:0,0,alley?H:215);
    if(mountain){
      scrim.addColorStop(0,'rgba(246,238,218,0.42)');scrim.addColorStop(1,'rgba(246,238,218,0)');
    }else{
      scrim.addColorStop(0,alley?'rgba(18,11,9,0)':'rgba(8,22,18,0.52)');
      scrim.addColorStop(1,alley?'rgba(18,11,9,0.56)':'rgba(8,22,18,0)');
    }
    c.fillStyle=scrim;c.fillRect(0,alley?280:0,W,alley?H-280:215);
    c.restore();

    // Woven bookcloth spine band with 3 raised binding ribs and blind-debossed brass groove.
    c.save();
    c.fillStyle=mountain?'#192b4926':'#0917134e';
    c.fillRect(0,0,22,H);
    for(let y=2;y<H;y+=3.5)line(c,0,y,22,y,mountain?'#17295314':'#fff6e312',.48);
    for(let x=2;x<22;x+=4)line(c,x,0,x,H,mountain?'#1729530f':'#00000014',.45);
    // 3 horizontal binding ribs along the spine.
    for(const ry of [112,240,368]){
      const rib=c.createLinearGradient(0,ry-6,0,ry+6);
      rib.addColorStop(0,'rgba(0,0,0,0.34)');rib.addColorStop(.45,'rgba(255,244,218,0.22)');rib.addColorStop(1,'rgba(0,0,0,0.32)');
      c.fillStyle=rib;c.fillRect(0,ry-5,22,10);
      line(c,2,ry-5,20,ry-5,color+'34',.55);line(c,2,ry+5,20,ry+5,color+'24',.55);
    }
    const hinge=c.createLinearGradient(0,0,27,0);
    hinge.addColorStop(0,'#0812105c');hinge.addColorStop(.68,'#0d181414');
    hinge.addColorStop(.82,'#fff5db2c');hinge.addColorStop(.92,'#0d171a38');hinge.addColorStop(1,'transparent');
    c.fillStyle=hinge;c.fillRect(0,0,27,H);
    line(c,22.4,0,22.4,H,color+'4a',.85);
    stitchGutter(c,color+'82','#0000003c',7);

    // Foil-stamped editorial frame with corner filigree ticks.
    const fx=31,fy=18,fw=W-47,fh=H-36;
    c.strokeStyle=color+'38';c.lineWidth=.85;c.strokeRect(fx,fy,fw,fh);
    c.strokeStyle=color+'20';c.lineWidth=.45;c.strokeRect(fx+3.5,fy+3.5,fw-7,fh-7);
    for(const [cx,cy,sx,sy] of [[fx,fy,1,1],[fx+fw,fy,-1,1],[fx,fy+fh,1,-1],[fx+fw,fy+fh,-1,-1]]){
      line(c,cx,cy,cx+sx*13,cy,color+'8c',1.4);line(c,cx,cy,cx,cy+sy*13,color+'8c',1.4);
    }
    c.restore();

    const title=book.title||'未命名手账';
    const places=[...new Set((book.pages||[]).map(p=>p.place).filter(Boolean))];
    const location=(book.destinations?.length?book.destinations:places).slice(0,2).join(' · ')||book.place||'';
    const left=40,right=W-28,start=alley?310:34;
    c.save();
    c.fillStyle=color;
    font(c,9.8,'Arial,sans-serif',700);c.fillText('R O A M I N D  ·  FIELD JOURNAL',left,start+6);
    c.textAlign='right';font(c,10,serif,600);c.fillText('手作线装本',right,start+6);c.textAlign='left';
    line(c,left,start+15,right,start+15,color+'78',.85);
    c.fillStyle=color;c.beginPath();c.arc((left+right)/2,start+15,1.6,0,Math.PI*2);c.fill();
    const sansTitle=mountain||theme.type==='sans';
    const titleFace=sansTitle?sans:serif;
    if(!mountain){c.shadowColor='rgba(5,14,11,0.36)';c.shadowBlur=6;c.shadowOffsetY=2;}
    const end=textBox(c,title,left-1,start+22,right-left+2,88,{family:titleFace,size:sansTitle?52:54,leading:1.06,color,weight:700});
    c.shadowColor='transparent';
    const factsY=Math.min(H-27,Math.max(start+112,end+20));
    line(c,left,factsY-17,right,factsY-17,color+'42',.65);
    const date=/^\d{4}-\d{2}-\d{2}$/.test(book.startDate||'')?book.startDate.replaceAll('-','.'):'';
    const details=[date,(book.pages||[]).length+' 页手记'].filter(Boolean).join('  ·  ');
    font(c,11,sans);const metaWidth=c.measureText(details).width+12;
    if(location){font(c,12,serif,500);c.fillStyle=color;c.fillText(location,left,factsY,right-left-metaWidth)}
    c.textAlign='right';font(c,11,sans);c.fillText(details,right,factsY);
    c.restore();
  }
  const layout={scene:scenic,verse:writing,post:pocket};
  function paint(options){
    const c=options.ctx;const v={...options,family:options.handFont||hand};
    c.save();c.textAlign='left';c.textBaseline='alphabetic';c.lineJoin='round';c.lineCap='round';
    if(!v.page)coverFace(c,v);
    else{sheet(c,v.paper,v.page.layout,hashText((v.page.title||'')+(v.page.place||'')+(v.index||0)));(layout[v.page.layout]||scenic)(c,v);folio(c,v.index||0)}
    c.restore();
  }
  return {paint,brassClip,postageStamp,waxSeal,washi,tornKraft,watercolorWash,pressedLeaf,filmSprocketBar,cityMonumentStamp,cuteSun,cuteCloud,cuteSparkles,wavyUnderline,cuteDotSticker,moodSticker,cutePlaceSticker};
})();
