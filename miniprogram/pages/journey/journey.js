const {withGalleryPresentation} = require('../../utils/journey-gallery');
const {withRecordComposer} = require('../../utils/record-composer');
const {withUnreadBadge} = require('../../utils/ai-unread');
const base=withGalleryPresentation(withRecordComposer(require('../../utils/journeys')('moments')));
base.openPrivateLibrary=function(){this.setData({privateLibrary:true});};
base.backToEdition=function(){this.setData({privateLibrary:false});};
require('../../utils/appearance').registerPage(withUnreadBadge(base));
