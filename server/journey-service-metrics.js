import {fail,now} from './core.js';

const minimumSamples=5;
function metric({n=0,value=null,source,label,unit='ratio',reason=null}){
 const sample_count=Number(n)||0,known=sample_count>=minimumSamples&&typeof value==='number'&&Number.isFinite(value);
 return {value:known?value:null,sample_count,source,label,unit,reason:known?null:reason||(sample_count?`有效样本少于${minimumSamples}个`:'当前周期没有可核对的样本')};
}
const tourJoins='JOIN tour_departures d ON d.id=o.departure_id JOIN tour_products p ON p.id=d.product_id JOIN travel_agencies a ON a.id=p.agency_id';

// The caller resolves and authorizes the service reference first. These queries
// return aggregate business facts only; neither archives nor event counts are read.
export async function serviceMetrics(c,supplierId,days=90){
 days=Number(days);if(![30,90,365].includes(days))fail(422,'METRICS_PERIOD','请选择30、90或365天的统计周期');
 const to=now(),from=new Date(Date.parse(to)-days*86400000).toISOString();
 const [response,terminal,reviews,complaints]=await Promise.all([
  c.one(`WITH observations AS (
   SELECT CASE WHEN t.reference_type='service_demand' THEN x.notification_success_at ELSE t.dispatched_at END AS dispatched_at,
          t.response_due_at,t.first_response_at,t.status
   FROM supplier_tasks t LEFT JOIN dispatch_candidates x ON x.task_id=t.id
   WHERE t.supplier_id=? AND (t.reference_type<>'service_demand' OR x.notification_success_at IS NOT NULL)
  ) SELECT count(*) n,avg(CASE WHEN julianday(first_response_at)<=julianday(response_due_at) THEN 1.0 ELSE 0.0 END) value
   FROM observations WHERE julianday(dispatched_at)>=julianday(?) AND julianday(dispatched_at)<=julianday(?)
    AND julianday(response_due_at)>=julianday(dispatched_at)
    AND (julianday(first_response_at)<=julianday(?) OR (first_response_at IS NULL AND julianday(response_due_at)<=julianday(?) AND status<>'cancelled'))
    AND (first_response_at IS NULL OR julianday(first_response_at)>=julianday(dispatched_at))`,supplierId,from,to,to,to),
  c.one(`WITH terminal AS (
   SELECT status,CASE WHEN status='completed' THEN completed_at ELSE cancelled_at END AS observed_at FROM service_bookings WHERE supplier_id=? AND status IN ('completed','cancelled')
   UNION ALL SELECT status,updated_at FROM order_items WHERE supplier_id=? AND status IN ('completed','cancelled')
   UNION ALL SELECT o.status,o.updated_at FROM tour_orders o ${tourJoins} WHERE a.supplier_id=? AND o.status IN ('completed','cancelled')
  ) SELECT count(*) n,avg(CASE WHEN status='completed' THEN 1.0 ELSE 0.0 END) completion,avg(CASE WHEN status='cancelled' THEN 1.0 ELSE 0.0 END) cancellation FROM terminal WHERE julianday(observed_at)>=julianday(?) AND julianday(observed_at)<=julianday(?)`,supplierId,supplierId,supplierId,from,to),
  c.one(`WITH scores AS (
   SELECT r.created_at,CASE WHEN json_valid(r.ratings) THEN json_extract(r.ratings,'$.overall') END AS rating FROM service_booking_reviews r JOIN service_bookings b ON b.id=r.booking_id WHERE r.supplier_id=? AND b.status='completed'
   UNION ALL SELECT r.created_at,CASE WHEN json_valid(r.ratings) THEN json_extract(r.ratings,'$.overall') END FROM service_reviews r JOIN orders o ON o.id=r.order_id JOIN order_items i ON i.id=r.item_id WHERE r.supplier_id=? AND o.status='completed' AND i.status='completed'
   UNION ALL SELECT r.created_at,r.rating FROM tour_reviews r JOIN tour_orders o ON o.id=r.order_id ${tourJoins} WHERE a.supplier_id=? AND o.status='completed'
  ) SELECT count(*) n,avg(rating) value FROM scores WHERE typeof(rating) IN ('integer','real') AND rating BETWEEN 1 AND 5 AND julianday(created_at)>=julianday(?) AND julianday(created_at)<=julianday(?)`,supplierId,supplierId,supplierId,from,to),
  c.one(`WITH findings AS (
   SELECT x.reviewed_at AS observed_at,CASE WHEN x.responsibility='supplier' THEN 1.0 ELSE 0.0 END AS fault FROM service_cases x JOIN service_bookings b ON b.id=x.booking_id WHERE b.supplier_id=? AND x.status='resolved' AND x.responsibility IN ('supplier','customer','platform','force_majeure','no_fault') AND x.reviewed_by IS NOT NULL AND length(x.conclusion)>0
   UNION ALL SELECT updated_at,CASE WHEN responsibility='supplier_confirmed' THEN 1.0 ELSE 0.0 END FROM service_tickets WHERE supplier_id=? AND category IN ('complaint','after_sales') AND status IN ('resolved','closed') AND responsibility IN ('supplier_confirmed','platform_confirmed','no_fault') AND length(result)>0
   UNION ALL SELECT x.updated_at,CASE WHEN x.responsibility IN ('agency','shared') THEN 1.0 ELSE 0.0 END FROM tour_aftercare_tickets x JOIN tour_orders o ON o.id=x.order_id ${tourJoins} WHERE a.supplier_id=? AND x.category='complaint' AND x.status='closed' AND x.responsibility IN ('agency','platform','customer','shared','force_majeure') AND length(x.result)>0
  ) SELECT count(*) n,avg(fault) value FROM findings WHERE julianday(observed_at)>=julianday(?) AND julianday(observed_at)<=julianday(?)`,supplierId,supplierId,supplierId,from,to)
 ]);
 const terminalSource='service_bookings完成/取消时间；order_items、tour_orders当前完成/取消状态及末次变更时间。只统计终态记录，不含待履约、退款处理中或无终态时间的预约。';
 return {period:{from,to,days},minimum_samples:minimumSamples,metrics:{
  response:metric({...response,label:'时限内首次响应',source:'supplier_tasks首次响应与响应时限；按需邀请另核对dispatch_candidates通知成功时间。按派发日期统计，未到响应时限且未回应的任务不进入分母。'}),
  cancellation:metric({n:terminal.n,value:terminal.cancellation,label:'终态服务取消占比',source:terminalSource}),
  completion:metric({n:terminal.n,value:terminal.completion,label:'终态服务完成占比',source:terminalSource}),
  punctuality:metric({label:'准时履约',source:'现有started_at仅供应商操作时间，缺少独立核实的实际到场时间。',reason:'尚无独立核验的准时履约依据'}),
  complaints:metric({...complaints,label:'已核实争议中供给方责任占比',source:'已resolved且有审核人、结论与审核时间的service_cases；已resolved/closed且明确归属供应商、有责任结论的DIY service_tickets；已closed且有责任结论的跟团complaint工单。按审核时间或结案状态末次变更时间统计，不代表所有订单的投诉发生率。'}),
  reviews:metric({...reviews,label:'已完成服务整体评分',unit:'rating',source:'service_booking_reviews和service_reviews的overall，以及tour_reviews.rating；仅已完成业务的唯一评价，按评价创建时间统计。未指定供应商的DIY整单评价不归属任一供应商。'})
 },notice:'仅展示游心内可核对的业务样本；不足5个样本显示未知。响应、完成、争议与评分使用各自口径，不是服务保证；不按可重放事件累加。'};
}
