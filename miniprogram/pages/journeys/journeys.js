const {withGalleryPresentation}=require('../../utils/journey-gallery');
const {withRecordComposer}=require('../../utils/record-composer');
const base=withGalleryPresentation(withRecordComposer(require('../../utils/journeys')('journeys')));
const fetchJourney=base.fetchJourney;
base.fetchJourney=async function(id){await fetchJourney.call(this,id);if(this.options?.publish==='1'&&!this.openedPublisher&&this.data.journey){this.openedPublisher=true;this.startSharing();}};
require('../../utils/appearance').registerPage(base);
