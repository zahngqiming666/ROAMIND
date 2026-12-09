/* Capture remains available without any account, connection or model. */
window.ClientMomentSync=(()=>{
 const disk=JourneyOfflineCore.createOfflineStore(),views=new Set();
 let model=null,modelScope='',started=false,syncTimer=null,paintTimer=null,paintEpoch=0,issue='';
 const identity=()=>Client.profile();
 const scope=()=>JSON.stringify([Client.origin||'',identity().owner||'',!!identity().signed,!!identity().demo,!!identity().demoSigned,!!identity().preview]);
 const record=id=>store.moments.find(row=>row.id===id);
 const error=value=>{const match=/^HTTP (\d{3})\b/.exec(value.message||'');if(match)value.status=Number(match[1]);return value};
 async function readBlob(key){const database=await db();return new Promise((resolve,reject)=>{const request=database.transaction('clips').objectStore('clips').get(key);request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(new Error('无法读取本机附件，请释放设备空间后重试'))})}
 function current(){
  const key=scope();if(model&&modelScope===key)return model;
  model?.dispose();modelScope=key;issue='';
  model=ClientMomentSyncModel.createMomentSync({core:JourneyOfflineCore,store:disk,getIdentity:identity,
   api:async(path,method='GET',body,operation)=>{try{return await Client.api(path,method==='GET'?null:body,operation)}catch(value){throw error(value)}},
   upload:async(...args)=>{try{return await Client.upload(...args)}catch(value){throw error(value)}},
   readBlob,linkedJourney:id=>window.ClientFolio?.linkedJourney(id)||'',
   digest:clusters=>{if(!window.MomentJournal?.digest)throw new Error('文字整理服务暂不可用，请稍后重试');return MomentJournal.digest(clusters)},
   onChange:repaint
  });
  return model;
 }
 function repaint(){const epoch=++paintEpoch;clearTimeout(paintTimer);paintTimer=setTimeout(async()=>{
  const target=model;try{const state=await current().status();if(model!==target||epoch!==paintEpoch)return;for(const view of [...views]){if(!view.host.isConnected){views.delete(view);continue}view.paint(state)}}catch(value){if(epoch!==paintEpoch)return;issue=value.message;for(const view of [...views])if(view.host.isConnected)view.failure(issue)}
 },25)}
 function schedule(){clearTimeout(syncTimer);syncTimer=setTimeout(()=>{void flush()},150)}
 async function flush(retry=false){try{await current().flush({retry:retry===true})}catch(value){issue=value.message}repaint()}
 async function saved(event){const value=event.detail?.record;if(!value||value.id!==event.detail?.id)return;try{await current().accept(value);issue='';schedule()}catch(value){issue='原片刻已留在本机，但未能保存备份队列。'+value.message;toast(issue,undefined,'warning');repaint()}}
 function start(){if(started)return;started=true;current().ready.then(schedule).catch(value=>{issue=value.message;repaint()});window.addEventListener('roamind:moment-saved',saved);window.addEventListener('online',schedule);window.addEventListener('focus',schedule);window.addEventListener('roamind:folio-link-changed',schedule);window.addEventListener('roamind:signed-in',()=>{current();schedule()});document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule()});window.addEventListener('pagehide',()=>{clearTimeout(syncTimer);clearTimeout(paintTimer);model?.dispose();model=null;modelScope=''});window.addEventListener('pageshow',event=>{if(event.persisted){current();schedule()}})}
 function observe(host,paint,failure){for(const view of [...views])if(!view.host.isConnected||view.host===host)views.delete(view);views.add({host,paint,failure});repaint()}
 const cloudText=(job,state)=>{
  if(!job)return '只在本机';
  const names={local:'只在本机',unconfigured:'只在本机 · 尚未连接账号服务',paused:'已留在本机 · 备份已暂停',blocked:'已留在本机 · 需要处理',pending:state.online?'等待备份':'已留在本机 · 联网后继续',attachments:'文字已保留 · 附件待备份',synced:'已备份到当前账号',conflict:'本机与云端版本需要核对',invalid:'云端权限已失效 · 本机原文仍在'};
  return names[job.cloudStatus]||'已留在本机 · 等待备份';
 };
 const aiText=job=>({local:'尚未交给 AI 整理',unconfigured:'文字整理等待服务连接',paused:'文字整理已暂停',queued:'文字整理排队中',sending:'正在整理文字',ready:'文字整理已备好',failed:'文字整理未完成','needs-model':'等待模型配置 · 保存 Key 后可重试','needs-text':'尚无正文或转写文字，原录音只保留在本机'}[job?.aiStatus||'local']);
 function settings(dialog){
  if(dialog.querySelector('.ms-settings'))return;
  const host=document.createElement('section');host.className='ms-settings';host.setAttribute('aria-labelledby','msSettingsTitle');
  host.innerHTML='<h3 id="msSettingsTitle">片刻备份与整理</h3><p class="ms-caption">片刻先保存在本机。你可以分别开启备份和文字整理。</p><div class="ms-toggle"><div><b id="msCloudLabel">新片刻自动备份</b><p id="msCloudDesc">将新片刻的正文、地点和原附件备份至当前账号。私密片刻仅自己可见；同行片刻跟随已关联的旅程。</p></div><button type="button" role="switch" aria-checked="false" aria-labelledby="msCloudLabel" aria-describedby="msCloudDesc" data-ms-cloud><i></i></button></div><div class="ms-toggle"><div><b id="msAILabel">新片刻文字交给 AI 整理</b><p id="msAIDesc">只发送正文片段、地点文字和已有转写，不发送原照片、录音或视频。整理稿单独保存，由你决定是否做成手账。</p></div><button type="button" role="switch" aria-checked="false" aria-labelledby="msAILabel" aria-describedby="msAIDesc" data-ms-ai><i></i></button></div><p class="ms-caption">已有片刻可在详情单独加入。关闭开关会暂停未发送的任务，已发送的备份不会被删除。</p><p class="ms-status" data-ms-status role="status" aria-live="polite"></p><div class="ms-actions"><button type="button" data-ms-retry>继续处理</button></div>';
  const body=dialog.querySelector('.js-body')||dialog;body.insertBefore(host,body.querySelector('footer'));
  const status=host.querySelector('[data-ms-status]');
  for(const lane of ['cloud','ai']){const button=host.querySelector('[data-ms-'+lane+']');button.onclick=async()=>{button.disabled=true;try{const target=current(),state=await target.status();await target.setPreferences({[lane]:!state.preferences[lane]});issue='';schedule()}catch(value){status.textContent=value.message}finally{button.disabled=false;repaint()}}}
  host.querySelector('[data-ms-retry]').onclick=()=>flush(true);
  observe(host,state=>{
   for(const lane of ['cloud','ai'])host.querySelector('[data-ms-'+lane+']').setAttribute('aria-checked',String(state.preferences[lane]));
   const pending=state.jobs.filter(job=>job.cloudConsent&&!['synced','local'].includes(job.cloudStatus)).length,ai=state.jobs.filter(job=>job.aiConsent&&!['ready','local','needs-text'].includes(job.aiStatus)).length;
   status.textContent=issue||state.error||(!state.serviceReady&&!state.aiReady?'尚未连接账号服务。所有原片刻继续保存在本机。':state.queue.auth_required?'登录已失效，请重新连接原账号；原片刻仍在本机。':!state.online?'当前离线，已授权的任务联网后继续。':state.busy?'正在处理已授权的任务…':pending||ai?`${pending} 条片刻待备份 · ${ai} 条文字待整理${!state.serviceReady?'；云端备份需连接账号，文字可使用本机模型。':''}`:'没有待处理的任务。');
   host.querySelector('[data-ms-retry]').disabled=state.busy||!state.online||!(state.serviceReady&&state.preferences.cloud||state.aiReady&&state.preferences.ai);
  },message=>{status.textContent=message});
 }
 function attach(parent,id){
  if(parent.querySelector('.ms-moment'))return;
  const host=document.createElement('section');host.className='ms-moment';host.setAttribute('aria-label','片刻备份与整理');
  host.innerHTML='<div class="ms-moment-title"><b>这段记忆，先留在本机</b><span data-ms-privacy></span></div><p class="ms-status" data-ms-status role="status" aria-live="polite"></p><p class="ms-ai-status" data-ms-ai-status></p><p class="ms-error" data-ms-error></p><blockquote data-ms-summary hidden></blockquote><div class="ms-actions"><button type="button" data-ms-backup>备份设置</button><button type="button" data-ms-digest>文字整理设置</button><button type="button" data-ms-retry hidden>重试</button><button type="button" data-ms-copy hidden>另存为私密副本</button></div>';
  parent.append(host);let latest;
  const status=host.querySelector('[data-ms-status]');
  async function authorize(lane){
   if(!latest?.preferences[lane]){window.JournalStorage?.settings();return}
   const source=record(id);if(!source){status.textContent='这条片刻已不在本机';return}
   try{await current().accept(source,{[lane]:true,capture:false});issue='';schedule()}catch(value){status.textContent=value.message}
  }
  host.querySelector('[data-ms-backup]').onclick=()=>authorize('cloud');host.querySelector('[data-ms-digest]').onclick=()=>authorize('ai');host.querySelector('[data-ms-retry]').onclick=()=>flush(true);
  host.querySelector('[data-ms-copy]').onclick=async()=>{try{await current().resolve(id,'copy');schedule()}catch(value){status.textContent=value.message}};
  observe(host,state=>{
   latest=state;const job=state.jobs.find(job=>job.id===id),source=record(id);
   status.textContent=issue||cloudText(job,state);host.querySelector('[data-ms-ai-status]').textContent=aiText(job);
   host.querySelector('[data-ms-privacy]').textContent=(source?.visibility||'private')==='members'?'所选旅程同行可见':'仅自己可见';
   host.querySelector('[data-ms-error]').textContent=[job?.error,job?.aiError].filter(Boolean).join('；');
   const summary=host.querySelector('[data-ms-summary]');summary.hidden=!job?.aiSummary;summary.textContent=job?.aiSummary?['整理稿 · 原文不变',job.aiSummary.caption,...['place','weather','emotion'].map(key=>job.aiSummary[key])].filter(Boolean).join('\n'):'';
   const backup=host.querySelector('[data-ms-backup]'),ai=host.querySelector('[data-ms-digest]');
   backup.textContent=state.preferences.cloud?(job?.cloudConsent?'备份已加入':'备份这条片刻'):'备份设置';backup.disabled=state.preferences.cloud&&!!job?.cloudConsent;
   ai.textContent=state.preferences.ai?(job?.aiConsent?'文字已加入整理':'整理这条文字'):'文字整理设置';ai.disabled=state.preferences.ai&&!!job?.aiConsent;
   const retry=host.querySelector('[data-ms-retry]');retry.hidden=!job?.error&&!job?.aiError;retry.disabled=state.busy||!state.online||!(state.serviceReady&&state.preferences.cloud||state.aiReady&&state.preferences.ai);
   host.querySelector('[data-ms-copy]').hidden=job?.cloudStatus!=='conflict';
  },message=>{status.textContent=message});
 }
 return {start,settings,attach,flush,async status(){return current().status()},async get(id){return (await current().status()).jobs.find(job=>job.id===id)||null}};
})();
