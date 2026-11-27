const model=require('../../utils/example-book');
const all=model.book.moments;
function readPhoto(path) {
  return new Promise((resolve,reject)=>wx.getImageInfo({src:path,success:info=>{
    wx.getFileSystemManager().readFile({filePath:info.path,encoding:'base64',success:r=>resolve(r.data),fail:reject});
  },fail:reject}));
}
require('../../utils/appearance').registerPage({
  data:{book:null,rows:[],query:'',mode:'book',opened:null,choices:[],place:false,photos:false,preview:[],error:'',file:'',busy:false},
  onLoad(options={}){if(!require('../../utils/product-mode').demoEnabled())return;this.setData({demoEnabled:true,book:model.book,rows:all});const opened=all.find(m=>m.id===options.source);if(opened)this.setData({mode:"source",opened});},
  onReady(){if(!this.data.demoEnabled)wx.switchTab({url:'/pages/journey/journey'});},
  changeQuery(e){const query=e.detail.value;this.setData({query,rows:model.search(query)});},
  suggest(){this.setData({query:"蓝色的湖",rows:model.search("蓝色的湖")});},
  clearQuery(){this.setData({query:'',rows:all});},
  source(e){const opened=all.find(m=>m.id===e.currentTarget.dataset.id);if(opened)this.setData({mode:'source',opened});wx.pageScrollTo({scrollTop:0,duration:0});},
  compose(){this.setData({mode:'compose',choices:all.map(m=>({id:m.id,title:m.title,on:false})),place:false,photos:false,preview:[],file:'',error:''});wx.pageScrollTo({scrollTop:0,duration:0});},
  tick(e){const ids=e.detail.value;this.setData({choices:this.data.choices.map(m=>({...m,on:ids.includes(m.id)}))});},
  option(e){this.setData({[e.currentTarget.dataset.key]:e.detail.value});},
  preview(){const ids=this.data.choices.filter(m=>m.on).map(m=>m.id);if(!ids.length){this.setData({error:'先选择要分享的片刻'});return;}this.setData({mode:'preview',error:'',file:'',preview:model.projection(ids,this.data.place)});wx.pageScrollTo({scrollTop:0,duration:0});},
  edit(){this.setData({mode:'compose',file:'',error:''});},
  back(){this.setData({mode:'book',opened:null,error:'',file:''});},
  async exportPage(){
    if(this.data.busy)return;this.setData({busy:true,error:''});
    try{
      const rows=this.data.preview,images={};
      if(this.data.photos)for(const row of rows)images[row.id]=await readPhoto(row.image);
      const path=wx.env.USER_DATA_PATH+'/roamind-example.html';
      await new Promise((resolve,reject)=>wx.getFileSystemManager().writeFile({filePath:path,data:model.html(rows,images),encoding:'utf8',success:resolve,fail:reject}));
      this.setData({file:path});
    }catch(e){this.setData({error:'文件未保存，请检查设备空间或关闭摄影后重试。'});}
    finally{this.setData({busy:false});}
  },
  shareFile(){if(!this.data.file)return;if(!wx.shareFileMessage){this.setData({error:'此微信版本暂不能转发文件。'});return;}wx.shareFileMessage({filePath:this.data.file,fileName:'山与水之间.html',fail:err=>{if(!/cancel/i.test(err.errMsg||''))this.setData({error:'当前微信环境无法转发文件。'});}});}
});
