const session=require('./folio-session');
const api=require('../utils/api');
const library=require('../utils/edition-library');
require('../utils/appearance').registerPage({
 data:{dir:null,view:null,ids:[],compose:'',target:'',title:'',error:'',busy:false,layouts:['ruled','grid','slip'],labels:['横线纸','方格纸','票根纸']},
 onLoad(q){this.initial=q;this.scope=library.scope();const storage='roamind:shared-demo:v1:'+this.scope,app=getApp();
  const demo=!app.globalData.token&&require('../utils/edition-preview')&&wx.getAccountInfoSync?.().miniProgram?.envVersion==='develop';
  this.session=session({request:api.request,demo,readDemo:()=>wx.getStorageSync(storage),writeDemo:v=>wx.setStorageSync(storage,v)});this.directory();},
 onHide(){clearInterval(this.watch);this.voice?.destroy();this.setData({videoSrc:''});},onUnload(){clearInterval(this.watch);},
 onShow(){clearInterval(this.watch);this.watch=setInterval(async()=>{
  const v=this.data.view;if(!v||v.demo||this.polling||this.data.busy||this.data.editing)return;
  this.polling=true;try{const next=await this.session.open(v.id,v.owner);if(this.scope===library.scope()&&this.data.view?.id===v.id&&this.data.view.owner===v.owner&&!this.data.busy&&!this.data.editing){
   this.setData({view:next,ids:this.data.ids.filter(id=>next.pending.some(m=>m.id===id))});
  }}catch(e){if(this.data.view?.id===v.id)this.setData({error:e.message,...([401,403,404].includes(e.status)?{view:null,editing:null}:{})});}finally{this.polling=false;}
 },12000);if(this.loaded&&!this.data.busy&&!this.data.editing)this.data.view?this.refresh():this.directory();},
 async run(work){if(this.data.busy)return;this.setData({busy:true,error:''});try{if(this.scope!==library.scope())throw Error('当前账号已切换，请重新进入');await work();}
  catch(e){this.setData({error:e.message||'更新失败，请重试'});}finally{this.setData({busy:false});}},
 directory(){return this.run(async()=>{const dir=await this.session.list();this.loaded=true;this.setData({dir,view:null,editing:null});const id=this.initial?.id;this.initial=null;if(id)await this.load(id);});},
 async load(id,owner){const view=await this.session.open(id,owner);this.setData({view,ids:[],editing:null,journeyTitle:this.data.dir?.journeys.find(j=>j.id===id)?.title||'共同行程'});},
 select(e){this.run(()=>this.load(e.currentTarget.dataset.id));},refresh(){const v=this.data.view;if(v)this.run(()=>this.load(v.id,v.owner));else this.directory();},
 text(e){this.setData({[e.currentTarget.dataset.field]:e.detail.value});},choose(e){this.setData({ids:e.detail.value});},
 create(){this.run(async()=>{const id=await this.session.create(this.data.title);this.setData({dir:await this.session.list(),title:''});await this.load(id);});},
 async change(fn){const v=this.data.view;await fn();await this.load(v.id,v.owner);},
 confirm(){this.run(()=>this.change(()=>this.session.accept(this.data.ids)));},
 post(){this.run(async()=>{await this.change(()=>this.session.post(this.data.compose));this.setData({compose:''});});},
 invite(){this.run(async()=>{await this.session.invite(this.data.target);this.setData({target:''});wx.showToast({title:'邀请已发送'});});},
 join(e){const inv=this.data.dir.invitations.find(x=>x.id===e.currentTarget.dataset.id);this.run(async()=>{await this.session.join(inv);this.setData({dir:await this.session.list()});});},
 grant(e){const m=this.data.view.members.find(m=>m.customer_id===e.currentTarget.dataset.id);this.run(()=>this.change(()=>this.session.grant(m.customer_id,!m.granted)));},
 visit(e){this.run(()=>this.load(this.data.view.id,e.currentTarget.dataset.owner));},
 async showMedia(e){const {id,kind}=e.currentTarget.dataset;try{const home=getCurrentPages().find(p=>p.route==='pages/journey/journey');if(!home?.media)throw Error('请从回忆打开共同行程');const src=await home.media().download(id);if(this.scope!==library.scope())return;
  if(kind==='image')wx.previewImage({urls:[src]});else if(kind==='audio'){this.voice?.destroy();this.voice=wx.createInnerAudioContext();this.voice.src=src;this.voice.play();}else this.setData({videoSrc:src});
 }catch(err){this.setData({error:err.message});}},closeVideo(){this.setData({videoSrc:''});},mediaToggle(e){this.setData({includeMedia:e.detail.value});},
 selectLeaf(e){const leaf=this.data.view.leaves.find(l=>l.id===e.currentTarget.dataset.id);this.setData({editing:leaf,includeMedia:leaf.show_media!==0,heading:leaf.heading,note:leaf.body,sticker:leaf.sticker||'',layoutIndex:Math.max(0,this.data.layouts.indexOf(leaf.layout))});},
 layout(e){this.setData({layoutIndex:Number(e.detail.value)});},cancel(){this.setData({editing:null});},
 save(){this.run(()=>this.change(()=>this.session.edit(this.data.editing,{title:this.data.heading,note:this.data.note,sticker:this.data.sticker,show_media:!!this.data.includeMedia,layout:this.data.layouts[this.data.layoutIndex]})));},
 copyId(){wx.setClipboardData({data:this.data.dir.me});}
});
