const {getAppearance} = require('./utils/appearance');
const {currentBase} = require('./utils/connection');
App({
  globalData: {apiBase: '', customer: null, token: '', signedOut: false},
  onLaunch() {
    const app = this.globalData;
    app.apiBase = currentBase();
    app.token = wx.getStorageSync('youxin-session') || '';
    app.signedOut = Boolean(wx.getStorageSync('youxin-signed-out'));
    getAppearance();
  },
  onShow() { getAppearance().refresh(); }
});
