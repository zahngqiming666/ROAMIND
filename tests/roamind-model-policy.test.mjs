import assert from 'node:assert/strict';
import test from 'node:test';
import { SQLiteD1 } from '../server/sqlite.js';
import { handleApi } from '../server/api.js';
import { Context, authenticate } from '../server/core.js';
import { admitModelRequest, recordModelUsage } from '../server/model-policy.js';

test('platform-only policy, atomic per-account quota, minimal aggregated usage and revocable permission',async()=>{
  const db=new SQLiteD1();try{
    const directory=new URL('../drizzle/',import.meta.url);db.migrate(directory);db.migrate(directory);
    const env={DB:db,AUTH_MODE:'standalone',LOCAL_DEV:'true'};
    const req=(path,persona,method='GET',body,op=crypto.randomUUID())=>new Request('http://127.0.0.1/api/v1'+path,{method,headers:{'content-type':'application/json','idempotency-key':op,'x-local-persona':persona},...(body?{body:JSON.stringify(body)}:{})});
    const api=async(path,persona,method,body,status=200,op)=>{const res=await handleApi(req(path,persona,method,body,op),env);const data=await res.json();assert.equal(res.status,status,JSON.stringify(data));return data;};
    const ctx=async persona=>{const c=new Context(req('/me',persona),env);await authenticate(c);return c;};
    for(const persona of ['traveler','parttime']){
      await api('/admin/model-policy',persona,'GET',null,403);
      await api('/admin/model-policy',persona,'PUT',{version:1,allowed_providers:[],daily_user_limit:0},403);
      await api('/admin/model-usage',persona,'GET',null,403);
    }
    const original=(await api('/admin/model-policy','admin')).policy;
    assert.equal(original.daily_user_limit,100);
    await api('/admin/model-policy','admin','PUT',{version:1,allowed_providers:['unsafe'],daily_user_limit:3},422);
    const op=crypto.randomUUID(),patch={version:1,allowed_providers:['qwen'],daily_user_limit:2};
    const changed=(await api('/admin/model-policy','admin','PUT',patch,200,op)).policy;
    assert.equal(changed.version,2);assert.deepEqual(changed.allowed_providers,['qwen']);
    await api('/admin/model-policy','admin','PUT',patch,409);
    const a=await ctx('traveler'),b=await ctx('other');
    await assert.rejects(admitModelRequest(a,{provider:'deepseek',operation:'reflection'}),err=>err.code==='MODEL_PROVIDER_DISABLED');
    const attempts=await Promise.allSettled(Array.from({length:12},()=>admitModelRequest(a,{provider:'qwen',operation:'reflection'})));
    const allowed=attempts.filter(r=>r.status==='fulfilled'),denied=attempts.filter(r=>r.status==='rejected');
    assert.equal(allowed.length,2);assert.equal(denied.length,10);assert(denied.every(r=>r.reason.code==='MODEL_DAILY_LIMIT'));
    await admitModelRequest(b,{provider:'qwen',operation:'reflection'});
    const id=allowed[0].value.id;await recordModelUsage(b,id,{inputTokens:888,outputTokens:777});
    await recordModelUsage(a,id,{inputTokens:12,outputTokens:0});
    await recordModelUsage(a,id,{inputTokens:111,outputTokens:222});
    const report=await api('/admin/model-usage?days=1','admin');
    const row=report.items[0];assert.equal(row.requests,3);assert.equal(row.known_input_tokens,12);assert.equal(row.known_output_tokens,0);
    assert.equal(row.input_metered_requests,1);assert.equal(row.output_metered_requests,1);assert.equal(report.cost,null);
    assert(!JSON.stringify(report).includes(a.user.id));assert(!JSON.stringify(report).includes(b.user.id));
    assert.deepEqual(Object.keys(row).sort(),['utc_day','provider','operation','requests','input_metered_requests','known_input_tokens','output_metered_requests','known_output_tokens'].sort());
    db.raw.prepare("UPDATE model_request_usage SET utc_day='2020-01-01' WHERE customer_id=?").run(a.user.id);
    const next=await admitModelRequest(a,{provider:'qwen',operation:'media_index'});assert(next.id);
    const missing=(await api('/admin/model-usage?days=1','admin')).items.find(r=>r.operation==='media_index');
    assert.equal(missing.known_input_tokens,null);assert.equal(missing.known_output_tokens,null);
    await api('/admin/model-policy','admin','PUT',{version:2,allowed_providers:[],daily_user_limit:0});
    assert.equal(db.raw.prepare("SELECT count(*) n FROM audit_log WHERE action='model.policy_updated'").get().n,2);
    const admin=await ctx('admin');db.raw.prepare("UPDATE staff SET active=0 WHERE customer_id=?").run(admin.user.id);
    await api('/admin/model-policy','admin','PUT',patch,403,op);
  }finally{db.close();}
});
