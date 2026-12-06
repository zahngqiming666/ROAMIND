/* Small, local presentation policy. It selects existing catalogue facts only;
   it cannot reserve, order, save an itinerary, or send a notification. */
(function(root){
 'use strict';
 const text=value=>typeof value==='string'?value.trim():'';
 const key=item=>item.kind+':'+item.id;
 const unique=value=>[...new Set(value.filter(Boolean))];
 const generic=new Set(['古镇','古城','市区','景区','街巷','公园','村口','交通枢纽','目的地','当地','附近','这里','那里']);
 const needs=[
  {words:['摄影','旅拍','拍照','人像','写真'],types:/photo|film|摄影|旅拍|写真|拍摄|影像/},
  {words:['向导','导览','讲解','建筑','文化'],types:/guide|向导|导览|讲解|文化/},
  {words:['手作','拓印','工艺','体验'],types:/experience|手作|拓印|工艺|体验/},
  {words:['住宿','酒店','民宿','客房'],types:/stay|住宿|酒店|民宿|客房/},
  {words:['接送','接机','接站','用车','包车','交通'],types:/transfer|charter|接送|接机|接站|用车|包车|交通/}
 ];
 const escape=value=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 function excluded(query,word){
  for(const clause of query.split(/[，,。；;！？!?\n]/))for(const found of clause.matchAll(new RegExp(escape(word),'g'))){
   const before=clause.slice(0,found.index),after=clause.slice(found.index+word.length);
   if(/(?:不去|不想去|不考虑|不喜欢|不想|不要|不用|不必|避免|避开|排除|别)(?:(?!但是|不过|改成|而是|想要).){0,18}$/.test(before)||/^\s*(?:就)?(?:不去|不需要|不要|不用|算了)/.test(after))return true;
  }return false;
 }
 function requested(query){
  const serviceWords=['摄影师','旅拍','写真','向导','导游','导览','讲解','手作体验','拓印体验','住宿','酒店','民宿','客房','接送','接机','接站','用车','包车'];
  return serviceWords.some(word=>query.includes(word)&&!excluded(query,word))&&/(?:推荐|帮|找|需要|想|看看|安排|咨询|有没有|可以)/.test(query)||/(?:推荐|找|看看|了解|需要|安排).{0,8}(?:服务|项目)/.test(query)&&!/(?:不|别|不用|不要).{0,5}(?:推荐|找|安排|需要|服务|项目)/.test(query);
 }
 function declined(query){
  if(requested(query))return false;
  return /(?:别|不要|不用|不必|不想|暂不|先不).{0,6}(?:推荐|推销|安排服务|安排项目)|(?:不需要|不要|不用|不必).{0,5}(?:服务|项目)|(?:^|[，,。；;！？!?\s])(?:先|暂时|这次)?(?:不用了|不需要了|不用|不需要|暂不安排|先不安排)(?=$|[，,。；;！？!?\s])|(?:我|我们)(?:自己|自行)(?:安排|逛|走|玩)/.test(query);
 }
 function locations(item){
  return unique([item.destination,...(item.places||[])].flatMap(value=>text(value).split(/[、，,·→\/]|与|及/)).map(value=>value.replace(/\s+/g,'').trim()).flatMap(value=>[value,value.replace(/(?:古镇|古城|城区|市|区|县)$/,'')]).filter(value=>value.length>=2&&value.length<=40&&!generic.has(value)));
 }
 function includesPlace(value,place){return text(value).replace(/\s+/g,'').includes(place);}
 function destinationMatch(item,{message='',plan=null,question='',currentDay=null}={}){
  const places=locations(item).sort((a,b)=>a.length-b.length),days=Array.isArray(plan?.days)?plan.days:[];
  for(const [index,day]of days.entries()){
   if(Number.isInteger(currentDay)&&currentDay!==index)continue;
   const activities=(day.items||[]).filter(x=>x.kind==='activity'),matching=places.find(place=>!excluded(message,place)&&activities.some(activity=>includesPlace(activity.place,place)));
   if(matching)return {place:matching,day:index+1,dayText:activities.map(x=>[x.title,x.note].filter(Boolean).join(' ')).join(' ')};
  }
  if(Number.isInteger(currentDay)&&days[currentDay]?.items.some(x=>x.kind==='activity'&&text(x.place)))return null;
  const planned=places.find(place=>!excluded(message,place)&&(plan?.destinations||[]).some(value=>includesPlace(value,place)));
  if(planned)return {place:planned,day:0,dayText:''};
  const future=/(?:想去|打算|准备|计划|明天|后天|下周|周末|接下来|行程|旅行|安排|这次|要去|会去|会到)/.test(message);
  if(!future&&/(?:去年|以前|上次|曾经|去过|去年的)/.test(message))return null;
  if(!future&&!requested(message)&&!/(?:去|到|前往|出发)/.test(message)&&!/(?:哪里|哪儿|目的地)/.test(question))return null;
  const place=places.find(value=>includesPlace(message,value)&&!excluded(message,value));
  return place?{place,day:0,dayText:''}:null;
 }
 function suitability(item,message,match){
  const facts=[item.category,item.serviceType,item.title,...(item.tags||[])].join(' '),applicable=needs.filter(n=>n.types.test(facts));
  if(applicable.some(n=>n.words.some(word=>excluded(message,word))))return null;
  if(/(?:已经|已|订好|定好).{0,7}(?:酒店|住宿|民宿)|(?:酒店|住宿|民宿).{0,6}(?:订好|定好)/.test(message)&&/stay|住宿|酒店|民宿|客房/.test(facts))return null;
  const need=applicable.flatMap(n=>n.words).find(word=>message.includes(word)&&!excluded(message,word));
  const dayNeed=applicable.flatMap(n=>n.words).find(word=>match.dayText.includes(word)&&!excluded(match.dayText,word));
  const base=/guide|experience|向导|手作|导览|体验/.test(facts)?2:0;
  const type=/photo|film|摄影|旅拍|写真/.test(facts)?'旅拍':/guide|向导|导览|讲解/.test(facts)?'向导':/transfer|接送|接机|接站/.test(facts)?'接送':/charter|包车/.test(facts)?'包车':/stay|住宿|酒店|民宿|客房/.test(facts)?'住宿':/experience|手作|拓印|工艺|体验/.test(facts)?'在地体验':'在地服务';
  return {need:need||dayNeed||'',fromDay:!need&&!!dayNeed,type,score:(match.day?5:0)+(need?12:dayNeed?7:0)+base};
 }
 function why(match,fit){
  const start=match.day?'第 '+match.day+' 天安排在'+match.place:'这次会到'+match.place;
  if(fit.type==='向导'&&/古镇|文化|街巷|建筑|老街/.test(match.dayText))return start+'，当天有街巷或文化活动，当地向导可以补充讲解。';
  if(['接送','包车'].includes(fit.type)&&/抵达|返程|接站|接机|前往|交通/.test(match.dayText))return start+'，当天有交通衔接，可以把这项'+fit.type+'放进安排里核对。';
  return start+'，'+(fit.need?(fit.fromDay?'当天有':'你提到')+fit.need+'，这项'+fit.type+'可作为当天备选。':'这里有'+fit.type+'服务，需要的话我可以帮你接进行程。');
 }
 function planKey(plan,id=''){
  if(id)return 'book:'+id;
  if(!plan)return '';
  return JSON.stringify([text(plan.title),text(plan.startDate),unique((plan.destinations||[]).map(text))]);
 }
 function ended(plan,today){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(today)||!/^\d{4}-\d{2}-\d{2}$/.test(plan?.startDate||''))return false;
  const start=new Date(plan.startDate+'T12:00:00Z');if(!Number.isFinite(+start)||start.toISOString().slice(0,10)!==plan.startDate)return false;
  start.setUTCDate(start.getUTCDate()+Math.max(1,plan.days?.length||0)-1);return start.toISOString().slice(0,10)<today;
 }
 function createTracker(){
  const sessions=new Map(),plans=new Map();
  const bounded=(map,key,value)=>{map.set(key,value);if(map.size>40)map.delete(map.keys().next().value);return value;};
  function begin({session='default',owner='',turnId='',message='',messages=[],plan=null,bookId='',question='',currentDay=null,selectedServices=[],today=''}={}){
   const id=owner+'|'+session,state=sessions.get(id)||bounded(sessions,id,{seen:new Set(),turns:new Set(),turn:0,last:-10,count:0,paused:false});
   for(const row of messages){
    if(row.partial||row.demo||row.contextual)continue;
    if(row.role==='user'&&declined(text(row.text)))state.paused=true;
    if(row.role==='assistant')for(const ref of [...(row.proposal?.cards||[]),...(row.proposal?.serviceSuggestion?.items||[])])if(ref.kind==='service')state.seen.add(key(ref));
   }
   const token=turnId||String(state.turn+1);if(!state.turns.has(token)){state.turns.add(token);state.turn++;if(state.turns.size>80)state.turns.delete(state.turns.values().next().value);}
   const query=text(message);if(declined(query))state.paused=true;
   return {id,owner,state,query,explicit:requested(query),plan,bookId,question,currentDay,selectedServices,today,turn:state.turn};
  }
  function planState(context,plan=context.plan){
   const id=planKey(plan,context.bookId);if(!id)return null;
   const full=context.owner+'|'+id;return plans.get(full)||bounded(plans,full,{seen:new Set(),paused:false});
  }
  function filter(context,items,retained=[]){
   const keep=new Set(retained.map(key)),memory=planState(context),paused=context.state.paused||memory?.paused||ended(context.plan,context.today);
   return items.filter(item=>item.kind!=='service'||keep.has(key(item))||(!paused||context.explicit)&&(!context.state.seen.has(key(item))&&!memory?.seen.has(key(item))||context.explicit));
  }
  function choose(context,{items=[],proposal=null}={}){
   const plan=proposal?.journey||context.plan,memory=planState(context,plan),state=context.state;
   if(!context.explicit&&ended(plan,context.today))return null;
   if(state.paused&&memory)memory.paused=true;
   if((state.paused||memory?.paused)&&!context.explicit)return null;
   if(!context.explicit&&(state.count>=2||context.turn-state.last<3))return null;
   const inPlan=new Set((plan?.days||[]).flatMap(d=>d.items||[]).filter(x=>x.kind==='service').map(key));
   const selected=[...context.selectedServices,...(plan?.days||[]).flatMap(d=>d.items||[]).filter(x=>x.kind==='service')];
   const selectedFacts=selected.map(ref=>{const actual=items.find(item=>item.kind==='service'&&item.id===ref.id);return [actual?.category,actual?.serviceType,actual?.title,ref.title].filter(Boolean).join(' ')});
   const suggested=new Set((proposal?.cards||[]).filter(x=>x.kind==='service').map(key));
   const ranked=items.flatMap((item,index)=>{
    if(item.kind!=='service'||item.available!==true||!item.sample&&!text(item.checkedAt)||inPlan.has(key(item))||state.seen.has(key(item))||memory?.seen.has(key(item)))return [];
    if(context.selectedServices.some(ref=>ref.id===item.id)||needs.some(n=>n.types.test([item.category,item.serviceType,item.title].join(' '))&&selectedFacts.some(facts=>n.types.test(facts))))return [];
    const match=destinationMatch(item,{message:context.query,plan,question:context.question,currentDay:context.currentDay});if(!match)return [];
    const fit=suitability(item,context.query,match);if(!fit)return [];
    return [{item,match,reason:why(match,fit),score:fit.score+(suggested.has(key(item))?1:0),index}];
   }).sort((a,b)=>b.score-a.score||a.index-b.index);
   const picked=ranked.slice(0,context.explicit?2:1);if(!picked.length)return null;
   for(const entry of picked){state.seen.add(key(entry.item));memory?.seen.add(key(entry.item));}
   if(!context.explicit)state.count++;state.last=context.turn;
   return {items:picked.map(({item,match,reason})=>({kind:'service',id:item.id,reason,day:match.day,place:match.place})),sample:picked.every(x=>x.item.sample),status:'offered',context:{...context,plan}};
  }
  function dismiss(suggestion){
   if(!suggestion?.context)return;suggestion.status='dismissed';suggestion.context.state.paused=true;
   const memory=planState(suggestion.context,suggestion.context.plan);if(memory)memory.paused=true;
  }
  function linkPlan({context,plan,bookId,bookPlan}={}){
   if(!context||!bookId)return;
   const ids=unique([planKey(plan),planKey(bookPlan),planKey(null,bookId)]).map(id=>context.owner+'|'+id),records=ids.map(id=>plans.get(id)).filter(Boolean);
   const merged={paused:context.state.paused||records.some(row=>row.paused),seen:new Set(records.flatMap(row=>[...row.seen]))};
   for(const id of ids)bounded(plans,id,merged);
  }
  return {begin,filter,choose,dismiss,linkPlan};
 }
 const api={declined,requested,locations,destinationMatch,suitability,ended,createTracker};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.AIServiceSuggestions=api;
})(typeof globalThis!=='undefined'?globalThis:this);
