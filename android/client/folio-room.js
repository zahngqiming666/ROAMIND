window.ClientFolio=(()=>{
 let session,dir,view,ticket=0,host,feedback,watch;
 const esc=v=>clean(v??'');
 function message(err){if(feedback?.isConnected)feedback.textContent=err?.message||String(err);}
 function panel(title,html,bind){
  clearInterval(watch);
  openSheet(title,'<section class="client-form cf-room">'+html+'<p data-msg role="status"></p></section>',root=>{
   host=root.querySelector('.cf-room');feedback=host.querySelector('[data-msg]');bind(host);
  });
 }
 function click(root,selector,work){for(const el of root.querySelectorAll(selector))el.onclick=async()=>{if(el.disabled)return;el.disabled=true;try{await work(el)}catch(e){message(e)}finally{el.disabled=false}};}
 async function directory(){const mark=++ticket;const result=await session.list();if(mark!==ticket)return;dir=result;
  panel('共同行程','<p>'+ (dir.demo?'同行示例 · 本机保存':'我的邀请编号　'+esc(dir.me))+'</p>'+
   dir.invitations.map((i,k)=>'<button data-inv="'+k+'">接受「'+esc(i.journey_title||'旅行')+'」邀请</button>').join('')+
   dir.journeys.map(j=>'<button data-id="'+esc(j.id)+'">'+esc(j.title)+'　›</button>').join('')+
   '<form><label>新行程名称<input maxlength="60" required></label><button>创建共同行程</button></form>',h=>{
   click(h,'[data-id]',b=>room(b.dataset.id));click(h,'[data-inv]',async b=>{await session.join(dir.invitations[+b.dataset.inv]);await directory()});
   h.querySelector('form').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button');if(b.disabled)return;b.disabled=true;try{const id=await session.create(e.target.querySelector('input').value);dir=await session.list();await room(id)}catch(err){message(err)}finally{b.disabled=false}};
  });
 }
 async function room(id,owner,updated){const mark=++ticket,state=updated||await session.open(id,owner);if(mark!==ticket)return;view=state;
  const {pending,leaves,members}=view;
  const pendingRows=pending.map((m,i)=>'<label class="cf-source"><span><small>'+esc(m.author_name)+'　'+esc(m.local_date)+'</small>'+esc(m.text||'同行影像')+'</span><input type="checkbox" name="moment" value="'+i+'"></label>').join('');
  const media=l=>l.show_media===0?'':(l.media||[]).map(m=>{const src='/remote-media/'+encodeURIComponent('/api/v1/journey-media/'+m.id+'/content');return m.kind==='image'?'<img src="'+src+'" alt="同行照片" style="max-width:100%">':m.kind==='video'?'<video controls playsinline preload="none" style="width:100%" src="'+src+'"></video>':'<audio controls preload="none" src="'+src+'"></audio>';}).join('');
  const cards=leaves.map((l,i)=>'<div><button class="cf-leaf cf-'+esc(l.layout)+'" data-leaf="'+i+'"><small>'+esc(l.author_name)+'　'+esc(l.local_date)+'</small><strong>'+esc(l.heading)+'</strong><span>'+esc(l.body)+'</span><i>'+esc(l.sticker)+'</i><small>编辑此页　✎</small></button>'+media(l)+'</div>').join('');
  panel(dir.journeys.find(j=>j.id===id)?.title||'共同行程','<div class="cf-tools"><button data-back>‹ 所有行程</button><button data-refresh>刷新</button></div>'+
   (view.mine?'<h3>行程里的片刻</h3>'+ (pendingRows?pendingRows+'<button data-accept>将所选片刻收入手账</button>':'<p>当前可见片刻已整理</p>'):'')+
   '<h3>'+ (view.mine?'我的手账':'获授权的手账')+'</h3>'+ (cards||'<p>勾选上方片刻，排成第一页。</p>')+
   (view.mine&&view.canWrite?'<label>写给同行<textarea name="momentBody" maxlength="20000" placeholder="记录这趟旅行里的一个细节…"></textarea></label><button data-post>发布到共同行程</button>':'')+
   (view.canInvite?'<label>邀请同行<input name="invite" placeholder="旅伴的邀请编号"></label><button data-invite>发送邀请</button>':'')+
   members.map((m,i)=>'<div>'+esc(m.display_name)+(view.mine?'<button data-grant="'+i+'">'+(m.granted?'撤回编辑权':'授权编辑我的手账')+'</button>':'')+(m.mayOpen?'<button data-other="'+i+'">编辑对方的手账</button>':'')+'</div>').join(''),h=>{
    click(h,'[data-back]',directory);const reload=()=>room(id,view.owner);
    click(h,'[data-refresh]',reload);click(h,'[data-leaf]',b=>edit(leaves[+b.dataset.leaf]));
    click(h,'[data-accept]',async()=>{const ids=Array.from(h.querySelectorAll('[name=moment]:checked'),box=>pending[+box.value].id);await session.accept(ids);await reload()});
    click(h,'[data-post]',async()=>{await session.post(h.querySelector('[name=momentBody]').value);await reload()});
    click(h,'[data-invite]',async()=>{await session.invite(h.querySelector('[name=invite]').value);message('邀请已发送')});
    click(h,'[data-grant]',async b=>{const m=members[+b.dataset.grant];await session.grant(m.customer_id,!m.granted);await reload()});
    click(h,'[data-other]',b=>room(id,members[+b.dataset.other].customer_id));
    if(!view.demo){let polling=false;watch=setInterval(async()=>{
     if(!h.isConnected||!h.closest('dialog')?.open){clearInterval(watch);return}
     if(polling||document.hidden||h.querySelector('input:checked,input:focus,textarea:focus,button:disabled')||Array.from(h.querySelectorAll('textarea,input:not([type=checkbox])')).some(el=>el.value))return;
     polling=true;try{const next=await session.open(id,state.owner);if(mark===ticket&&h.isConnected&&JSON.stringify(next)!==JSON.stringify(state))await room(id,state.owner,next);}
     catch(e){if(mark===ticket&&h.isConnected){clearInterval(watch);h.replaceChildren();h.textContent=e.message||'请重新打开共同行程';}}finally{polling=false;}
    },12000);}

  });
 }
 function edit(l){const choices=[['ruled','横线纸'],['grid','方格纸'],['slip','票根纸']];panel('编辑书页','<form><small>片刻作者　'+esc(l.author_name)+'</small><label>页标题<input name="title" maxlength="100" value="'+esc(l.heading)+'"></label><label>正文<textarea name="note" maxlength="6000">'+esc(l.body)+'</textarea></label><label>贴纸<input name="sticker" maxlength="40" value="'+esc(l.sticker)+'"></label><label>纸张<select name="layout">'+choices.map(([val,label])=>'<option value="'+val+'" '+(l.layout===val?'selected':'')+'>' +label+'</option>').join('')+'</select></label><label>原片附件<select name="show_media"><option value="1">显示</option><option value="0" '+(l.show_media===0?'selected':'')+'>收起</option></select></label><button>保存此页</button></form><button data-back>取消</button>',h=>{
  click(h,'[data-back]',()=>room(view.id,view.owner));h.querySelector('form').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button');if(b.disabled)return;b.disabled=true;try{const values=Object.fromEntries(new FormData(e.target));values.show_media=values.show_media==='1';await session.edit(l,values);await room(view.id,view.owner)}catch(err){message(err)}finally{b.disabled=false}};
 });}
 async function open(){const profile=JSON.parse(AndroidClient.profile());if(!profile.signed&&!profile.demo){Client.account();return}
  const key='roamind:folio-demo:1';
  session=createFolioSession({demo:!profile.signed&&profile.demo,request:(p,m,data)=>Client.api(p,data),readDemo:()=>JSON.parse(localStorage.getItem(key)||'null'),writeDemo:value=>localStorage.setItem(key,JSON.stringify(value))});
  try{await directory()}catch(e){toast(e.message)}
 }
 return {open};
})();
