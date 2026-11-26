import { fail, now, uid } from './core.js';

const providers = ['qwen', 'deepseek'];
const operations = ['reflection', 'media_index', 'connection', 'dialogue', 'embedding'];

function renderPolicy(row) {
  return {
    allowed_providers: providers.filter(provider => row[provider + '_enabled'] === 1),
    daily_user_limit: row.daily_user_limit,
    version: row.version,
    updated_at: row.updated_at,
  };
}

export async function admitModelRequest(c, {provider, operation}) {
  if (!c.user?.id) fail(401, 'AUTH_REQUIRED', '请登录后使用模型');
  if (!providers.includes(provider) || !operations.includes(operation)) {
    fail(422, 'MODEL_OPERATION', '模型供应商或用途无效');
  }
  const id = uid('usage'), day = now().slice(0,10);
  // The single SQLite write sees the policy and counts preceding admissions.
  // It must commit before opening the upstream connection, independently of the
  // caller's eventual transaction, because failed requests may incur real costs.
  const result = await c.stmt(
    `INSERT INTO model_request_usage(id,customer_id,utc_day,provider,operation)
     SELECT ?,?,?,?,? FROM model_platform_policy
     WHERE id=1 AND CASE ? WHEN 'qwen' THEN qwen_enabled ELSE deepseek_enabled END=1
     AND EXISTS(SELECT 1 FROM customers u WHERE u.id=? AND u.status='active')
     AND daily_user_limit > (SELECT count(*) FROM model_request_usage WHERE customer_id=? AND utc_day=?)`,
    id,c.user.id,day,provider,operation,provider,c.user.id,c.user.id,day
  ).run();
  if (result.meta.changes === 1) return {id};
  const policy = await c.one('SELECT * FROM model_platform_policy WHERE id=1');
  if (!policy?.[provider + '_enabled']) fail(403, 'MODEL_PROVIDER_DISABLED', '平台已停用此供应商');
  const active = await c.one("SELECT id FROM customers WHERE id=? AND status='active'",c.user.id);
  if (!active) fail(403, 'ACCOUNT_INACTIVE', '此账号暂不可使用模型');
  fail(429, 'MODEL_DAILY_LIMIT', '本账号今日模型请求已达上限，UTC 次日重置');
}

export async function recordModelUsage(c,id,{inputTokens,outputTokens}) {
  for (const value of [inputTokens,outputTokens]) {
    if (value != null && (!Number.isSafeInteger(value) || value < 0)) {
      fail(422,'MODEL_METER','供应商返回了无效的 token 计量');
    }
  }
  if(inputTokens==null && outputTokens==null)return;
  await c.stmt(`UPDATE model_request_usage SET input_tokens=COALESCE(input_tokens,?),
    output_tokens=COALESCE(output_tokens,?) WHERE id=? AND customer_id=?`,inputTokens,outputTokens,id,c.user.id).run();
}

function admin(c) { c.permission('*'); }

export function installModelPolicy(add) {
  add('GET','/admin/model-policy','','平台模型准入策略',async c=>{
    admin(c);return {policy:renderPolicy(await c.one('SELECT * FROM model_platform_policy WHERE id=1'))};
  });
  add('PUT','/admin/model-policy','version!:integer allowed_providers!:array daily_user_limit!:integer','更新平台模型准入策略',async (c,b)=>{
    admin(c);
    const allowed=b.allowed_providers,limit=b.daily_user_limit;
    if(Object.keys(b).some(k=>!['version','allowed_providers','daily_user_limit'].includes(k)) ||
      !Array.isArray(allowed)||allowed.some(p=>!providers.includes(p))||new Set(allowed).size!==allowed.length ||
      !Number.isSafeInteger(limit)||limit<0||limit>100000||!Number.isSafeInteger(b.version)){
      fail(422,'MODEL_POLICY_INVALID','请选择有效供应商，配额需为 0 至 100000 的整数');
    }
    const before=await c.one('SELECT * FROM model_platform_policy WHERE id=1');
    if(before.version!==b.version)fail(409,'MODEL_POLICY_CHANGED','策略已被修改，请刷新后重试');
    c.guard(`SELECT EXISTS(SELECT 1 FROM staff s,json_each(s.roles) role
      WHERE s.id=? AND s.customer_id=? AND s.active=1 AND role.value='admin'
      AND (s.expires_at IS NULL OR s.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')))`,c.staff.id,c.user.id);
    c.guard('SELECT version=? FROM model_platform_policy WHERE id=1',b.version);
    const after={id:1,qwen_enabled:+allowed.includes('qwen'),deepseek_enabled:+allowed.includes('deepseek'),daily_user_limit:limit,version:b.version+1,updated_at:now()};
    c.add('UPDATE model_platform_policy SET qwen_enabled=?,deepseek_enabled=?,daily_user_limit=?,version=?,updated_at=? WHERE id=1',after.qwen_enabled,after.deepseek_enabled,limit,after.version,after.updated_at);
    c.audit('model.policy_updated','model_platform_policy','1',JSON.stringify(renderPolicy(before)),JSON.stringify(renderPolicy(after)));
    return {policy:renderPolicy(after)};
  },{reauthorizeReplay:async c=>admin(c)});
  add('GET','/admin/model-usage','','平台级聚合调用量与已知计量',async c=>{
    admin(c);
    const query=new URL(c.request.url).searchParams,days=Number(query.get('days')??7);
    if(!Number.isInteger(days)||days<1||days>365)fail(422,'MODEL_USAGE_RANGE','选择 1 至 365 天');
    const end=now().slice(0,10),begin=new Date(Date.parse(end+'T00:00:00Z')-(days-1)*86400000).toISOString().slice(0,10);
    const items=await c.all(`SELECT utc_day,provider,operation,count(*) AS requests,
      count(input_tokens) AS input_metered_requests,sum(input_tokens) AS known_input_tokens,
      count(output_tokens) AS output_metered_requests,sum(output_tokens) AS known_output_tokens
      FROM model_request_usage WHERE utc_day BETWEEN ? AND ?
      GROUP BY utc_day,provider,operation ORDER BY utc_day DESC,provider,operation`,begin,end);
    return {from:begin,to:end,time_zone:'UTC',items,cost:null};
  });
}
