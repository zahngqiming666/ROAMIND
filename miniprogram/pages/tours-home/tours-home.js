const base=require('../../utils/tour-categories')(require('../../utils/tours'));
require('../../utils/appearance').registerPage(require('../../utils/ai-unread').withUnreadBadge({...base,data:{...base.data,isMainTab:true},onShow(){this.getTabBar?.()?.setData({selected:2,hidden:false});return base.onShow?.call(this)}}));
