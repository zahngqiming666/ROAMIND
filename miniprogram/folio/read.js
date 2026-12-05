const library = require('../utils/edition-library');
const media = require('./media');
require('../utils/appearance').registerPage({
 data:{loading:true,error:'',mediaError:'',index:0,total:0,title:'',caption:'',photo:'',ratio:0.8,kind:'',src:'',busy:false,playing:false,dayCount:0,entryCount:0},
 onLoad(query){
  const header=require('../utils/sidebar').header();this.query=query;this.pendingPage=Math.max(0,parseInt(query.page,10)||0);this.setData({top:header.top,menuRight:header.right,spread:false,sheet:'',noteOpen:false});this.pageTicket=0;this.temp={id:Date.now().toString(36)+Math.random().toString(36).slice(2,7),files:new Set()};
  this.load();
 },
 async load(){
  this.setData({loading:true,error:''});const token=this.loadToken=(this.loadToken||0)+1;
  try{
    const {edition,revision}=this.query;
    if(revision!=null&&!/^\d{1,12}$/.test(revision))throw Error('分享链接中的版本无效');
    const response=await library.fetchFeatured({local:edition==='dianxi',revision});
    if(!response.card)throw Error('这本手账暂时不可查看');
    if(this.temp.closed||token!==this.loadToken)return;
    const bundle=response.card.local;
    const book=bundle?require('./seed'):response.book;
    this.source={book,local:bundle,base:response.base,key:bundle?'dianxi:1':response.key};
    this.card=response.card;
    this.setData({alreadyCopied:library.list().some(i=>i.source===this.source.key),shareStops:book.plan.destinations||[],title:book.plan.title,total:book.pages.length,dayCount:book.plan.itinerary.days.length,entryCount:book.plan.itinerary.entries.length,local:!!bundle,loading:false});
    this.turn(this.pendingPage == null ? 0 : Math.min(this.pendingPage,book.pages.length-1));
    this.pendingPage=null;
  }catch(e){if(!this.temp.closed)this.setData({loading:false,error:e.message});}
 },
 async turn(index){
  this.setData({side:'',sheet:''});
  this.readSide(index);
  this.stop();const token=++this.pageTicket;
  const p=this.source.book.pages[index];
  this.setData({index,caption:p.title,photo:'',ratio:0.8,hasAudio:!!p.audio,kind:p.motion?.kind||(p.audio?'audio':''),frame:media.frameStyle(p.motion?.frame),mediaError:'',elapsed:0});
  try{const photo=await media.asset(p.image,this.source,'p'+index,this.temp);if(token===this.pageTicket)this.setData({photo});}
  catch(e){if(token===this.pageTicket)this.setData({mediaError:e.message});}
 },
 async readSide(index){const ticket=this.sideTicket=(this.sideTicket||0)+1, p=this.source?.book?.pages[index+1];if(!this.data.spread||!p)return;try{const side=await media.asset(p.image,this.source,'p'+(index+1),this.temp);if(ticket===this.sideTicket)this.setData({side,sideTitle:p.title});}catch(e){if(ticket===this.sideTicket)this.setData({mediaError:e.message});}},
 layoutMode(e){this.setData({spread:e.currentTarget.dataset.mode==='spread',side:''});this.readSide(this.data.index);},
 coverExit(){wx.setStorageSync('roamind:memory:section','shelf');wx.switchTab({url:'/pages/journey/journey',success:()=>{const p=getCurrentPages().slice(-1)[0],c=p?.selectComponent?.('#edition-home');if(c){wx.removeStorageSync('roamind:memory:section');c.choose({currentTarget:{dataset:{key:'books'}}});}}});},
 menu(){this.setData({sheet:this.data.sheet?'':'share'});},
 openMap(){this.setData({sheet:'map'});},showShare(){this.setData({sheet:'share'});},
 addNote(){wx.navigateTo({url:'/field/book?create=1&from=folio'});},
 pageSized(e){const {width,height}=e.detail;if(width&&height)this.setData({ratio:width/height});},
 previous(){if(this.data.index>0)this.turn(this.data.index-1);},
 navigationSnapshot(){return {index:this.data.index};},
 restoreNavigationSnapshot(state){
  const n=Number(state?.index);if(!Number.isInteger(n)||n<0)return;
  if(this.source)this.turn(Math.min(n,this.source.book.pages.length-1));else this.pendingPage=n;
 },
 next(){if(this.data.index<this.data.total-1)this.turn(this.data.index+1);},
 touchStart(e){const t=e.changedTouches[0];this.pointer=[t.clientX,t.clientY];},
 touchEnd(e){if(!this.pointer)return;const t=e.changedTouches[0],x=t.clientX-this.pointer[0],y=t.clientY-this.pointer[1];this.pointer=null;if(Math.abs(x)>52&&Math.abs(x)>1.5*Math.abs(y)){if(x<0)this.next();else this.previous();}},
 stop(){
  this.playToken=(this.playToken||0)+1;
  if(this.audio){const a=this.audio;this.audio=null;a.destroy();}
  if(this.data.src){wx.createVideoContext('leaf-film',this).stop();}
  this.setData({playing:false,busy:false,src:'',elapsed:0});
 },
 async play(event){
  if(this.data.busy)return;
  const audio=event?.currentTarget?.dataset?.mode==='audio';
  if((audio&&this.audio)||(!audio&&this.data.src)){this.stop();return;}
  if(this.audio||this.data.src)this.stop();
  const p=this.source.book.pages[this.data.index];
  const token=++this.playToken;
  this.setData({busy:true,mediaError:''});
  try{
    const src=await media.asset(audio?p.audio:p.motion.src,this.source,(audio?'a':'v')+this.data.index,this.temp);
    if(this.playToken!==token)return;
    if(!audio){this.setData({busy:false,src});return;}
    const a=wx.createInnerAudioContext();this.audio=a;a.obeyMuteSwitch=false;
    a.onPlay(()=>{if(this.audio===a)this.setData({busy:false,playing:true});});
    a.onTimeUpdate(()=>{if(this.audio===a)this.setData({elapsed:Math.floor(a.currentTime||0)});});
    a.onEnded(()=>{if(this.audio===a)this.stop();});a.onError(()=>{if(this.audio===a)this.failure();});
    a.src=src;a.play();
  }catch(e){if(this.playToken===token){this.stop();this.setData({mediaError:e.message||'媒体暂时无法播放，请重试'});}}
 },
 filmPlay(){this.setData({playing:true});},filmPause(){this.setData({playing:false});},
 filmEnded(){this.stop();},failure(){this.stop();this.setData({mediaError:'媒体暂时无法播放，请重试'});},
 async copyPlan(event){
  if(!this.source||this.copying)return;
  this.copying=true;this.setData({copyBusy:true});
  try{
    const original=this.source;
    const existing=library.list().find(i=>i.source===original.key);
    if(!existing&&!original.local){
      const fresh=await library.fetchFeatured({revision:this.card.revision});
      if(!fresh.card||fresh.key!==original.key)throw Error('这本手账暂时不可复制');
      if(this.source!==original||this.temp.closed)return;
    }
    const item=existing||library.copy(original);this.setData({alreadyCopied:true});
    await new Promise((resolve,reject)=>wx.navigateTo({url:(event?.currentTarget?.dataset.design==='1'?'/field/book?designPlan=':'/folio/plan?id=')+encodeURIComponent(item.id),success:resolve,fail:()=>reject(Error('行程已保存，可从「回忆 → 行程」打开。'))}));
  }catch(e){this.setData({mediaError:e.message||'本机保存失败，请检查空间后重试'});}finally{this.copying=false;if(!this.temp.closed)this.setData({copyBusy:false})}
 },
 onShareAppMessage(){return {title:this.data.title||'游心手账',path:this.card?library.bookPath(this.card):'/pages/journey/journey'};},
 onShow(){wx.setNavigationBarColor?.({frontColor:'#ffffff',backgroundColor:'#101f1b'});if(this.resumeRemote){this.resumeRemote=false;this.pendingPage=this.data.index;this.source=null;this.load();}},
 onHide(){this.resumeRemote=!!this.source&&!this.source.local;this.stop();},onUnload(){this.pageTicket++;this.stop();media.release(this.temp);}
});
