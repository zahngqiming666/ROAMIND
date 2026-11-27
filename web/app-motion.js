// Only geometric reading state is retained. No private DOM, HTML, media or text.
export function createReadingState(){
 let owner=null,current=null;const positions=new Map();
 return {enter(nextOwner,route,top){const identity=nextOwner||'anonymous',sameOwner=identity===owner;if(!sameOwner){positions.clear();current=null;owner=identity;}if(current){positions.delete(current);positions.set(current,Math.max(0,Number(top)||0));while(positions.size>80)positions.delete(positions.keys().next().value);}const result={top:positions.get(route)||0,sameOwner,changed:current!==route};current=route;return result;},clear(){owner=null;current=null;positions.clear();}};
}
const reading=createReadingState();let generation=0,selected=null,returning=false,transition=null;
function activeFormDraft(ticket){
 if(!ticket.sameOwner||ticket.changed)return null;
 const focus=document.activeElement,form=focus?.closest?.('form');
 if(!form?.id||!ticket.root.contains(form)||form.dataset.pending||form.dataset.busy)return null;
 const controls=[...form.elements],fields=controls.filter(node=>node.name&&!['file','submit','button','hidden'].includes(node.type)).map(node=>({name:node.name,type:node.type,value:node.value,checked:node.checked,index:controls.filter(other=>other.name===node.name).indexOf(node)}));
 const details=[];for(let node=form.parentElement;node&&ticket.root.contains(node);node=node.parentElement)if(node.tagName==='DETAILS')details.push(node.open);
 return {id:form.id,fields,focus:focus.name,start:focus.selectionStart,end:focus.selectionEnd,details};
}
function restoreFormDraft(draft,root){
 if(!draft)return;const form=document.getElementById(draft.id);if(!form||!root.contains(form))return;
 let detailIndex=0;for(let node=form.parentElement;node&&root.contains(node);node=node.parentElement)if(node.tagName==='DETAILS'&&draft.details?.[detailIndex++]!==undefined)node.open=draft.details[detailIndex-1];
 for(const field of draft.fields){const node=[...form.elements].filter(node=>node.name===field.name)[field.index];if(!node||node.type!==field.type)continue;if(['checkbox','radio'].includes(node.type))node.checked=field.checked;else node.value=field.value;}
 const focus=[...form.elements].find(node=>node.name===draft.focus);focus?.focus?.({preventScroll:true});if(draft.start!=null&&focus?.setSelectionRange)try{focus.setSelectionRange(draft.start,draft.end);}catch{}
}
export function beginAppRender(root,owner,route){
 const state=reading.enter(owner,route,globalThis.scrollY||0),ticket={...state,generation:++generation,owner,route,root,motion:state.sameOwner&&state.changed?selected:null,returning:state.sameOwner&&returning};selected=null;returning=false;
 if(!state.sameOwner){transition?.skipTransition?.();root.replaceChildren();}
 root.setAttribute('aria-busy','true');return ticket;
}
function activeLink(ticket){
 if(!ticket.sameOwner||ticket.changed)return null;
 const element=document.activeElement;
 if(!element?.matches?.('a[href]')||!ticket.root.contains(element))return null;
 const href=element.getAttribute('href');
 const siblings=[...ticket.root.querySelectorAll('a[href]')].filter(link=>link.getAttribute('href')===href);
 return {href,index:siblings.indexOf(element)};
}
function restoreLink(link,root){
 if(!link||document.activeElement!==document.body)return;
 const target=[...root.querySelectorAll('a[href]')].filter(el=>el.getAttribute('href')===link.href)[link.index];
 if(target?.getClientRects().length)target.focus({preventScroll:true});
}
export async function commitAppRender(ticket,html,mount){
 if(ticket.generation!==generation)return;const {root}=ticket,reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 const replace=()=>{if(ticket.generation!==generation)return;const draft=activeFormDraft(ticket),link=activeLink(ticket);root.dataset.page=(ticket.route.replace(/^#/,'')||'home').split(/[/?]/)[0];root.dataset.route=ticket.route;root.innerHTML=html;root.removeAttribute('aria-busy');const key=ticket.motion;let target;if(key){target=[...root.querySelectorAll('[data-motion-key]')].find(node=>node.dataset.motionKey===key);if(target)target.style.viewTransitionName='yx-shared-content';}mount?.();restoreFormDraft(draft,root);restoreLink(link,root);globalThis.scrollTo?.({top:ticket.top,behavior:'instant'});if(ticket.returning)(target?.querySelector('a[href]')||target)?.focus?.({preventScroll:true});};
 transition?.skipTransition?.();
 if(!reduced&&ticket.sameOwner&&ticket.changed&&typeof document.startViewTransition==='function'){
  transition=document.startViewTransition(replace);const current=transition;current.ready.catch(()=>{});current.finished.catch(()=>{}).finally(()=>{if(ticket.generation===generation)for(const node of root.querySelectorAll('[data-motion-key]'))node.style.viewTransitionName='';});await current.updateCallbackDone.catch(()=>{});
 }else{replace();if(!reduced&&ticket.changed)root.querySelector('main')?.animate?.([{opacity:.5,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}],{duration:180,easing:'cubic-bezier(.2,.8,.2,1)'});}
}
let installed=false;
export function installReadingMotion(){
 if(installed||typeof document==='undefined')return;installed=true;
 document.addEventListener('click',event=>{const back=event.target.closest('[data-motion-return]');const node=back?[...document.querySelectorAll('[data-motion-key]')].find(item=>item.dataset.motionKey===back.dataset.motionReturn):event.target.closest('[data-motion-key]');if(!node||(!back&&event.target.closest('button,input,select,textarea')))return;for(const previous of document.querySelectorAll('[data-motion-key]'))previous.style.viewTransitionName='';node.style.viewTransitionName='yx-shared-content';selected=node.dataset.motionKey;returning=!!back;},true);
}
