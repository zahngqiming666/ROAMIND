const {withGalleryPresentation}=require('../../utils/journey-gallery');
const {withRecordComposer}=require('../../utils/record-composer');
const base=withGalleryPresentation(withRecordComposer(require('../../utils/journeys')('journeys')));
require('../../utils/appearance').registerPage(base);
