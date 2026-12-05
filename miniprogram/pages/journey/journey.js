const {withGalleryPresentation} = require('../../utils/journey-gallery');
const {withRecordComposer} = require('../../utils/record-composer');
const {withUnreadBadge} = require('../../utils/ai-unread');
const base=withGalleryPresentation(withRecordComposer(require('../../utils/journeys')('moments')));
base.editionMoment=function(e){this.editionManageTicket=(this.editionManageTicket||0)+1;return this.openMoment({currentTarget:{dataset:{id:e.detail.id}}});};
base.editionManageMoment=async function(e){
 const id=e.detail.id,owner=this.data.accountId,ticket=this.editionManageTicket=(this.editionManageTicket||0)+1;
 await this.openMoment({currentTarget:{dataset:{id}}});
 const item=this.data.selectedMoment;
 if(ticket!==this.editionManageTicket||this.isHidden||owner!==this.data.accountId||this.data.view!=='moment'||!item||(item.id!==id&&item.local_id!==id))return;
 if(item.author_id!==this.data.accountId)return;
 if(!this.data.contextOpen)this.toggleContext();
};
const editionScroll=base.onPageScroll;
base.onPageScroll=function(e){editionScroll?.call(this,e);this.selectComponent?.('#edition-home')?.rememberScroll(e.scrollTop);};
base.resetNavigationHome=function(){this.editionManageTicket=(this.editionManageTicket||0)+1;this.setData({view:'library',privateLibrary:false},()=>this.selectComponent('#edition-home')?.reset());};
base.openPrivateLibrary=function(){this.setData({privateLibrary:true});};
base.backToEdition=function(){this.setData({privateLibrary:false});};
require('../../utils/appearance').registerPage(withUnreadBadge(base));

