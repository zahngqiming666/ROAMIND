import {Context,parse} from './core.js';
const ident=value=>'"'+String(value).replaceAll('"','""')+'"';
const batches=values=>{const result=[];for(let i=0;i<values.length;i+=70)result.push(values.slice(i,i+70));return result;};
const placeholders=values=>values.map(()=>'?').join(',');
// Authored content belongs to its author, never to a shared container's owner.
const independent=new Set(['moments','journey_days','journey_media','journey_shares','journey_plans','journey_links','journey_exports','journey_copy_sources','journey_companions']);
const directColumns={journey_folio_leaves:['owner_id'],journey_folio_grants:['owner_id','editor_id'],moment_annotations:['customer_id'],journey_companions:['created_by'],journey_days:['created_by'],journey_shares:['customer_id'],journey_copy_sources:['customer_id']};
const erase=new Set(('model_request_usage support_access_grants companion_media_attempts companion_media_notes companion_vectors companion_turns local_accounts companion_aliases companion_settings sessions recommendation_logs ai_dialogue_messages ai_conversations files media_chunks media_bindings private_media journey_media_chunks journey_media_versions journey_media_objects journey_media_clients journey_media_uploads journey_media moment_annotations journey_folio_grants journey_folio_leaves moment_revisions moments journey_days journey_links journey_treasures journey_memory_reminders journey_memory_settings journey_memories journey_service_favorites journey_exports journey_invitations journey_members journey_share_grants journey_share_reports journey_share_appeals journey_copy_previews journey_copy_sources journey_companions notification_records reminder_tasks rule_deliveries service_reviews service_booking_reviews tour_reviews supplier_member_roles supplier_members').split(' '));
// Retained business records contain keys, state and actual financial facts only.
// All arbitrary prose, phone numbers, address fields, contracts, preferences,
// snapshots, evidence and external login/payment identifiers are removed.
const retained=new Set(('id version created_at updated_at status amount amount_cents total_cents confirmed_total_cents confirmed_price_cents basis_cents fee_cents refund_cents agency_cents platform_cents cost_cents payment_mode currency app_id mch_id provider provider_reference kind type line stage channel service_type place_type urgency business_id reference_type reference_id entity_type entity_id event_id intent_id digest provider_id ledger_id provider_transaction_id out_trade_no out_refund_no provider_refund_id revision generation rank score people reserved_people capacity_released reserved sequence day_number count attempts').split(' '));
const internal=new Set(['customers','account_deletions','account_media_writes','account_deletion_revocations','transaction_guards','rate_limits','idempotency','audit_log','integration_events','integration_inbox']);

async function schema(c){
 const tables=await c.all("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_%' ESCAPE '\\'");const result=new Map();
 for(const {name} of tables){const columns=await c.all('PRAGMA table_info('+ident(name)+')');if(!columns.some(x=>x.name==='id'))continue;result.set(name,{columns,fks:await c.all('PRAGMA foreign_key_list('+ident(name)+')')});}return result;
}
async function scopeRows(c,tables,customer){
 const selected=new Map(),add=(table,rows)=>{if(!selected.has(table))selected.set(table,new Set());const ids=selected.get(table),before=ids.size;for(const row of rows)ids.add(row.id);return ids.size!==before;};
 for(const [name,table] of tables){if(internal.has(name))continue;
  const fields=directColumns[name]||table.fks.filter(f=>f.table==='customers'&&!['registered_by','reviewed_by','recorded_by','resolved_by','approved_by','bound_by','revoked_by'].includes(f.from)).map(f=>f.from);
  for(const field of ['actor_id','customer_id','author_id'])if(table.columns.some(x=>x.name===field)&&!fields.includes(field)&&!directColumns[name])fields.push(field);
  if(fields.length)add(name,await c.all(`SELECT id FROM ${ident(name)} WHERE ${fields.map(field=>ident(field)+'=?').join(' OR ')}`,...fields.map(()=>customer)));
 }
 let changed=true;while(changed){changed=false;
  for(const [name,table] of tables){if(internal.has(name))continue;
   for(const fk of table.fks){const parents=selected.get(fk.table);if(!parents?.size||fk.table==='customers')continue;
    if(independent.has(name)&&['journeys','journey_days','moments','journey_shares','journey_copy_templates'].includes(fk.table))continue;
    for(const chunk of batches([...parents]))if(add(name,await c.all(`SELECT id FROM ${ident(name)} WHERE ${ident(fk.from)} IN (${placeholders(chunk)})`,...chunk)))changed=true;
   }
  }
  // These business tables use declared polymorphic IDs rather than SQL FKs.
  const business=[...new Set(['orders','bookings','service_demands','service_bookings','tour_bookings','tour_orders','trip_requests','service_tickets','discovery_submissions'].flatMap(name=>[...(selected.get(name)||[])]))];
  for(const [table,field] of [['supplier_tasks','reference_id'],['business_deadlines','business_id'],['ops_conversions','business_id'],['payment_operations','entity_id'],['payment_receipts','entity_id'],['payment_facts','intent_id']]){
   const ids=table.startsWith('payment_')?[...business,...(selected.get('payment_intents')||[]),...(selected.get('payment_refund_intents')||[])]:business;
   for(const chunk of batches(ids))if(add(table,await c.all(`SELECT id FROM ${ident(table)} WHERE ${ident(field)} IN (${placeholders(chunk)})`,...chunk)))changed=true;
  }
 }
 return selected;
}
async function records(c,table,ids,columns='*'){const rows=[];for(const chunk of batches([...(ids||[])]))rows.push(...await c.all(`SELECT ${columns} FROM ${ident(table)} WHERE id IN (${placeholders(chunk)})`,...chunk));return rows;}
function selectedSql(c,verb,table,ids,suffix='',args=[]){for(const chunk of batches([...(ids||[])]))c.add(`${verb} ${ident(table)} ${suffix}${suffix?' ':''}WHERE id IN (${placeholders(chunk)})`,...args,...chunk);}
async function storageKeys(c,selected,customer){
 const keys=new Set();for(const table of ['files','media_chunks','journey_media','journey_media_versions','journey_media_chunks','journey_media_objects'])for(const row of await records(c,table,selected.get(table),'storage_key'))if(row.storage_key)keys.add(row.storage_key);
 for(const row of await c.all('SELECT storage_key FROM account_media_writes WHERE customer_id=?',customer))keys.add(row.storage_key);return keys;
}
function blank(column){if(!column.notnull)return null;if(/INT|REAL|NUM|DOUBLE/i.test(column.type))return 0;return /^(companions|media_ids|source_ids|selection|snapshot|attachments|sources|handoff|match_reasons|roles|areas|capabilities|service_types)$/.test(column.name)?'[]':['details','content','preferences','policy_snapshot','business_context','slots','service_snapshots','proposal','notes','ratings','itinerary','accommodation'].includes(column.name)?'{}':'';}

