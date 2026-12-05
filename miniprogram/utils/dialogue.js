module.exports = (injected) => {
    const display = require('./assistant-display');
    const api = injected || require('./api');
    function sources(list) {
        const ids = Array.isArray(list) ? list.filter(x=>x?.type==='moment' && typeof x.id==='string' && x.id.length>0 && x.id.length<=160).map(x=>x.id) : [];
        return [...new Set(ids)].map((id,index)=>({id, label:'原始片刻 '+(index+1)}));
    }
    const initial = () => ({ conversationId: '', dialogueJourneyId:'', dialogueJourneyTitle:'',dialogueNewestJourney:'', dialogueHistoryOpen:false, keyboardHeight:0,streamMode:false,streaming:false,streamText:'', dialogueConsent: false, conversations: [], dialogueContext: { line: 'diy', order_id: '' }, dialogueNotice: '本地规则与已核验知识；未接入实时天气与开放信息。', welcomeText: (new Date().getHours()<12?'早。今天是准备出发，还是想找回走过的一段？':new Date().getHours()<18?'下午好。这一程，你想在哪里停留？':'晚上好。今天有什么想记下的，或者明天想往哪里走？'), messages: [], chatInput: '', dialogueSlots: {}, dialogueRecommendations: [], dialogueRecommendationNotice: '', dialogueScroll: 0, scrollTarget: '', dialoguePanel: false, error: '', busy: false });
    const identity = () => { const d = getApp().globalData; return { owner: d.customer?.id || '', token: d.token || '' }; }, same = (a, b) => a.owner === b.owner && a.token === b.token;
    const save = p => { if (!p.dialogueIdentity?.owner)
        return; try {
        wx.setStorageSync('youxin-dialogue-v2:' + p.dialogueIdentity.owner, { expires: Date.now() + 30 * 86400000, conversationId: p.data.conversationId, dialogueJourneyId:p.data.dialogueJourneyId, dialogueJourneyTitle:p.data.dialogueJourneyTitle,dialogueNewestJourney:p.data.dialogueNewestJourney, dialogueConsent: p.data.dialogueConsent, dialogueContext: p.data.dialogueContext, messages: p.data.messages.filter(x=>!x.sources?.length&&!x.transientModel), chatInput: p.data.chatInput, dialogueSlots: p.data.dialogueSlots, dialogueRecommendations: p.data.dialogueRecommendations, dialogueScroll: p.data.dialogueScroll, pending: p.pendingTurn });
    }
    catch { } };
    const check = p => { const current = identity(); if (p.dialogueIdentity && !same(p.dialogueIdentity, current)) {
        p.dialogueEpoch = (p.dialogueEpoch || 0) + 1;
        p.pendingTurn = null;
        p.setData(initial());
        p.dialogueLoaded = false;
        p.dialogueIdentity = current;
        try {
            const saved = wx.getStorageSync('youxin-dialogue-v2:' + current.owner);
            if (saved?.expires > Date.now()) {
                const { pending, expires, ...data } = saved;
                p.pendingTurn = pending;
                p.setData({...data,messages:(data.messages||[]).map(display.message)});
            }
        }
        catch { }
        return false;
    } p.dialogueIdentity = current; return true; };
    const ready = async (p) => { if (identity().owner)
        return identity(); if (!p.dialogueIdentityPromise)
        p.dialogueIdentityPromise = (async () => { if (!identity().token)
            throw Error('请在回忆页「更多」中的“账号与连接”登录后使用游心。'); const before = identity(); const me = await api.request('/me', 'GET', null, true, false); if (identity().token !== before.token)
            throw Error('账号已变化，请重新打开对话'); getApp().globalData.customer = me.customer; p.dialogueIdentity = identity(); return identity(); })().finally(() => { p.dialogueIdentityPromise = null; }); return p.dialogueIdentityPromise; };
    const valid = (p, who, epoch) => { if (!same(who, identity())) {
        check(p);
        return false;
    } return (p.dialogueEpoch || 0) === epoch; };
    return {
        data: initial(),
        toggleStreamMode(event){if(!this.data.busy)this.setData({streamMode:!!event.detail.value});},
        stopStream(){this.activeStream?.stop();this.activeStream=null;this.setData({streaming:false,streamText:''});},
        async sendStream({who,epoch,pending,message}) {
            if(this.aiPageHidden)throw Error('页面已切换，发言仍保留。');
            const validTurn=()=>!this.aiPageHidden&&valid(this,who,epoch)&&this.data.conversationId===conversation;
            const conversation=this.data.conversationId;
            this.setData({streaming:true,streamText:''});
            const stream=require('./companion-stream').start({
               base:getApp().globalData.apiBase,token:who.token,owner:who.owner,conversationId:conversation,
               key:pending.key,message,valid:validTurn,
               onDelta:text=>this.setData({streamText:text,scrollTarget:'dialogue-bottom'})
            });
            this.activeStream=stream;
            try{
             const answer=await stream.result;this.skipNextModelReload=true;
             if(!validTurn())return;
             this.pendingTurn=null;
             this.setData({messages:this.data.messages.map(x=>({...x,pending:false})).concat(display.message({role:'assistant',text:answer,transientModel:true,travelTurn:!!this.data.fromTrip})),chatInput:'',dialogueNotice:'本轮使用了已授权的模型。'});
            }finally{
             if(this.activeStream===stream){this.activeStream=null;if(validTurn())this.setData({streaming:false,streamText:''});}
            }
        },
        async consentChange(e){check(this);const who=identity(),epoch=this.dialogueEpoch||0,checked=!!e.detail.value;this.setData({dialogueConsent:checked});try{if(this.data.conversationId)await api.request('/ai/conversations/'+encodeURIComponent(this.data.conversationId)+'/consent','PATCH',{model_consent:checked},true,false,api.key());if(valid(this,who,epoch))save(this);}catch(error){if(valid(this,who,epoch))this.setData({dialogueConsent:!checked,error:error.message});}},
        toggleDialogueHistory(){this.setData({dialogueHistoryOpen:!this.data.dialogueHistoryOpen,dialoguePanel:false})},
        closeDialogueHistory(){this.setData({dialogueHistoryOpen:false})},
        dialogueKeyboard(e){this.setData({keyboardHeight:Math.max(0,Number(e.detail.height)||0),scrollTarget:'dialogue-bottom'})},
        async ensureJourneyConversation(){if(!this.data.dialogueJourneyId||this.data.conversationId)return;const who=await ready(this),epoch=this.dialogueEpoch||0;let journeyId=this.data.dialogueJourneyId;if(journeyId.startsWith('local_')){const offline=wx.getStorageSync('youxin:journey-offline:v1:'+who.owner);journeyId=offline?.mapping?.[journeyId];if(!journeyId)throw Error('旅程已保存在本机，请联网同步旅程后继续对话');}const r=await api.request('/ai/journey-conversation','POST',{journey_id:journeyId},true,false,api.key());if(!valid(this,who,epoch))return;this.setData({conversationId:r.item.id,dialogueJourneyId:journeyId,dialogueConsent:!!r.item.model_consent});save(this);},
        contextInput(e) { if (this.data.busy)
            return; this.pendingTurn = null; this.setData({ ['dialogueContext.' + e.currentTarget.dataset.key]: e.detail.value }); save(this); },
        chatInput(e) { check(this); this.setData({ chatInput: e.detail.value }); save(this); },
        dialogueScrolled(e) { this.setData({ dialogueScroll: e.detail.scrollTop, scrollTarget: '' }); save(this); },
        toggleDialoguePanel() { this.setData({ dialoguePanel: !this.data.dialoguePanel }); },
        persistDialogue() { check(this); save(this); },
        async resumeDialogue() { const prior = this.dialogueIdentity; check(this); if (!prior && this.dialogueIdentity.owner) {
            try {
                const saved = wx.getStorageSync('youxin-dialogue-v2:' + this.dialogueIdentity.owner);
                if (saved?.expires > Date.now()) {
                    const { pending, expires, ...data } = saved;
                    this.pendingTurn = pending;
                    this.setData({...data,messages:(data.messages||[]).map(display.message)});
                }
            }
            catch { }
        }
        if(this.options?.journey_id&&!this.journeyEntryHandled){this.journeyEntryHandled=true;this.dialogueEpoch=(this.dialogueEpoch||0)+1;this.pendingTurn=null;this.dialogueNew=true;this.dialogueLoaded=false;this.setData({conversationId:'',dialogueJourneyId:this.options.journey_id,dialogueJourneyTitle:'',dialogueConsent:false,messages:[],chatInput:'',dialogueSlots:{},dialogueRecommendations:[],error:''});save(this);}
        this.dialogueCheckJourney=true;if (!this.data.busy)
            await this.loadConversations(); },
        async loadConversations() { check(this); let who = identity(); const epoch = this.dialogueEpoch || 0, revision = this.dialogueRevision || 0; try {
            who = await ready(this);
            await this.ensureJourneyConversation();if(!valid(this,who,epoch))return;
            const r = await api.request('/ai/conversations', 'GET', null, true, false);
            if (!valid(this, who, epoch) || (this.dialogueRevision || 0) !== revision)
                return;
            this.setData({ conversations: r.items.map(x=>({...x,historyTitle:x.journey_title||(x.journey_id?'未命名旅程':'较早的对话'),historyLabel:x.slots?.destination||'旅行对话'})) });
            if(this.dialogueCheckJourney&&!this.data.busy&&!this.pendingTurn){const latest=r.items.filter(x=>x.journey_id&&x.created_at).sort((a,b)=>b.created_at.localeCompare(a.created_at))[0],selected=r.items.find(x=>x.id===this.data.conversationId);if(latest&&latest.id!==this.data.dialogueNewestJourney&&!this.options?.journey_id&&(!selected||latest.created_at>selected.created_at)){this.setData({conversationId:latest.id,chatInput:'',dialogueScroll:0});this.dialogueNew=false;}this.setData({dialogueNewestJourney:latest?.id||''});this.dialogueCheckJourney=false;}
            this.dialogueLoaded = true;
            if (!this.data.busy && !this.pendingTurn) {
                const selected = r.items.find(x => x.id === this.data.conversationId) || (!this.dialogueNew ? r.items[0] : null);
                if (selected)
                    await this.loadConversation(selected.id);
                else if(this.data.conversationId)this.setData({conversationId:'',messages:[],dialogueSlots:{},dialogueRecommendations:[],dialogueNotice:'原会话已删除或过期，未发送草稿仍保留。'});
            }
            save(this);
        }
        catch (e) {
            if (valid(this, who, epoch))
                this.setData({ error: '历史对话暂未加载：' + e.message });
        } },
        async loadConversation(id) { check(this); const who = identity(), epoch = this.dialogueEpoch || 0, revision = this.dialogueRevision || 0; const r = await api.request('/ai/conversations/' + encodeURIComponent(id), 'GET', null, true, false); if (!valid(this, who, epoch) || (this.dialogueRevision || 0) !== revision)
            return; this.setData({ conversationId: r.item.id, dialogueJourneyId:r.item.journey_id||'', dialogueJourneyTitle:this.data.conversations.find(x=>x.id===r.item.id)?.journey_title||'', dialogueConsent: !!r.item.model_consent, dialogueSlots: r.item.slots || {}, dialogueContext: { line: r.item.business_context?.line || 'diy', order_id: r.item.business_context?.id || '' }, messages: r.messages.map(x => display.message({ id: x.id, role: x.role, text: x.content, sources:sources(x.sources) })), dialogueNotice: r.item.model_consent ? '本会话允许已配置的国内模型处理最少必要字段。' : '本会话未授权外部模型，使用本地规则与已核验知识。' }); save(this); },
        async chooseConversation(e) { if (this.data.busy)
            return; const selected=e.currentTarget?.dataset?.id?this.data.conversations.find(x=>x.id===e.currentTarget.dataset.id):this.data.conversations[Number(e.detail.value)]; if (!selected)
            return; this.dialogueEpoch = (this.dialogueEpoch || 0) + 1; this.pendingTurn = null; this.setData({ chatInput: '', messages: [], error: '', dialogueScroll: 0, dialogueRecommendations: [],dialogueHistoryOpen:false }); try {
            await this.loadConversation(selected.id);
        }
        catch (e) {
            this.setData({ error: e.message });
        } },
        async newConversation() { if (this.data.busy)
            return; check(this); this.dialogueEpoch = (this.dialogueEpoch || 0) + 1; this.pendingTurn = null; this.dialogueNew = true; this.setData({ conversationId: '', dialogueJourneyId:'',dialogueJourneyTitle:'',dialogueHistoryOpen:false, dialogueConsent:false, messages: [], chatInput: '', dialogueSlots: {}, dialogueScroll: 0, dialogueRecommendations: [], error: '', dialoguePanel: false }); save(this); },
        async deleteConversation() { if (!this.data.conversationId || this.data.busy)
            return; const r = await new Promise(resolve => wx.showModal({ title: '删除当前会话', content: '会删除对话和模型授权记录，已建立的人工任务保留。', success: resolve })); if (!r.confirm)
            return; check(this); const who = identity(), epoch = this.dialogueEpoch || 0; this.setData({ busy: true, error: '' }); try {
            await api.request('/ai/conversations/' + encodeURIComponent(this.data.conversationId), 'DELETE', {}, true, false, api.key());
            if (!valid(this, who, epoch))
                return;
            this.setData({ busy: false, conversations: this.data.conversations.filter(x => x.id !== this.data.conversationId) });
            await this.newConversation();
        }
        catch (e) {
            if (valid(this, who, epoch))
                this.setData({ error: e.message });
        }
        finally {
            if (valid(this, who, epoch))
                this.setData({ busy: false });
        } },
        async sendChat() { if (!check(this))
            return; const message = (this.data.chatInput || '').trim(); if (!message || this.data.busy)
            return; let who = identity(); const epoch = this.dialogueEpoch || 0; this.dialogueRevision = (this.dialogueRevision || 0) + 1; const retry = this.pendingTurn?.message === message ? this.pendingTurn : null, pending = retry || { message, key: api.key() }; this.pendingTurn = pending; this.setData({ busy: true, error: '', chatInput: message, scrollTarget: 'dialogue-bottom', messages: retry ? this.data.messages : this.data.messages.concat({ role: 'user', text: message, pending: true }) }); save(this); try {
            who = await ready(this);
            if (!valid(this, who, epoch))
                return;
            await this.ensureJourneyConversation();if(!valid(this,who,epoch))return;
            if (!this.data.conversationId) {
                const r = await api.request('/ai/conversations', 'POST', { model_consent: this.data.dialogueConsent === true }, true, false, pending.key + '-conversation');
                if (!valid(this, who, epoch))
                    return;
                this.setData({ conversationId: r.item.id, conversations: [{...r.item,historyTitle:r.item.journey_title||(r.item.journey_id?'未命名旅程':'较早的对话'),historyLabel:r.item.slots?.destination||'旅行对话'}, ...this.data.conversations] });
                this.dialogueNew = false;
            }
            if(this.data.dialogueConsent&&!/帮我找|找回|我以前录|找上次|退款|订单状态/.test(message)&&(this.data.streamMode||/推荐|怎么安排|交通衔接|交通方式|故事|舍不得|散步|独处|不想.*赶路/.test(message))){await this.sendStream({who,epoch,pending,message});return;}
            const ctx = this.data.dialogueContext, body = { conversation_id: this.data.conversationId, message, ...(ctx.order_id ? { line: ctx.line || 'diy', order_id: ctx.order_id } : {}) }, r = await api.request('/ai/dialogue', 'POST', body, true, false, pending.key);
            if (!valid(this, who, epoch))
                return;
            this.pendingTurn = null;
            this.dialogueLoaded = true;
            if(this.data.fromTrip)this.skipNextModelReload=true;
            this.setData({ messages: this.data.messages.map(x => ({ ...x, pending: false })).concat(display.message({ role: 'assistant', text: r.answer,travelTurn:!!this.data.fromTrip, sources:sources(r.sources) })), chatInput: this.data.chatInput === message ? '' : this.data.chatInput, dialogueSlots: r.slots || {}, dialogueRecommendations: [], dialogueRecommendationNotice: '', scrollTarget: 'dialogue-bottom', dialogueNotice: r.model_used ? '本轮使用了已授权的国内模型辅助整理。' : '本轮未调用外部模型，使用本地规则与已核验知识。' });
        }
        catch (e) {
            if (valid(this, who, epoch))
                this.setData({ error: e.message + '。内容已保留，可重试。' });
        }
        finally {
            if (valid(this, who, epoch)) {
                this.setData({ busy: false });
                save(this);
            }
        } },
        async dialogueRecommend() { if (this.data.busy)
            return; check(this); const who = identity(), epoch = this.dialogueEpoch || 0, v = this.data.dialogueSlots; if (!v.destination) {
            this.setData({ error: '先告诉我想去哪里，再查找相关服务。' });
            return;
        } this.setData({ dialogueRecommendationNotice: '正在查询已核验服务…' }); try {
            const r = await api.request('/ai/recommendations', 'POST', { destination: v.destination, date: v.start_date, end_date: v.end_date, people: v.people || 1, interests: v.interests || [], product_line: v.start_date ? 'all' : 'diy', budget_cents: v.budget_cents == null ? undefined : Math.round(v.budget_cents / (v.people || 1)), model_consent: false }, true, false, api.key());
            if (!valid(this, who, epoch))
                return;
            this.setData({ dialogueRecommendations: r.items.slice(0, 2).map(x => ({ ...x, sourceText: x.tour_product_id ? '游心 · 跟团线路' : '游心 · 已核验资源' })), dialogueRecommendationNotice: r.message || '价格与档期需核实，预约和付款由你确认。' });
            save(this);
        }
        catch (e) {
            if (valid(this, who, epoch))
                this.setData({ dialogueRecommendationNotice: '暂时无法查询服务：' + e.message });
        } },
        dialogueService(e) { if (!check(this))
            return; const item = this.data.dialogueRecommendations[Number(e?.currentTarget?.dataset?.index)], v = this.data.dialogueSlots, interest = (v.interests || []).join(' '); save(this); if (item?.tour_product_id) {
            wx.navigateTo({ url: '/pages/tours/tours?mode=detail&id=' + encodeURIComponent(item.tour_product_id) });
            return;
        } const fields = { destination: v.destination || '', service_date: v.start_date || '', date_end: v.end_date || '', people: v.people || 1, budget_cents: v.budget_cents ?? null, description: this.data.messages.filter(x => x.role === 'user').slice(-3).map(x => x.text).join('\n'), service_type: /包车/.test(interest) ? 'charter' : /接送/.test(interest) ? 'transfer' : /住宿/.test(interest) ? 'stay' : /摄影|旅拍/.test(interest) ? 'photo' : 'experience', ...(item?.sku_id ? { preferred_sku_id: item.sku_id } : {}) }; wx.setStorageSync('youxin-dialogue-service', { owner: this.dialogueIdentity.owner, fields }); wx.navigateTo({ url: '/pages/services/services?mode=request&from=assistant' + (item?.sku_id ? '&sku_id=' + encodeURIComponent(item.sku_id) : '') }); },
        openMomentSource(event) {
            const id=event.currentTarget.dataset.id;
            if(!this.dialogueIdentity || !same(identity(),this.dialogueIdentity) || !this.data.messages.some(x=>x.role==='assistant'&&x.sources?.some(s=>s.id===id)))return;
            wx.navigateTo({url:'/pages/journey-record/journey-record?moment_id='+encodeURIComponent(id)});
        },
        backDialogue() { save(this); wx.navigateBack({ delta: 1, fail: () => wx.switchTab({ url: '/pages/journey/journey' }) }); }
    };
};

