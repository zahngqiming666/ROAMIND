const base = require('../../utils/controller')('assistant');
const dialogue = require('../../utils/dialogue')();
require('../../utils/appearance').registerPage(require('../../utils/ai-unread').withDialogueRead({ ...base, ...dialogue, data: { ...base.data, ...dialogue.data }, onLoad(options) { this.options = options || {}; base.load.call(this); this.resumeDialogue(); }, onShow() { if (this.dialogueIdentity)
        this.resumeDialogue(); }, onHide() { this.stopStream();this.persistDialogue(); }, onUnload() { this.stopStream();this.persistDialogue(); } }));
