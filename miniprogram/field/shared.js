const session=require('./folio-session');
const api=require('../utils/api');
const library=require('../utils/edition-library');
require('../utils/appearance').registerPage({
 data:{dir:null,view:null,ids:[],compose:'',privateMoment:true,target:'',title:'',error:'',busy:false,layouts:['ruled','grid','slip'],labels:['横线纸','方格纸','票根纸']},
 onLoad(q){this.initial=q;this.scope=library.scope();
  if(q.invitation&&!getApp().globalData.token){this.setData({loginNeeded:true});return}
  const storage='roamind:shared-demo:v1:'+this.scope,app=getApp();
  const demo=!app.globalData.token&&require('../utils/edition-preview')&&wx.getAccountInfoSync?.().miniProgram?.envVersion==='develop';
  this.session=session({request:api.request,demo,readDemo:()=>wx.getStorageSync(storage),writeDemo:v=>wx.setStorageSync(storage,v)});this.directory();},
 onHide(){clearInterval(this.watch);this.voice?.destroy();this.setData({videoSrc:''});},onUnload(){clearInterval(this.watch);},
 connectAccount(){wx.navigateTo({url:'/pages/connection/settings'})},
 onShow(){clearInterval(this.watch);
  if(this.data.loginNeeded){if(getApp().globalData.token){this.setData({loginNeeded:false});this.onLoad(this.initial||{})}else return}
  this.watch=setInterval(()=>this.refreshRoom(),12000);
  if(this.loaded&&!this.data.busy&&!this.data.editing){
   if(this.scope!==library.scope()){this.setData({view:null,dir:null,incoming:null,sentInvite:null,error:'当前账号已切换，请重新进入'});return}
   if(this.data.view)this.refreshRoom();else if(!this.data.creating&&!this.data.incoming)this.directory();
  }
 },
 async refreshRoom(){
  const v=this.data.view;
  if(!v||v.demo||this.polling||this.data.busy||this.data.editing||!this.session)return;
  this.polling=true;
  try{const next=await this.session.open(v.id,v.owner);
   if(this.scope!==library.scope()||this.data.view?.id!==v.id||this.data.view?.owner!==v.owner||this.data.busy||this.data.editing)return;
   const ids=this.data.ids.filter(id=>next.pending.some(m=>m.id===id));
   this.setData({view:next,ids,selected:Object.fromEntries(ids.map(id=>[id,true])),...(next.canInvite?{}:{inviteMode:false,sentInvite:null})});
  }catch(e){if(this.data.view?.id===v.id)this.setData({error:e.message,...([401,403,404].includes(e.status)?{view:null,editing:null,inviteMode:false,sentInvite:null}:{})});}finally{this.polling=false;}
 },
 async run(work){if(this.data.busy)return;this.setData({busy:true,error:''});try{if(this.scope!==library.scope())throw Error('当前账号已切换，请重新进入');await work();}
  catch(e){this.setData({error:e.message||'更新失败，请重试'});}finally{this.setData({busy:false});}},
 directory(){return this.run(async()=>{const dir=await this.session.list();this.loaded=true;this.setData({dir,view:null,editing:null,inviteMode:false,creating:false,incoming:null});const id=this.initial?.id,inv=this.initial?.invitation;this.initial=null;
  if(inv){const received=dir.invitations.find(i=>i.id===inv);if(received)this.setData({incoming:received});else this.setData({error:'此账号没有这份待接受的邀请，请使用收到邀请的账号查看。'});}
  else if(id)await this.load(id);});},
 async load(id,owner){const view=await this.session.open(id,owner);this.setData({view,ids:[],selected:{},compose:'',privateMoment:true,hasCompose:false,hasTarget:false,editing:null,inviteMode:false,sentInvite:null,target:'',journeyTitle:this.data.dir?.journeys.find(j=>j.id===id)?.title||'共同行程'});},
 select(e){this.run(()=>this.load(e.currentTarget.dataset.id));},refresh(){return this.data.view?this.refreshRoom():this.directory();},
 text(e){const field=e.currentTarget.dataset.field,value=e.detail.value,flag={title:'hasTitle',compose:'hasCompose',target:'hasTarget'}[field];this.setData({[field]:value,...(flag?{[flag]:!!value.trim()}:{})});},
 choose(e){const ids=e.detail.value;this.setData({ids,selected:Object.fromEntries(ids.map(id=>[id,true]))});},
 create(){this.run(async()=>{const id=await this.session.create(this.data.title);this.setData({dir:await this.session.list(),title:'',hasTitle:false});await this.load(id);this.showInvite();});},
 async change(fn){const v=this.data.view,draft=this.data.compose;await fn();await this.load(v.id,v.owner);if(draft)this.setData({compose:draft,hasCompose:!!draft.trim()});},
 confirm(){this.run(()=>this.change(()=>this.session.accept(this.data.ids)));},
 visibility(e){this.setData({privateMoment:!!e.detail.value});},
 post(){this.run(async()=>{const visibility=this.data.privateMoment?'private':'members';await this.change(()=>this.session.post(this.data.compose,{visibility}));this.setData({compose:'',privateMoment:true,hasCompose:false});wx.showToast({title:visibility==='private'?'已存为私密片刻':'已加入共享池',icon:'none'});});},
 showCreate(){this.setData({creating:!this.data.creating})},
 forTrip(e){this.run(async()=>{await this.load(e.currentTarget.dataset.id);this.showInvite()})},
 showInvite(){if(!this.data.view?.canInvite)return;const previous=this.data.dir.sent.find(i=>i.journey_id===this.data.view.id&&i.status==='pending');
  this.setData({inviteMode:true,sentInvite:previous||null,preview:false,target:'',hasTarget:false,joinedDemo:this.data.view.demo&&this.data.view.members.length>0})},
 closeInvite(){this.setData({inviteMode:false,sentInvite:null,preview:false})},
 invite(){this.run(async()=>{const inv=await this.session.invite(this.data.view.demo?'demo-lan':this.data.target);
  this.setData({dir:await this.session.list(),sentInvite:inv,target:'',hasTarget:false,preview:!!this.data.view.demo});});},
 previewInvite(){this.setData({preview:true})},
 demoJoin(){this.run(async()=>{const id=this.data.view.id;await this.session.acceptDemoPreview(this.data.sentInvite);this.setData({dir:await this.session.list()});await this.load(id);wx.showToast({title:'小岚已加入'});});},
 join(e){const inv=this.data.dir.invitations.find(x=>x.id===e.currentTarget.dataset.id);if(!inv)return;this.run(async()=>{await this.session.join(inv);this.setData({dir:await this.session.list(),incoming:null});await this.load(inv.journey_id);});},
 onShareAppMessage(){const invite=this.data.sentInvite;
  return invite&&!this.data.view?.demo?{title:'邀请你同行 · '+this.data.journeyTitle,path:'/field/shared?invitation='+encodeURIComponent(invite.id)}:{title:'游心 · 共同行程',path:'/field/shared'};},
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
