const {withPaperPresentation}=require('./journey-paper-view');
const {momentMediaMetadata}=require('./journey-media-metadata');
// Read-only geometry projection. No invented photos or source-record mutation.
function photoRatio(preview={}){const width=Number(preview.width),height=Number(preview.height);return width>0&&height>0?Math.max(.75,Math.min(1.5,height/width)):1.15}
const tones=['coral','ocean','sand','lilac','moss'];
function galleryTone(item){let hash=0;for(const char of String(item.id||item.local_id||''))hash=(hash*31+char.charCodeAt(0))>>>0;return tones[hash%tones.length]}
function isTextNote(item){return !!item.text&&!item.media_preview&&!(item.media_ids||[]).length&&!(item.local_media_ids||[]).length}
function durationLabel(preview){const seconds=Number(preview?.metadata?.duration_seconds)||Number(preview?.duration)/1000;if(!(seconds>0))return '';const n=Math.max(1,Math.round(seconds));return Math.floor(n/60)+':'+String(n%60).padStart(2,'0')}
function projectGalleryData(patch){if(!Array.isArray(patch.moments)&&!patch.selectedMoment)return patch;const view={...patch};if(Array.isArray(patch.moments))view.moments=patch.moments.map(item=>({...item,media_stamp:momentMediaMetadata(item),gallery_ratio:Math.round(photoRatio(item.media_preview)*10000)/100,gallery_tone:galleryTone(item),gallery_note:isTextNote(item),gallery_duration:durationLabel(item.media_preview)}));if(patch.selectedMoment)view.selectedMoment={...patch.selectedMoment,media_stamp:momentMediaMetadata(patch.selectedMoment),gallery_tone:galleryTone(patch.selectedMoment),gallery_note:isTextNote(patch.selectedMoment)};return view}
function withGalleryPresentation(base){base=withPaperPresentation(base);return {...base,onLoad(...args){if(!this.galleryProjectionInstalled){const setData=this.setData;this.setData=function(patch,...rest){return setData.call(this,projectGalleryData(patch),...rest)};this.galleryProjectionInstalled=true}return base.onLoad?.apply(this,args)}}}
module.exports={photoRatio,projectGalleryData,withGalleryPresentation};
