/* Display projection only. Raw model content remains available to the card validator.
   Unknown JSON/code is preserved; known internal regions never become saved plans here. */
(function(root){
 'use strict';
 const LIMIT=24000,own=(value,key)=>Object.prototype.hasOwnProperty.call(value,key);
 const reasoningNames=['think','analysis','reasoning','reasoning_content'];
 const tagNames=[...reasoningNames,'final','answer'];
 const tagPrefixes=tagNames.flatMap(name=>['<'+name+'>','</'+name+'>']);
 function jsonEnd(raw,start){
  const stack=[];let quoted=false,escaped=false;
  for(let i=start;i<raw.length;i++){
   const c=raw[i];if(quoted){if(escaped)escaped=false;else if(c==='\\')escaped=true;else if(c==='"')quoted=false;continue;}
   if(c==='"'){quoted=true;continue;}
   if(c==='{'||c==='[')stack.push(c);
   else if(c==='}'||c===']'){if(!stack.length)return i+1;stack.pop();if(!stack.length)return i+1;}
  }return -1;
 }
 function topKeys(raw){
  const keys=new Set();let depth=0;
  for(let i=0;i<raw.length;i++){
   const c=raw[i];if(c==='{'||c==='['){depth++;continue;}if(c==='}'||c===']'){depth--;continue;}if(c!=='"')continue;
   const start=i;let escaped=false;for(i++;i<raw.length;i++){if(escaped){escaped=false;continue;}if(raw[i]==='\\'){escaped=true;continue;}if(raw[i]==='"')break;}
   if(depth===1&&/^\s*:/.test(raw.slice(i+1))){try{keys.add(JSON.parse(raw.slice(start,i+1)));}catch{}}
  }return keys;
 }
 function planShape(value){
  if(!value||typeof value!=='object'||Array.isArray(value))return false;
  return own(value,'version')&&['intent','journey','cards','question','followups'].some(key=>own(value,key))||
   !!value.journey&&typeof value.journey==='object'&&Array.isArray(value.journey.days)||
   ['talk','clarify','recommend','plan','revise'].includes(value.intent)&&['journey','cards','question','followups'].some(key=>own(value,key));
 }
 function planEvidence(raw,value){
  if(planShape(value)||Array.isArray(value)&&value.some(planShape))return true;
  const keys=topKeys(raw);
  return keys.has('version')&&['intent','journey','cards','question','followups'].some(key=>keys.has(key))||
   keys.has('journey')&&/"days"\s*:/.test(raw)||
   /^\s*\{\s*"version"\s*:\s*\d*\s*,?\s*$/.test(raw);
 }
 function decode(raw){if(raw.length>LIMIT)return null;try{return JSON.parse(raw.trim());}catch{return null;}}
 function fenceAt(raw,start){
  const mark=/^(?:`{3,}|~{3,})/.exec(raw.slice(start));if(!mark)return null;
  const after=start+mark[0].length,lineEnd=raw.indexOf('\n',after),header=raw.slice(after,lineEnd<0?raw.length:lineEnd).trim();
  const named=/^(roamind[-_]journey|json)(?=\s|[\[{]|$)/i.exec(header);
  let contentStart=lineEnd<0?raw.length:lineEnd+1;
  if(named){const offset=raw.slice(after).search(/\S/);contentStart=after+Math.max(0,offset)+named[0].length;while(/\s/.test(raw[contentStart]||'')&&contentStart<raw.length)contentStart++;}
  const body=raw.slice(contentStart),closeRE=/(?:^|\n)[ \t]*(`{3,}|~{3,})[ \t]*(?=\r?\n|$)/g;
  let close=null,match;
  while((match=closeRE.exec(body)))if(match[1][0]===mark[0][0]&&match[1].length>=mark[0].length){close={start:contentStart+match.index,end:contentStart+match.index+match[0].length};break;}
  if(!close&&named){const first=raw[contentStart],end=['{','['].includes(first)?jsonEnd(raw,contentStart):-1;if(end>=0){const tail=/^[ \t]*(`{3,}|~{3,})/.exec(raw.slice(end));if(tail&&tail[1][0]===mark[0][0]&&tail[1].length>=mark[0].length)close={start:end,end:end+tail[0].length};}}
  return {start,mark:mark[0],header,name:named?.[1]?.toLowerCase()||'',contentStart,close,end:close?.end??raw.length,headerComplete:lineEnd>=0||!!named&&contentStart<raw.length};
 }
 function stripReasoning(value,pending=false){
  const raw=String(value||'');let out='',hidden=[];
  for(let i=0;i<raw.length;){
   if(!hidden.length){
    const fence=fenceAt(raw,i);if(fence){out+=raw.slice(i,fence.end);i=fence.end;continue;}
    if(raw[i]==='`'){const end=raw.indexOf('`',i+1);if(end>=0){out+=raw.slice(i,end+1);i=end+1;continue;}}
    if((raw[i]==='{'||raw[i]==='[')&&/^\s*(?:["{\]}]|$)/.test(raw.slice(i+1))){const end=jsonEnd(raw,i);out+=raw.slice(i,end<0?raw.length:end);i=end<0?raw.length:end;continue;}
   }
   if(raw[i]==='<'){
    const tag=/^<(\/?)(think|analysis|reasoning_content|reasoning|final|answer)(?:\s[^<>]*)?>/i.exec(raw.slice(i));
    if(tag){const name=tag[2].toLowerCase();if(reasoningNames.includes(name)){if(!tag[1])hidden.push(name);else{const at=hidden.lastIndexOf(name);if(at>=0)hidden=hidden.slice(0,at);}}i+=tag[0].length;continue;}
    const rest=raw.slice(i).toLowerCase();if((pending||rest.length>3)&&tagPrefixes.some(tag=>tag.startsWith(rest)))break;
   }
   if(!hidden.length)out+=raw[i];i++;
  }return out;
 }
 function inspect(value,pending=false){
  const original=String(value||''),raw=stripReasoning(original,pending),parts=[],candidates=[];let reasoningHidden=raw!==original;
  const candidate=(body,complete)=>{const value=decode(body);candidates.push({data:complete&&value&&typeof value==='object'&&!Array.isArray(value)&&value.version===1?value:null});};
  for(let i=0;i<raw.length;){
   const fence=fenceAt(raw,i);
   if(fence){
    const body=raw.slice(fence.contentStart,fence.close?.start??raw.length),value=decode(body),explicit=/^roamind[-_]journey$/i.test(fence.name),generic=fence.name==='json'||!fence.header;
    if(explicit||planShape(value)||generic&&planEvidence(body,value)){candidate(body,!!fence.close);i=fence.end;continue;}
    const prefix=fence.header.toLowerCase();
    if(!fence.close&&!fence.headerComplete&&prefix.length>=4&&['roamind-journey','roamind_journey'].some(name=>name.startsWith(prefix))){candidate('',false);i=fence.end;continue;}
    if(pending&&!fence.close&&(generic||!fence.headerComplete&&['roamind-journey','roamind_journey','json'].some(name=>name.startsWith(prefix))))break;
    parts.push(raw.slice(i,fence.end));i=fence.end;continue;
   }
   const delimiter=/^<roamind[-_]journey\s*>/i.exec(raw.slice(i));
   if(delimiter){const from=i+delimiter[0].length,close=/<\/roamind[-_]journey\s*>/i.exec(raw.slice(from));candidate(raw.slice(from,close?from+close.index:raw.length),!!close);i=close?from+close.index+close[0].length:raw.length;continue;}
   if((raw[i]==='{'||raw[i]==='[')&&/^\s*(?:["{\]}]|$)/.test(raw.slice(i+1))){
    const end=jsonEnd(raw,i),body=raw.slice(i,end<0?raw.length:end),value=decode(body);
    if(planEvidence(body,value)){candidate(body,end>=0);i=end<0?raw.length:end;continue;}
    if(value&&typeof value==='object'&&!Array.isArray(value)&&own(value,'reasoning_content')&&typeof value.content==='string'){
     const inner=inspect(value.content,pending);parts.push(inner.text);reasoningHidden=true;if(inner.hasProtocol)candidates.push({data:inner.invalid?null:inner.data});i=end;continue;
    }
    if(pending&&end<0)break;
    parts.push(body);i=end<0?raw.length:end;continue;
   }
   if(pending&&/^(?:`{1,2}|~{1,2})$/.test(raw.slice(i)))break;
   if(pending&&raw[i]==='<'&&['<roamind-journey>','<roamind_journey>'].some(tag=>tag.startsWith(raw.slice(i).toLowerCase())))break;
   parts.push(raw[i]);i++;
  }
  const hasProtocol=candidates.length>0,data=candidates.length===1?candidates[0].data:null;
  return {text:parts.join('').trimEnd(),data,hasProtocol,invalid:hasProtocol&&!data,reasoningHidden};
 }
 const api={inspect,visible:(value,pending=false)=>inspect(value,pending).text,stripReasoning};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.RoamindAssistantReply=api;
})(typeof globalThis!=='undefined'?globalThis:this);
