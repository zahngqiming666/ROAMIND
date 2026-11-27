const base = require('../../utils/controller')('assistant');
const dialogue = require('../../utils/dialogue')();
require('../../utils/appearance').registerPage(require('../../utils/ai-unread').withDialogueRead({ ...base, ...dialogue, data: { ...base.data, ...dialogue.data,orderLineLabels:['暂不关联','定制行程','在地服务','跟团旅行'],dialogueStarters:['帮我规划一个悠闲的周末','我想找适合家人的旅行','帮我整理这次出发前的准备'] },
 pickStarter(event){this.setData({chatInput:event.currentTarget.dataset.value});},
 pickOrderLine(event){this.contextInput({currentTarget:{dataset:{key:'line'}},detail:{value:['','diy','service','tour'][Number(event.detail.value)]||''}});},
 onLoad(options) { this.options = options || {}; base.load.call(this); this.resumeDialogue(); }, onShow() { this.setData({signedInForChat:!!getApp().globalData.token}); if (this.dialogueIdentity)
        this.resumeDialogue(); }, onHide() { this.stopStream();this.persistDialogue(); }, onUnload() { this.stopStream();this.persistDialogue(); } }));
