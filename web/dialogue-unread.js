// Only persisted assistant message identifiers drive the dot. No welcome copy,
// order notification, inferred greeting or elapsed-time heuristic counts.
export function createDialogueUnread({api,getOwner,storage,onChange=()=>{}}){
 let owner=null,epoch=0,reading={},conversations=new Map(),pending=null;
 const key=id=>'youxin:assistant-read:v1:'+id;
 function reset(){const id=getOwner()||null;if(id===owner)return;owner=id;epoch++;conversations=new Map();reading={};pending=null;try{const data=JSON.parse(storage?.getItem(key(id))||'{}');if(data&&typeof data==='object')for(const [id,ids]of Object.entries(data))if(Array.isArray(ids))reading[id]=ids.filter(x=>typeof x==='string').slice(-100);}catch{/* corrupt read state must not hide a new reply */}emit();}
 function unreadIds(id){const row=conversations.get(id),read=new Set(reading[id]||[]);return (row?.ids||[]).filter(id=>!read.has(id));}
 function emit(){onChange([...conversations.keys()].reduce((n,id)=>n+unreadIds(id).length,0));}
 function observe(item,messages){reset();if(!owner||!item?.id)return;conversations.set(item.id,{version:item.version,ids:messages.filter(m=>m.role==='assistant'&&typeof m.id==='string').map(m=>m.id)});emit();}
 function markRead(id,ids){reset();if(!owner||!id)return;const known=new Set(conversations.get(id)?.ids||[]),actual=ids.filter(v=>known.has(v));if(!actual.length)return;reading[id]=[...new Set([...(reading[id]||[]),...actual])].slice(-100);try{storage?.setItem(key(owner),JSON.stringify(reading));}catch{/* current tab still marks only visible messages */}emit();}
 async function refresh(){reset();if(!owner)return;if(pending)return pending;const user=owner,ticket=epoch,same=()=>getOwner()===user&&epoch===ticket;
  const task=(async()=>{try{const result=await api('/ai/conversations');if(!same())return;const items=result.items||[],active=new Set(items.map(x=>x.id));for(const id of conversations.keys())if(!active.has(id))conversations.delete(id);
   for(const item of items){if(!same())return;if(conversations.get(item.id)?.version===item.version)continue;try{const data=await api('/ai/conversations/'+encodeURIComponent(item.id));if(!same())return;observe(data.item||item,data.messages||[]);}catch(error){if([403,404].includes(error.status))conversations.delete(item.id);else throw error;}}
   if(same())emit();
  }catch{/* unavailable network does not invent or clear a reply */}})();pending=task;try{await task;}finally{if(pending===task)pending=null;}
 }
 return {refresh,observe,markRead,reset,hasUnread(id){reset();return unreadIds(id).length>0;},count(){reset();return [...conversations.keys()].reduce((n,id)=>n+unreadIds(id).length,0);}};
}
