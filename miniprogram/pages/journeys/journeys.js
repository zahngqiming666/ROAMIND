const {withGalleryPresentation}=require('../../utils/journey-gallery');
const {withRecordComposer}=require('../../utils/record-composer');
const base=withGalleryPresentation(withRecordComposer(require('../../utils/journeys')('journeys')));
const load=base.onLoad;
base.onLoad=function(options={}) {
 if(Object.keys(options).length)return load.call(this,options);
 wx.setStorageSync('roamind:memory:section','shelf');
 wx.switchTab({url:'/pages/journey/journey'});
};
const fetchJourney=base.fetchJourney;
base.fetchJourney=async function(id){await fetchJourney.call(this,id);if(this.options?.publish==='1'&&!this.openedPublisher&&this.data.journey){this.openedPublisher=true;this.startSharing();}};
require('../../utils/appearance').registerPage(base);
