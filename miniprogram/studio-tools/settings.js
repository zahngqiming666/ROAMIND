const library = require('../utils/edition-library');
const policy = require('../utils/storage-policy');
const createOffline = require('../utils/journey-offline');
const connection = require('../utils/connection');
const api = require('../utils/api');
require('../utils/appearance').registerPage({
  data:{automatic:false, connected:false, pending:0, notice:'', used:'', localBooks:0},
  onShow() { this.refresh(); },
  refresh() {
    try {
      const owner = library.scope();
      const state = createOffline({api, getOwner:library.scope});
      const info = wx.getStorageInfoSync();
      const kb = Number(info.currentSize) || 0;
      this.setData({owner, connected:!!getApp().globalData.token && !!connection.currentBase(), automatic:policy.enabled(owner),
        used:kb >= 1024 ? (kb / 1024).toFixed(1) + ' MB' : kb + ' KB',
        localBooks:require('../utils/field-books').list().length, pending:state.status().pending});
      state.dispose();
    } catch(e) { this.setData({notice:e.message}); }
  },
  async backup() {
    if(this.data.busy)return;
    this.setData({busy:true,notice:'正在整理书页与媒体…'});
    let path;
    try {
      path=await require('./archive').write(this.data.owner);
      if(!wx.shareFileMessage)throw Error('当前微信版本不支持发送备份文件');
      await new Promise((ok,no)=>wx.shareFileMessage({filePath:path,fileName:'游心手账排版备份.roamind-wx',success:ok,fail:()=>no(Error('已取消发送备份'))}));
      this.setData({notice:'备份文件已发送'});
    }catch(e){this.setData({notice:e.message});}
    finally{if(path)wx.getFileSystemManager().unlink({filePath:path,fail(){}});this.setData({busy:false});}
  },
  async restore() {
    if(this.data.busy)return;
    const owner=this.data.owner;this.setData({busy:true,notice:''});
    try {
      const choice=await new Promise((ok,no)=>wx.chooseMessageFile({count:1,type:'file',extension:['roamind-wx'],success:ok,fail:()=>no(Error('已取消选择'))}));
      const archive=require('./archive'),doc=await archive.read(choice.tempFiles[0].path);
      const yes=await new Promise(resolve=>wx.showModal({title:'恢复到当前书架？',content:doc.rows.length+' 册手账将作为新副本加入书架。原有书页会保留。',success:r=>resolve(r.confirm),fail:()=>resolve(false)}));
      if(!yes)return;
      const count=await archive.restore(owner,doc);this.refresh();this.setData({notice:'已恢复 '+count+' 册手账'});
    }catch(e){this.setData({notice:e.message});}finally{this.setData({busy:false});}
  },
  toggle(e) {
    try {
      if (library.scope() !== this.data.owner) throw Error('账号已切换，请重新打开设置');
      policy.set(this.data.owner,e.detail.value);
      this.refresh();
      this.setData({notice:e.detail.value?(this.data.connected?'已开启，打开回忆时将上传待同步记录。':'已记住偏好，连接账号后开始同步。'):'已关闭自动同步。'});
    } catch(e) { this.refresh(); this.setData({notice:e.message}); }
  }
});
