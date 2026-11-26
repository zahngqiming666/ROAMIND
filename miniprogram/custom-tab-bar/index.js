const {destinations} = require('../utils/navigation');
const {getAppearance} = require('../utils/appearance');
Component({
 data:{selected:0,hidden:false,destinations,appearance:'light',appearanceStyle:''},
 lifetimes:{
   attached(){this.unsubscribe=getAppearance().subscribe(state=>this.setData(state));},
   detached(){this.unsubscribe?.();}
 },
 methods:{
   record(){wx.navigateTo({url:'/pages/journey-record/journey-record?compose=1'});},
   choose(event){const item=destinations[Number(event.currentTarget.dataset.index)]; if(item)wx.switchTab({url:item.path});}
 }
});
