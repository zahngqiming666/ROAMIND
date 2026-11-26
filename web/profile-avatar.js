export const DEFAULT_AVATAR='/images/avatar-frog.svg';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let cache=null;
const token=()=>{try{return globalThis.sessionStorage?.getItem('yx-token')||'';}catch{return '';}};
const scope=state=>({owner:state?.me?.customer?.id||'',file:state?.me?.customer?.preferences?.avatar_file_id||'',token:token()});
const key=value=>JSON.stringify([value.owner,value.file,value.token]);
export function avatarMarkup(customer,className=''){
 return `<img class="yx-profile-image ${esc(className)}" src="${DEFAULT_AVATAR}" width="32" height="32" alt="" aria-hidden="true" data-profile-avatar data-avatar-owner="${esc(customer?.id||'')}" data-avatar-file="${esc(customer?.preferences?.avatar_file_id||'')}" decoding="async">`;
}
export function resetProfileAvatars(){
 if(cache?.url)URL.revokeObjectURL(cache.url);
 cache=null;
 for(const img of globalThis.document?.querySelectorAll?.('[data-profile-avatar]')||[])img.src=DEFAULT_AVATAR;
}
export async function mountProfileAvatars({state,root=globalThis.document}){
 const identity=scope(state),identityKey=key(identity);
 if(cache?.key!==identityKey)resetProfileAvatars();
 const images=Array.from(root?.querySelectorAll?.('[data-profile-avatar]')||[]);
 for(const img of images){
  if(!img.dataset.avatarFallbackBound){img.dataset.avatarFallbackBound='true';img.addEventListener('error',()=>{if(img.getAttribute('src')!==DEFAULT_AVATAR)img.src=DEFAULT_AVATAR;});}
 }
 if(!identity.owner||!identity.file||!images.length)return;
 if(!cache){
  const entry={key:identityKey,url:null,promise:null};cache=entry;
  entry.promise=(async()=>{
   const response=await fetch('/api/v1/me/avatar?file_id='+encodeURIComponent(identity.file),{headers:{'X-Journey-Owner':identity.owner,...(identity.token?{Authorization:'Bearer '+identity.token}:{})},credentials:'same-origin',cache:'no-store'});
   if(!response.ok)return null;
   const blob=await response.blob();
   if(!/^image\/(png|jpeg|webp)$/.test(blob.type)||cache!==entry||key(scope(state))!==identityKey)return null;
   entry.url=URL.createObjectURL(blob);return entry.url;
  })().catch(()=>null);
 }
 const entry=cache,url=await entry.promise;
 if(!url){if(cache===entry)cache=null;return;}
 if(cache!==entry||key(scope(state))!==identityKey)return;
 for(const img of images){
  if(img.isConnected!==false&&img.dataset.avatarOwner===identity.owner&&img.dataset.avatarFile===identity.file)img.src=url;
 }
}
