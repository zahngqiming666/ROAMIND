const store=require('../utils/field-books');
const library=require('../utils/edition-library');
const api=require('../utils/api');
const offline=require('../utils/journey-offline');
const uniq=(rows)=>Array.from(new Set(rows.filter(Boolean)));
const extras={
 'demo-snow':{title:'山野来信',date:'2026-10-17',places:['玉龙雪山','蓝月谷'],theme:'snow',pages:[{title:'山间的第一封信',photo:'/field/snowpeak.jpg',text:'山顶的第一束光，落在有雪的地方。'},{title:'蓝月谷',photo:'/field/bluevalley.jpg',text:'在雪山脚下，又遇见了一种蓝。'}]},
 'demo-town':{title:'古镇的慢信',date:'2026-09-06',places:['沙溪','剑川'],theme:'town',pages:[{title:'走进沙溪',photo:'/field/shaxi.jpg',text:'风从巷口走进来，脚步也慢了一些。'},{title:'喜洲来信',photo:'/field/demo-xizhou.jpg',text:'把桥下的日光，夹进今天的手账。'}]}
};
const sidebar=require('../utils/sidebar');
require('../utils/appearance').registerPage({
 data:{mode:'read',title:'',date:'',destination:'',theme:'lake',coverOpen:false,pending:'lake',names:store.names,themes:store.themes,spread:false,page:0,pages:[],visible:[],safe:60,error:'',editor:false,layout:'ruled',text:'',headline:'',sticker:'',sheet:'',inkPaths:[]},
 onLoad(q){this.q=q;this.owner=library.scope();this.cached=offline({api,getOwner:()=>library.scope()});const header=sidebar.header();this.setData({safe:header.top,menuRight:header.right});
   if(q.create==='1'){this.setData({mode:'create',journeyOnly:q.kind==='journey',date:store.date()});return;}
   this.read(q.id||q.journey);
 },
 onShow(){if(this.owner!==library.scope()){this.book=null;this.setData({pages:[],visible:[],error:'当前账号已切换，请返回书架'});return;}if(this.book&&!this.data.editor)this.read(this.book.id);},
 onUnload(){this.cached?.dispose();},
 read(id){
   try{let book=store.list().find(x=>x.id===id);let sample=false;
    if(!book&&extras[id]&&require('../utils/edition-preview')&&wx.getAccountInfoSync?.().miniProgram?.envVersion==='develop'){book={...extras[id],id};sample=true;}
    const ref=book?.sourceJourneyId||id;const journey=this.cached.items('journey').find(x=>x.id===ref||x.local_id===ref||x.server_id===ref);
    if(!book&&journey)book={id:journey.local_id||journey.id,title:journey.title||'旅行手账',date:journey.start_date||'',places:[journey.destination||''],theme:'lake',pages:[]};
    if(!book)throw Error('当前账号没有这本手账');
    this.book=book;const journeyIds=new Set([id,book.sourceJourneyId,journey?.id,journey?.local_id,journey?.server_id].filter(Boolean));
    const moments=this.cached.items('moment').filter(x=>journeyIds.has(x.journey_id));
    const home=getCurrentPages().find(p=>p.route==='pages/journey/journey'),files=home?.media?.().items()||[];
    const placed=new Set(book.pages.map(p=>require('../utils/publish-field').pageId(book.id,p.id)));
    const pinned=new Set(book.pages.map(p=>p.momentId).filter(Boolean));
    const linked=moments.filter(x=>(!x.author_id||x.author_id===this.owner)&&!pinned.has(x.id)&&!placed.has(x.local_id)).map(x=>{const file=files.find(f=>(x.local_media_ids||[]).includes(f.localId)||(x.media_ids||[]).includes(f.mediaId));return {momentId:x.id,id:'moment-'+x.id,title:x.place?.name||'旅行片刻',authorName:x.author_name||'我',text:x.text||'',photo:file?.mime?.startsWith('image')?file.path:file?.posterPath||'',clip:file?.mime?.startsWith('video')?file.path:'',audio:file?.mime?.startsWith('audio')?file.path:'',layout:'ruled'};});
    const markers=moments.filter(x=>Number.isFinite(x.place?.latitude)&&Number.isFinite(x.place?.longitude)).map((x,i)=>({id:i+1,latitude:x.place.latitude,longitude:x.place.longitude,title:x.place.name||'旅行地点'}));
    const pages=[...book.pages,...linked];this.setData({mode:'read',title:book.title,date:book.date,theme:book.theme,places:book.places,markers,sample,pages,error:'',page:Math.min(this.data.page,Math.max(0,pages.length-1))});this.paint();
   }catch(e){this.setData({error:e.message});}
 },
 paint(){const {pages,page,spread}=this.data;this.setData({visible:pages.slice(page,page+(spread?2:1)),counter:String(page+1).padStart(2,'0')+' / '+String(pages.length).padStart(2,'0')});},
 input(e){this.setData({[e.currentTarget.dataset.field]:e.detail.value});},datePick(e){this.setData({date:e.detail.value});},
 openCover(){this.setData({coverOpen:true,pending:this.data.theme,coverIndex:store.themes.indexOf(this.data.theme)});},
 preview(e){this.setData({pending:store.themes[e.detail.current],coverIndex:e.detail.current});},chooseCover(){this.setData({theme:this.data.pending,coverOpen:false});},
 cancelCover(){this.setData({coverOpen:false});},
 create(){
   const {title,destination,date,theme}=this.data;if(!title.trim()){this.setData({error:'请填写手账名称'});return;}
   try{this.creatingId||=api.key();const id=this.cached.enqueue('journey',{title:title.trim(),destination:destination.trim()||null,start_date:date||null,end_date:null,timezone:'Asia/Shanghai',color:'paper'},{localId:this.creatingId,opId:this.creatingId});const book={id,title:title.trim(),date,places:uniq(destination.split(/[、,，·\n]/).map(x=>x.trim())),theme,pages:[]};if(this.data.journeyOnly){
    if(this.q.record==='1'){
      const prev=getCurrentPages().slice(-2)[0];if(prev?.draft){prev.renderLocal();const index=prev.data.journeys.findIndex(x=>[x.id,x.local_id,x.server_id].includes(id));if(index>=0)prev.pickJourney({detail:{value:index+1}});}wx.navigateBack();
    }else{wx.navigateBack({fail:()=>wx.switchTab({url:'/pages/journey/journey'})});}wx.showToast({title:'行程已创建'});return;
   }store.save(book);this.read(id);wx.showToast({title:'手账已创建'});}
   catch(e){this.setData({error:e.message||'保存失败，请检查本机空间'});}
 },
 close(){if(this.data.editor){this.setData({editor:false});return;}wx.navigateBack({fail:()=>wx.switchTab({url:'/pages/journey/journey'})});},
 flip(e){const p=Math.max(0,Math.min(this.data.pages.length-1,this.data.page+Number(e.currentTarget.dataset.by)*(this.data.spread?2:1)));this.setData({page:p});this.paint();},
 layoutMode(e){this.setData({spread:e.currentTarget.dataset.mode==='spread'});this.paint();},
 touch(e){this.touchX=e.touches[0].clientX;this.touchY=e.touches[0].clientY;},end(e){const t=e.changedTouches[0];if(Math.abs(t.clientX-this.touchX)>48&&Math.abs(t.clientY-this.touchY)<55)this.flip({currentTarget:{dataset:{by:t.clientX<this.touchX?1:-1}}});},
 edit(e){if(this.data.sample)return;const index=e.currentTarget.dataset.index,entry=index==null?null:this.data.pages[this.data.page+Number(index)];
   this.editEntry=entry||{};
   this.editId=entry?.id||null;this.setData({sheet:'',editor:true,headline:entry?.title||'',text:entry?.text||'',photo:entry?.photo||'',clip:entry?.clip||'',audio:entry?.audio||'',sticker:entry?.sticker||'',layout:entry?.layout||'ruled',error:'',ink:entry?.ink||''});
 },
 pickLayout(e){this.setData({layout:e.currentTarget.dataset.name});},stamp(e){this.setData({sticker:e.currentTarget.dataset.name});},
 attach(){wx.chooseMedia({count:1,mediaType:['image','video'],success:r=>{const f=r.tempFiles[0],fs=wx.getFileSystemManager();const keep=(path)=>new Promise((ok,no)=>fs.saveFile({tempFilePath:path,success:v=>ok(v.savedFilePath),fail:no}));Promise.all([keep(f.tempFilePath),f.thumbTempFilePath?keep(f.thumbTempFilePath):Promise.resolve('')]).then(([file,thumb])=>this.setData({photo:f.fileType==='video'?thumb:file,clip:f.fileType==='video'?file:''})).catch(()=>this.setData({error:'附件未能保存在设备上，请检查空间后重试'}));}});},
 savePage(){if(!this.book||this.owner!==library.scope())return;const d=this.data;if(!d.headline.trim()&&!d.text.trim()&&!d.photo&&!d.clip&&!d.sticker&&!d.ink){this.setData({error:'先写下一句话，或放入一件素材'});return;}
   const item={...this.editEntry,id:this.editId||api.key(),audio:d.audio,title:d.headline.trim(),text:d.text,photo:d.photo,clip:d.clip,layout:d.layout,sticker:d.sticker,ink:d.ink};try{const book=store.list().find(x=>x.id===this.book.id)||this.book,rows=book.pages.slice(),i=rows.findIndex(x=>x.id===item.id);if(i<0)rows.push(item);else rows[i]=item;store.save({...book,pages:rows});this.setData({editor:false,page:i<0?rows.length-1:i});this.read(book.id);}catch(e){this.setData({error:e.message});}
 },
 clearElement(e){const k=e.currentTarget.dataset.field;if(['photo','clip','sticker','ink','audio'].includes(k)){this.setData(k==='photo'?{photo:'',clip:''}:{[k]:''});}},
 player(e){this.audio?.destroy();this.audio=wx.createInnerAudioContext();this.audio.src=e.currentTarget.dataset.src;this.audio.play();},onHide(){this.audio?.destroy();this.audio=null;},
 menu(){this.setData({sheet:this.data.sheet?'':'menu'});},map(){const item=this.book?.places?.filter(Boolean)||[];if(!item.length){this.setData({error:'先为手账添加目的地',sheet:''});return;}this.setData({sheet:'map'});},
 async share(){if(this.publishing)return;this.publishing=true;this.setData({sheet:'',error:''});try{const id=await require('../utils/publish-field').prepare(this.book);if(!id)throw Error('旅程尚未同步');wx.navigateTo({url:'/pages/journeys/journeys?journey_id='+encodeURIComponent(id)+'&publish=1'});}catch(e){this.setData({error:e.message||'分享暂未发布，请重试'});}finally{this.publishing=false;}},
 plans(){this.setData({sheet:'plan',planRows:library.list().filter(x=>x.title===this.book.title||x.source==='book:'+this.book.id)});},
 openPlan(e){wx.navigateTo({url:'/folio/plan?id='+encodeURIComponent(e.currentTarget.dataset.id)});},
 planNew(){const b=this.book,first=b.places[0]||b.title;try{const record=library.copy({key:'book:'+b.id,book:{plan:{title:b.title,destinations:b.places,itinerary:{days:[{id:'d1',title:first}],entries:b.places.map((place,i)=>({id:'stop'+i,dayId:'d1',kind:'activity',place,title:place,time:'',note:''}))},services:[],routes:[]}}});this.setData({sheet:''});this.openPlan({currentTarget:{dataset:{id:record.id}}});}catch(e){this.setData({error:e.message});}},
 draw(){this.setData({drawing:true});this.inkContext=null;},inkStart(e){const t=e.touches[0];const ctx=this.inkContext||(this.inkContext=wx.createCanvasContext('field-ink',this));ctx.setStrokeStyle('#624b35');ctx.setLineWidth(3);ctx.setLineCap('round');ctx.beginPath();ctx.moveTo(t.x,t.y);},inkMove(e){const t=e.touches[0];if(!this.inkContext)return;this.inkContext.lineTo(t.x,t.y);this.inkContext.stroke();this.inkContext.draw(true);this.inkContext.beginPath();this.inkContext.moveTo(t.x,t.y);},
 finishInk(){wx.canvasToTempFilePath({canvasId:'field-ink',success:r=>wx.getFileSystemManager().saveFile({tempFilePath:r.tempFilePath,success:v=>this.setData({ink:v.savedFilePath,drawing:false}),fail:()=>this.setData({error:'涂鸦保存失败'})})},this);},cancelInk(){this.setData({drawing:false});},
 navigationSnapshot(){return {page:this.data.page,spread:this.data.spread};},restoreNavigationSnapshot(s){if(s){this.setData({page:s.page||0,spread:!!s.spread});this.paint();}}
});
