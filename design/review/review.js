import {auditColors,TONES} from '/design/color-checks.js';

const $=id=>document.getElementById(id),storageKey='roamind.internal.ui-review.v1';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=(name,size=20)=>window.RoamindUI?.icon(name,size)||'';
const themes={dark:'深色',light:'浅色'},types={contrast:'颜色与对比度',layout:'对齐、拥挤与溢出',affordance:'按钮、下拉与展开标识',feedback:'状态、等待与错误反馈',navigation:'导航与返回路径',copy:'文字与信息真实性',other:'其他'};
const severities={blocker:'阻断',high:'高',medium:'中',low:'低'},severityTones={blocker:'error',high:'warning',medium:'pending',low:'info'};
let tokens,audit,generatedMatch=false,theme='dark',records=[],storageAvailable=true,sampleTimer;
const canonical=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
function feedback(node,tone,text){node.dataset.tone=tone;node.textContent=text}
function ratioDetails(check){
 return '<div><dt>前景</dt><dd><code>'+esc(check.foreground)+'</code></dd></div><div><dt>背景</dt><dd><code>'+esc(check.background)+'</code></dd></div><div><dt>原始比值</dt><dd><code>'+esc(check.ratio===null?check.error:String(check.ratio)+':1')+'</code></dd></div><div><dt>要求</dt><dd>≥ '+check.required+':1 · '+(check.pass?'通过':'未通过')+'</dd></div>';
}
function renderTones(){
 $('themeLabel').textContent=themes[theme]+'主题';
 $('toneCards').innerHTML=TONES.map(key=>{
  const t=tokens.tones[key],checks=audit.checks.filter(c=>c.theme===theme&&c.tone===key);
  return '<article class="tone-card" data-tone-card="'+key+'"><h3>'+esc(t.name)+'</h3><p class="ui-feedback" data-tone="'+key+'">'+esc(t.label)+'</p><p class="meaning">'+esc(t.meaning)+'</p><details><summary>展开色值与对比度</summary><dl>'+checks.map(c=>'<div><dt>'+esc(c.id.endsWith('.border')?'边界':'文字')+'</dt><dd>'+Number(c.ratio).toFixed(3)+':1 · '+(c.pass?'通过':'未通过')+'</dd></div>'+ratioDetails(c)).join('')+'</dl><p class="ratio-note">判断使用原始数值；无需仅凭颜色辨认状态。</p></details></article>';
 }).join('');
}
function renderJournals(){
 const pageThemes=window.JournalDesign.pageThemes;
 $('journalCards').innerHTML=Object.entries(pageThemes).map(([key,p])=>'<article class="journal-card" data-journal-card="'+key+'"><div class="journal-paper"><h3>'+esc(p.name)+'</h3><p>沿着湖岸走一会儿，把今天慢慢记下来。</p><p class="subtext">次要文字 · 出发时间与沿途备注</p><p class="accent">强调文字 · 留住这一刻</p></div><details><summary>查看这份配色的检查</summary><dl>'+audit.checks.filter(c=>c.palette===key).map(c=>'<div><dt>'+esc(c.label)+'</dt><dd>'+(c.pass?'通过':'未通过')+'</dd></div>'+ratioDetails(c)).join('')+'</dl></details></article>').join('');
 for(const [key,p]of Object.entries(pageThemes)){
  const card=$('journalCards').querySelector('[data-journal-card="'+key+'"] .journal-paper');for(const name of ['paper','ink','muted','accent'])card.style.setProperty('--'+name,p[name]);
 }
}
function renderChecks(){
 const filter=$('checkFilter').value,rows=audit.checks.filter(c=>filter==='all'||filter==='failed'&&!c.pass||c.group===filter);
 const invalid=audit.schema.filter(c=>!c.pass);
 $('checkRows').innerHTML=invalid.map(c=>'<p class="ui-feedback" data-tone="error">'+esc(c.id+'：'+c.label)+'</p>').join('')+(rows.length?rows.map(c=>'<details class="check-row"><summary>'+esc((c.theme?themes[c.theme]+' · ':'')+c.label)+'</summary><p class="check-id">'+esc(c.id)+'</p><dl>'+ratioDetails(c)+'</dl><div class="check-meta"><span class="ui-state" data-tone="'+(c.pass?'success':'error')+'">'+(c.pass?'通过':'未通过')+'</span><strong>'+esc(c.ratio===null?'色值无效':c.ratio.toFixed(3)+':1')+'</strong></div></details>').join(''):'<p class="ui-feedback" data-tone="success">当前筛选没有未通过的颜色配对。</p>');
 const pass=audit.pass&&generatedMatch;
 feedback($('auditSummary'),pass?'success':'error',`${audit.summary.passed} / ${audit.summary.total} 项静态检查通过。${generatedMatch?'生成的 JS token 与源文件一致。':'生成的 JS token 与源文件不一致，请先运行 npm run ui:tokens。'}`);
}
function changeTheme(next){
 if(!themes[next])return;theme=next;document.documentElement.dataset.uiTheme=next;
 document.querySelectorAll('[data-theme]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.theme===next)));renderTones();
}
function persist(next){
 if(!storageAvailable){feedback($('recordStatus'),'error','本机审查记录未能读取，已停止写入以保留原内容。');return false}
 try{localStorage.setItem(storageKey,JSON.stringify({version:1,records:next}));records=next;return true}
 catch{feedback($('recordStatus'),'error','浏览器未能保存记录。当前表单仍保留，请先复制备注或导出已读取的记录。');return false}
}
function loadRecords(){
 try{
  const raw=localStorage.getItem(storageKey);if(!raw)return;
  const data=JSON.parse(raw);if(data?.version!==1||!Array.isArray(data.records)||data.records.some(r=>!r||typeof r.id!=='string'||typeof r.page!=='string'||!types[r.type]||!severities[r.severity]||typeof r.note!=='string'||!['open','resolved'].includes(r.status)||!themes[r.theme]||!Number.isFinite(Date.parse(r.createdAt))||!Number.isFinite(r.viewport?.width)||!Number.isFinite(r.viewport?.height)))throw Error('记录格式无法识别');
  records=data.records;
 }catch{storageAvailable=false;feedback($('recordStatus'),'error','无法读取本机审查记录，未覆盖原始内容。请检查此工具的浏览器存储或联系维护者。');$('reviewForm').querySelector('[type=submit]').disabled=true}
}
function updateFilters(){
 for(const [id,key,label,names]of [['recordPageFilter','page','全部页面',{}],['recordTypeFilter','type','全部类型',types],['recordSeverityFilter','severity','全部程度',severities]]){
  const el=$(id),value=el.value,values=[...new Set(records.map(r=>r[key]))];el.innerHTML='<option value="">'+label+'</option>'+values.map(v=>'<option value="'+esc(v)+'">'+esc(names[v]||v)+'</option>').join('');if(values.includes(value))el.value=value;
 }
}
function renderRecords(){
 updateFilters();const filters={page:$('recordPageFilter').value,type:$('recordTypeFilter').value,severity:$('recordSeverityFilter').value};
 const visible=records.filter(r=>Object.entries(filters).every(([k,v])=>!v||r[k]===v));$('recordCount').textContent=`显示 ${visible.length} / ${records.length} 条记录`;
 $('recordList').innerHTML=visible.length?visible.map(r=>'<article class="record-card" data-record-id="'+esc(r.id)+'"><header><h3>'+esc(r.page)+'</h3><span class="ui-state" data-tone="'+(r.status==='resolved'?'success':'pending')+'">'+(r.status==='resolved'?'已解决':'待复核')+'</span></header><div class="record-tags"><span class="ui-state" data-tone="'+severityTones[r.severity]+'">'+esc(severities[r.severity])+'</span><span>'+esc(types[r.type])+'</span></div><p class="record-note">'+esc(r.note)+'</p><p class="record-meta">'+esc(new Date(r.createdAt).toLocaleString('zh-CN'))+' · '+esc(themes[r.theme]||r.theme)+' · '+esc(r.viewport.width)+' × '+esc(r.viewport.height)+' CSS px</p><button class="ui-action secondary" type="button" data-record-toggle="'+esc(r.id)+'">'+icon(r.status==='resolved'?'refresh':'check')+(r.status==='resolved'?'重新打开':'标记已解决')+'</button></article>').join(''):'<p class="empty-records">'+(records.length?'没有符合筛选的记录，可将上方筛选恢复为全部。':'还没有审查记录。先选一个页面，把可复现的问题记下来。')+'</p>';
}
function download(){
 const report={schema:'roamind-ui-review/v1',exportedAt:new Date().toISOString(),tokenVersion:tokens.version,theme,source:'独立内部审查工具；人工记录与合成预览，不含 App 用户数据',colorAudit:audit,generatedTokensMatch:generatedMatch,records};
 const blob=new Blob([JSON.stringify(report,null,2)+'\n'],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='roamind-ui-review-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);feedback($('recordStatus'),'success','已生成审查 JSON 下载，包含颜色检查和 '+records.length+' 条人工记录。');
}
async function init(){
 tokens=await fetch('/design/ui-tokens.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('颜色源文件未读取');return r.json()});
 if(!window.JournalDesign?.pageThemes)throw Error('手账配色模块未读取');
 audit=auditColors(tokens,window.JournalDesign.pageThemes);generatedMatch=canonical(tokens)===canonical(window.RoamindColorTokens);
 $('paletteDescription').textContent=tokens.description;
 document.querySelectorAll('[data-icon]').forEach(node=>node.innerHTML=icon(node.dataset.icon));
 $('references').innerHTML=(tokens.references||[]).map(ref=>'<a href="'+esc(ref.url)+'" target="_blank" rel="noopener noreferrer">'+esc(ref.title)+' '+icon('up',16)+'</a>').join('');
 document.querySelectorAll('[data-theme]').forEach(b=>b.onclick=()=>changeTheme(b.dataset.theme));$('checkFilter').onchange=renderChecks;
 renderTones();renderJournals();renderChecks();loadRecords();renderRecords();
 for(const id of ['recordPageFilter','recordTypeFilter','recordSeverityFilter'])$(id).onchange=renderRecords;
 $('sampleForm').onsubmit=e=>{
  e.preventDefault();clearTimeout(sampleTimer);if(!$('sampleTitle').value.trim()){feedback($('sampleStatus'),'warning','演示：请先填写备注，当前内容尚未保存。');$('sampleTitle').focus();return}
  const b=e.currentTarget.querySelector('[type=submit]');b.disabled=true;b.setAttribute('aria-busy','true');feedback($('sampleStatus'),'progress','演示：正在保存，请稍候…');
  sampleTimer=setTimeout(()=>{b.disabled=false;b.removeAttribute('aria-busy');feedback($('sampleStatus'),'success','演示：已保存。这里只展示反馈，未写入旅行资料。')},650);
 };
 $('sampleError').onclick=()=>{clearTimeout(sampleTimer);const b=$('sampleForm').querySelector('[type=submit]');b.disabled=false;b.removeAttribute('aria-busy');feedback($('sampleStatus'),'error','演示：保存失败，当前内容保留。你可以修改后重试。')};
 $('reviewForm').onsubmit=e=>{
  e.preventDefault();if(!e.currentTarget.reportValidity())return;const values=new FormData(e.currentTarget),note=String(values.get('note')||'').trim();
  if(!note){feedback($('recordStatus'),'warning','请填写可复现的问题与步骤。');$('reviewNote').focus();return}
  const record={id:crypto.randomUUID(),createdAt:new Date().toISOString(),page:values.get('page'),type:values.get('type'),severity:values.get('severity'),note,theme,viewport:{width:innerWidth,height:innerHeight},status:'open'};
  if(!persist([record,...records]))return;$('reviewNote').value='';renderRecords();feedback($('recordStatus'),'success','审查记录已保存在本机。');
 };
 $('recordList').onclick=e=>{
  const b=e.target.closest('[data-record-toggle]');if(!b)return;const next=records.map(r=>r.id===b.dataset.recordToggle?{...r,status:r.status==='open'?'resolved':'open',updatedAt:new Date().toISOString()}:r);
  if(persist(next)){renderRecords();feedback($('recordStatus'),'success','已更新这条审查记录的处理状态。')}
 };
 $('exportRecords').onclick=download;feedback($('loadStatus'),audit.pass&&generatedMatch?'success':'warning','工具已就绪。深浅主题与 '+TONES.length+' 种状态均可预览；请查看自动检查结果。');
 window.__reviewAudit=audit;window.__reviewReady=true;
}
init().catch(error=>{feedback($('loadStatus'),'error','审查工具未能完整读取资源：'+error.message+'。请先运行 npm run ui:tokens，再刷新本页。');window.__reviewFailure=error.message});
