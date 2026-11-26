const $=s=>document.querySelector(s);
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const photo=row=>'/'+row.photo.web;
const source=row=>'<figcaption><a href="'+escape(row.photo.source)+'">'+escape(row.photo.author)+'</a> · <a href="'+escape(row.photo.license_url)+'">'+escape(row.photo.license)+'</a> · 展示裁切</figcaption>';
const pic=row=>'<figure><img alt="'+escape(row.title)+'" src="'+escape(photo(row))+'">'+source(row)+'</figure>';
let book, picks=new Set(), place=false, photos=false;
function list(){
 const q=$('#query').value.trim().toLowerCase();
 const found=book.moments.filter(m=>[m.title,m.text,m.day,m.place,...m.tags].some(v=>v.toLowerCase().includes(q)) || m.tags.some(tag=>q.includes(tag)));
 $('#rows').innerHTML=found.length?found.map(m=>'<button class="moment" data-id="'+m.id+'"><img src="'+photo(m)+'" alt=""><div><small>'+escape(m.day)+'　'+escape(m.time)+'</small><h3>'+escape(m.title)+'</h3><small>'+escape(m.place)+'</small></div><span aria-hidden="true">›</span></button>').join(''):'<p role="status">这本手账里没有相符的片刻。</p>';
}
function openLeaf(html){$('#book').hidden=true;$('#leaf').hidden=false;$('#leaf').innerHTML=html;window.scrollTo(0,0);$('#leaf h2')?.setAttribute('tabindex','-1');$('#leaf h2')?.focus({preventScroll:true});}
function back(){location.hash='';}
function choices(){
 const rows=book.moments.map(m=>'<label class="choice"><input type="checkbox" name="moment" value="'+m.id+'" '+(picks.has(m.id)?'checked':'')+'>'+escape(m.title)+'</label>').join('');
 openLeaf('<button class="back" id="back">‹ 返回手账</button><h2>选择分享的片刻</h2><form id="selection"><fieldset><legend>公开哪些片刻</legend>'+rows+'</fieldset><fieldset><legend>随页附上</legend><label class="choice"><input type="checkbox" name="place" '+(place?'checked':'')+'>地点名称</label><label class="choice"><input type="checkbox" name="photos" '+(photos?'checked':'')+'>摄影原片</label></fieldset><p class="hint">私人备注始终留在手账里。接收方保存的离线文件无法远程收回。</p><button class="primary">预览分享页</button><p id="feedback" role="status"></p></form>');
 $('#selection').onsubmit=e=>{e.preventDefault(); const data=new FormData(e.target);picks=new Set(data.getAll('moment'));place=data.has('place');photos=data.has('photos');if(!picks.size){$('#feedback').textContent='请先选择至少一个片刻。';return;}location.hash='preview';};
}
function project(){return book.moments.filter(m=>picks.has(m.id)).map(m=>({title:m.title,text:m.text,place:place?m.place:'',photo:photos?m.photo:null}));}
function article(m,image){return '<article><h3>'+escape(m.title)+'</h3>'+(m.place?'<small>'+escape(m.place)+'</small>':'')+'<p>'+escape(m.text)+'</p>'+(image?'<figure><img src="'+escape(image)+'" alt="'+escape(m.title)+'">'+source(m)+'</figure>':'')+'</article>';}
async function download(ev){
 const button=ev.currentTarget;button.disabled=true;
 try{
  const articles=[];for(const m of project()){
    let image='';if(m.photo){const res=await fetch(photo(m));if(!res.ok)throw Error();const blob=await res.blob();image=await new Promise((resolve,reject)=>{const f=new FileReader();f.onload=()=>resolve(f.result);f.onerror=reject;f.readAsDataURL(blob);});}
    articles.push(article(m,image));
  }
  const out='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>山与水之间 · 游心</title><style>body{background:#fcfaf6;color:#20241f;max-width:690px;margin:8vh auto;padding:0 6vw;font:16px/1.8 sans-serif}h1,h3{font-family:serif;font-weight:500}img{max-width:100%}figure{margin:0}article{margin:36px 0}figcaption,small{font-size:12px}a{color:inherit}</style><small>游心 · 示例手账</small><h1>山与水之间</h1>'+articles.join('')+'</html>';
  const url=URL.createObjectURL(new Blob([out],{type:'text/html;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='山与水之间-游心.html';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);$('#feedback').textContent='离线画册已生成。';
 }catch{$('#feedback').textContent='照片未能完整保存，请重试。';}finally{button.disabled=false;}
}
function render(){
 const route=decodeURIComponent(location.hash.slice(1));
 if(route==='share'){choices();}
 else if(route==='preview'&&picks.size){openLeaf('<button class="back" id="edit">‹ 修改公开范围</button><h2>山与水之间</h2>'+project().map(m=>article(m,m.photo?photo(m):'')).join('')+'<button class="primary" id="download">保存离线 HTML</button><p id="feedback" role="status"></p>');$('#edit').onclick=()=>location.hash='share';$('#download').onclick=download;}
 else{const m=book.moments.find(row=>row.id===route);if(m){openLeaf('<button class="back" id="back">‹ 返回手账</button><h2>'+escape(m.title)+'</h2><small>'+escape(m.day)+'　'+escape(m.time)+'　'+escape(m.place)+'</small>'+pic(m)+'<p>'+escape(m.text)+'</p><p class="hint">'+escape(m.privateNote)+'</p>');}else{$('#book').hidden=false;$('#leaf').hidden=true;list();}}
 if($('#back'))$('#back').onclick=back;
}
try{const r=await fetch('book.json');if(!r.ok)throw Error();book=await r.json();$('#query').oninput=list;$('#suggest').onclick=()=>{$('#query').value='蓝色的湖';list();};$('#rows').onclick=e=>{const row=e.target.closest('[data-id]');if(row)location.hash=row.dataset.id;};$('#compose').onclick=()=>{picks.clear();place=false;photos=false;location.hash='share';};window.addEventListener('hashchange',render);render();}catch{$('#rows').textContent='手账未能载入，请重新打开。';}

