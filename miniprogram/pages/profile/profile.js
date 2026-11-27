const controller=require('../../utils/controller');
require('../../utils/appearance').registerPage({...require('../../utils/profile-travel')(controller('profile')),openAccountEntry(){wx.navigateTo({url:'/pages/connection/settings'});}});
