const seconds=value=>Number.isFinite(Number(value))&&Number(value)>0?Number(value):0;
const stamp=value=>{const n=Math.floor(seconds(value));return Math.floor(n/60)+':'+String(n%60).padStart(2,'0')};
const audioReset={audioPlaying:false,audioRequested:false,audioReelPlaying:false,audioSeekMax:0,audioCurrentTime:0,audioProgress:0,audioDurationLabel:'--:--',audioElapsedLabel:'0:00'};
const videoReset={videoSeekMax:0,videoCurrentTime:0,videoProgress:0,videoDurationLabel:'--:--',videoElapsedLabel:'0:00'};
const data={inlineAudioId:'',inlineAudioPath:'',inlineVideoId:'',inlineVideoPath:'',inlineMediaLoading:'',...audioReset,...videoReset};
const visible=page=>!page.isHidden&&page.data.accountId&&(!getApp().globalData.customer?.id||getApp().globalData.customer.id===page.data.accountId);
const matches=(page,event,kind)=>visible(page)&&event.currentTarget.dataset.id===page.data[kind==='audio'?'inlineAudioId':'inlineVideoId'];
module.exports={data,
 stopInlineTap(){},
 pauseInlineVideo(){if(this.data.inlineVideoId)wx.createVideoContext?.('jx-video-'+this.data.inlineVideoId,this)?.pause()},
 async inlineMedia(event){
  const d=event.currentTarget.dataset,owner=this.data.accountId,epoch=this.presentationEpoch||0,serial=this.inlineMediaSerial=(this.inlineMediaSerial||0)+1;
  const current=()=>visible(this)&&owner===this.data.accountId&&epoch===(this.presentationEpoch||0)&&serial===this.inlineMediaSerial;
  if(!['audio','video'].includes(d.kind)||!current())return;
  this.mediaManager?.releaseMotion?.();
  this.setData({mediaError:'',inlineMediaLoading:d.id});
  try{
   const path=Number(d.motionBytes)>0?await this.media().embeddedMotion(d.id,Number(d.motionBytes)):
    d.path||(d.kind==='audio'&&this.data.inlineAudioId===d.id&&this.data.inlineAudioPath)||await this.media().download(d.id);
   if(!current())return;
   this.pauseInlineVideo();this.inlineAudioScrubbing=false;this.inlineVideoScrubbing=false;
   if(d.kind==='audio'){
    this.setData({inlineAudioId:d.id,inlineAudioPath:path,inlineVideoId:'',inlineVideoPath:'',...videoReset,...(this.data.inlineAudioId!==d.id?audioReset:{})});
    this.media().togglePlayback(path,d.id);
   }else{
    this.media().stopPlayback();this.setData({inlineAudioId:'',inlineAudioPath:'',inlineVideoId:d.id,inlineVideoPath:path,...audioReset,...videoReset});
   }
  }catch(error){if(current()){this.resetFailedMotion(d.id,[401,403,404].includes(error.status));this.setData({mediaError:error.message})}}finally{if(current())this.setData({inlineMediaLoading:''})}
 },
 resetFailedMotion(id,denied=false){
  const reset=media=>{
   if(media?.id!==id||!media.embedded)return media;
   return denied?{id,kind:'unknown',error:'媒体暂时无法读取'}:{...media,kind:'image',path:media.posterPath,isLive:false,embedded:false,motionReadFailed:true};
  };
  const moments=this.data.moments||[],details=this.data.detailMedia||[],patch={};
  if(moments.some(row=>row.media_preview?.id===id&&row.media_preview.embedded))patch.moments=moments.map(row=>({...row,media_preview:reset(row.media_preview)}));
  if(details.some(media=>media.id===id&&media.embedded))patch.detailMedia=details.map(reset);
  if(Object.keys(patch).length)this.setData(patch);
 },
 inlineAudioChanging(event){if(!matches(this,event,'audio')||!this.data.audioSeekMax)return;this.inlineAudioScrubbing=true;this.setData({audioReelPlaying:false,audioElapsedLabel:stamp(Math.min(1000,seconds(event.detail.value))*this.data.audioSeekMax/1000)})},
 inlineAudioSeek(event){if(!matches(this,event,'audio'))return;this.inlineAudioScrubbing=false;try{this.media().seekPlayback(Number(event.detail.value)*this.data.audioSeekMax/1000,this.data.inlineAudioId)}catch(error){if(visible(this))this.setData({mediaError:error.message})}},
 inlineVideoMetadata(event){if(!matches(this,event,'video'))return;const duration=seconds(event.detail.duration);this.setData({videoSeekMax:duration,videoDurationLabel:duration?stamp(duration):'--:--'})},
 inlineVideoTimeUpdate(event){if(!matches(this,event,'video'))return;this.inlineVideoMetadata(event);if(!this.inlineVideoScrubbing){const time=seconds(event.detail.currentTime),duration=this.data.videoSeekMax;this.setData({videoCurrentTime:Math.min(duration||time,time),videoProgress:duration?Math.min(1000,Math.round(time/duration*1000)):0,videoElapsedLabel:stamp(time)})}},
 inlineVideoChanging(event){if(!matches(this,event,'video')||!this.data.videoSeekMax)return;this.inlineVideoScrubbing=true;this.setData({videoElapsedLabel:stamp(Math.min(1000,seconds(event.detail.value))*this.data.videoSeekMax/1000)})},
 inlineVideoSeek(event){if(!matches(this,event,'video'))return;this.inlineVideoScrubbing=false;const duration=this.data.videoSeekMax,value=Number(event.detail.value);if(!duration||!Number.isFinite(value))return;const time=Math.max(0,Math.min(1000,value))*duration/1000;wx.createVideoContext?.('jx-video-'+this.data.inlineVideoId,this)?.seek(time);this.setData({videoCurrentTime:time,videoProgress:Math.round(time/duration*1000),videoElapsedLabel:stamp(time)})},
 inlineVideoEnded(event){if(matches(this,event,'video')&&event.currentTarget.dataset.live){this.setData({inlineVideoId:'',inlineVideoPath:'',...videoReset});this.mediaManager?.releaseMotion?.()}},
 inlineVideoPlay(event){if(matches(this,event,'video'))this.mediaManager?.stopPlayback()},
 inlineVideoError(event){if(!matches(this,event,'video'))return;this.pauseInlineVideo();this.resetFailedMotion(this.data.inlineVideoId);this.setData({mediaError:'视频暂时无法播放，请稍后重试',inlineVideoId:'',inlineVideoPath:'',...videoReset});this.mediaManager?.releaseMotion?.()},
 stopInlineMedia(){this.inlineMediaSerial=(this.inlineMediaSerial||0)+1;this.inlineAudioScrubbing=false;this.inlineVideoScrubbing=false;this.pauseInlineVideo();this.mediaManager?.stopPlayback();this.mediaManager?.releaseMotion?.();this.setData({...data})},
 inlinePlaybackState(state){
  if(!visible(this)||!this.data.inlineAudioId||state.playingId!==this.data.inlineAudioId)return;
  const patch={};
  if(typeof state.playing==='boolean'){patch.audioPlaying=state.playing;patch.audioRequested=!!state.requested;patch.audioReelPlaying=state.playing&&!state.waiting&&!state.seeking&&!this.inlineAudioScrubbing}
  if('duration' in state){patch.audioSeekMax=seconds(state.duration);patch.audioDurationLabel=patch.audioSeekMax?stamp(patch.audioSeekMax):'--:--'}
  if(!this.inlineAudioScrubbing&&'currentTime' in state){patch.audioCurrentTime=seconds(state.currentTime);patch.audioProgress=seconds(state.duration)?Math.min(1000,Math.round(patch.audioCurrentTime/state.duration*1000)):0;patch.audioElapsedLabel=stamp(state.currentTime)}
  if(Object.keys(patch).length)this.setData(patch);
 }
};
