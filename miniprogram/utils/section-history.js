const {destinations} = require('./navigation');
const details = {
  'folio/read': [0,['edition','revision']],
  'field/book': [0,['id','journey']],
  'folio/plan': [0,['id']],
  'pages/services/services': [1,['mode','id','type']],
  'pages/tours/tours': [2,['mode','id']]
};
const pages = new Map();
let lastOwner;
function sectionOf(page) {
  const detail = details[page?.route];
  return detail ? detail[0] : destinations.findIndex(item => item.path === '/' + page?.route);
}
function refreshOwner() {
  const data = getApp().globalData;
  const owner = [data.apiBase || '', data.customer?.id || '', data.signedOut ? 'out' : 'in'].join('|');
  if (owner !== lastOwner) { pages.clear(); lastOwner = owner; }
}
function rememberPage(index,page) {
  refreshOwner();
  const detail = details[page.route];
  if (!detail) { pages.delete(index); return; }
  const query = detail[1].filter(key => page.options?.[key] != null).map(key =>
    encodeURIComponent(key)+'='+encodeURIComponent(page.options[key])).join('&');
  pages.set(index,{route:page.route,url:'/'+page.route+(query?'?'+query:''),state:page.navigationSnapshot?.()});
}
function lastPage(index) { refreshOwner(); return pages.get(index); }
function forgetPage(index) { refreshOwner(); pages.delete(index); }
module.exports = {sectionOf,rememberPage,lastPage,forgetPage};
