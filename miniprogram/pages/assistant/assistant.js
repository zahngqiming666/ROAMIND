const base = require('../../utils/controller')('assistant');
const prompts = require('../../utils/youxin-start');
const preview = require('../../utils/edition-preview');
const dialogue = require('../../utils/dialogue')();
require('../../utils/appearance').registerPage(require('../../utils/ai-unread').withDialogueRead({ ...base, ...dialogue, data: { ...base.data, ...dialogue.data,personalDirect:preview,stories:preview?prompts.stories:[],story:null,orderLineLabels:['暂不关联','定制行程','在地服务','跟团旅行'],dialogueStarters:['参考我以前的行程，推荐下一次出发','帮我找上次录过的海浪声','我想设计一段异地出发的行程'] },
 showStory(e){const story=this.data.stories.find(x=>x.id===e.currentTarget.dataset.id);if(story)this.setData({story,scrollTarget:'story-card'});},
 closeStory(){this.setData({story:null});},
 useStory(){const story=this.data.story;if(story)this.setData({chatInput:story.question,story:null});},
 openDirect(){getApp()._youxinDirectDraft=this.data.chatInput||'';wx.navigateTo({url:'/pages/companion/direct'});},
 pickStarter(event){this.setData({chatInput:event.currentTarget.dataset.value});},
 pickOrderLine(event){this.contextInput({currentTarget:{dataset:{key:'line'}},detail:{value:['','diy','service','tour'][Number(event.detail.value)]||''}});},
 onLoad(options) { this.options = options || {}; base.load.call(this);const draft=options?.from==='custom-plan'?prompts.takeDraft():null;this.resumeDialogue().finally(()=>{if(draft)this.setData({chatInput:draft});}); }, onShow() { this.setData({signedInForChat:!!getApp().globalData.token}); if (this.dialogueIdentity)
        this.resumeDialogue(); }, onHide() { this.stopStream();this.persistDialogue(); }, onUnload() { this.stopStream();this.persistDialogue(); } }));
