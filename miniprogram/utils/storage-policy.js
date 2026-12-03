const prefix = 'youxin:auto-sync:v1:';
function enabled(owner) {
  if (!owner) return false;
  const stored = wx.getStorageSync(prefix + owner);
  if (typeof stored === 'boolean') return stored;
  return owner !== 'device-private-v2';
}
function initialize(owner) {
  if(owner && typeof wx.getStorageSync(prefix + owner)!=='boolean' && !wx.getStorageSync('youxin:journey-offline:v1:'+owner)) set(owner,false);
}
function set(owner, value) { if (!owner) throw Error('请先打开自己的手账'); wx.setStorageSync(prefix + owner, !!value); }
module.exports = {enabled, initialize, set, prefix};
