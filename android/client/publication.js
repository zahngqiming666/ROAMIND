// Only explicit, previewed editions may become public. A change of content gets a new snapshot.
window.ClientPublication=(()=>{
 const checksum=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('');
 const op=async (fingerprint,step)=>(await checksum(fingerprint+'|'+step)).slice(0,40);
 function scheduleOf(book){
   const s=window.ItineraryState?ItineraryState.read(book):ItineraryModel.read(book),ord=new Map(s.days.map((day,i)=>[day.id,i+1]));
   const stops=s.entries.map((e,i)=>{
     const ref=(e.kind==='route'?book.routes:book.services)?.find(r=>r.id===e.refId);
     return {key:'stop-'+(i+1),day:ord.get(e.dayId)||1,title:e.title||ref?.title||'待安排',place:e.place?{name:e.place}:null,
       note:[e.dayId?'':'待安排',e.node_type==='flex_pool'?'随缘':e.time,e.status==='done'?'去了':e.status==='skipped'?'随缘跳过':'',e.kind==='service'?'在地服务':e.kind==='route'?'线路':'',ref?.title,e.note].filter(Boolean).join(' · ').slice(0,500),
       service_refs:ref?.published===true?[{kind:e.kind==='route'?'tour_product':'sku',id:ref.id}]:[]};
   });
   return {title:book.title,destination:(book.destinations||[]).join(' · ').slice(0,200),timezone:'Asia/Shanghai',duration_days:Math.max(1,s.days.length),stops};
 }
 function prepare(book){
   const schedule=scheduleOf(book),hasPlan=schedule.stops.length>0;
   openSheet('分享这本手账','<form class="client-form"><h3>'+clean(book.title)+'</h3><p>封面与 '+book.pages.length+' 页内容 · '+schedule.stops.length+' 项安排</p><p>链接包含所选书页、录音和视频。</p>'+
     '<label><input name="consent" type="checkbox" required> 同意分享本册书页和影音</label>'+
     (hasPlan?'<label><input name="plan" type="checkbox"> 允许复制行程</label>':'')+
     '<button>预览分享内容</button><p role="status" aria-live="polite"></p></form>',h=>{
       const f=h.querySelector('form'),alive=()=>f.isConnected&&f.closest('dialog')?.open&&!f.closest('dialog').dataset.closing;
       const check=()=>{if(!alive())throw new DOMException('已离开分享预览','AbortError')};
       f.onsubmit=async e=>{e.preventDefault();if(!f.reportValidity()||!alive())return;const b=f.querySelector('button'),status=f.querySelector('[role=status]');if(b.disabled)return;b.disabled=true;
         const usePlan=!!f.elements.plan?.checked,progress=(text,tone='progress')=>{if(alive()){status.textContent=text;status.dataset.tone=tone}};
         progress('正在生成预览…');
         try{const edition=await JourneyShare.edition(book,progress);check();
           if(!edition.cover)throw Error('封面尚未准备好，请重新打开这本手账后重试。');
           const leaves=[{image:edition.cover,title:book.title+' · 封面',folio_role:'cover'},...edition.pages.map(page=>({...page,folio_role:'page'}))];
           if(leaves.length>50||leaves.reduce((n,p)=>n+[p.image,p.motion?.src,p.audio].filter(Boolean).length,0)>100)throw Error('这本手账超过当前阅读链接的容量，请使用“分享手账文件”保留全部内容。');
           const id=await checksum('folio-v2|'+JSON.stringify(edition)+'|'+String(usePlan));check();
           const call=async(path,body,key)=>{check();return Client.api(path,body,await op(id,key))};
           const journey=(await call('/journeys',{title:book.title,client_id:'folio-'+id.slice(0,36)},'journey')).item;
           const selection=[];
           for(const [i,page] of leaves.entries()){
             check();progress(i===0?'正在上传封面…':'正在上传第 '+i+' / '+edition.pages.length+' 页');
             const ids=[];
             for(const value of [page.image,page.motion?.src,page.audio].filter(Boolean)){
               check();const key='roamind.upload.'+await checksum(value);let media=localStorage.getItem(key);
               if(!media){const blob=await(await fetch(value)).blob();check();media=await Client.upload(blob);localStorage.setItem(key,media)}
               ids.push(media);
             }
             const m=(await call('/journeys/'+journey.id+'/moments',{text:page.title||'旅行手账',media_ids:ids,time_precision:'unknown',visibility:'private',client_id:'folio-page-'+id.slice(0,28)+'-'+i},'page-'+i)).item;
             selection.push({moment_id:m.id,version:m.version,public_caption:page.title||'旅行书页',media_ids:ids,folio_role:page.folio_role});
           }
           let planResult=null;if(usePlan)planResult=(await call('/journeys/'+journey.id+'/plan',{version:0,plan:schedule},'plan')).item;
           const draft=(await call('/journeys/'+journey.id+'/shares',{title:book.title,scope:'link',selection,settings:{location:'full',hide_people:false,hide_time:false,hide_hotels:false,hide_prices:false,include_media:true,confirm_original_unredacted:true,confirm_public_caption:true}},'draft')).item;
           const preview=await call('/journey-shares/'+draft.id+'/preview',{version:draft.version},'preview');check();
           publishPreview(book,id,preview,planResult,schedule);
         }catch(err){if(alive()){progress(err.message,'error');b.disabled=false}}
       };
     });
 }
 function publishPreview(book,id,preview,plan,schedule){
   openSheet('确认发布','<section class="client-form"><h3>'+clean(preview.view.title)+'</h3><p>'+preview.view.items.map(x=>clean(x.public_caption||x.text||'旅行书页')+' · '+x.media.length+' 份原件').join('<br>')+'</p>'+
     (plan?'<p>可复制的安排<br>'+schedule.stops.map(s=>clean(s.title)).join(' · ')+'</p>':'')+'<button>发布并分享</button><p role="status"></p></section>',h=>{
       const b=h.querySelector('button'),status=h.querySelector('[role=status]');b.onclick=async()=>{b.disabled=true;status.dataset.tone='progress';status.textContent='正在发布…';
         const call=async (path,body,key)=>Client.api('/journey-shares/'+preview.item.id+'/'+path,body,await op(id,key));
         try{const result=await call('publish',{version:preview.item.version,preview_hash:preview.preview_hash},'publish');
           if(plan){const p=await call('copy-template/preview',{plan_version:plan.version,selection:{include:['title','destination','timezone'],stop_keys:schedule.stops.map(v=>v.key)}},'plan-preview');
             await call('copy-template/allow',{template_id:p.item.id,version:p.item.version,preview_hash:p.preview_hash,confirm_public_plan:true},'allow');
           }
           const url=new URL(result.url,Client.origin).href;status.dataset.tone='success';status.textContent='已发布，撤销链接后将无法打开。';
           localStorage.setItem('roamind.last-share.'+book.id,JSON.stringify({id:result.item.id,url}));
           b.textContent='转发到微信或其他应用';b.disabled=false;b.onclick=()=>Client.share(url).catch(e=>toast(e.message,undefined,'error'));
           const revoke=document.createElement('button');revoke.textContent='撤销链接';revoke.onclick=async()=>{status.dataset.tone='progress';status.textContent='正在撤销链接…';try{const state=await Client.api('/journey-shares/'+result.item.id);await Client.api('/journey-shares/'+result.item.id+'/revoke',{version:state.item.version});status.dataset.tone='neutral';status.textContent='已撤销';revoke.remove();b.disabled=true;localStorage.removeItem('roamind.last-share.'+book.id)}catch(e){status.dataset.tone='error';status.textContent=e.message}};h.querySelector('section').append(revoke);
           await Client.share(url);
         }catch(err){status.dataset.tone='error';status.textContent=err.message;b.disabled=false}
       };
     });
 }
 async function receive(token){
   try{const share=(await Client.api('/published-journeys/'+token)).view;
     let copy=null;if(share.copy?.available||share.copy?.allowed){try{copy=(await Client.api('/published-journeys/'+token+'/copy-template')).view}catch{}}
     const days=[],entries=[],services=[],routes=[];if(copy?.plan){for(const s of copy.plan.stops){while(days.length<s.day)days.push({id:'day-'+(days.length+1),title:'第 '+(days.length+1)+' 天'});
       const service=s.note?.includes('在地服务'),route=s.note?.includes('线路'),ref=s.service_refs?.[0];const kind=service||ref?.kind==='sku'?'service':route||ref?.kind==='tour_product'?'route':'activity';
       const refId=ref?.id||s.key;
       if(kind!=='activity'){const list=kind==='service'?services:routes;if(!list.some(v=>v.id===refId))list.push({id:refId,title:s.title,place:s.place?.name||'',provider:'',stops:[],segments:[]})}
       entries.push({id:s.key,kind,refId:kind==='activity'?'':refId,dayId:days[s.day-1].id,title:s.title,time:'',place:s.place?.name||'',note:s.note||''});
     }}
     const coverItem=share.items.find(i=>i.folio_role==='cover'),coverImage=coverItem?.media.find(m=>m.kind==='image');
     const pages=share.items.filter(i=>i.folio_role!=='cover').map(i=>{
       const image=i.media.find(m=>m.kind==='image'),video=i.media.find(m=>m.kind==='video'),audio=i.media.find(m=>m.kind==='audio');
       const canvas=document.createElement('canvas');canvas.width=384;canvas.height=480;const ctx=canvas.getContext('2d');ctx.fillStyle='#e9dfc4';ctx.fillRect(0,0,384,480);
       ctx.fillStyle='#273c30';ctx.font='20px sans-serif';const text=i.text||i.public_caption||share.title;Array.from({length:Math.ceil(text.length/15)}).forEach((_,n)=>ctx.fillText(text.slice(n*15,(n+1)*15),22,50+n*28));
       const page={title:i.public_caption||i.text||'旅行书页',image:image?Client.media(image.content_url):canvas.toDataURL()};
       if(video){const overlay=document.createElement('canvas');overlay.width=384;overlay.height=480;page.motion={kind:'video',src:Client.media(video.content_url),overlay:overlay.toDataURL(),frame:{cx:192,cy:190,width:346,height:195,angle:0,fit:'contain'}}}
       if(audio)page.audio=Client.media(audio.content_url);return page;
     });
     const fallback=document.createElement('canvas');fallback.width=768;fallback.height=1024;const cx=fallback.getContext('2d');cx.fillStyle='#e9dfc4';cx.fillRect(0,0,768,1024);cx.fillStyle='#273c30';cx.font='36px sans-serif';const title=String(share.title||'旅行手账');Array.from({length:Math.ceil(title.length/16)}).forEach((_,n)=>cx.fillText(title.slice(n*16,(n+1)*16),60,360+n*56));cx.font='24px sans-serif';cx.fillText('游心 ROAMIND',60,920);
     const show=()=>Client.showEdition({version:1,cover:coverImage?Client.media(coverImage.content_url):fallback.toDataURL(),pages,plan:{title:share.title,destinations:[copy?.plan?.destination].filter(Boolean),startDate:'',routes,services,itinerary:{days,entries}}},token);
     if(window.RoamindShare)RoamindShare.presentIncoming(show);else show();
   }catch(e){const show=()=>openSheet('分享的手账','<section class="client-form"><h3>暂时无法阅读</h3><p>'+clean(e.message)+'</p><button>重试</button></section>',h=>h.querySelector('button').onclick=()=>receive(token));if(window.RoamindShare)RoamindShare.presentIncoming(show);else show()}
 }
 return {prepare,receive};
})();