export async function purgeAccountData(env,customer,{at=new Date().toISOString()}={}){
 const c=new Context(new Request('http://account-purge.local'),env);c.user={id:'system:account-deletion'};
 const account=await c.one("SELECT * FROM customers WHERE id=? AND status='deactivated'",customer);if(!account)throw Error('ACCOUNT_NOT_LOCKED');
 // Wait for known in-flight puts. A late continuation also checks lockdown and
 // removes its object itself; expired leases permit recovery after a crash.
 if(await c.one("SELECT id FROM account_media_writes WHERE customer_id=? AND status='pending' AND lease_until>? LIMIT 1",customer,at))throw Error('MEDIA_WRITE_IN_FLIGHT');
 const tables=await schema(c),selected=await scopeRows(c,tables,customer),keys=await storageKeys(c,selected,customer);
 if(keys.size&&!env.BUCKET?.delete)throw Error('MEDIA_STORAGE_UNAVAILABLE');
 for(const key of keys)await env.BUCKET.delete(key); // Failure preserves metadata for retry.

 const moments=selected.get('moments')||new Set(),days=selected.get('journey_days')||new Set(),shares=selected.get('journey_shares')||new Set(),templates=selected.get('journey_copy_templates')||new Set(),journeys=selected.get('journeys')||new Set();
 // Other publishers may have authorized snapshots of this author's text.
 // Remove just those entries, preserving every other author's own content.
 for(const row of await c.all("SELECT id,selection,snapshot FROM journey_shares WHERE customer_id<>?",customer)){
  const selection=parse(row.selection,[]),snapshot=parse(row.snapshot,[]),keep=x=>x.author_id!==customer&&!moments.has(x.moment_id);
  const a=Array.isArray(selection)?selection.filter(keep):[],b=Array.isArray(snapshot)?snapshot.filter(keep):[];
  if(a.length!==selection.length||b.length!==snapshot.length)c.add("UPDATE journey_shares SET selection=?,snapshot=?,status='revoked',revoked_at=?,preview_hash=NULL,updated_at=?,version=version+1 WHERE id=?",JSON.stringify(a),JSON.stringify(b),at,at,row.id);
 }
 for(const row of await c.all('SELECT * FROM journey_copy_sources WHERE customer_id<>?',customer))if(shares.has(row.source_share_id)||templates.has(row.template_id)||journeys.has(row.source_journey_id)||journeys.has(row.root_journey_id))c.add("UPDATE journey_copy_sources SET source_share_id=NULL,source_journey_id=NULL,root_share_id=NULL,root_journey_id=NULL,template_id=NULL,provenance='source_withdrawn',updated_at=?,version=version+1 WHERE id=?",at,row.id);
 for(const chunk of batches([...days]))c.add(`UPDATE moments SET day_id=NULL WHERE day_id IN (${placeholders(chunk)}) AND author_id<>?`,...chunk,customer);
 for(const chunk of batches([...moments])){
  c.add(`UPDATE journey_media SET moment_id=NULL WHERE moment_id IN (${placeholders(chunk)}) AND customer_id<>?`,...chunk,customer);
  c.add(`UPDATE journey_links SET moment_id=NULL WHERE moment_id IN (${placeholders(chunk)}) AND customer_id<>?`,...chunk,customer);
 }
 c.add("UPDATE journey_companions SET customer_id=NULL,target_customer_id=NULL,status='revoked',updated_at=?,version=version+1 WHERE created_by<>? AND (customer_id=? OR target_customer_id=?)",at,customer,customer,customer);
 c.add('UPDATE media_bindings SET revoked_by=NULL WHERE revoked_by=?',customer);

 // Empty container tombstones protect foreign authors' original Moment/day IDs.
 for(const [name,ids] of selected){if(!ids.size||erase.has(name))continue;const table=tables.get(name);if(!table)continue;
  const keys=new Set(table.fks.map(f=>f.from)),changes={};
  for(const column of table.columns){if(retained.has(column.name)||keys.has(column.name))continue;changes[column.name]=blank(column);}
  if(name==='journeys')Object.assign(changes,{title:'',destination:null,source_type:null,source_id:null,client_id:null,client_hash:null,deleted_at:at,color:'paper',timezone:'UTC',visibility:'private'});
  if(name==='journey_plans')Object.assign(changes,{content:'{}',service_snapshots:'{}',deleted_at:at});
  if(name==='journey_shares')Object.assign(changes,{status:'revoked',scope:'private',source_mode:'journey',title:'',settings:'{}',selection:'[]',snapshot:'[]',revoked_at:at,deleted_at:at});
  if(name==='journey_copy_templates')Object.assign(changes,{status:'revoked',selection:'[]',snapshot:'{}',service_snapshots:'{}',revoked_at:at});
  if(name==='tour_orders')changes.snapshot=JSON.stringify({product:{title:'已注销用户订单',itinerary:[]},departure:{}});
  if(name==='discovery_submissions')changes.fingerprint='deleted:'+customer+':'+name;
  // Unique fingerprints must stay distinct even after their prose is removed.
  if(name==='discovery_submissions'){delete changes.fingerprint;for(const id of ids)c.add('UPDATE discovery_submissions SET fingerprint=? WHERE id=?','deleted:'+id,id);}
  if(Object.keys(changes).length)selectedSql(c,'UPDATE',name,ids,'SET '+Object.keys(changes).map(key=>ident(key)+'=?').join(',')+',version=version+1',Object.values(changes));
 }
 // Topological order deletes dependent personal rows before their parents.
 const removing=new Set([...selected.keys()].filter(name=>erase.has(name)&&selected.get(name).size));
 while(removing.size){const leaves=[...removing].filter(parent=>![...removing].some(child=>child!==parent&&tables.get(child)?.fks.some(f=>f.table===parent)));if(!leaves.length)throw Error('PERSONAL_DATA_DELETE_CYCLE');for(const table of leaves){selectedSql(c,'DELETE FROM',table,selected.get(table));removing.delete(table);}}
 const affected=new Set([customer,...[...selected.values()].flatMap(ids=>[...ids])]);
 // Receipts/event caches are copies too. Delete receipts containing a scoped ID
 // so old idempotency keys cannot retain another author's removed snapshot.
 for(const chunk of batches([...affected])){
  const conditions=chunk.map(()=>"instr(response,?)>0").join(' OR ');c.add(`DELETE FROM idempotency WHERE ${conditions}`,...chunk);
  for(const table of ['integration_events','integration_inbox'])c.add(`DELETE FROM ${table} WHERE entity_id IN (${placeholders(chunk)}) OR ${chunk.map(()=>"instr(payload,?)>0").join(' OR ')}`,...chunk,...chunk);
  c.add(`DELETE FROM audit_log WHERE actor_id IN (${placeholders(chunk)}) OR entity_id IN (${placeholders(chunk)})`,...chunk,...chunk);
 }
 c.add('DELETE FROM idempotency WHERE scope LIKE ?',customer+':%');c.add('DELETE FROM rate_limits WHERE id LIKE ?',customer+':%');
 c.add('DELETE FROM account_media_writes WHERE customer_id=?',customer);
 c.add("UPDATE customers SET external_id=?,name='',preferences='{}',location_consent=0,status='deactivated',updated_at=?,version=version+1 WHERE id=?",'deleted:'+crypto.randomUUID(),at,customer);
 c.guard("SELECT status='processing' FROM account_deletions WHERE customer_id=?",customer);
 await c.commit();
}
