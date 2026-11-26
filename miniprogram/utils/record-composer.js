// Full-screen capture UI. Native IME appearance remains controlled by WeChat.
function withRecordComposer(base){return {...base,data:{...base.data,composerFocus:false,keyboardHeight:0,composerViewport:760,composerDetails:false},
 onLoad(options={}){this.captureOptions=options;const info=wx.getWindowInfo?.()||{};this.setData({composerViewport:Math.max(320,Number(info.windowHeight)||760)});this.captureKeyboardListener=event=>this.composerKeyboardChanged({detail:event});wx.onKeyboardHeightChange?.(this.captureKeyboardListener);return base.onLoad?.call(this,options)},
 async onShow(){const result=await base.onShow?.call(this);if(this.data.view==='moment-form')this.setData({composerFocus:true});return result},
 onHide(){this.setData({composerFocus:false,keyboardHeight:0});return base.onHide?.call(this)},
 onUnload(){wx.offKeyboardHeightChange?.(this.captureKeyboardListener);return base.onUnload?.call(this)},
 startDraft(...args){const result=base.startDraft.apply(this,args);if(this.data.view==='moment-form')this.setData({composerFocus:true,keyboardHeight:0,composerDetails:!!this.data.editing});return result},
 restoreDraft(...args){const result=base.restoreDraft.apply(this,args);if(this.data.view==='moment-form')this.setData({composerFocus:true,keyboardHeight:0,composerDetails:!!this.data.editing});return result},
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
