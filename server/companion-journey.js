import Journey from '../mobile-review/ai-journey-model.js';
import {parse,now} from './core.js';
import {memoryAllowed} from './companion.js';
import {verifiedServiceSku} from './services-core.js';
import {readVerifiedTour} from './tours.js';

// Only the catalogue's public projections leave this module. A model or caller
// can propose identifiers, never prices, verification flags or supplier facts.
export async function journeyCatalogue(c,references){
 let refs=Array.isArray(references)?references.filter(x=>x&&['service','tour'].includes(x.kind)&&Journey.validId(x.id)).slice(0,32):[];
 if(!refs.length){
  const services=await c.all("SELECT id FROM service_skus WHERE status IN ('bookable','consultation') ORDER BY updated_at DESC LIMIT 16");
  const tours=await c.all("SELECT id FROM tour_products WHERE status='published' ORDER BY published_at DESC LIMIT 12");
  refs=[...services.map(x=>({kind:'service',id:x.id})),...tours.map(x=>({kind:'tour',id:x.id}))];
 }
 const items=[];
 for(const ref of refs){
  if(ref.kind==='service'){
   const row=await verifiedServiceSku(c,ref.id);if(!row)continue;
   const detail=parse(row.details),supplier=await c.one('SELECT name FROM suppliers WHERE id=?',row.supplier_id);
   items.push({kind:'service',id:row.id,title:row.title,destination:row.destination,provider:supplier?.name||'在地行家',description:row.description,image:detail.image_url,category:row.category,duration:row.duration_minutes?row.duration_minutes+' 分钟':'时长待核实',places:[row.destination],tags:detail.tags||[],priceCents:row.min_price_cents,priceUnit:'次',serviceType:detail.service_type,available:true,checkedAt:now()});
  }else{
   let row;try{row=await readVerifiedTour(c,ref.id);}catch(error){if([404,409,422].includes(error.status))continue;throw error;}
   if(!row.departures.length)continue;
   const days=row.itinerary||[],prices=row.departures.map(x=>x.price_cents).filter(x=>Number.isSafeInteger(x)&&x>=0);
   items.push({kind:'tour',id:row.id,title:row.title,destination:row.destination,provider:row.agency?.name,description:row.description,image:row.cover_url,category:row.theme||'精选路线',duration:days.length?days.length+' 天':'班期中核实',places:[row.destination,...days.flatMap(d=>[d.destination,...(d.stops||[]).map(s=>s.place||s.name||s.title)])],tags:[row.theme].filter(Boolean),priceCents:prices.length?Math.min(...prices):null,priceUnit:'人',available:true,checkedAt:now()});
  }
 }
 return Journey.catalogue(items);
}

export async function journeyPreferences(c,client={}){
 if(!await memoryAllowed(c))return null;
 const today=new Date(Date.now()+28800000).toISOString().slice(0,10),preferences=parse(c.user.preferences);
 const rows=await c.all('SELECT destination FROM journeys WHERE customer_id=? AND deleted_at IS NULL AND destination IS NOT NULL ORDER BY created_at DESC LIMIT 20',c.user.id);
 const moments=await c.all('SELECT id,text,place,local_date FROM moments WHERE author_id=? AND deleted_at IS NULL AND local_date<=? ORDER BY local_date DESC LIMIT 60',c.user.id,today);
 const clues=Journey.profile({allowed:true,today,preferences:preferences.interests||[],books:[{id:'authorized-owned',destinations:[]}],moments:moments.map(m=>({...m,bookId:'authorized-owned',place:parse(m.place)}))});
 const local=Journey.sanitizeProfile(client)||{};
 return Journey.sanitizeProfile({
  visited_places:[...clues.visited_places,...(local.visited_places||[])],
  saved_places:[...rows.map(x=>x.destination),...(local.saved_places||[])],
  visited_refs:local.visited_refs||[],
  interests:[...(preferences.interests||[]),...clues.interests,...(local.interests||[])],
  recorded_topics:[...clues.recorded_topics,...(local.recorded_topics||[])],
  avoidances:[...clues.avoidances,...(local.avoidances||[])],
  location_hint:c.user.location_consent?local.location_hint:''
 });
}

export async function prepareJourneyAdvice(c,body,message,{history=[]}={}){
 const allowContextual=await memoryAllowed(c);
 const previous=Journey.dialogue(history.map(m=>({role:m.role,text:m.role==='assistant'?Journey.visible(m.content||m.text||''):m.content||m.text||'',...(m.role==='assistant'?{proposal:Journey.read(m.content||m.text||'')}:{})})),{allowContextual}).context;
 const dialogue=Journey.sanitizeDialogue(body.conversation_context||previous,{allowContextual});
 if(!Journey.wantsJourney(message)&&body.journey_mode!==true&&!dialogue.active_plan&&!dialogue.active_cards?.length&&!dialogue.previous_question)return null;
 const context=await journeyPreferences(c,body.authorized_preferences);
 const active=[...(dialogue.active_plan?.days||[]).flatMap(d=>d.items||[]),...(dialogue.active_cards||[])].filter(x=>['service','tour'].includes(x.kind));
 const requested=Array.isArray(body.journey_catalog)?body.journey_catalog:[];
 const references=[...new Map([...active,...requested].map(x=>[Journey.key(x||{}),x])).values()].slice(0,32);
 const catalogue=Journey.shortlist(await journeyCatalogue(c,references),message,context,dialogue);
 return {catalogue,context,dialogue,input:Journey.prompt(catalogue,context,dialogue)};
}

export function finishJourneyAdvice(raw,prepared){
 if(!prepared)return null;
 const result=Journey.parse(raw,prepared.catalogue);
 if(!result.hasProtocol)return null;
 return {...result,catalogue:prepared.catalogue,active_plan_incomplete:prepared.dialogue?.active_plan_incomplete===true};
}
