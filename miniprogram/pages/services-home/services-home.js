const base=require('../../utils/service-categories')(require('../../utils/service-search')(require('../../utils/services')()));
require('../../utils/appearance').registerPage(require('../../utils/ai-unread').withUnreadBadge({...base,data:{...base.data,isMainTab:true},onShow(){this.getTabBar?.()?.setData({selected:2,hidden:false});return base.onShow?.call(this)}}));
