require('../../utils/appearance').registerPage({
 onLoad(){if(require('../../utils/edition-preview')&&wx.getAccountInfoSync?.().miniProgram?.envVersion==='develop')wx.redirectTo({url:'/folio/read?edition=dianxi'});else wx.switchTab({url:'/pages/journey/journey'});}
});
