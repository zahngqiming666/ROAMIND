const fields = {
  name:['项目名称','text',true], destination:['目的地','text',true], overview:['项目介绍','textarea'],
  address:['营业地址','text'], hours:['营业时间','text'], experiences:['可提供的体验','textarea'],
  transport:['到访交通','textarea'], image:['已有站内图片路径（可选）','text']
};

function sourceOf(draft) {
  if (draft.cover?.base64) return 'data:image/webp;base64,'+draft.cover.base64;
  return /^\/images\/[\w./-]+$/u.test(draft.image||'') ? draft.image : '';
}

export function projectEditor({item,supplier,role}, {esc,statusText,formField}) {
  const draft=item?.draft||{name:supplier.name,destination:supplier.destination};
  const stage=item?.status||'draft',editable=role==='admin'||role==='manager';
  const field=key=>{const [label,type,required]=fields[key];return formField(key,label,draft[key]||'',type,required);};
  const photo=sourceOf(draft);
  const review=[];
  if(item&&editable&&['draft','returned'].includes(stage))review.push(['submit','送审已保存资料']);
  if(item&&role==='admin'&&stage==='review')review.push(['publish','审核发布'],['return','退回修改']);
  if(item?.published&&role==='admin')review.push(['withdraw','撤下公开版本']);
  return `<section class="project-lead">
    <div class="project-image ${photo?'has-photo':''}">${photo?'<img src="'+esc(photo)+'" alt="'+esc(draft.name||supplier.name)+'项目封面">':'<img src="/travel-icons/map.png" alt="">'}</div>
    <div class="project-heading"><p>${esc(draft.destination||supplier.destination)}</p><h2>${esc(draft.name||supplier.name)}</h2><span>${esc(supplier.name)} · ${esc(statusText(supplier.status))}</span></div>
  </section>
  <div class="project-layout"><div class="project-paper">
  <div class="project-mode" aria-label="项目资料视图"><button type="button" data-mode="edit" aria-pressed="true">项目档案</button><button type="button" data-mode="preview" aria-pressed="false">旅客视图预览</button></div>
  <form id="profile" class="fields"><fieldset class="fields" ${editable?'':'disabled'}>
    <section class="field-section"><h3>基本资料</h3><div class="field-pair">${field('name')}${field('destination')}</div>${field('overview')}${field('experiences')}</section>
    <section class="field-section"><h3>到访信息</h3><div class="field-pair">${field('address')}${field('hours')}</div>${field('transport')}</section>
    <section class="field-section"><h3>封面与署名</h3><label>上传项目封面<input type="file" accept="image/jpeg,image/png,image/webp" data-cover-file></label><img data-cover-preview alt="草稿封面预览" hidden><label>摄影者或授权来源<input data-cover-credit maxlength="200"></label><label class="check-line"><input type="checkbox" data-cover-rights>已获授权在项目介绍中公开此图</label><button type="button" class="text-action" data-cover-remove>清除上传封面</button><details class="source-field"><summary>使用站内已授权图片</summary>${field('image')}</details></section>
  </fieldset>${editable?'<div class="form-commit"><button class="primary">保存草稿</button></div>':''}</form>

  </div><section class="publication-panel"><h3>旅客端预览</h3><article id="guest-preview" class="guest-preview" aria-label="尚未发布的旅客视图预览"></article><h3>发布管理</h3><h2 class="stage">${esc(statusText(stage))}</h2>
  <p>${item?.published?'有已审核的公开版本。':'暂未对外展示。'}</p>${item?.review_note?'<p>'+esc(item.review_note)+'</p>':''}
  <div class="publish-actions">${review.map(([key,label],i)=>'<button class="'+(i===0?'primary':'')+'" data-review="'+key+'">'+label+'</button>').join('')}</div>
  ${role==='admin'?'<div class="org-action"><button id="newSupplier" type="button">新增企业</button></div>':''}</section></div>`;
}

export function wireProjectPreview({esc}) {
  const form=document.getElementById('profile'), preview=document.getElementById('guest-preview');
  const buttons=document.querySelectorAll('.project-mode [data-mode]');
  function render() {
      const val=name=>form.elements.namedItem(name)?.value.trim()||'';
      const cover=form.querySelector('[data-cover-preview]');
      const photo=!cover.hidden&&cover.getAttribute('src')||sourceOf({image:val('image')});
      const credit=form.querySelector('[data-cover-credit]').value;
      const text=(label,value)=>value?'<section><h3>'+label+'</h3><p>'+esc(value)+'</p></section>':'';
      preview.innerHTML=(photo?'<figure><img src="'+esc(photo)+'" alt="项目摄影封面">'+(credit?'<figcaption>'+esc(credit)+'</figcaption>':'')+'</figure>':'')+
        '<small>'+esc(val('destination'))+'</small><h2>'+esc(val('name')||'未命名项目')+'</h2><p>'+esc(val('overview'))+'</p>'+
        text('在地体验',val('experiences'))+text('营业时间',val('hours'))+text('到访地址',val('address'))+text('到访交通',val('transport'));
  }
  render();
  form.addEventListener('input',render);
  const image=form.querySelector('[data-cover-preview]');
  new MutationObserver(render).observe(image,{attributes:true,attributeFilter:['src','hidden']});
  for(const button of buttons)button.addEventListener('click',()=>{
    const reading=button.dataset.mode==='preview';
    for(const choice of buttons)choice.setAttribute('aria-pressed',String(choice===button));
    form.hidden=reading;
    preview.closest('.project-layout').classList.toggle('reading-preview',reading);
    render();
    if(reading)preview.scrollIntoView({block:'nearest',behavior:'smooth'});
  });
}
