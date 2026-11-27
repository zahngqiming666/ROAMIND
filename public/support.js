const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&"'<>]/g,c=>({'&':'&amp;','"':'&quot;',"'":'&#39;','<':'&lt;','>':'&gt;'}[c]));
const names={text:'当前文字',emotion:'心情',local_date:'记录当地日期',place_name:'地点名称'};
const desk=new URLSearchParams(location.search).get('desk')==='1';
const status=message=>{$('status').textContent=message};
const sid=id=>encodeURIComponent(id);
let scope=null,grantKey=null,active=null,timer,watch,generation=0;
const nice=s=>new Date(s).toLocaleString();
const labels=fields=>(fields||[]).map(f=>names[f]).join('、');
async function api(path,method='GET',body,key=crypto.randomUUID()){
 const headers={};
 const token=sessionStorage.getItem('yx-token');if(token)headers.Authorization='Bearer '+token;
 if(body){headers['Content-Type']='application/json';headers['Idempotency-Key']=key;}
 const r=await fetch('/api/v1'+path,{method,body:body?JSON.stringify(body):undefined,credentials:'same-origin',cache:'no-store',headers});
 const d=await r.json();if(!r.ok)throw Error(d.error?.message||'请求未完成');return d;
}
function fieldValues(fields,value){
 return '<dl>'+fields.map(k=>'<dt>'+names[k]+'</dt><dd>'+esc(value[k]??'未填写')+'</dd>').join('')+'</dl>';
}
function close(){
 clearTimeout(timer);clearInterval(watch);active=null;grantKey=null;++generation;
 $('modal').close();$('modal-body').replaceChildren();$('agree').hidden=true;$('agree').onclick=null;
}
function popup(title,html,action){
 close();$('modal-title').textContent=title;$('modal-body').innerHTML=html;
 if(action){$('agree').hidden=false;$('agree').disabled=false;$('agree').onclick=async()=>{
   $('agree').disabled=true;try{await action()}catch(e){close();status(e.message)}
 };}
 $('modal').showModal();
}
$('dismiss').onclick=close;$('modal').addEventListener('cancel',close);
async function load(){
 close();status('');$('root').setAttribute('aria-busy','true');
 try{
  const me=(await api('/me')).customer;scope=me.id;
  if(desk)await inbox();else await owner();
 }catch(e){status(e.message);$('root').innerHTML='<p><a href="/">返回登录或切换账号</a></p>'}
 finally{$('root').setAttribute('aria-busy','false')}
}
async function inbox(){
 document.body.dataset.mode='staff';
 $('title').textContent='工单授权查阅';$('hint').textContent='此处只列出旅客指定给你的有效授权。每次打开都会向旅客保留查阅记录。';$('back').href='/ops/';$('back').textContent='返回工作台';
 const {items}=await api('/support/inbox');
 $('root').innerHTML='<div class="inbox-head"><h2>有效授权 <small>'+items.length+'</small></h2><button id="refresh">刷新我的授权</button></div>'+items.map((g,i)=>'<article><h3>'+esc(g.category)+'</h3><p>工单 '+esc(g.ticket_id)+' · 允许 '+esc(labels(g.fields))+' · 至 '+esc(nice(g.expires_at))+'</p><button data-read="'+i+'">查阅授权字段</button></article>').join('')+(items.length?'':'<p>目前没有可查阅的授权。</p>');
 $('refresh').onclick=load;
 document.querySelectorAll('[data-read]').forEach(button=>button.onclick=async()=>{
  const g=items[Number(button.dataset.read)],old=generation;
  try{const response=await api('/support/inbox/'+sid(g.id));if(old!==generation)return;
   popup('已授权字段',fieldValues(g.fields,response.fields));active=g.id;
   timer=setTimeout(()=>{close();status('本次授权已到期。')},Math.max(0,Math.min(2147483647,Date.parse(g.expires_at)-Date.now())));
   watch=setInterval(async()=>{const version=generation;try{const d=await api('/support/inbox');if(version===generation&&!d.items.some(x=>x.id===g.id)){close();status('授权已失效。')}}catch{if(version===generation){close();status('无法核验授权。')}}},4000);
  }catch(e){status(e.message)}
 });
}
async function owner(){
 $('hint').textContent='只有你选中的片刻字段会向这张工单的受理人开放。片刻修改、工单结案、授权到期或撤销都会结束查阅。';
 const [options,grants,first]=await Promise.all([api('/support/options'),api('/support/grants'),api('/moments?limit=40')]);
 const list=first.items.filter(m=>m.author_id===scope);let cursor=first.next_cursor;
 $('root').innerHTML='<div class="consent-layout"><section class="grant-sheet"><h2>授权一条片刻</h2>'+(!options.items.length?'<p>目前没有分配给有效客服的进行中工单。</p>':'')+
 '<form id="grant"><section class="scope-block"><h3>受理人与工单</h3><label>工单与指定受理人<select id="ticket" required>'+options.items.map((t,i)=>'<option value="'+i+'">'+esc(t.category)+' · '+esc(t.staff_name)+' · '+esc(t.ticket_id)+'</option>').join('')+'</select></label></section><section class="scope-block"><h3>片刻与查阅范围</h3><label>我的片刻<select id="moment" required></select></label><button id="more" type="button">加载更多片刻</button><fieldset><legend>允许查阅的字段</legend><div class="checks">'+Object.entries(names).map(([k,v])=>'<label><input type="checkbox" name="field" value="'+k+'"> '+v+'</label>').join('')+'</div></fieldset><p>勾选文字后，该段文字中提到的人名或地名也会显示。照片、声音、坐标和 AI 对话不在可选范围内。</p></section><section class="scope-block"><h3>到期时间</h3><label>授权有效期<select id="ttl"><option value="15">15 分钟</option><option value="120">2 小时</option><option value="1440">24 小时</option></select></label></section><button class="primary" id="preview" '+(!options.items.length||!list.length?'disabled':'')+'>预览授权内容</button></form></section>'+
 '<aside class="grant-history"><h2>我的授权记录</h2>'+grants.items.map((g,i)=>'<article><h3>'+esc(g.staff_name)+' · '+esc(g.revoked_at?'已结束':Date.parse(g.expires_at)<=Date.now()?'已到期':g.active?'授权中':'已失效')+'</h3><p>'+esc(labels(g.fields))+' · '+esc(nice(g.expires_at))+' 到期</p><div class="actions"><button data-history="'+i+'">查阅记录</button>'+(g.active?'<button data-revoke="'+i+'">立即撤销</button>':'')+'</div></article>').join('')+(grants.items.length?'':'<p>尚未授权。</p>')+'</aside></div>'+
 '<details><summary>新建客服工单</summary><form id="new-ticket"><label>需要协助的问题<textarea name="description" required maxlength="5000"></textarea></label><button>提交工单</button></form></details>';
 function moments(){const current=$('moment').value;$('moment').innerHTML=list.map((m,i)=>'<option value="'+i+'">'+esc([m.local_date||'日期未定',m.text||m.emotion||m.place?.name||'媒体片刻'].join(' · ').slice(0,72))+'</option>').join('');if(current)$('moment').value=current;$('more').hidden=!cursor;$('preview').disabled=!options.items.length||!list.length;}
 moments();$('more').onclick=async()=>{try{const r=await api('/moments?limit=40&cursor='+sid(cursor));list.push(...r.items.filter(m=>m.author_id===scope));cursor=r.next_cursor;moments()}catch(e){status(e.message)}};
 $('grant').onsubmit=event=>{event.preventDefault();const t=options.items[Number($('ticket').value)],m=list[Number($('moment').value)],fields=new FormData(event.target).getAll('field');
  if(!fields.length){status('请至少选择一个可以查阅的字段。');return}
  if(!m||!t)return;
  const expires=new Date(Date.now()+Number($('ttl').value)*60000).toISOString(),body={ticket_id:t.ticket_id,staff_id:t.staff_id,moment_id:m.id,moment_version:m.version,fields,expires_at:expires,confirm:true};
  popup('核对此次授权','<p>'+esc(t.staff_name)+'可通过工单 '+esc(t.ticket_id)+' 查阅以下内容，至 '+esc(nice(expires))+' 到期。</p>'+fieldValues(fields,{...m,place_name:m.place?.name}),async()=>{
   const key=grantKey||(grantKey=crypto.randomUUID());await api('/support/grants','POST',body,key);await load();status('授权已保存，可随时撤销。');
  });
 };
 $('new-ticket').onsubmit=async event=>{event.preventDefault();const form=event.target;try{await api('/tickets','POST',{category:'记录支持',description:new FormData(form).get('description')});await load();status('工单已提交。')}catch(e){status(e.message)}};
 document.querySelectorAll('[data-revoke]').forEach(b=>b.onclick=async()=>{const g=grants.items[Number(b.dataset.revoke)];try{await api('/support/grants/'+sid(g.id)+'/revoke','POST',{});await load();status('授权已撤销。')}catch(e){status(e.message)}});
 document.querySelectorAll('[data-history]').forEach(b=>b.onclick=async()=>{const g=grants.items[Number(b.dataset.history)];try{const x=await api('/support/grants/'+sid(g.id)+'/history');popup('查阅记录',x.items.map(r=>'<p>'+esc(nice(r.created_at))+' · '+esc(r.actor)+' · '+esc({'support.granted':'建立授权','support.read':'读取授权字段','support.revoked':'撤销授权'}[r.action]||r.action)+'</p>').join('')||'<p>暂无事件。</p>')}catch(e){status(e.message)}});
}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&active)close()});
window.addEventListener('pagehide',close);
load();

