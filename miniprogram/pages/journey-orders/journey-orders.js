const base=require('../../utils/journey-orders')();
require('../../utils/appearance').registerPage({...base,onShow(){this.setData({signedInForOrders:!!getApp().globalData.token});return base.onShow.call(this);}});
