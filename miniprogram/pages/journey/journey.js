const {withGalleryPresentation} = require('../../utils/journey-gallery');
const {withRecordComposer} = require('../../utils/record-composer');
const {withUnreadBadge} = require('../../utils/ai-unread');
const base=withGalleryPresentation(withRecordComposer(require('../../utils/journeys')('moments')));
base.editionMoment=function(e){return this.openMoment({currentTarget:{dataset:{id:e.detail.id}}});};
base.resetNavigationHome=function(){this.setData({view:'library',privateLibrary:false},()=>this.selectComponent('#edition-home')?.reset());};
base.openPrivateLibrary=function(){this.setData({privateLibrary:true});};
base.backToEdition=function(){this.setData({privateLibrary:false});};
require('../../utils/appearance').registerPage(withUnreadBadge(base));
