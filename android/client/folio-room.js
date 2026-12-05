window.ClientFolio=(()=>{
 let session,dir,view,ticket=0,host,feedback,watch;
 const esc=v=>clean(v??'');
 function message(err){if(feedback?.isConnected)feedback.textContent=err?.message||String(err);}
 function panel(title,html,bind,back){
  clearInterval(watch);
  openSheet(title,'<section class="client-form cf-room">'+html+'<p data-msg role="status"></p></section>',root=>{
   host=root.querySelector('.cf-room');feedback=host.querySelector('[data-msg]');bind(host);
  },back?{back:()=>Promise.resolve(back()).catch(message)}:{});
 }
 function click(root,selector,work){for(const el of root.querySelectorAll(selector))el.onclick=async()=>{if(el.disabled)return;el.disabled=true;el.setAttribute('aria-busy','true');try{await work(el)}catch(e){message(e)}finally{el.removeAttribute('aria-busy');el.disabled=false}};}
 async function directory(){const mark=++ticket;const result=await session.list();if(mark!==ticket)return;dir=result;
  panel('邀请与同行','<p class="cf-hint">选一趟行程，邀请旅伴一起记录。</p>'+
   dir.invitations.map((i,k)=>'<button class="cf-primary" data-inv="'+k+'">加入「'+esc(i.journey_title||'旅行')+'」</button>').join('')+
   '<div class="cf-list">'+dir.journeys.map(j=>'<div class="cf-trip"><button data-id="'+esc(j.id)+'">'+esc(j.title)+'</button>'+(j.role==='owner'||j.self_role==='owner'||(!j.role&&!j.self_role)?'<button class="cf-invite" data-for="'+esc(j.id)+'">邀请同行</button>':'')+'</div>').join('')+'</div>'+
   '<button data-new>＋ 新建共同行程</button>'+
   (dir.demo?'<small>本机演示 · 可预览旅伴如何加入</small>':'<button data-copy>复制我的邀请编号</button>'),h=>{
   click(h,'[data-id]',b=>room(b.dataset.id));click(h,'[data-for]',async b=>{const v=await session.open(b.dataset.for);if(!v.canInvite){await room(v.id);return}await invitation(v.id,directory)});
   click(h,'[data-new]',createRoom);click(h,'[data-copy]',async()=>{try{await navigator.clipboard.writeText(dir.me);message('邀请编号已复制')}catch{message('我的邀请编号：'+dir.me)}});
   click(h,'[data-inv]',async b=>{const inv=dir.invitations[+b.dataset.inv];await session.join(inv);dir=await session.list();await room(inv.journey_id)});
  });
 }
 function createRoom(){panel('新建共同行程','<form class="cf-create"><label>行程名称<input name="title" maxlength="60" placeholder="例如：大理的周末" required></label><button class="cf-primary">创建并邀请同行</button></form>',h=>{
  h.querySelector('form').onsubmit=async e=>{e.preventDefault();const form=e.target,b=form.querySelector('button');if(b.disabled)return;b.disabled=true;try{const id=await session.create(form.elements.title.value);dir=await session.list();await session.open(id);await invitation(id)}catch(err){message(err)}finally{b.disabled=false}};
 },directory);}
 async function invitation(id,back=()=>room(id)){
  const trip=dir.journeys.find(j=>j.id===id),pending=dir.sent.filter(i=>i.journey_id===id&&i.status==='pending'),joined=dir.demo&&dir.sent.some(i=>i.journey_id===id&&i.status==='accepted');
  panel('邀请同行','<b>'+esc(trip?.title)+'</b><p class="cf-hint">'+(dir.demo?'在这台手机上体验小岚收到邀请后的画面。':'旅伴接受后，双方都能在这趟行程里发布署名片刻。')+'</p>'+
   (dir.demo?(joined?'<p>✓ 小岚已加入这趟行程</p>':pending.length?'':'<button class="cf-primary" data-demo>邀请示例旅伴 · 小岚</button>'):'<form class="cf-create"><label>旅伴的邀请编号<input name="target" placeholder="粘贴旅伴的编号" required></label><button class="cf-primary">发送邀请</button></form>')+
   pending.map((i,k)=>'<button data-next="'+k+'">'+(dir.demo?'查看小岚收到的邀请':'转发待接受的邀请 · '+esc(i.target_customer_id))+'</button>').join(''),h=>{
    async function send(target){const inv=await session.invite(target);dir=await session.list();receipt(id,inv,back);}
    click(h,'[data-demo]',()=>send('demo-lan'));click(h,'[data-next]',b=>receipt(id,pending[+b.dataset.next],back));
    const form=h.querySelector('form');if(form)form.onsubmit=async e=>{e.preventDefault();const b=form.querySelector('button');if(b.disabled)return;b.disabled=true;try{await send(form.elements.target.value)}catch(err){message(err)}finally{b.disabled=false}};
   },back);
 }
 function receipt(id,inv,back){
  const title=dir.journeys.find(j=>j.id===id)?.title;
  panel(dir.demo?'旅伴视角 · 本机预览':'邀请已发送','<small>'+ (dir.demo?'小岚收到一份同行邀请':'对方可在「行程 → 邀请同行」里接受')+'</small><h3>'+esc(title)+'</h3><p class="cf-hint">加入后可以一起记录。手账的编辑权限由每个人单独授权。</p><button class="cf-primary" data-next>'+(dir.demo?'以小岚身份接受邀请':'转发邀请给旅伴')+'</button>',h=>{
   click(h,'[data-next]',async()=>{if(!dir.demo){await Client.shareInvite(inv.id);return}await session.acceptDemoPreview(inv);dir=await session.list();await room(id);message('小岚已加入本机示例行程')});
  },()=>invitation(id,back));
 }
 async function room(id,owner,updated){const mark=++ticket,state=updated||await session.open(id,owner);if(mark!==ticket)return;view=state;
  const {pending,leaves,members}=view;
  const pendingRows=pending.map((m,i)=>'<label class="cf-source"><span><small>'+esc(m.author_name)+'　'+esc(m.local_date)+'</small>'+esc(m.text||'同行影像')+'</span><input type="checkbox" name="moment" value="'+i+'"></label>').join('');
  const media=l=>l.show_media===0?'':(l.media||[]).map(m=>{const src='/remote-media/'+encodeURIComponent('/api/v1/journey-media/'+m.id+'/content');return m.kind==='image'?'<img src="'+src+'" alt="同行照片" style="max-width:100%">':m.kind==='video'?'<video controls playsinline preload="none" style="width:100%" src="'+src+'"></video>':'<audio controls preload="none" src="'+src+'"></audio>';}).join('');
  const cards=leaves.map((l,i)=>'<div><button class="cf-leaf cf-'+esc(l.layout)+'" data-leaf="'+i+'"><small>'+esc(l.author_name)+'　'+esc(l.local_date)+'</small><strong>'+esc(l.heading)+'</strong><span>'+esc(l.body)+'</span><i>'+esc(l.sticker)+'</i><small>编辑此页　✎</small></button>'+media(l)+'</div>').join('');
  panel(dir.journeys.find(j=>j.id===id)?.title||'共同行程','<div class="cf-tools"><small>'+esc(view.demo?'本机共建示例':'共同创建')+'</small><button data-refresh>刷新</button></div>'+
   (view.canInvite?'<button class="cf-primary" data-invite>＋ 邀请同行</button>':'')+
   (view.mine?'<h3>行程里的片刻</h3>'+ (pendingRows?pendingRows+'<button class="cf-primary" data-accept disabled>选择片刻后收入手账</button>':'<p>当前可见片刻已整理</p>'):'')+
   '<h3>'+ (view.mine?'我的手账':'获授权的手账')+'</h3>'+ (cards||'<p>勾选上方片刻，排成第一页。</p>')+
   (view.mine&&view.canWrite?'<label>写给同行<textarea name="momentBody" maxlength="20000" placeholder="记录这趟旅行里的一个细节…"></textarea></label><button class="cf-primary" data-post disabled>发布到共同行程</button>':'')+
   members.map((m,i)=>'<div>'+esc(m.display_name)+(view.mine&&!view.demo?'<button data-grant="'+i+'">'+(m.granted?'撤回编辑权':'授权编辑我的手账')+'</button>':'')+(m.mayOpen?'<button data-other="'+i+'">编辑对方的手账</button>':'')+'</div>').join(''),h=>{
    const reload=()=>room(id,view.owner);
    const accept=h.querySelector('[data-accept]'),post=h.querySelector('[data-post]');
    function reflect(){
     if(accept){const n=h.querySelectorAll('[name=moment]:checked').length;accept.disabled=!n||accept.hasAttribute('aria-busy');accept.textContent=n?'将所选 '+n+' 条收入手账':'选择片刻后收入手账';}
     if(post)post.disabled=!h.querySelector('[name=momentBody]').value.trim()||post.hasAttribute('aria-busy');
    }
    h.onchange=reflect;h.oninput=reflect;
    click(h,'[data-refresh]',reload);click(h,'[data-leaf]',b=>edit(leaves[+b.dataset.leaf]));
    click(h,'[data-accept]',async()=>{const ids=Array.from(h.querySelectorAll('[name=moment]:checked'),box=>pending[+box.value].id);await session.accept(ids);await reload()});
    click(h,'[data-post]',async()=>{await session.post(h.querySelector('[name=momentBody]').value);await reload()});
    click(h,'[data-invite]',()=>invitation(id));
    click(h,'[data-grant]',async b=>{const m=members[+b.dataset.grant];await session.grant(m.customer_id,!m.granted);await reload()});
    click(h,'[data-other]',b=>room(id,members[+b.dataset.other].customer_id));
    if(!view.demo){let polling=false;watch=setInterval(async()=>{
     if(!h.isConnected||!h.closest('dialog')?.open){clearInterval(watch);return}
     if(polling||document.hidden||h.querySelector('input:checked,input:focus,textarea:focus,[aria-busy=true]')||Array.from(h.querySelectorAll('textarea,input:not([type=checkbox])')).some(el=>el.value))return;
     polling=true;try{const next=await session.open(id,state.owner);if(mark===ticket&&h.isConnected&&JSON.stringify(next)!==JSON.stringify(state))await room(id,state.owner,next);}
     catch(e){if(mark===ticket&&h.isConnected){clearInterval(watch);h.replaceChildren();h.textContent=e.message||'请重新打开共同行程';}}finally{polling=false;}
    },12000);}

  },view.mine?directory:()=>room(id));
 }
 function edit(l){const choices=[['ruled','横线纸'],['grid','方格纸'],['slip','票根纸']];panel('编辑书页','<form><small>片刻作者　'+esc(l.author_name)+'</small><label>页标题<input name="title" maxlength="100" value="'+esc(l.heading)+'"></label><label>正文<textarea name="note" maxlength="6000">'+esc(l.body)+'</textarea></label><label>贴纸<input name="sticker" maxlength="40" value="'+esc(l.sticker)+'"></label><label>纸张<select name="layout">'+choices.map(([val,label])=>'<option value="'+val+'" '+(l.layout===val?'selected':'')+'>' +label+'</option>').join('')+'</select></label><label>原片附件<select name="show_media"><option value="1">显示</option><option value="0" '+(l.show_media===0?'selected':'')+'>收起</option></select></label><button class="cf-primary">保存此页</button></form><button data-back>取消</button>',h=>{
  click(h,'[data-back]',()=>room(view.id,view.owner));h.querySelector('form').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button');if(b.disabled)return;b.disabled=true;try{const values=Object.fromEntries(new FormData(e.target));values.show_media=values.show_media==='1';await session.edit(l,values);await room(view.id,view.owner)}catch(err){message(err)}finally{b.disabled=false}};
 },()=>room(view.id,view.owner));}
 function initialize(){const profile=JSON.parse(AndroidClient.profile());if(!profile.signed&&!profile.demo){Client.account();return}
  const key='roamind:folio-demo:1';
  session=createFolioSession({demo:!profile.signed&&profile.demo,request:(p,m,data)=>Client.api(p,data),readDemo:()=>JSON.parse(localStorage.getItem(key)||'null'),writeDemo:value=>localStorage.setItem(key,JSON.stringify(value))});
 }
 async function open(){return requireSignedIn(async()=>{initialize();try{await directory()}catch(e){toast(e.message)}})}
 async function inviteJourney(book){return requireSignedIn(async()=>{initialize();try{dir=await session.list();const key='roamind.folio-link.'+(Client.origin||'demo'),links=JSON.parse(localStorage.getItem(key)||'{}');let id=links[book.id];if(!dir.journeys.some(j=>j.id===id)){id=await session.create(book.title);localStorage.setItem(key,JSON.stringify({...links,[book.id]:id}));dir=await session.list()}await session.open(id);await invitation(id)}catch(e){toast(e.message)}})}
 return {open,inviteJourney};
})();
