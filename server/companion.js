import {modelMeter} from './model-meter.js';
import {indexBatch,semanticIds} from './private-embeddings.js';
import {fail,uid,str,parse} from './core.js';
import {momentView} from './journey-core.js';
import {domesticReadiness,domesticJSON} from './domestic-model.js';

const bytes=new TextEncoder();
const to64=b=>btoa(String.fromCharCode(...new Uint8Array(b)));
const from64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function vault(c){
 let raw;
 try{raw=from64(c.env.ROAMIND_MASTER_KEY||'');}catch{}
 if(raw?.length!==32)fail(503,'VAULT_UNAVAILABLE','服务端尚未配置凭据保护密钥');
 return crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);
}
async function seal(c,secret){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const blob=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:bytes.encode(c.user.id)},await vault(c),bytes.encode(secret));
 return to64(iv)+'.'+to64(blob);
}
async function row(c){return c.one('SELECT * FROM companion_settings WHERE customer_id=?',c.user.id);}
function view(r){return {memory_consent:!!r?.memory_consent,provider:r?.provider||null,model:r?.model||null,has_key:!!r?.secret};}
export async function providerEnv(c){
 const r=await row(c);
 if(!r?.secret)return c.env;
 const [iv,blob]=r.secret.split('.');
 const secret=new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:from64(iv),additionalData:bytes.encode(c.user.id)},await vault(c),from64(blob)));
 return {...c.env,AI_MODEL_ENABLED:'true',AI_PROVIDER:r.provider,[r.provider==='qwen'?'DASHSCOPE_API_KEY':'DEEPSEEK_API_KEY']:secret,[r.provider==='qwen'?'QWEN_MODEL':'DEEPSEEK_MODEL']:r.model};
}
async function updateSettings(c,b){
 const current=await row(c);
 const consent=b.memory_consent??!!current?.memory_consent;
 if(typeof consent!=='boolean')fail(422,'INVALID_CONSENT','请选择授权范围');
 const provider=b.provider??current?.provider??'qwen';
 if(!['deepseek','qwen'].includes(provider))fail(422,'INVALID_PROVIDER','请选择支持的供应商');
 const model=b.model??(provider===current?.provider?current.model:null)??(provider==='qwen'?'qwen-plus':'deepseek-flash');
 if(typeof model!=='string'||!/^[-\w.:]{1,100}$/.test(model))fail(422,'INVALID_MODEL','模型标识无效');
 if(current?.secret&&provider!==current.provider&&!b.remove_key&&!b.api_key)fail(422,'KEY_REQUIRED','切换供应商时请填写对应的新密钥');
 let secret=provider===current?.provider?current.secret:null;
 if(b.remove_key===true)secret=null;
 else if(b.api_key!==undefined){if(c.env.AUTH_MODE==='standalone' && new URL(c.request.url).protocol!=='https:' && !['localhost','127.0.0.1','[::1]'].includes(new URL(c.request.url).hostname))fail(403,'TLS_REQUIRED','请在服务端回环地址或 HTTPS 上配置模型凭据');if(c.user.external_id?.startsWith('local:'))fail(403,'PERSONAL_ACCOUNT_REQUIRED','请登录个人账号后保存模型凭据');const key=str(b.api_key,'凭据',512);if(key.length<8||/\s/.test(key))fail(422,'INVALID_KEY','凭据格式无效');secret=await seal(c,key);}
 c.add('INSERT INTO companion_settings(id,customer_id,memory_consent,provider,model,secret) VALUES(?,?,?,?,?,?) ON CONFLICT(customer_id) DO UPDATE SET memory_consent=excluded.memory_consent,provider=excluded.provider,model=excluded.model,secret=excluded.secret',uid('settings'),c.user.id,+consent,provider,model,secret);
 return view({memory_consent:consent,provider,model,secret});
}

