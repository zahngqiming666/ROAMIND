const {withGalleryPresentation}=require('../../utils/journey-gallery');
const {withRecordComposer}=require('../../utils/record-composer');
const base=withGalleryPresentation(withRecordComposer(require('../../utils/journeys')('moments')));
require('../../utils/appearance').registerPage(base);
