export async function accountDeletionBlocker(c,customerId){
 if(await c.one('SELECT id FROM staff WHERE customer_id=? AND active=1',customerId)||await c.one('SELECT id FROM supplier_members WHERE customer_id=? AND active=1',customerId))return {code:'WORK_ACCOUNT',message:'请先联系负责人解除员工或供应商工作身份，再申请注销'};
 if(await c.one("SELECT id FROM orders WHERE customer_id=? AND status NOT IN ('completed','cancelled') LIMIT 1",customerId)||await c.one("SELECT id FROM tour_orders WHERE customer_id=? AND status NOT IN ('completed','cancelled') LIMIT 1",customerId))return {code:'ACTIVE_ORDERS',message:'仍有未结束订单，请先到我的订单处理或联系人工支持'};
 if(await c.one("SELECT id FROM service_bookings WHERE customer_id=? AND status NOT IN ('completed','cancelled') LIMIT 1",customerId)||await c.one("SELECT id FROM service_demands WHERE customer_id=? AND status NOT IN ('completed','customer_cancelled','cancelled') LIMIT 1",customerId))return {code:'ACTIVE_SERVICES',message:'仍有未结束的服务需求或预约，请先处理或联系人工支持'};
 if(await c.one("SELECT id FROM payment_intents WHERE customer_id=? AND status NOT IN ('succeeded','closed') LIMIT 1",customerId)||await c.one("SELECT r.id FROM payment_refund_intents r JOIN payment_intents p ON p.id=r.payment_intent_id WHERE p.customer_id=? AND r.status NOT IN ('succeeded','closed') LIMIT 1",customerId))return {code:'ACTIVE_PAYMENTS',message:'仍有未完成的付款或退款处理，请先联系人工支持核实'};
 return null;
}
export async function cancelBlockedDeletion(c,row,at){
 if(row.status!=='pending'||!await accountDeletionBlocker(c,row.customer_id))return false;
 const id='not_'+crypto.randomUUID().replaceAll('-','');
 // A concurrent cancellation/cleanup must win through the version predicate.
 const result=await c.stmt("UPDATE account_deletions SET status='cancelled',reason='skip',updated_at=?,version=version+1,last_error='ACTIVE_BUSINESS_AUTO_CANCELLED',next_attempt_at=NULL WHERE id=? AND version=? AND status='pending'",at,row.id,row.version).run();
 if(result.meta?.changes)await c.stmt('DELETE FROM account_deletion_revocations WHERE customer_id=?',row.customer_id).run();
 if(result.meta?.changes)await c.stmt("INSERT INTO notification_records(id,created_at,updated_at,customer_id,type,title,status) VALUES(?,?,?,?,?,?,?)",id,at,at,row.customer_id,'account','注销安排已自动撤回：仍有未结束业务或工作身份。请处理完成后重新申请，账号资料尚未清理。','delivered_in_app').run();
 return !!result.meta?.changes;
}