const noise=new Set('帮 帮我 找到 找 找找 给 我 我们 看 看看 这 那 的 去 过 时 时候 那次 上次 一次 旅行 记录 以前 在 和 一起 有没有 有 一家 很 很久 坐了 好像 是 写 写的 录过 一段 本 那本 手账 这几年 所有 有关 我记得 记得 什么 什么时候 哪里 了 想 整理 回忆 搜索 是否'.split(' '));
const vocabulary=[['海浪声','海浪','浪声'],['下雨','雨天','雨声'],['妈妈','母亲','老妈'],['咖啡馆','咖啡店','咖啡厅'],['海边','海岸','海滩']];
export async function memorySearch(c,query,journeyId=null){
 const input=str(query,'检索词',300);
 const aliases=await c.all('SELECT alias,canonical FROM companion_aliases WHERE customer_id=?',c.user.id);
 const relative=input.match(/前年|去年|今年/);
 const year=input.match(/(?:19|20)\d{2}/)?.[0]|| (relative?String(new Date().getUTCFullYear()-({前年:2,去年:1,今年:0}[relative[0]])):null);
 const ambiguous=/(?:和|跟|与)(?:她|他)(?:一起|去|在|的|旅行)/.test(input)&&!aliases.some(a=>input.includes(a.alias)&&['她','他'].includes(a.alias));
 if(ambiguous)return {items:[],ambiguous_person:true,groups:[]};
 let words=input.replace(/前年|去年|今年|(?:19|20)\d{2}年?/g,' ');
 const groups=[];
 for(const a of aliases){if(words.includes(a.alias)){groups.push([a.canonical]);words=words.replaceAll(a.alias,' ');}}
 for(const family of vocabulary){const match=family.find(s=>words.includes(s));if(match){groups.push(family);words=words.replaceAll(match,' ');}}
 const segments=[...new Intl.Segmenter('zh',{granularity:'word'}).segment(words)];
 for(const {segment,isWordLike} of segments){if(isWordLike&&segment.length>=2&&!noise.has(segment)&&!groups.some(g=>g.includes(segment)))groups.push([segment]);}
 if(!groups.length && words.trim() && words.trim().length<=12 && !noise.has(words.trim()))groups.push([words.trim()]);
 const media=/录音|声音|录过|海浪声/.test(input)?'audio/%':/照片|图片/.test(input)?'image/%':/视频|短片/.test(input)?'video/%':null;
 const wanted=groups.filter(g=>!g.every(w=>['录音','声音','照片','图片','视频','短片'].includes(w))).slice(0,12);
 if(!wanted.length&&!year&&!media)return {items:[],ambiguous_person:false,groups:[]};
 const args=[],scores=[];
 for(const group of wanted){
  const parts=[];
  for(const token of group){
   if([...token].length>=3){parts.push('m.rowid IN (SELECT rowid FROM _companion_fts WHERE _companion_fts MATCH ?)');args.push('"'+token.replaceAll('"','""')+'"');}
   else {parts.push('instr(lower(idx.body),lower(?))>0');args.push(token);}
   parts.push("instr(lower(coalesce(j.title,'')),lower(?))>0",'EXISTS(SELECT 1 FROM companion_media_notes n WHERE n.moment_id=m.id AND n.customer_id=m.author_id AND instr(lower(n.description),lower(?))>0)');args.push(token,token);
  }
  scores.push('(CASE WHEN '+parts.join(' OR ')+' THEN 1 ELSE 0 END)');
 }
 const where=['m.author_id=?','m.deleted_at IS NULL'];args.push(c.user.id);
 if(year){where.push('substr(m.local_date,1,4)=?');args.push(year);}
 if(journeyId){where.push('m.journey_id=?');args.push(journeyId);}
 if(media){where.push("EXISTS(SELECT 1 FROM json_each(m.media_ids) ref JOIN journey_media a ON a.id=ref.value WHERE a.customer_id=m.author_id AND a.status='ready' AND a.deleted_at IS NULL AND a.mime LIKE ?)");args.push(media);}
 const sql='WITH candidates AS (SELECT m.*,j.title AS journey_title,'+(scores.join('+')||'1')+' AS score FROM moments m JOIN _companion_fts idx ON idx.rowid=m.rowid LEFT JOIN journeys j ON j.id=m.journey_id AND j.deleted_at IS NULL AND (j.customer_id=m.author_id OR EXISTS(SELECT 1 FROM journey_members jm WHERE jm.journey_id=j.id AND jm.customer_id=m.author_id AND jm.status=\'active\')) WHERE '+where.join(' AND ')+') SELECT * FROM candidates WHERE score>0 ORDER BY score DESC,local_date DESC,created_at DESC,id LIMIT 30';
 let vectorIds=[],embeddingUnavailable=false;try{vectorIds=await semanticIds(c,input,journeyId,year,media);}catch(e){if(!['EMBED_UNAVAILABLE','EMBED_FORMAT'].includes(e.code))throw e;embeddingUnavailable=true;}
 const rows=await c.all(sql,...args);
 if(vectorIds.length){const extra=await c.all('SELECT m.*,null AS journey_title FROM moments m JOIN companion_vectors v ON v.id=m.id AND v.source_version=m.version JOIN companion_settings s ON s.customer_id=m.author_id AND s.memory_consent=1 WHERE m.author_id=? AND m.deleted_at IS NULL AND m.id IN (SELECT value FROM json_each(?))',c.user.id,JSON.stringify(vectorIds));
 for(const id of vectorIds){const hit=extra.find(m=>m.id===id);if(hit&&!rows.some(m=>m.id===id))rows.push(hit);}}
 const items=rows.map(m=>momentView(m,c.user.id)), grouped=new Map();
 for(const m of items){const g=grouped.get(m.journey_id)||{id:m.journey_id,title:m.journey_title,moment_ids:[]};g.moment_ids.push(m.id);grouped.set(m.journey_id,g);}
 return {items,groups:[...grouped.values()],ambiguous_person:false,year,mode:vectorIds.length?'hybrid':'local_index',embedding_unavailable:embeddingUnavailable,total_returned:items.length};
}
export const memoryAllowed=async c=>!!(await row(c))?.memory_consent;
export function installCompanion(add){
 add('POST','/companion/index','','按用户授权在本地批量建立向量索引', (c,b)=>indexBatch(c,b));
 add('GET','/companion/search','q!:string','本人主动检索原始片刻，按相关度返回候选与出处。',c=>memorySearch(c,new URL(c.request.url).searchParams.get('q')));
 add('GET','/companion/history','q!:string','搜索本人未删除的会话消息',async c=>{const term=str(new URL(c.request.url).searchParams.get('q'),'关键词',120);const items=await c.all("SELECT d.conversation_id,d.content,d.role,d.created_at FROM ai_dialogue_messages d JOIN ai_conversations a ON a.id=d.conversation_id WHERE a.customer_id=? AND a.expires_at>? AND instr(lower(d.content),lower(?))>0 ORDER BY d.created_at DESC LIMIT 40",c.user.id,new Date().toISOString(),term);return {items};});
 add('GET','/companion/settings','','查看授权与模型状态',async c=>view(await row(c)));
 add('PUT','/companion/settings','memory_consent:boolean provider:string model:string api_key:string remove_key:boolean','保存授权和加密凭据，只返回配置状态',updateSettings,{reauthorizeReplay:async(c,b,p,response)=>Object.assign(response,view(await row(c)))});
 add('GET','/companion/aliases','','本人确认的人物及地点别名',async c=>({items:await c.all('SELECT id,alias,canonical FROM companion_aliases WHERE customer_id=?',c.user.id)}));
 add('PUT','/companion/aliases','alias!:string canonical!:string','确认别名对应的原始称呼',async(c,b)=>{const a=str(b.alias,'别名',48),v=str(b.canonical,'原称呼',100);c.add('INSERT INTO companion_aliases(id,customer_id,alias,canonical) VALUES(?,?,?,?) ON CONFLICT(customer_id,alias) DO UPDATE SET canonical=excluded.canonical',uid('alias'),c.user.id,a,v);return {saved:true};});
 add('DELETE','/companion/aliases/:id','','移除本人别名',async(c,b,p)=>{c.add('DELETE FROM companion_aliases WHERE customer_id=? AND id=?',c.user.id,p.id);return {removed:true};});
 add('POST','/companion/journal-layout','consent!:boolean places!:array pages!:array','根据已授权的目的地与素材类型生成手账排版预览',async(c,b)=>{
  if(b.consent!==true)fail(403,'CONSENT','请确认发送排版所需摘要');
  if(!Array.isArray(b.places)||b.places.length>8||b.places.some(x=>typeof x!=='string'||x.length>256)||!Array.isArray(b.pages)||b.pages.length>12||b.pages.some(x=>!['photo','video','audio','text'].includes(x)))fail(422,'VALIDATION','行程摘要格式无效');
  const env=await providerEnv(c),cfg=domesticReadiness(env);
  if(!cfg.ready)fail(503,'MODEL_UNCONFIGURED','请先配置可用的模型连接');
  const design=await domesticJSON({...env,MODEL_METER:modelMeter(c,'dialogue',cfg.provider)},'journal_layout',b);
  if(!design)fail(502,'MODEL_PROTOCOL','模型未返回可用的排版，可重试或使用本机排版');
  return {design,provider:cfg.provider};
 });
 add('POST','/companion/journal-digest','consent!:boolean clusters!:array','从本次明确选择的文字摘要中提炼手账原句与事实词',async(c,b)=>{
  if(b.consent!==true)fail(403,'CONSENT','请先允许 AI 处理这次选择的文字摘要');
  if(!Array.isArray(b.clusters)||!b.clusters.length||b.clusters.length>4||new Set(b.clusters.map(x=>x?.id)).size!==b.clusters.length||b.clusters.some(x=>!x||typeof x.id!=='string'||!/^[\w-]{1,80}$/.test(x.id)||Object.keys(x).some(k=>!['id','text','place','weather'].includes(k))||['text','place','weather'].some(k=>typeof x[k]!=='string'||x[k].length>({text:3000,place:90,weather:20})[k])))fail(422,'VALIDATION','请提供 1–4 组有效的片刻文字摘要');
  const env=await providerEnv(c),cfg=domesticReadiness(env);
  if(!cfg.ready)fail(503,'MODEL_UNCONFIGURED','请先配置模型连接，或使用本机整理');
  const digest=await domesticJSON({...env,MODEL_METER:modelMeter(c,'dialogue',cfg.provider)},'journal_digest',b);
  if(!digest)fail(502,'MODEL_PROTOCOL','AI 提炼没有通过原文核对，请重试或使用本机整理');
  return {digest,provider:cfg.provider};
 });
 add('POST','/companion/connection','','向所选供应商发送一条无私人内容的测试请求',async c=>{
  const env=await providerEnv(c),cfg=domesticReadiness(env);
  if(!cfg.ready)fail(503,'MODEL_UNCONFIGURED','尚未配置模型凭据');
  const q=cfg.provider==='qwen',base=q?(env.QWEN_BASE_URL||'https://dashscope.aliyuncs.com/compatible-mode/v1'):'https://api.deepseek.com';
  const meter=modelMeter(c,'connection',cfg.provider),receipt=await meter.admit();
  let response;try{response=await fetch(base.replace(/\/$/,'')+'/chat/completions',{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),headers:{'content-type':'application/json',Authorization:'Bearer '+(q?env.DASHSCOPE_API_KEY:env.DEEPSEEK_API_KEY)},body:JSON.stringify({model:cfg.model,messages:[{role:'user',content:'Reply OK.'}],max_tokens:32,...(q?{enable_thinking:false}:{thinking:{type:'disabled'}})})});}catch{fail(503,'MODEL_CONNECTION','模型连接失败或超时');}
  if(!response.ok){await response.body?.cancel();fail(502,'MODEL_REJECTED','供应商返回 HTTP '+response.status);}
  const result=await response.json();await meter.record(receipt,result.usage);if(typeof result.choices?.[0]?.message?.content!=='string'||!result.choices[0].message.content.trim())fail(502,'MODEL_PROTOCOL','模型响应格式异常');return {connected:true,provider:cfg.provider,model:cfg.model};
 });
}

