const base = require('../../utils/controller')('assistant');
const prompts = require('../../utils/youxin-start');
const books=require('../../utils/field-books');
const plans=require('../../utils/edition-library');
const design=require('../../utils/journal-design');
const preview = require('../../utils/edition-preview');
const dialogue = require('../../utils/dialogue')();
require('../../utils/appearance').registerPage(require('../../utils/ai-unread').withDialogueRead({ ...base, ...dialogue, data: { ...base.data, ...dialogue.data,composerFloor:0,loadingHistory:false,showTopics:false,showStories:false,chatWindowHeight:0,personalDirect:preview,stories:preview?prompts.stories:[],story:null,orderLineLabels:['暂不关联','行程 DIY','在地服务','跟团旅行'],dialogueStarters:['参考我以前的行程，推荐下一次出发','帮我找上次录过的海浪声','我想设计一段异地出发的行程'] },
 chooseJournal(){
  const saved=books.list(),arranged=plans.list(),rows=arranged.map(p=>({key:'plan-'+p.id,title:p.title,detail:(p.destinations||[]).join(' · ')||'行程安排',url:'/field/book?designPlan='+encodeURIComponent(p.id)}));
  for(const b of saved.filter(b=>!rows.some(r=>r.key==='plan-'+b.sourcePlanId)))rows.push({key:'book-'+b.id,title:b.title,detail:(b.places||[]).join(' · ')||'我的手账',url:'/field/book?id='+encodeURIComponent(b.id)+'&design=1'});
  const cache=require('../../utils/journey-offline')({api:require('../../utils/api'),getOwner:plans.scope});
  try{for(const j of cache.items('journey')){const id=j.local_id||j.id;if(!saved.some(b=>b.id===id||b.sourceJourneyId===id)&&!arranged.some(p=>p.source==='journey:'+id))rows.push({key:'journey-'+id,title:j.title,detail:j.destination||'我的行程',url:'/field/book?journey='+encodeURIComponent(id)+'&design=1'})}}finally{cache.dispose()}
  this.pickerOwner=plans.scope();this.setData({journalPicker:true,journalRows:rows,dialoguePanel:false});
 },
 closeJournal(){this.setData({journalPicker:false,journalRows:[]})},
 openJournalRow(e){if(plans.scope()!==this.pickerOwner)return this.closeJournal();const row=this.data.journalRows[Number(e.currentTarget.dataset.index)];if(row){this.closeJournal();wx.navigateTo({url:row.url})}},
 showStory(e){const story=this.data.stories.find(x=>x.id===e.currentTarget.dataset.id);if(story)this.setData({story,scrollTarget:'story-card'});},
 closeStory(){this.setData({story:null});},
 toggleTopics(){this.setData({showTopics:!this.data.showTopics});},
 toggleStories(){this.setData({showStories:!this.data.showStories,story:null});},
 composerLines(){if(this.data.busy||this.data.composerFloor)return;wx.createSelectorQuery().in(this).select('.chat-input').boundingClientRect(rect=>{if(rect&&!this.data.busy&&!this.data.composerFloor)this.inputRowHeight=rect.height;}).exec();},
 chatInput(e){if(this.data.busy)return;this.setData({composerFloor:0});dialogue.chatInput.call(this,e);},
 resumeDialogue(){if(this.historyReadTask)return this.historyReadTask;const ticket=this.historyReadTicket=(this.historyReadTicket||0)+1;this.setData({loadingHistory:true});const task=Promise.resolve().then(()=>dialogue.resumeDialogue.call(this)).finally(()=>{if(this.historyReadTask===task)this.historyReadTask=null;if(ticket===this.historyReadTicket)this.setData({loadingHistory:false});});this.historyReadTask=task;return task;},
 measureViewport(){const height=wx.getWindowInfo?.().windowHeight;if(height)this.setData({chatWindowHeight:height});},
 onResize(){if(!this.data.keyboardHeight)this.measureViewport();},
 useStory(){const story=this.data.story;if(story)this.setData({chatInput:story.question,story:null});},
 sendFromComposer(){if(!this.data.chatInput.trim()||this.data.busy)return;this.setData({showTopics:false,showStories:false,story:null});if(design.asksForJournal(this.data.chatInput))return this.chooseJournal();if(!getApp().globalData.token&&this.data.personalDirect)return this.openDirect();this.setData({composerFloor:this.inputRowHeight||56});return this.sendChat();},
 adopt(e){const m=this.data.messages[Number(e.currentTarget.dataset.index)];if(this.data.fromTrip&&m?.travelTurn&&m?.role==='assistant')prompts.adoptTravel(m.text);},
 openDirect(){getApp()._youxinDirectDraft=this.data.chatInput||'';wx.navigateTo({url:'/pages/companion/direct'+(this.data.fromTrip?'?trip=1':'')});},
 pickStarter(event){this.setData({chatInput:event.currentTarget.dataset.value,showTopics:false});},
 pickOrderLine(event){this.contextInput({currentTarget:{dataset:{key:'line'}},detail:{value:['','diy','service','tour'][Number(event.detail.value)]||''}});},
 onLoad(options) { this.measureViewport();this.options = options || {}; this.setData({fromTrip:options?.from==='custom-plan'});base.load.call(this);const draft=options?.from==='custom-plan'?prompts.takeDraft():null;this.resumeDialogue().finally(()=>{if(draft)this.setData({chatInput:draft});}); }, onShow() { this.measureViewport();if(this.data.journalPicker&&this.pickerOwner!==plans.scope())this.closeJournal();this.setData({signedInForChat:!!getApp().globalData.token}); if (this.dialogueIdentity)
        this.resumeDialogue(); }, onHide() { this.historyReadTask=null;this.historyReadTicket=(this.historyReadTicket||0)+1;this.setData({loadingHistory:false});this.stopStream();this.persistDialogue();this.setData({keyboardHeight:0}); }, onUnload() { if(this.data.fromTrip)prompts.closeTravel();this.stopStream();this.persistDialogue(); } }));

