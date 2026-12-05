// The mini-program shows a readable suggestion when its chat has no native plan-card renderer.
// Keep the protocol available to explicit consumers; never turn a suggestion into a saved plan.
const reply=require('./assistant-reply');
const field=(value,limit=500)=>typeof value==='string'?reply.stripReasoning(value,false).trim().slice(0,limit):'';
const entries=(value,limit)=>Array.isArray(value)?value.slice(0,limit):[];
function visible(raw,pending=false){
 const result=reply.inspect(raw,pending),parts=[];
 if(result.text?.trim())parts.push(result.text.trim());
 if(!pending&&result.data){
  const data=result.data,question=field(data.question?.text,240);
  if(question){const options=entries(data.question.options,3).map(option=>field(option?.label,80)).filter(Boolean);parts.push(question+(options.length?'\n'+options.join(' / '):''));}
  const plan=data.journey;
  if(plan&&Array.isArray(plan.days)&&plan.days.length){
   const details=['建议行程（尚未保存）'+(field(plan.title,120)?'：'+field(plan.title,120):'')];
   const destinations=entries(plan.destinations,8).map(value=>field(value,64)).filter(Boolean);
   if(destinations.length)details.push(destinations.join(' → '));
   if(/^\d{4}-\d{2}-\d{2}$/.test(plan.startDate||''))details.push('出发日期：'+plan.startDate);
   const brief=entries(plan.brief,4).map(value=>field(value,160)).filter(Boolean);if(brief.length)details.push(brief.join('；'));
   entries(plan.days,14).forEach((day,index)=>{
    details.push(field(day?.title,100)||'第'+(index+1)+'天');
    entries(day?.items,10).forEach(item=>{
     const title=field(item?.title,140)||(item?.kind==='service'?'在地服务建议':item?.kind==='tour'?'精选路线建议':'');
     if(!title)return;
     const time=/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(item.time||'')?item.time+' ':'';
     const place=field(item.place,100),note=field(item.note,500);
     details.push('· '+time+title+(place?' · '+place:'')+(note?' — '+note:''));
    });
   });
   const assumptions=entries(plan.assumptions,3).map(value=>field(value,240)).filter(Boolean);if(assumptions.length)details.push('待确认：'+assumptions.join('；'));
   parts.push(details.join('\n'));
  }
  const cards=entries(data.cards,8).filter(card=>['service','tour'].includes(card?.kind)).map(card=>{
   const title=field(card.title,140)||(card.kind==='service'?'在地服务建议':'精选路线建议'),reason=field(card.reason,300);
   return title+(reason?'：'+reason:'');
  });
  if(cards.length)parts.push('可考虑的安排（尚未预订）\n'+cards.map(value=>'· '+value).join('\n'));
  const followups=entries(data.followups,3).map(option=>field(option?.label,80)).filter(Boolean);if(followups.length)parts.push('接下来可以：'+followups.join(' / '));
 }
 if(!pending&&result.invalid)parts.push('这条建议没有整理完整，请再试一次。');
 if(!pending&&!parts.length&&(result.hasProtocol||result.reasoningHidden))return '这条回复没有整理完整，请再试一次。';
 return parts.join('\n\n');
}
function raw(value,pending=false){return reply.stripReasoning(value,pending);}
function message(value){
 if(!value||value.role!=='assistant')return value;
 const original=value.raw??value.text??value.content??'',source=raw(original,false),text=visible(original,false);
 return {...value,text,...(source!==text?{raw:source}:{raw:undefined})};
}
module.exports={visible,raw,message};
