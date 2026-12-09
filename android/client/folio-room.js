window.ClientFolio=(()=>{
 let session,dir,view,ticket=0,host,feedback,watch;
 const esc=v=>clean(v??'');
 const linkKey=()=> 'roamind.folio-link.'+(Client.origin||'demo');
 const validId=id=>typeof id==='string'&&/^[\w-]{1,160}$/.test(id);
 function links(){try{const data=JSON.parse(localStorage.getItem(linkKey())||'{}');return Object.fromEntries(Object.entries(data||{}).filter(([book,id])=>validId(book)&&validId(id)))}catch{return {}}}
 function linkedJourney(bookId){return Object.hasOwn(links(),bookId)?links()[bookId]:''}
 function linkedBook(journeyId){return (window.JourneyBooks?.list?.()||[]).find(b=>linkedJourney(b.id)===journeyId)||null}
 function link(bookId,journeyId){
  if(!validId(bookId)||journeyId&&!validId(journeyId))throw Error('行程关联信息无效');
  const current=links(),previousJourneyId=current[bookId]||'';
  if(previousJourneyId&&journeyId&&previousJourneyId!==journeyId)throw Error('这本行程已关联另一同行行程，请先解除关联');
  if(journeyId)current[bookId]=journeyId;else delete current[bookId];
  localStorage.setItem(linkKey(),JSON.stringify(current));
  window.dispatchEvent(new CustomEvent('roamind:folio-link-changed',{detail:{bookId,journeyId:journeyId||'',previousJourneyId}}));
  return journeyId||'';
 }
 function associate(id,back=()=>room(id)){
  const title=dir.journeys.find(j=>j.id===id)?.title||'共同行程',bound=linkedBook(id),books=window.JourneyBooks?.list?.()||[];
  panel('关联我的行程','<p class="cf-hint">关联后，记录片刻时可以选择这趟行程。只有主动设为同行可见的片刻会进入共享池。</p><form class="cf-create"><label>我的行程<select name="book" required><option value="">选择本机行程</option>'+books.map(b=>'<option value="'+esc(b.id)+'" '+(bound?.id===b.id?'selected':'')+' '+(linkedJourney(b.id)&&linkedJourney(b.id)!==id?'disabled':'')+'>'+esc(b.title)+'</option>').join('')+'<option value="new">新建「'+esc(title)+'」</option></select></label><button class="cf-primary">保存关联</button></form>'+(bound?'<button data-unlink>解除「'+esc(bound.title)+'」的关联</button>':''),h=>{
   h.querySelector('form').onsubmit=async e=>{e.preventDefault();const button=e.target.querySelector('button');if(button.disabled)return;button.disabled=true;try{
    let bookId=e.target.elements.book.value;
    if(bookId==='new'){const book=JourneyBooks.create({title,kind:'plan',destinations:[]});if(!book)throw Error('本机行程未能保存，请重试');bookId=book.id;}
    link(bookId,id);await back();
   }catch(error){message(error)}finally{button.disabled=false}};
   click(h,'[data-unlink]',async()=>{link(bound.id,'');await back()});
  },back);
 }
 function message(err){if(feedback?.isConnected)feedback.textContent=err?.message||String(err);}
 function panel(title,html,bind,back){
  clearInterval(watch);
  openSheet(title,'<section class="client-form cf-room">'+html+'<p data-msg role="status"></p></section>',root=>{
   host=root.querySelector('.cf-room');feedback=host.querySelector('[data-msg]');bind(host);
  },back?{back:()=>Promise.resolve(back()).catch(message)}:{});
 }
 function click(root,selector,work){for(const el of root.querySelectorAll(selector))el.onclick=async()=>{if(el.disabled)return;el.disabled=true;el.setAttribute('aria-busy','true');try{await work(el)}catch(e){message(e)}finally{el.removeAttribute('aria-busy');el.disabled=false}};}
 async function directory(){const mark=++ticket;const result=await session.list();if(mark!==ticket)return;dir=result;
  panel('邀请旅伴','<p class="cf-hint">选一趟行程，邀请旅伴一起记录。</p>'+
   dir.invitations.map((i,k)=>'<button class="cf-primary" data-inv="'+k+'">加入「'+esc(i.journey_title||'旅行')+'」</button>').join('')+
   '<div class="cf-list">'+dir.journeys.map(j=>'<div class="cf-trip"><button data-id="'+esc(j.id)+'">'+esc(j.title)+'</button>'+(j.role==='owner'||j.self_role==='owner'||(!j.role&&!j.self_role)?'<button class="cf-invite" data-for="'+esc(j.id)+'">邀请同行</button>':'')+'</div>').join('')+'</div>'+
   '<button data-new>＋ 新建共同行程</button>'+
   (dir.demo?'<small>本机演示</small>':'<button data-copy>复制我的邀请编号</button>'),h=>{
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
  panel('邀请同行','<b>'+esc(trip?.title)+'</b><p class="cf-hint">'+(dir.demo?'查看示例旅伴收到的邀请。':'接受邀请后，双方都可以发布片刻。')+'</p>'+
   (dir.demo?(joined?'<p>✓ 小岚已加入这趟行程</p>':pending.length?'':'<button class="cf-primary" data-demo>邀请示例旅伴 · 小岚</button>'):'<form class="cf-create"><label>旅伴的邀请编号<input name="target" placeholder="粘贴旅伴的编号" required></label><button class="cf-primary">发送邀请</button></form>')+
   pending.map((i,k)=>'<button data-next="'+k+'">'+(dir.demo?'查看小岚收到的邀请':'转发待接受的邀请 · '+esc(i.target_customer_id))+'</button>').join(''),h=>{
    async function send(target){const inv=await session.invite(target);dir=await session.list();receipt(id,inv,back);}
    click(h,'[data-demo]',()=>send('demo-lan'));click(h,'[data-next]',b=>receipt(id,pending[+b.dataset.next],back));
    const form=h.querySelector('form');if(form)form.onsubmit=async e=>{e.preventDefault();const b=form.querySelector('button');if(b.disabled)return;b.disabled=true;try{await send(form.elements.target.value)}catch(err){message(err)}finally{b.disabled=false}};
   },back);
 }
 function receipt(id,inv,back){
  const title=dir.journeys.find(j=>j.id===id)?.title;
  panel(dir.demo?'旅伴看到的邀请（本机演示）':'邀请已发送','<small>'+ (dir.demo?'小岚收到一份同行邀请':'对方可在「行程 → 邀请同行」里接受')+'</small><h3>'+esc(title)+'</h3><p class="cf-hint">加入后可以一起记录。手账的编辑权限由每个人单独授权。</p><button class="cf-primary" data-next>'+(dir.demo?'以小岚身份接受邀请':'转发邀请给旅伴')+'</button>',h=>{
   click(h,'[data-next]',async()=>{if(!dir.demo){await Client.shareInvite(inv.id);return}await session.acceptDemoPreview(inv);dir=await session.list();await room(id);message('小岚已加入本机示例行程')});
  },()=>invitation(id,back));
 }
 async function room(id,owner,updated){const mark=++ticket,state=updated||await session.open(id,owner);if(mark!==ticket)return;view=state;
  const {pending,leaves,members,pool}=view,bound=linkedBook(id);
  const pendingRows=pending.map((m,i)=>'<label class="cf-source"><span><small>'+esc(m.author_name)+'　'+esc(m.local_date)+'</small>'+esc(m.text||'同行影像')+'</span><input type="checkbox" name="moment" value="'+i+'"></label>').join('');
  const media=l=>l.show_media===0?'':(l.media||[]).map(m=>{const src='/remote-media/'+encodeURIComponent('/api/v1/journey-media/'+m.id+'/content');return m.kind==='image'?'<img src="'+src+'" alt="同行照片" style="max-width:100%">':m.kind==='video'?'<video controls playsinline preload="none" style="width:100%" src="'+src+'"></video>':'<audio controls preload="none" src="'+src+'"></audio>';}).join('');
  const cards=leaves.map((l,i)=>'<div><button class="cf-leaf cf-'+esc(l.layout)+'" data-leaf="'+i+'"><small>'+esc(l.author_name)+'　'+esc(l.local_date)+'</small><strong>'+esc(l.heading)+'</strong><span>'+esc(l.body)+'</span><i>'+esc(l.sticker)+'</i><small>编辑此页　✎</small></button>'+media(l)+'</div>').join('');
  panel(dir.journeys.find(j=>j.id===id)?.title||'共同行程','<div class="cf-tools"><small>'+esc(view.demo?'本机演示':'共同行程')+'</small><button data-refresh>刷新</button></div>'+
   '<div class="cf-link-actions"><small>'+esc(bound?'已关联我的行程 · '+bound.title:'关联我的行程后，可从记录片刻直接汇入')+'</small><button data-link>'+(bound?'管理关联':'关联我的行程')+'</button></div>'+
   (view.canInvite?'<button class="cf-primary" data-invite>＋ 邀请同行</button>':'')+
   '<section class="cf-pool-summary"><h3>同行共享素材池 · '+pool.length+' 条</h3><p class="cf-hint">仅包含明确设为同行可见的素材，自己的私密片刻也不会用于共同整理。</p>'+(view.mine?'<button class="cf-primary" data-organize '+(!pool.length||!view.canWrite?'disabled':'')+'>整理同行手账</button>':'')+'</section>'+
   (view.mine?'<h3>可加入手账的共享片刻</h3>'+ (pendingRows?pendingRows+'<button class="cf-primary" data-accept disabled>选择片刻，加入手账</button>':'<p>暂无新的共享片刻</p>'):'')+
   '<h3>'+ (view.mine?'我的手账':'允许我编辑的手账')+'</h3>'+ (cards||'<p>选择要加入手账的片刻。</p>')+
   (view.mine&&view.canWrite?'<label>记录片刻<textarea name="momentBody" maxlength="20000" placeholder="记录这趟旅行里的一个细节…"></textarea></label><label class="cf-visibility"><input type="checkbox" name="privateMoment" checked>仅自己可见</label><button class="cf-primary" data-post disabled>保存私密片刻</button>':'')+
   members.map((m,i)=>'<div>'+esc(m.display_name)+(view.mine&&!view.demo?'<button data-grant="'+i+'">'+(m.granted?'撤回编辑权':'授权编辑我的手账')+'</button>':'')+(m.mayOpen?'<button data-other="'+i+'">编辑对方的手账</button>':'')+'</div>').join(''),h=>{
    const reload=()=>room(id,view.owner);
    const accept=h.querySelector('[data-accept]'),post=h.querySelector('[data-post]');
    function reflect(){
     if(accept){const n=h.querySelectorAll('[name=moment]:checked').length;accept.disabled=!n||!view.canWrite||accept.hasAttribute('aria-busy');accept.textContent=n?'将所选 '+n+' 条加入手账':'选择片刻，加入手账';}
     if(post){post.disabled=!h.querySelector('[name=momentBody]').value.trim()||post.hasAttribute('aria-busy');post.textContent=h.querySelector('[name=privateMoment]').checked?'保存私密片刻':'发布到同行共享池';}
    }
    h.onchange=reflect;h.oninput=reflect;
    click(h,'[data-refresh]',reload);click(h,'[data-leaf]',b=>edit(leaves[+b.dataset.leaf]));
    click(h,'[data-accept]',async()=>{const ids=Array.from(h.querySelectorAll('[name=moment]:checked'),box=>pending[+box.value].id);await session.accept(ids);await reload()});
    click(h,'[data-post]',async()=>{const visibility=h.querySelector('[name=privateMoment]').checked?'private':'members';await session.post(h.querySelector('[name=momentBody]').value,{visibility});await reload();message(visibility==='private'?'已保存为私密片刻，不进入同行共享池':'已发布到同行共享池');window.dispatchEvent(new CustomEvent('roamind:folio-changed',{detail:{journeyId:id,visibility}}));});
    click(h,'[data-link]',()=>associate(id,reload));
    click(h,'[data-organize]',async()=>{
     if(!window.MomentJournal?.open)throw Error('手账整理暂未就绪，请稍后重试');
     const moments=await session.sharedMoments({includeMedia:true});
     if(!h.isConnected||mark!==ticket)return;
     if(!moments.length){await reload();message('当前没有可共同整理的共享素材');return;}
     clearInterval(watch);await window.MomentJournal.open({sharedJourneyId:id,sharedTitle:dir.journeys.find(j=>j.id===id)?.title||'同行手账',bookId:linkedBook(id)?.id||'',moments:moments.filter(m=>m.visibility==='members'),back:reload});
    });
    click(h,'[data-invite]',()=>invitation(id));
    click(h,'[data-grant]',async b=>{const m=members[+b.dataset.grant];await session.grant(m.customer_id,!m.granted);await reload()});
    click(h,'[data-other]',b=>room(id,members[+b.dataset.other].customer_id));
    if(!view.demo){let polling=false;watch=setInterval(async()=>{
     if(!h.isConnected||!h.closest('dialog')?.open){clearInterval(watch);return}
     if(polling||document.hidden||h.querySelector('[name=moment]:checked,input:focus,textarea:focus,[aria-busy=true]')||Array.from(h.querySelectorAll('textarea,input:not([type=checkbox])')).some(el=>el.value))return;
     polling=true;try{const next=await session.open(id,state.owner);if(mark===ticket&&h.isConnected&&JSON.stringify(next)!==JSON.stringify(state))await room(id,state.owner,next);}
     catch(e){if(mark===ticket&&h.isConnected){clearInterval(watch);h.replaceChildren();h.textContent=e.message||'请重新打开共同行程';}}finally{polling=false;}
    },12000);}

  },view.mine?directory:()=>room(id));
 }
 function edit(l){const choices=[['ruled','横线纸'],['grid','方格纸'],['slip','票根纸']];panel('编辑书页','<form><small>片刻作者　'+esc(l.author_name)+'</small><label>页标题<input name="title" maxlength="100" value="'+esc(l.heading)+'"></label><label>正文<textarea name="note" maxlength="6000">'+esc(l.body)+'</textarea></label><label>贴纸<input name="sticker" maxlength="40" value="'+esc(l.sticker)+'"></label><label>纸张<select name="layout">'+choices.map(([val,label])=>'<option value="'+val+'" '+(l.layout===val?'selected':'')+'>' +label+'</option>').join('')+'</select></label><label>原始附件<select name="show_media"><option value="1">显示</option><option value="0" '+(l.show_media===0?'selected':'')+'>收起</option></select></label><button class="cf-primary">保存此页</button></form><button data-back>取消</button>',h=>{
  click(h,'[data-back]',()=>room(view.id,view.owner));h.querySelector('form').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button');if(b.disabled)return;b.disabled=true;try{const values=Object.fromEntries(new FormData(e.target));values.show_media=values.show_media==='1';await session.edit(l,values);await room(view.id,view.owner)}catch(err){message(err)}finally{b.disabled=false}};
 },()=>room(view.id,view.owner));}
 function initialize(){const profile=JSON.parse(AndroidClient.profile());if(!profile.signed&&!profile.demo){Client.account();return}
  const key='roamind:folio-demo:1';
  session=createFolioSession({demo:!profile.signed&&profile.demo,request:(p,m,data)=>Client.api(p,data),readDemo:()=>JSON.parse(localStorage.getItem(key)||'null'),writeDemo:value=>localStorage.setItem(key,JSON.stringify(value))});
 }
 async function open(options={}){return requireSignedIn(async()=>{initialize();try{if(options.journeyId){dir=await session.list();await session.open(options.journeyId);if(options.bookId)link(options.bookId,options.journeyId);await room(options.journeyId)}else await directory()}catch(e){toast(e.message)}})}
 async function inviteJourney(book){return requireSignedIn(async()=>{initialize();try{dir=await session.list();let id=linkedJourney(book.id);if(!dir.journeys.some(j=>j.id===id)){id=await session.create(book.title);if(linkedJourney(book.id))link(book.id,'');link(book.id,id);dir=await session.list()}await session.open(id);await invitation(id)}catch(e){toast(e.message)}})}
 return {open,inviteJourney,linkedJourney,linkedBook,link,unlink:bookId=>link(bookId,'')};
})();
