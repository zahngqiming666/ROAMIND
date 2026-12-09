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
  function wrap(c,value,width,limit){
    const rows=[];let row='';
    for(const ch of String(value||'').replace(/\r/g,'')){
      if(rows.length>limit)break;
      if(ch==='\n'){rows.push(row);row='';continue}
      if(row&&c.measureText(row+ch).width>width && !'，。、！？；：）】”.!?,'.includes(ch)){rows.push(row);row=''}
      row+=ch;
    }
    if(row)rows.push(row);
    return rows;
  }
  function textBox(c,value,x,y,w,h,style={}){
    const family=style.family||hand;
    const source=String(value||''),floor=Math.min(style.size||18,style.minSize||12);
    let size=style.size||18,step,rows,limit;
    for(;;){
      font(c,size,family,style.weight||400);step=size*(style.leading||1.36);
      limit=1+Math.max(0,Math.floor((h-size)/step));rows=wrap(c,source,w-2,limit);
      if(rows.length<=limit||size<=floor)break;
      size=Math.max(floor,size-.5);
    }
    if(rows.length>limit){
      rows.length=limit;const tail=Array.from(rows[limit-1]);
      while(tail.length&&c.measureText(tail.join('')+'…').width>w-2)tail.pop();
      rows[limit-1]=tail.join('')+'…';
    }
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
  function cuteDotSticker(c,x,y,color='rgba(204,142,110,0.72)',r=6.8){
    c.save();c.translate(x,y);
    c.shadowColor='rgba(54,42,30,0.18)';c.shadowBlur=2.4;c.shadowOffsetY=1.2;
    c.fillStyle=color;c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.fill();
    c.shadowColor='transparent';
    c.strokeStyle='rgba(246,238,220,0.65)';c.lineWidth=.8;c.beginPath();c.arc(0,0,r-1.3,0,Math.PI*2);c.stroke();
    c.restore();
  }
  function moodSticker(c,x,y,seed=0,angle=5){
    const moods=[
      ['✦ 晴朗微风','#f4ebd6','#7a5128'],
      ['〰 沿途散步','#e4ede3','#2e5540'],
      ['✿ 慢半拍','#f3e4da','#914433'],
      ['☁ 云很轻','#e6edf0','#335266']
    ];
    const [label,bg,fg]=moods[Math.abs(seed)%moods.length];
    rotate(c,x,y,angle,()=>{
      c.save();
      font(c,9.2,serif,600);
      const w=Math.max(58,c.measureText(label).width+16),h=21;
      c.shadowColor='rgba(52,40,26,0.2)';c.shadowBlur=3.5;c.shadowOffsetY=1.8;
      c.fillStyle=bg;
      if(c.roundRect){c.beginPath();c.roundRect(0,0,w,h,4);c.fill();}else c.fillRect(0,0,w,h);
      c.shadowColor='transparent';
      c.strokeStyle=fg+'66';c.lineWidth=.85;
      if(c.roundRect){c.beginPath();c.roundRect(2,2,w-4,h-4,2.5);c.stroke();}
      c.fillStyle=fg;c.textAlign='center';c.fillText(label,w/2,14);
      c.restore();
    });
  }
  function cutePlaceSticker(c,place,x,y,angle=-7){
    const text=String(place||'');
    const isSnow=/雪|山|蓝月|玉龙|玉湖|丽江/.test(text);
    const isTown=/沙溪|古镇|喜洲|桥|巷/.test(text);
    const bg=isSnow?'#e8eef0':isTown?'#f2e6d6':'#e6ede3';
    const fg=isSnow?'#2f4f66':isTown?'#954834':'#2b5442';
    rotate(c,x,y,angle,()=>{
      c.save();
      c.shadowColor='rgba(50,38,24,0.22)';c.shadowBlur=4.5;c.shadowOffsetY=2;
      c.fillStyle='#f6efe0';c.beginPath();c.arc(0,0,26,0,Math.PI*2);c.fill();
      c.shadowColor='transparent';
      c.strokeStyle='#b89f78';c.lineWidth=.85;c.stroke();
      c.fillStyle=bg;c.beginPath();c.arc(0,0,22.5,0,Math.PI*2);c.fill();
      c.strokeStyle=fg+'66';c.lineWidth=.75;c.setLineDash([2,2]);c.beginPath();c.arc(0,0,19.8,0,Math.PI*2);c.stroke();c.setLineDash([]);
      if(isSnow){
        c.fillStyle='#6c8ca1';path(c,[[-14,8],[-3,-11],[6,8]],true);c.fill();
        c.fillStyle='#46677d';path(c,[[-2,8],[7,-7],[15,8]],true);c.fill();
        c.fillStyle='#f8f4ea';path(c,[[-6.5,-4.5],[-3,-11],[0.8,-4.5],[-1.5,-3],[-3,-4.5],[-4.8,-3]],true);c.fill();
      }else if(isTown){
        c.strokeStyle=fg;c.lineWidth=1.4;c.beginPath();c.arc(0,8,10,Math.PI,0,false);c.stroke();
        line(c,-13,8,13,8,fg,1.25);
        c.fillStyle='#c4694a';c.beginPath();c.moveTo(-9,-5);c.quadraticCurveTo(0,-12,9,-5);c.lineTo(7,-2);c.lineTo(-7,-2);c.closePath();c.fill();
        line(c,-10,11,10,11,'#6c8d9c',1);
      }else{
        c.fillStyle='#e5c17d';path(c,[[-1,4],[-1,-11],[10,3]],true);c.fill();
        c.fillStyle='#b85c44';path(c,[[-10,4],[11,4],[7,8.5],[-6.5,8.5]],true);c.fill();
        c.strokeStyle='#5a808d';c.lineWidth=1.05;c.beginPath();c.moveTo(-12,10.5);c.quadraticCurveTo(-6,8.5,0,10.5);c.quadraticCurveTo(6,12.5,12,10.5);c.stroke();
      }
      c.fillStyle=fg;c.textAlign='center';font(c,6.8,hand,700);
      c.fillText((text||'游心打卡').slice(0,4),0,17.2);
      c.restore();
    });
  }
  function deckle(c,x,y,w,h,seed=3,rough=1.1){
    const stepsX=Math.max(8,Math.ceil(w/5)),stepsY=Math.max(6,Math.ceil(h/5));
    c.beginPath();c.moveTo(x,y);
    for(let i=1;i<=stepsX;i++)c.lineTo(x+w*i/stepsX,y+rough*(noise(seed+i)-.5));
    for(let i=1;i<=stepsY;i++)c.lineTo(x+w+rough*(noise(seed+i+73)-.5),y+h*i/stepsY);
    for(let i=stepsX;i>=0;i--)c.lineTo(x+w*i/stepsX,y+h+rough*(noise(seed+i+129)-.5));
    for(let i=stepsY;i>=0;i--)c.lineTo(x+rough*(noise(seed+i+197)-.5),y+h*i/stepsY);
    c.closePath();
  }
  function cast(c,blur=4,drop=2.3){
    const matrix=c.getTransform(),scale=Math.hypot(matrix.a,matrix.b);
    c.shadowColor='rgba(57,41,20,.36)';c.shadowBlur=blur*scale;
    c.shadowOffsetX=.6*scale;c.shadowOffsetY=drop*scale;
  }
  function paperTone(palette,age){
    if(palette&&palette.paper!==JournalDesign.pageThemes.ivory.paper)return palette.paper;
    const warmth=Math.round((age?.factor||0)*5);
    return 'rgb('+(253-warmth)+','+(252-warmth)+','+(249-warmth*2)+')';
  }
  function cotton(c,texture,color='#fdfcf9'){
    c.fillStyle=color;c.fillRect(0,0,W,H);
    if(texture){c.save();c.globalCompositeOperation='multiply';c.globalAlpha=.075;c.drawImage(texture,0,0,W,H);c.restore()}
    else{
      c.save();c.strokeStyle='#796f611c';c.lineWidth=.4;c.beginPath();
      for(let i=0;i<120;i++){const x=noise(i+24)*W,y=noise(i*3+12)*H;c.moveTo(x,y);c.lineTo(x+1.4+noise(i+52)*3.6,y-noise(i+4)*1.7)}c.stroke();c.restore();
    }
    const crease=c.createLinearGradient(0,0,28,0);crease.addColorStop(0,'#4d392a53');crease.addColorStop(.15,'#bc9f7455');crease.addColorStop(.48,'#fff6d83d');crease.addColorStop(1,'#f8e7bf00');
    c.fillStyle=crease;c.fillRect(0,0,28,H);
    for(let i=0;i<3;i++)line(c,W-3+i,1,W-3+i,H-1,['#fff9e7a0','#bfac8599','#6c604344'][i],.7);
  }
  function mountedPaper(c,x,y,w,h,texture,color,seed=3){
    c.save();deckle(c,x,y,w,h,seed,2.6);cast(c,4,2.7);c.fillStyle='#fff7e4';c.fill();c.shadowColor='transparent';
    c.save();c.clip();c.fillStyle=color;c.fillRect(x,y,w,h);
    if(texture){c.globalCompositeOperation='multiply';c.globalAlpha=.085;crop(c,texture,x,y,w,h)}c.restore();
    c.strokeStyle='#fff9e5cc';c.lineWidth=1;c.stroke();c.restore();
  }
  function landscape(c,img,x,y,w,h,{seed=3,anchor=.59}={}){
    if(!img)return;
    const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height,ratio=Math.max(w/iw,h/ih),sw=w/ratio,sh=h/ratio;
    c.save();deckle(c,x,y,w,h,seed,3);cast(c,3.5,2);c.fillStyle='#ebd9b5';c.fill();c.shadowColor='transparent';c.clip();
    c.drawImage(img,(iw-sw)*.5,(ih-sh)*anchor,sw,sh,x,y,w,h);c.restore();
  }
  function bindingEdge(c){
    c.save();
    const shade=c.createLinearGradient(0,0,17,0);shade.addColorStop(0,'#4c362d66');shade.addColorStop(.3,'#73574021');shade.addColorStop(.72,'#fff8dd38');shade.addColorStop(1,'transparent');c.fillStyle=shade;c.fillRect(0,0,17,H);
    stitchGutter(c,'#f3ddba','#785d3d6b',5);c.restore();
  }
  function washi(c,x,y,w,h,angle,swatch='cream',seed=1){
    const [color,fiber,pattern]=tapes[swatch]||tapes.cream;
    rotate(c,x,y,angle,()=>{
      const points=[[1,0],[w,0]];
      for(let i=1;i<=7;i++)points.push([w-(noise(seed+i)*3.1),h*i/7]);
      points.push([0,h]);for(let i=6;i>=1;i--)points.push([noise(seed+i*2)*2.9,h*i/7]);
      c.save();path(c,points,true);cast(c,1.8,.95);c.fillStyle=color;c.globalAlpha=.94;c.fill();c.shadowColor='transparent';c.clip();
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
      line(c,0,h-.6,w,h-.6,'#7a6d52',.5);
      const fold=c.createLinearGradient(w*.68,0,w*.79,0);fold.addColorStop(0,'#fffbe500');fold.addColorStop(.4,'#6f5f3444');fold.addColorStop(.47,'#fffbe3ae');fold.addColorStop(1,'#fffbe500');c.fillStyle=fold;c.fillRect(w*.68,0,w*.11,h);c.restore();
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
      if(opt.mount!=='none')mountedPaper(c,left,top,w,h,opt.cotton||null,'#fffefa',Math.round(w+h));
      crop(c,img,left+mat,top+mat,w-2*mat,h-mat-bottom,opt.safe,opt.detail);
      if(opt.frame){
        const shift=(mat-bottom)/2,radians=angle*Math.PI/180;
        opt.frame(c,{cx:x+w/2-Math.sin(radians)*shift,cy:y+h/2+Math.cos(radians)*shift,
          width:w-2*mat,height:h-mat-bottom,angle,fit:opt.safe?'contain':'cover'});
      }
      photoMount(c,opt.mount,left,top,w,h,opt.tape);
    });
  }
  const photoMounts={corners:'透明护角',tape:'和纸胶带',none:'无装裱'};
  function photoMountStyle(page){return Object.hasOwn(photoMounts,page?.photoMount)?page.photoMount:'corners'}
  function photoMount(c,style,x,y,w,h,tape='cream'){
    if(style==='none')return;
    if(style==='tape'){
      const width=Math.min(49,w*.28);
      washi(c,x-3,y+7,width,11,-19,tape,11);
      washi(c,x+w-width+4,y+h-7,width,10,-14,tape,23);return;
    }
    const s=Math.min(20,w*.17,h*.18);
    c.save();
    for(const [cx,cy,sx,sy] of [[x,y,1,1],[x+w,y,-1,1],[x+w,y+h,-1,-1],[x,y+h,1,-1]]){
      c.save();c.translate(cx,cy);c.scale(sx,sy);
      const film=c.createLinearGradient(0,0,s,s);film.addColorStop(0,'rgba(252,255,255,.28)');film.addColorStop(.46,'rgba(220,231,232,.12)');film.addColorStop(1,'rgba(255,255,255,.03)');
      path(c,[[-1,-1],[s,-1],[-1,s]],true);c.fillStyle=film;cast(c,.75,.52);c.fill();c.shadowColor='transparent';
      line(c,-1,s,s,-1,'#46525099',.8);line(c,.3,s-.9,s-.9,.3,'#fffffff2',.72);
      line(c,-1,-1,s-1,-1,'#faffffff',1);line(c,-1,-1,-1,s-1,'#eef5f5dd',.85);
      line(c,1,2,1,s-4,'#87959666',.48);c.restore();
    }
    c.restore();
  }
  function folio(c,index){
    c.save();
    c.fillStyle='#70654e';font(c,9.5,hand,500);c.textAlign='center';
    c.fillText(String(index+1).padStart(2,'0'),W/2,465);
    c.restore();
  }
  const paperSceneGroups=[
    ['all','全部'],['mountain','山川'],['water','海湖'],['season','四季'],
    ['village','村落'],['wild','旷野'],['road','行路']
  ];
  const paperScenes={
    plain:{label:'素棉纸',art:'paper-cotton',group:'all'},
    hills:{label:'晨光山野',art:'paper-hills',group:'mountain'},
    snowpeak:{label:'晴雪群峰',art:'paper-scene-snowpeak',group:'mountain'},
    cloudsea:{label:'云海松崖',art:'paper-scene-cloudsea',group:'mountain'},
    bamboo:{label:'翠竹深谷',art:'paper-scene-bamboo',group:'mountain'},
    canyon:{label:'飞瀑幽峡',art:'paper-scene-canyon',group:'mountain'},
    terrace:{label:'梯田叠翠',art:'paper-scene-terrace',group:'mountain'},
    coast:{label:'白墙海湾',art:'paper-coast',group:'water'},
    'sunrise-sea':{label:'拂晓海平',art:'paper-scene-sunrise-sea',group:'water'},
    lighthouse:{label:'礁岸灯塔',art:'paper-scene-lighthouse',group:'water'},
    lake:{label:'镜湖松影',art:'paper-scene-lake',group:'water'},
    pier:{label:'暮色木栈',art:'paper-scene-pier',group:'water'},
    island:{label:'椰影浅湾',art:'paper-scene-island',group:'water'},
    sakura:{label:'落樱缓坡',art:'paper-scene-sakura',group:'season'},
    maple:{label:'枫林秋径',art:'paper-scene-maple',group:'season'},
    wheat:{label:'风吹麦浪',art:'paper-scene-wheat',group:'season'},
    meadow:{label:'花海草原',art:'paper-scene-meadow',group:'season'},
    lotus:{label:'荷风清塘',art:'paper-scene-lotus',group:'season'},
    'pine-snow':{label:'雪落杉林',art:'paper-scene-pine-snow',group:'season'},
    lane:{label:'花影石巷',art:'paper-lane',group:'village'},
    bridge:{label:'小桥流水',art:'paper-scene-bridge',group:'village'},
    courtyard:{label:'青瓦小院',art:'paper-scene-courtyard',group:'village'},
    windmill:{label:'风车绿丘',art:'paper-scene-windmill',group:'village'},
    cabin:{label:'林间木屋',art:'paper-scene-cabin',group:'village'},
    desert:{label:'大漠沙丘',art:'paper-scene-desert',group:'wild'},
    oasis:{label:'绿洲驼影',art:'paper-scene-oasis',group:'wild'},
    fjord:{label:'峡湾峭壁',art:'paper-scene-fjord',group:'wild'},
    hotspring:{label:'汤泉竹雾',art:'paper-scene-hotspring',group:'wild'},
    'coastal-road':{label:'环海公路',art:'paper-scene-coastal-road',group:'road'},
    train:{label:'山间铁道',art:'paper-scene-train',group:'road'},
    'starry-camp':{label:'星空营地',art:'paper-scene-starry-camp',group:'road'}
  };
  const sampleScenes={'dianxi-page-1':'hills','dianxi-page-2':'lane','snow-page-1':'hills','shaxi-page-1':'lane'};
  function paperScene(book,page){
    if(!page)return ['coast','isle'].includes(book.template)?'coast':['town','rail','market'].includes(book.template)?'lane':'hills';
    if(Object.hasOwn(paperScenes,page.paperScene))return page.paperScene;
    return book.fieldSample&&Object.hasOwn(sampleScenes,page.id)?sampleScenes[page.id]:'plain';
  }
  function journalMeta(c,p,x,y,width,inkColor=pencil){
    const value=[p.place,p.date].filter(Boolean).join('  ·  ');
    if(value)textBox(c,value,x,y,width,21,{size:10.5,weight:500,color:inkColor});
  }
  function reliefLeaf(c,v){
    const p=v.page,photo=p.hideMedia?null:v.photo,margin=30,measure=W-2*margin;
    const hasTitle=!!p.title,hasCopy=!!p.text,hasMeta=!!(p.place||p.date);
    const inkColor=v.palette?.ink||ink;
    cotton(c,v.cotton,paperTone(v.palette,v.paperAge));
    if(photo){
      const long=String(p.text||'').length>84;
      const height=hasCopy?(long?271:289):hasTitle||hasMeta?342:397;
      const width=W-48,top=24;
      const drawPhoto=ctx=>{ctx.save();ctx.lineJoin='round';ctx.lineCap='round';photograph(ctx,photo,24,top,width,height,0,{mat:3.5,bottom:3.5,cotton:v.cotton,mount:photoMountStyle(p),tape:p.tape,frame:v.frame});ctx.restore()};
      if(v.deferMedia){
        v.deferredMedia={frame:{x:24+width/2,y:top+height/2,w:width-7,h:height-7,rotation:0,scale:1,key:'media',label:'本页影像'},draw:drawPhoto};
      }else{
        drawPhoto(c);
      }
      const captionY=top+height+12;
      if(hasMeta)journalMeta(c,p,margin,captionY,measure);
      const titleY=captionY+(hasMeta?21:0);
      const sceneWidth=v.sceneImage?80:0;
      const titleBottom=textBox(c,p.title,margin,titleY,measure-sceneWidth,38,{family:serif,size:23,weight:600,color:inkColor});
      if(hasCopy){
        const start=titleBottom+(hasTitle?8:0);
        textBox(c,p.text,margin,start,measure-sceneWidth,Math.max(28,446-start),{size:16,leading:1.42,color:inkColor});
      }
      if(v.sceneImage)landscape(c,v.sceneImage,W-margin-64,captionY+(hasMeta?20:1),64,62,{seed:hashText(p.id),anchor:.6});
    }else{
      const y=35;
      if(hasMeta)journalMeta(c,p,margin,y,measure);
      const top=y+(hasMeta?31:0);
      const end=textBox(c,p.title,margin,top,measure,78,{family:serif,weight:600,size:27,leading:1.22,color:inkColor});
      if(hasTitle)line(c,margin,end+15,margin+31,end+15,'#8d9681',1.2);
      const start=hasTitle?end+31:top;
      const landscapeTop=hasCopy&&String(p.text).length>105?310:252;
      if(hasCopy)textBox(c,p.text,margin,start,measure,Math.max(45,(v.sceneImage?landscapeTop-17:442)-start),{size:17,leading:1.53,color:inkColor});
      if(v.sceneImage)landscape(c,v.sceneImage,margin,landscapeTop,measure,439-landscapeTop,{seed:hashText(p.id),anchor:.59});
    }
    if(!p.postcard)bindingEdge(c);folio(c,v.index||0);
  }
  function coverFace(c,v){
    const {book,cover,theme}=v;
    const mountain=book.template==='snow',alley=book.template==='town';
    const color=theme.coverInk||(mountain?'#172953':'#fff3de');
    c.fillStyle=theme.ground||(mountain?'#f1e2bf':alley?'#782e21':'#053d40');
    c.fillRect(0,0,W,H);
    if(cover)c.drawImage(cover,0,0,W,H);

    // Protect small cover metadata on bright sky, water and snow without a
    // permanent dark panel: both edge gradients stop at 22% black.
    if(cover){
      const edge=c.createLinearGradient(0,0,0,H);
      edge.addColorStop(0,'rgba(0,0,0,.22)');edge.addColorStop(.26,'rgba(0,0,0,0)');
      edge.addColorStop(.72,'rgba(0,0,0,0)');edge.addColorStop(1,'rgba(0,0,0,.22)');
      c.fillStyle=edge;c.fillRect(0,0,W,H);
    }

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
  function personalCover(c,v){
    const {book,coverSnapshot,frontPage,cotton}=v;
    c.fillStyle='#244437';c.fillRect(0,0,W,H);
    textBox(c,book.title||'未命名手账',32,32,W-60,72,{family:serif,size:32,weight:600,color:'#fff3de'});
    photograph(c,coverSnapshot,26,120,W-52,270,0,{mat:4,bottom:4,cotton,mount:photoMountStyle(frontPage),tape:frontPage?.tape});
    const meta=[(book.destinations||[]).slice(0,2).join(' · ')||book.place,book.startDate?.replaceAll('-','.')].filter(Boolean).join('   ·   ');
    textBox(c,meta,32,416,W-64,31,{size:13,color:'#eee4c9'});
  }
  function paint(options){
    const c=options.ctx;const v={...options,family:options.handFont||hand};
    c.save();c.textAlign='left';c.textBaseline='alphabetic';c.lineJoin='round';c.lineCap='round';
    if(v.page)reliefLeaf(c,v);else if(v.coverSnapshot)personalCover(c,v);else coverFace(c,v);
    if(v.deferredMedia)options.deferredMedia=v.deferredMedia;
    c.restore();
  }
  return {paint,paperScenes,paperSceneGroups,paperScene,paperTone,photoMounts,photoMountStyle,photoMount,cotton,mountedPaper,landscape,reliefLeaf,bindingEdge,brassClip,postageStamp,waxSeal,washi,tornKraft,watercolorWash,pressedLeaf,filmSprocketBar,cityMonumentStamp,cuteSun,cuteCloud,cuteSparkles,wavyUnderline,cuteDotSticker,moodSticker,cutePlaceSticker};
})();
