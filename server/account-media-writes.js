// Track only actual authenticated object writes. Reads create no registry rows.
// A write settling after account lockdown removes its own object and cannot
// resurrect an upload after the deletion worker has inspected the bucket.
export function trackedBucket(context,bucket){
 if(!bucket)return bucket;
 return {
  get:bucket.get?.bind(bucket),delete:bucket.delete?.bind(bucket),
  async put(key,value,...options){
   const customer=context.user?.id;if(!customer||customer.startsWith('system:'))return bucket.put(key,value,...options);
   const id='amw_'+crypto.randomUUID().replaceAll('-',''),at=new Date().toISOString(),lease=new Date(Date.now()+15*60000).toISOString();
   const result=await context.stmt("INSERT INTO account_media_writes(id,created_at,updated_at,customer_id,storage_key,lease_until) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM customers WHERE id=? AND status='active') AND NOT EXISTS(SELECT 1 FROM account_deletions WHERE customer_id=? AND status IN ('pending','processing') AND delete_after<=?)",id,at,at,customer,key,lease,customer,customer,at).run();
   if(!result.meta?.changes)throw new Error('账号已进入注销清理，不能上传');
   try{
    const output=await bucket.put(key,value,...options);
    const live=await context.one("SELECT id FROM customers WHERE id=? AND status='active' AND NOT EXISTS(SELECT 1 FROM account_deletions WHERE customer_id=customers.id AND status IN ('pending','processing') AND delete_after<=strftime('%Y-%m-%dT%H:%M:%fZ','now'))",customer);
    if(!live){
     try{await bucket.delete(key);}catch(error){
      // A put can settle after its lease expired and the first purge completed.
      // Restore a retryable storage record rather than losing the orphan key.
      const retryAt=new Date().toISOString();
      await context.db.batch([
       context.stmt("INSERT INTO account_media_writes(id,created_at,updated_at,customer_id,storage_key,status,lease_until) VALUES(?,?,?,?,?,'settled',?) ON CONFLICT(id) DO UPDATE SET status='settled',updated_at=excluded.updated_at",id,at,retryAt,customer,key,retryAt),
       context.stmt("UPDATE account_deletions SET status='processing',completed_at=NULL,next_attempt_at=NULL,updated_at=?,version=version+1 WHERE customer_id=? AND status='completed'",retryAt,customer),
      ]);
      throw error;
     }
     throw new Error('账号已进入注销清理，上传未保存');
    }
    return output;
   }finally{await context.stmt("UPDATE account_media_writes SET status='settled',updated_at=?,version=version+1 WHERE id=?",new Date().toISOString(),id).run();}
  },
 };
}
