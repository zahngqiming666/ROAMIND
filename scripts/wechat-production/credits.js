const photos = require('../../utils/destination-photos');
require('../../utils/appearance').registerPage({
  data: {photos},
  copyLink(event) {
    const {id, kind} = event.currentTarget.dataset;
    const photo = photos.find(item => item.id === id);
    if (photo) wx.setClipboardData({data: kind === 'license' ? photo.licenseUrl : photo.source});
  }
});
