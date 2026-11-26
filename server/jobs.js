import {runAccountDeletionMaintenance} from './account-deletion.js';
import {runJourneyMemoryMaintenance} from './journey-memory.js';
import {Context,now,uid,parse} from './core.js';
import {runServiceMaintenance} from './service-jobs.js';
import {runPlatformMaintenance} from './platform-jobs.js';
import {processPaymentJobs} from './payment-routes.js';
import {runSupplierMaintenance} from './sla.js';
import {runJourneyMediaMaintenance} from './journey-media.js';
// 每条作业均使用原子批次及唯一键，多个调度器重复执行不会重复产生业务记录。
export async function runMaintenance(env){
 const accountDeletionResult=await runAccountDeletionMaintenance(env);
 const c=new Context(new Request('http://jobs.local'),env);c.user={id:'system:maintenance'};
 const due=await c.all("SELECT * FROM reminder_tasks WHERE status='pending' AND due_at<=? ORDER BY due_at LIMIT 100",now());let delivered=0;
 for(const task of due){try{const n=now();const order=task.order_id?await c.one('SELECT status FROM orders WHERE id=?',task.order_id):null;if(order&&['cancelling','cancelled'].includes(order.status)){await c.stmt("UPDATE reminder_tasks SET status='cancelled',updated_at=?,version=version+1 WHERE id=? AND status='pending'",n,task.id).run();continue}await env.DB.batch([
 c.stmt("INSERT OR IGNORE INTO notification_records(id,created_at,updated_at,version,customer_id,reminder_id,order_id,type,title,status) SELECT ?,?,?,1,customer_id,id,order_id,type,title,'delivered_in_app' FROM reminder_tasks WHERE id=? AND status='pending'",uid('not'),n,n,task.id),
 c.stmt("UPDATE reminder_tasks SET status='delivered_in_app',updated_at=?,version=version+1 WHERE id=? AND status='pending'",n,task.id)
 ]);delivered++}catch(error){console.error('Reminder failed',task.id,String(error).slice(0,100))}}
 const expired=await c.all("SELECT b.* FROM bookings b WHERE b.status='confirmed' AND b.expires_at<=? AND NOT EXISTS(SELECT 1 FROM order_items i WHERE i.booking_id=b.id) LIMIT 100",now());
 for(const b of expired){const x=new Context(c.request,env);x.user=c.user;try{x.guard("SELECT status='confirmed' AND expires_at<=? FROM bookings WHERE id=?",now(),b.id);x.update('bookings',b,{status:'expired'});x.add('UPDATE availability SET reserved=max(0,reserved-?),version=version+1,updated_at=? WHERE sku_id=? AND date=?',b.people,now(),b.sku_id,b.date);x.audit('booking.expired','booking',b.id,'confirmed','expired','供应商确认期限已到');await x.commit()}catch{}}
 const expiredQuotes=await c.all("SELECT * FROM quotes WHERE status='sent' AND expires_at<=? LIMIT 100",now());
 for(const q of expiredQuotes){const x=new Context(c.request,env);x.user=c.user;try{x.guard("SELECT status='sent' AND expires_at<=? FROM quotes WHERE id=?",now(),q.id);x.update('quotes',q,{status:'expired'});x.audit('quote.expired','quote',q.id,'sent','expired','报价确认期限已到');await x.commit()}catch{}}
 const overdue=await c.all("SELECT * FROM task_assignments WHERE due_at<? AND escalation_at IS NULL AND status IN ('open','claimed','in_progress') LIMIT 100",now());
 for(const t of overdue){const x=new Context(c.request,env);x.user=c.user;try{x.guard('SELECT escalation_at IS NULL FROM task_assignments WHERE id=?',t.id);x.update('task_assignments',t,{escalation_at:now()});x.audit('task.overdue','task',t.id,t.status,'escalated','任务超过处理时限，请管理员协调');const admins=await c.all("SELECT customer_id FROM staff WHERE active=1 AND roles LIKE '%\"admin\"%' AND (expires_at IS NULL OR expires_at>?)",now());for(const a of admins)x.notify(a.customer_id,`任务「${t.title}」已超时，需要协调`,'task_escalation');await x.commit()}catch{}}
 const supplierResult=await runSupplierMaintenance(env);
 const serviceResult=await runServiceMaintenance(env);
 const platformResult=await runPlatformMaintenance(env);
 const paymentResult=await processPaymentJobs(env);
 const journeyMediaResult=await runJourneyMediaMaintenance(env);
 const journeyMemoryResult=await runJourneyMemoryMaintenance(env);
 const pending=await c.all("SELECT * FROM integration_events WHERE status IN ('pending','failed') AND next_attempt_at<=? ORDER BY created_at LIMIT 100",now());
 let applied=0;
 for(const e of pending){const x=new Context(c.request,env);x.user=c.user;try{
  x.guard("SELECT version=? AND status IN ('pending','failed') FROM integration_events WHERE id=?",e.version,e.id);
  if(env.DIMAI_URL){const url=new URL(env.DIMAI_URL);if(url.protocol!=='https:')throw new Error('地脉地址必须使用 HTTPS');if(!env.DIMAI_TOKEN)throw new Error('地脉集成密钥尚未配置');const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${env.DIMAI_TOKEN}`,'Idempotency-Key':e.event_key},body:JSON.stringify({event_key:e.event_key,type:e.type,entity_id:e.entity_id,payload:parse(e.payload)}),signal:AbortSignal.timeout(5000)});if(!response.ok)throw new Error(`地脉响应 ${response.status}`)}else{x.add('INSERT OR IGNORE INTO integration_inbox(id,created_at,updated_at,version,event_key,type,entity_id,payload) VALUES(?,?,?,1,?,?,?,?)',uid('inb'),now(),now(),e.event_key,e.type,e.entity_id,e.payload)}
  x.update('integration_events',e,{status:'applied',attempts:e.attempts+1,last_error:null});await x.commit();applied++;
 }catch(error){const backoff=Math.min(86400000,30000*2**Math.min(e.attempts,10));await c.stmt("UPDATE integration_events SET status='failed',attempts=attempts+1,last_error=?,next_attempt_at=?,updated_at=?,version=version+1 WHERE id=? AND version=?",String(error).slice(0,200),new Date(Date.now()+backoff).toISOString(),now(),e.id,e.version).run()}}
 await c.stmt('DELETE FROM ai_conversations WHERE journey_id IS NULL AND archived_at IS NULL AND expires_at<?',now()).run();
 await c.stmt("UPDATE private_media SET status='expired',updated_at=?,version=version+1 WHERE status='uploading' AND expires_at<=?",now(),now()).run();
 await c.stmt('DELETE FROM sessions WHERE expires_at<?',now()).run();
 await c.stmt('DELETE FROM rate_limits WHERE CAST(substr(id,instr(id,\':\')+1) AS INTEGER)<?',Math.floor(Date.now()/60000)-1440).run();
 const priorHealth=parse((await c.one("SELECT value FROM content_config WHERE key='sla_scheduler_health'"))?.value);
 await c.stmt("INSERT INTO content_config(id,created_at,updated_at,key,value) VALUES(?,?,?,'sla_scheduler_health',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at,version=content_config.version+1",uid('cfg'),now(),now(),JSON.stringify({last_success_at:now(),run_source:env.JOB_SOURCE||'manual_or_test',last_unattended_success_at:['worker_cron','external_token','node_interval'].includes(env.JOB_SOURCE)?now():priorHealth.last_unattended_success_at||null,last_cron_success_at:env.JOB_SOURCE==='worker_cron'?now():priorHealth.last_cron_success_at||null,...supplierResult})).run();
 return {account_deletion:accountDeletionResult,delivered,applied,processed:pending.length,...supplierResult,services:serviceResult,reminder_rules:platformResult,payments:paymentResult,journey_media:journeyMediaResult,journey_memory:journeyMemoryResult};
}
