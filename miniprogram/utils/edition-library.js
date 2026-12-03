const account = require('./account-cache');
const {guestOwner} = require('./connection');
const api = require('./api');
const prefix = 'youxin:edition-plans:v1:';
const demo = {local:true, revision:0, title:'滇西慢行', photo:'/components/edition-home/erhai.jpg', place:'喜洲 · 洱海', count:5};

function scope() {
  const owner = account.boundOwner() || guestOwner();
  if (!owner || wx.getStorageSync(account.blockedKey(owner))) throw Error('账号状态已变化，请重新打开我的行程');
  return owner;
}
function list(owner = scope()) {
  const stored = wx.getStorageSync(prefix + owner);
  return Array.isArray(stored) ? stored : [];
}
function store(owner, value) {
  if (owner !== scope()) throw Error('当前账号已切换');
  wx.setStorageSync(prefix + owner, value);
}
function copy(source, owner = scope()) {
  const items = list(owner);
  const prior = items.find(item => item.source === source.key);
  if (prior) return prior;
  const data = source.book.plan;
  const cloned = JSON.parse(JSON.stringify({
    title:data.title, destinations:data.destinations || [], startDate:'',
    itinerary:{
      days:data.itinerary.days.map(({id,title})=>({id,title})),
      entries:data.itinerary.entries.map(({id,dayId,kind,refId,title,time,place,note})=>({id,dayId,kind,refId,title,time,place,note}))
    },
    routes:(data.routes||[]).map(({id,title,provider,place,stops,segments})=>({id,title,provider,place,stops:(stops||[]).filter(x=>typeof x==='string'),segments:(segments||[]).map(({when,where,note})=>({when,where,note}))})),
    services:(data.services||[]).map(({id,title,provider,place,duration,includes})=>({id,title,provider,place,duration,includes}))
  }));
  const item = {...cloned, id:api.key(), source:source.key, changed:0};
  store(owner, [item].concat(items));
  return item;
}
function save(owner, item) {
  const items = list(owner);
  const index = items.findIndex(row => row.id === item.id);
  if (index < 0) throw Error('这份行程已移除');
  if (items[index].changed !== item.changed) throw Error('行程有新修改，请重新打开');
  const updated = {...item, changed:item.changed + 1};
  items[index] = updated;
  store(owner, items);
  return updated;
}
function mediaUrl(value, origin) {
  if (typeof value !== 'string') return '';
  if (/^https:\/\//i.test(value) || /^data:(image|audio|video)\//.test(value)) return value;
  if (/^\/(?!\/)/.test(value) && /^https?:\/\//.test(origin)) return origin + value;
  return '';
}
function isPreview() {return require('./edition-preview') && wx.getAccountInfoSync?.().miniProgram?.envVersion === 'develop';}
function gateway() {
  const base = getApp().globalData.apiBase || '';
  return /^https:\/\//i.test(base) || Boolean(wx.getStorageSync('roamind:gateway')) ? base : '';
}
async function fetchFeatured(request = {}) {
  const base = gateway();
  if (request.local && !base) {
    if (isPreview()) return {card:demo};
    throw Error('该演示版手账已结束');
  }
  if (!base) {
    if (isPreview() && request.revision == null) return {card:demo};
    return {card:null};
  }
  const revision = request.local ? 0 : request.revision;
  const query = revision == null ? '' : '?revision=' + encodeURIComponent(revision);
  const response=await api.request('/travel/featured-journal' + query, 'GET', undefined, false);
  const book = response.item;
  if (!book || !Array.isArray(book.pages) || !book.pages.length || !book.plan?.itinerary) return {card:null};
  const card = {revision:response.revision, title:book.plan.title, count:book.pages.length,
    place:(book.plan.destinations || []).join(' · '), photo:mediaUrl(book.cover, base)};
  return {card, book, base, key:base + '/featured/' + response.revision};
}
function bookPath(card) {
  return '/folio/read?' + (card.local ? 'edition=dianxi' : 'revision=' + encodeURIComponent(card.revision));
}
module.exports={scope,list,copy,save,mediaUrl,fetchFeatured,bookPath};

