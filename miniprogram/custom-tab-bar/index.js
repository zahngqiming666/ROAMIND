const {destinations} = require('../utils/navigation');
const {sectionOf, rememberPage, lastPage, forgetPage} = require('../utils/section-history');
let lastSwitch = null;
function currentPage() {
  const stack = getCurrentPages();
  return stack[stack.length - 1];
}
Component({
  data: {selected:0, bubble:0, hidden:false, destinations},
  lifetimes: {
    attached() {
      this.attachedToPage = true;
      if (typeof getCurrentPages === 'undefined') return;
      const index = sectionOf(currentPage());
      if (index >= 0) this.setData({selected:index,bubble:lastSwitch?.to===index ? lastSwitch.from : index});
    },
    detached() { this.attachedToPage = false; }
  },
  pageLifetimes: {
    show() {
      const index = sectionOf(currentPage());
      if (index < 0) return;
      const from = lastSwitch?.to === index ? lastSwitch.from : index;
      lastSwitch = null;
      this.setData({selected:index, bubble:from}, () => {
        wx.nextTick(() => { if (this.attachedToPage) this.setData({bubble:index}); });
      });
    }
  },
  methods: {
    record() { wx.navigateTo({url:'/pages/journey-record/journey-record?compose=1'}); },
    choose(event) {
      const index = Number(event.currentTarget.dataset.index);
      const item = destinations[index];
      if (!item) return;
      const page = currentPage();
      const from = sectionOf(page);
      if (index === from && item.path === '/' + page.route) {
        forgetPage(index);
        page.resetMarketState?.();
        page.resetNavigationHome?.();
        wx.pageScrollTo({scrollTop:0, duration:0});
        return;
      }
      if (from < 0 || page.data?.busy) return;
      if (from === index) forgetPage(index);
      else rememberPage(from, page);
      const destination = from === index ? null : lastPage(index);
      lastSwitch = {from, to:index};
      this.setData({bubble:index});
      wx.switchTab({url:item.path, success:() => {
        wx.nextTick(() => {
          const root = currentPage();
          if ('/' + root?.route !== item.path) return;
          if (from === index) {
            root.resetMarketState?.();
            root.resetNavigationHome?.();
            wx.pageScrollTo({scrollTop:0,duration:0});
          } else if (destination) {
            wx.navigateTo({url:destination.url,success:() => wx.nextTick(() => {
              const target = currentPage();
              if (target?.route === destination.route) target.restoreNavigationSnapshot?.(destination.state);
            }),fail:() => forgetPage(index)});
          }
        });
      }, fail:() => {
        lastSwitch=null;
        this.setData({bubble:from});
        wx.showToast({title:'暂时无法切换栏目，请重试',icon:'none'});
      }});
    }
  }
});
