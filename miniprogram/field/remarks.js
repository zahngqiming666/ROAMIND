const api=require('../utils/api'),library=require('../utils/edition-library');
require('../utils/appearance').registerPage({
 data:{title:'旅行片刻',remark:'',note:'',items:[],error:'',busy:false},
 onLoad(q){this.id=q.id;this.owner=library.scope();this.key='roamind:moment-notes:'+this.owner+':'+(q.source||'own')+':'+q.id;
 const getHost=()=>getCurrentPages().find(p=>p.route==='pages/journey/journey');
 const local=getHost()?.offline?.().items('moment').find(m=>[m.id,m.local_id,m.server_id].includes(q.id));
 this.remote=q.source==='own'&&getApp().globalData.token&&(local?.server_id||(!local?.sync_status&&q.id));this.setData({title:q.title||'旅行片刻'});this.load();},
 async load(){this.setData({error:''});try{if(this.owner!==library.scope())throw Error('账号已切换，请重新进入');const items=this.remote?(await api.request('/moments/'+encodeURIComponent(this.remote)+'/annotations')).items:(wx.getStorageSync(this.key)||[]);
 this.setData({remark:items.find(x=>x.kind==='remark')?.text||'',items:items.filter(x=>x.kind==='annotation')});}catch(e){this.setData({error:e.message});}},
 field(e){this.operation=null;this.setData({[e.currentTarget.dataset.field]:e.detail.value});},
 async save(){if(this.data.busy)return;this.setData({busy:true,error:''});try{if(this.owner!==library.scope())throw Error('账号已切换，请重新进入');const remark=this.data.remark.trim(),annotation=this.data.note.trim();
 this.operation ||= api.key();if(this.remote)await api.request('/moments/'+encodeURIComponent(this.remote)+'/annotations','POST',{remark,annotation},true,true,this.operation);
 else{const rows=(wx.getStorageSync(this.key)||[]).filter(x=>x.kind!=='remark');rows.push({kind:'remark',text:remark});if(annotation)rows.push({kind:'annotation',id:api.key(),text:annotation});wx.setStorageSync(this.key,rows);}
 this.operation=null;this.setData({note:''});await this.load();wx.showToast({title:'已保存'});}catch(e){this.setData({error:e.message});}finally{this.setData({busy:false});}}
});
