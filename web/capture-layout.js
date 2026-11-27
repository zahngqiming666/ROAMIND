import {shellIcon} from './app-shell.js';

export function updateCapturePrivacy(form){
 if(!form?.dataset?.captureMounted)return;
 const shared=form.elements.namedItem('visibility')?.value==='members',label=shared?'对同行可见':'仅自己可见';
 const status=form.querySelector('.sx-capture-top>span');if(status)status.textContent=label;
 const save=form.querySelector('.sx-capture-save');if(save){save.setAttribute('aria-label',shared?'保存给同行':'私密保存这一刻');save.title=shared?'保存给同行':'私密保存';}
}

// Focus is requested synchronously during the record action. Mobile operating
// systems decide when a software keyboard may appear; no fake keyboard is drawn.
export function mountCaptureLayout(form){
 if(!form||form.dataset.captureMounted)return;
 const dialog=form.closest('dialog');if(!dialog)return;form.dataset.captureMounted='true';dialog.classList.add('sx-capture');
 const media=form.querySelector('.jx-media-composer'),prose=form.querySelector('.jx-prose-field'),options=form.querySelector('.jx-compose-tools'),foot=form.querySelector('.jx-form-foot'),error=form.querySelector('.jx-form-error'),notice=form.querySelector('.jx-privacy-notice'),submit=foot?.querySelector('button[type=submit]'),draft=foot?.querySelector('.jx-draft-state');
 const content=document.createElement('div');content.className='sx-capture-content';content.innerHTML='<header class="sx-capture-top"><button type="button" data-action="jx-record-history" aria-label="按记录时间查看历史">'+shellIcon('history',25)+'</button><span>仅自己可见</span></header><h1>留下你的<br>这一刻</h1><div class="sx-capture-context"><span class="sx-capture-time"></span><button type="button" class="sx-capture-location" data-action="jx-media-locate">正在获取位置…</button></div>';
 const time=form.elements.namedItem('local_date')?.value,clock=form.elements.namedItem('local_time')?.value;content.querySelector('.sx-capture-time').textContent=[time,clock?.slice(0,5)].filter(Boolean).join(' · ');
 if(form.dataset.bookTitle){const book=document.createElement('p');book.className='rm-capture-book';book.textContent='记入《'+form.dataset.bookTitle+'》';content.querySelector('h1').after(book);}
 if(media)content.append(media);
 const advanced=document.createElement('details');advanced.className='sx-capture-optional';advanced.innerHTML='<summary>补充时间、地点与旅程</summary>';if(options)advanced.append(options);content.append(advanced);if(draft)content.append(draft);if(notice)notice.remove();
 const dock=document.createElement('div');dock.className='sx-capture-dock';const input=document.createElement('div');input.className='sx-capture-input';
 const more=document.createElement('button');more.type='button';more.className='sx-capture-more';more.setAttribute('aria-label','补充记录信息');more.innerHTML=shellIcon('plus',24);more.addEventListener('click',()=>{advanced.open=!advanced.open;if(advanced.open)advanced.scrollIntoView({block:'nearest'});});input.append(more);if(prose)input.append(prose);
 if(submit){submit.className='sx-capture-save';submit.setAttribute('aria-label','私密保存这一刻');submit.title='私密保存';submit.innerHTML=shellIcon('arrow',22);input.append(submit);}
 const close=document.createElement('button');close.type='button';close.className='sx-capture-close';close.dataset.action='close-dialog';close.setAttribute('aria-label',form.dataset.bookId?'返回这本手账':'退出记录');close.innerHTML='<svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m5 5 14 14M19 5 5 19"/></svg>';dock.append(input,close);
 form.prepend(content);if(error)form.append(error);form.append(dock);foot?.remove();
 updateCapturePrivacy(form);
 form.addEventListener('input',event=>{if(['place_name','latitude','longitude'].includes(event.target.name))form.dataset.autoPlace='false';});
 const viewport=globalThis.visualViewport;const resize=()=>{dialog.style.setProperty('--capture-height',(viewport?.height||innerHeight)+'px');dialog.style.setProperty('--capture-top',(viewport?.offsetTop||0)+'px');dialog.classList.toggle('sx-keyboard-open',(viewport?.height||innerHeight)<innerHeight*.78);};resize();viewport?.addEventListener('resize',resize);viewport?.addEventListener('scroll',resize);
 dialog.addEventListener('close',()=>{viewport?.removeEventListener('resize',resize);viewport?.removeEventListener('scroll',resize);},{once:true});
 const textarea=prose?.querySelector('textarea');if(textarea){textarea.placeholder='写下此刻…';textarea.rows=1;textarea.autofocus=true;const grow=()=>{textarea.style.height='auto';textarea.style.height=Math.min(110,textarea.scrollHeight)+'px';};textarea.addEventListener('input',grow);textarea.focus({preventScroll:true});grow();}
}
