const destinations = [
 {path:'/pages/journey/journey', label:'回忆', icon:'moments'},
 {path:'/pages/tours-home/tours-home', label:'跟团', icon:'tours'},
 {path:'/pages/services-home/services-home', label:'游心服务', icon:'services'}
];
const tabs = destinations.map(item => item.path);
function go(url) {
 const path = url.split('?')[0];
 return tabs.includes(path) ? wx.switchTab({url:path}) : wx.navigateTo({url});
}
module.exports = {destinations,tabs,go};
