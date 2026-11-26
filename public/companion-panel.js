const el=id=>document.getElementById(id);
let conversation=null,controller=null;
const notice=text=>{el('status').textContent=text};
async function api(path,method='GET',body){
 const response=await fetch('/api/v1'+path,{method,cache:'no-store',headers:{'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID?.()||String(Date.now())+Math.random(),'x-roamind-browser':'1'},...(body!==undefined?{body:JSON.stringify(body)}:{})});
 const data=await response.json();if(!response.ok)throw Error(data.error?.message||'服务不可用');return data;
}
function on(id,event,fn){el(id).addEventListener(event,async e=>{e.preventDefault();try{await fn(e);}catch(error){notice(error.name==='AbortError'?'生成已停止':error.message);}});}
async function refresh(){
 let me;try{me=await api('/me');}catch{el('identity').textContent='登录后可在不同设备打开自己的档案。';el('private').hidden=true;el('logout').hidden=true;notice('请选择登录或新建账号');return;}
 const s=await api('/companion/settings');el('private').hidden=false;el('logout').hidden=false;el('identity').textContent='当前账号 · '+me.customer.name;el('consent').elements.consent.checked=s.memory_consent;
 el('model').elements.provider.value=s.provider||'qwen';el('model').elements.model.value=s.model||'qwen-plus';el('modelState').textContent=s.has_key?'已加密保存。留空沿用当前凭据。':'还没有保存个人凭据。';el('model').elements.key.value='';
 const list=el('aliases');list.replaceChildren();for(const a of (await api('/companion/aliases')).items){const li=document.createElement('li'),del=document.createElement('button');li.textContent=a.alias+' → '+a.canonical;del.textContent='移除';del.onclick=async()=>{try{await api('/companion/aliases/'+encodeURIComponent(a.id),'DELETE',{});await refresh();}catch(e){notice(e.message)}};li.append(del);list.append(li);}
 notice('已读取当前账号设置');
}
on('account','submit',async e=>{const f=e.target.elements;await api(e.submitter?.name==='register'?'/auth/register':'/auth/login','POST',{username:f.username.value,password:f.password.value});f.password.value='';location.replace('/companion.html');});
on('logout','click',async()=>{await api('/auth/logout','POST',{});location.replace('/companion.html');});
on('consent','submit',async e=>{await api('/companion/settings','PUT',{memory_consent:e.target.elements.consent.checked});notice('授权已保存');});
on('alias','submit',async e=>{await api('/companion/aliases','PUT',Object.fromEntries(new FormData(e.target)));e.target.reset();await refresh();});
on('model','submit',async e=>{const f=e.target.elements;await api('/companion/settings','PUT',{provider:f.provider.value,model:f.model.value,...(f.key.value?{api_key:f.key.value}:{})});await refresh();notice('模型设置已保存');});
el('model').elements.provider.onchange=e=>{el('model').elements.model.value=e.target.value==='qwen'?'qwen-plus':'deepseek-flash';};
on('forget','click',async()=>{if(!confirm('移除当前保存的模型凭据？'))return;await api('/companion/settings','PUT',{remove_key:true});await refresh();});
on('verify','click',async()=>{notice('正在测试真实模型连接…');const r=await api('/companion/connection','POST',{});notice('连接成功 · '+r.model);});
on('lookup','submit',async e=>{const list=el('matches');list.replaceChildren();const r=await api('/companion/search?q='+encodeURIComponent(e.target.elements.query.value));for(const m of r.items){const li=document.createElement('li'),a=document.createElement('a');a.href='/#moment/'+encodeURIComponent(m.id);a.textContent=[m.local_date||'日期待定',m.text?.slice(0,60)||m.place?.name||m.emotion||'媒体片刻'].join(' · ');li.append(a);list.append(li);}notice(r.ambiguous_person?'请先确认同行者的称呼':r.items.length?'已找到 '+r.items.length+' 个候选片刻':'没有相符的原始记录');});
on('reflect','submit',async e=>{if(controller)return;controller=new AbortController();const current=controller;el('send').disabled=true;el('stop').disabled=false;el('reply').textContent='';
 try{if(!conversation)conversation=(await api('/ai/conversations','POST',{model_consent:true})).item.id;
 const r=await fetch('/api/v1/companion/stream',{method:'POST',headers:{'content-type':'application/json','idempotency-key':crypto.randomUUID?.()||String(Date.now())+Math.random()},body:JSON.stringify({conversation_id:conversation,message:e.target.elements.message.value}),signal:current.signal});
 if(!r.ok)throw Error((await r.json()).error?.message||'模型不可用');const reader=r.body.getReader(),decoder=new TextDecoder();let pending='',done=false;
 for(;;){const part=await reader.read();if(part.done)break;pending+=decoder.decode(part.value,{stream:true});const lines=pending.split('\n');pending=lines.pop();for(const l of lines.filter(Boolean)){const ev=JSON.parse(l);if(ev.error)throw Error(ev.error);if(ev.delta)el('reply').append(document.createTextNode(ev.delta));if(ev.done)done=true;}}
 if(!done)throw Error('连接中断，可以重新发送');notice('回复已保存在对话历史');}finally{controller=null;el('send').disabled=false;el('stop').disabled=true;}});
el('stop').onclick=()=>controller?.abort();
on('copy','click',async()=>{await navigator.clipboard.writeText(el('reply').textContent);notice('回复已复制');});
refresh().catch(e=>notice(e.message));

on('index','click',async()=>{el('index').disabled=true;let total=0;try{for(;;){const r=await api('/companion/index','POST',{});total+=r.indexed;notice('本机已索引 '+total+' 条片刻');if(!r.more)break;}}finally{el('index').disabled=false;}});

let mediaAfter="",mediaItems=[];
on('loadMedia','click',async()=>{const r=await api('/companion/media?after='+encodeURIComponent(mediaAfter));mediaItems.push(...r.items);mediaAfter=r.next||'';const f=el('mediaNote'),list=f.elements.asset;list.replaceChildren();for(const [i,a] of mediaItems.entries()){const o=document.createElement('option');o.value=i;o.textContent=[a.local_date||'日期待定',a.name||a.mime].join(' · ');list.append(o);}el('loadMedia').hidden=!r.next;el('loadMedia').textContent='继续读取附件';f.hidden=!mediaItems.length;list.onchange=()=>{f.elements.description.value=mediaItems[Number(list.value)]?.description||'';};list.onchange();if(!mediaItems.length)notice('还没有已同步的附件');});
on('suggestMedia','click',async()=>{const f=el('mediaNote').elements,a=mediaItems[Number(f.asset.value)];if(!confirm('将所选原始文件（可能含人像、声音、拍摄地点等元数据）发送至通义千问？供应商可能计费。生成的说明需由你确认保存。'))return;notice('正在识别选定原件…');const r=await api('/companion/media/suggest','POST',{moment_id:a.moment_id,media_id:a.media_id,confirm_original_to_qwen:true});f.description.value=r.draft;notice('请核对、修改后再保存说明');});
on('mediaNote','submit',async e=>{const f=e.target.elements,a=mediaItems[Number(f.asset.value)];await api('/companion/media/description','PUT',{moment_id:a.moment_id,media_id:a.media_id,description:f.description.value});a.description=f.description.value;notice('检索说明已更新');});