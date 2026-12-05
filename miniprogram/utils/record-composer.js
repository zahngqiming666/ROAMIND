// Full-screen capture UI. Native IME appearance remains controlled by WeChat.
const pad=n=>String(n).padStart(2,'0');
function localStamp(d){return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());}
function clockData(value){const d=new Date(value||Date.now()),now=new Date();return {recordDay:pad(d.getDate()),recordMonth:d.getFullYear()+'.'+pad(d.getMonth()+1),recordWeek:'周'+'日一二三四五六'[d.getDay()],recordClock:pad(d.getHours())+':'+pad(d.getMinutes()),clockDate:localStamp(d),clockMax:localStamp(now),clockMin:localStamp(new Date(now.getTime()-7*86400000))};}
function withRecordComposer(base){return {...base,data:{...base.data,composerFocus:false,keyboardHeight:0,composerViewport:760,composerDetails:false},
 toggleClock(){if(!this.draft)return;const now=new Date(),saved=new Date(this.data.form.occurred_at||now),v=clockData(+saved>=+now-7*86400000&&+saved<=+now?saved:now);
  const days=[];for(let i=0;i<8;i++){const d=new Date(now);d.setDate(now.getDate()-i);days.push({id:localStamp(d),label:(i===0?'今天':i===1?'昨天':'周'+'日一二三四五六'[d.getDay()])+' '+(d.getMonth()+1)+'/'+d.getDate()});}
  this.setData({clockOpen:!this.data.clockOpen,clockDays:days,draftDay:v.clockDate,draftHour:v.recordClock.slice(0,2),draftMinute:v.recordClock.slice(3),clockError:''});},
 selectClockDay(e){this.setData({draftDay:e.currentTarget.dataset.day,clockError:''})},
 clockField(e){this.setData({[e.currentTarget.dataset.field]:e.detail.value,clockError:''})},
 applyClock(){const {draftDay,draftHour,draftMinute}=this.data,clock=pad(draftHour)+':'+pad(draftMinute),stamp=+new Date(draftDay+'T'+clock+':00'),now=Date.now();
  if(!/^\d{1,2}$/.test(draftHour)||!/^\d{1,2}$/.test(draftMinute)||+draftHour>23||+draftMinute>59||!Number.isFinite(stamp)||stamp>now||stamp<now-7*86400000)return this.setData({clockError:'请选择最近七天内、截至现在的有效时间。'});
  this.setData({clockDate:draftDay});this.pickClock({currentTarget:{dataset:{part:'time'}},detail:{value:clock}});this.setData({clockOpen:false});},
 pickClock(e){if(!this.draft)return;const day=e.currentTarget.dataset.part==='date'?e.detail.value:this.data.clockDate,clock=e.currentTarget.dataset.part==='time'?e.detail.value:this.data.recordClock;
  const stamp=new Date(day+'T'+clock+':00'),now=Date.now();if(!Number.isFinite(+stamp)||+stamp>now||+stamp<now-7*86400000){this.setData({error:'请选择过去七天内的时间'});return;}
  this.draft.manualClock=true;this.setData({...clockData(stamp),'form.time_precision':'exact','form.occurred_at':stamp.toISOString(),'form.local_date':day,error:''});this.input({currentTarget:{dataset:{field:'occurred_at'}},detail:{value:stamp.toISOString()}});},
 fieldDrafts(){const d=wx.getStorageSync(this.draftKey());const options=[d,...(d?.parked||[])].filter(x=>x?.owner===this.data.accountId&&x.kind==='moment');if(!options.length){wx.showToast({title:'当前没有草稿',icon:'none'});return;}wx.showActionSheet({itemList:options.slice(0,6).map(x=>(x.form?.text||'未命名片刻').slice(0,20)),success:r=>{if(this.draft)this.persistDraft();const selected=options[r.tapIndex];if(!selected)return;const now=wx.getStorageSync(this.draftKey());const parked=[now,...(now?.parked||[])].filter(x=>x&&x.clientId!==selected.clientId).map(({parked,...rest})=>rest);wx.setStorageSync(this.draftKey(),{...selected,parked});this.restoreDraft();}});},
 fieldCreateTrip(){if(this.draft)this.persistDraft();wx.navigateTo({url:'/field/book?create=1&kind=journey&record=1'});},fieldRecordVoice(){return this.data.recording?this.stopRecording():this.startRecording();},
 pickFieldMedia(e){const kind=e.currentTarget.dataset.kind;wx.showActionSheet({itemList:kind==='image'?['拍照','从相册选照片或视频']:['拍摄视频','从相册选照片或视频'],success:r=>this.chooseMedia({currentTarget:{dataset:{kind:r.tapIndex===0?kind:'mixed',source:r.tapIndex===0?'camera':'album'}}})});},
 onLoad(options={}){const now=new Date();this.setData({recordDay:String(now.getDate()).padStart(2,'0'),recordMonth:now.getFullYear()+'.'+String(now.getMonth()+1).padStart(2,'0'),recordWeek:'周'+'日一二三四五六'[now.getDay()],recordClock:String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0')});this.captureOptions=options;const info=wx.getWindowInfo?.()||{};this.setData({composerViewport:Math.max(320,Number(info.windowHeight)||760)});this.captureKeyboardListener=event=>this.composerKeyboardChanged({detail:event});wx.onKeyboardHeightChange?.(this.captureKeyboardListener);return base.onLoad?.call(this,options)},
 async onShow(){const result=await base.onShow?.call(this);if(this.data.view==='moment-form')this.setData({composerFocus:false});return result},
 onHide(){this.setData({composerFocus:false,keyboardHeight:0});return base.onHide?.call(this)},
 onUnload(){wx.offKeyboardHeightChange?.(this.captureKeyboardListener);return base.onUnload?.call(this)},
 startDraft(...args){const result=base.startDraft.apply(this,args);if(this.data.view==='moment-form')this.setData({composerFocus:false,keyboardHeight:0,composerDetails:!!this.data.editing,clockOpen:false,...clockData(this.data.form.occurred_at)});return result},
 restoreDraft(...args){const result=base.restoreDraft.apply(this,args);if(this.data.view==='moment-form')this.setData({composerFocus:false,keyboardHeight:0,composerDetails:!!this.data.editing,clockOpen:false,...clockData(this.data.form.occurred_at)});return result},
 composerKeyboardChanged(event){const height=Math.max(0,Math.min(Number(event.detail?.height)||0,this.data.composerViewport-160));this.setData({keyboardHeight:height})},
 composerBlur(){this.setData({composerFocus:false})},
 toggleComposerDetails(){wx.hideKeyboard?.();this.setData({composerDetails:!this.data.composerDetails,composerFocus:false,keyboardHeight:0})},
 async chooseMedia(event){this.setData({composerFocus:false});wx.hideKeyboard?.();return base.chooseMedia.call(this,event)},
 async startRecording(){this.setData({composerFocus:false});wx.hideKeyboard?.();return base.startRecording.call(this)},
 openRecordHistory(){if(this.draft)this.persistDraft();this.setData({composerFocus:false});wx.hideKeyboard?.();wx.navigateTo({url:'/pages/record-history/record-history'})},
 async closeComposer(){if(this.data.busy)return;this.cancelCaptureLocation();if(this.draft)this.persistDraft();this.setData({composerFocus:false,keyboardHeight:0});wx.hideKeyboard?.();if(this.captureOptions?.compose==='1'){wx.navigateBack({delta:1,fail:()=>wx.switchTab({url:'/pages/journey/journey'})});return}return base.closeComposer.call(this)},
 async finishLocalSave(...args){const owner=this.data.accountId,result=await base.finishLocalSave.apply(this,args);if(args[0]==='moment'&&this.captureOptions?.compose==='1'&&!this.draft&&owner===this.data.accountId&&!this.isHidden){wx.hideKeyboard?.();wx.showToast?.({title:this.data.notice||'已保存，仅自己可见',icon:'none'});wx.navigateBack({delta:1,fail:()=>wx.switchTab({url:'/pages/journey/journey'})})}return result}
}}
module.exports={withRecordComposer};
