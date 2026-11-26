const {withGalleryPresentation} = require('../../utils/journey-gallery');
const {withRecordComposer} = require('../../utils/record-composer');
const {withUnreadBadge} = require('../../utils/ai-unread');
const base=withGalleryPresentation(withRecordComposer(require('../../utils/journeys')('moments')));
require('../../utils/appearance').registerPage(withUnreadBadge(base));
