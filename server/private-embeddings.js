import {fail,parse,str} from './core.js';
// Private embeddings run only through the server's loopback Ollama installation.
function config(env){const model=env.ROAMIND_EMBED_MODEL||'';return /^[-a-zA-Z0-9_./:]{1,100}$/.test(model)?model:null;}
async function embed(model,input,fetcher=fetch){
 let result;try{const response=await fetcher('http://127.0.0.1:11434/api/embed',{method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),headers:{'content-type':'application/json'},body:JSON.stringify({model,input})});
 if(!response.ok)throw Error();result=await response.json();
 }catch{fail(503,'EMBED_UNAVAILABLE','本机嵌入模型未就绪，全文检索仍可使用');}
 const vectors=result.embeddings;if(!Array.isArray(vectors)||vectors.length!==input.length||!vectors.every(v=>Array.isArray(v)&&v.length>=2&&v.length<=8192&&v.every(Number.isFinite)))fail(502,'EMBED_FORMAT','嵌入模型响应无效');
 return vectors;
}
export async function indexBatch(c,b,fetcher=fetch){
 const model=config(c.env);if(!model)fail(503,'EMBED_DISABLED','请先在本地服务配置嵌入模型');
 if(!await c.one('SELECT id FROM companion_settings WHERE customer_id=? AND memory_consent=1',c.user.id))fail(403,'MEMORY_CONSENT','请先授权检索本人记忆');
 const rows=await c.all("SELECT m.* FROM moments m LEFT JOIN companion_vectors v ON v.id=m.id AND v.source_version=m.version AND v.model=? WHERE m.author_id=? AND m.deleted_at IS NULL AND v.id IS NULL ORDER BY m.id LIMIT 16",model,c.user.id);
 if(!rows.length)return {indexed:0,more:false};
 const vectors=await embed(model,rows.map(m=>[m.text,parse(m.place)?.name,m.emotion,...parse(m.companions,[])].filter(Boolean).join(' ').slice(0,3000)||'未附文字'),fetcher);
 c.guard('SELECT memory_consent=1 FROM companion_settings WHERE customer_id=?',c.user.id);
 for(let i=0;i<rows.length;i++){const m=rows[i];c.guard('SELECT version=? AND author_id=? AND deleted_at IS NULL FROM moments WHERE id=?',m.version,c.user.id,m.id);c.add('INSERT INTO companion_vectors(id,customer_id,source_version,model,embedding) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET source_version=excluded.source_version,model=excluded.model,embedding=excluded.embedding',m.id,c.user.id,m.version,model,JSON.stringify(vectors[i]));}
 return {indexed:rows.length,more:rows.length===16};
}
function cosine(a,b){if(a.length!==b.length)return 0;let dot=0,aa=0,bb=0;for(let i=0;i<a.length;i++){dot+=a[i]*b[i];aa+=a[i]*a[i];bb+=b[i]*b[i];}return aa&&bb?dot/Math.sqrt(aa*bb):0;}
export async function semanticIds(c,query,journeyId,year,media,fetcher=fetch){
 const model=config(c.env);if(!model)return [];
 if(!await c.one('SELECT v.id FROM companion_vectors v JOIN companion_settings s ON s.customer_id=v.customer_id AND s.memory_consent=1 WHERE v.customer_id=? AND v.model=? LIMIT 1',c.user.id,model))return [];
 const [vector]=await embed(model,[str(query,'检索词',300)],fetcher),top=[];
 let cursor='';for(;;){const rows=await c.all("SELECT v.id,v.embedding FROM companion_vectors v JOIN moments m ON m.id=v.id AND m.author_id=v.customer_id AND m.version=v.source_version JOIN companion_settings s ON s.customer_id=v.customer_id AND s.memory_consent=1 WHERE v.customer_id=? AND v.model=? AND v.id>? AND m.deleted_at IS NULL AND (? IS NULL OR m.journey_id=?) AND (? IS NULL OR substr(m.local_date,1,4)=?) AND (? IS NULL OR EXISTS(SELECT 1 FROM json_each(m.media_ids) ref JOIN journey_media a ON a.id=ref.value WHERE a.customer_id=m.author_id AND a.status='ready' AND a.deleted_at IS NULL AND a.mime LIKE ?)) ORDER BY v.id LIMIT 100",c.user.id,model,cursor,journeyId,journeyId,year,year,media,media);
 for(const r of rows){const score=cosine(vector,parse(r.embedding,[]));if(score>=0.58)top.push({id:r.id,score});}
 top.sort((a,b)=>b.score-a.score);top.splice(10);if(rows.length<100)break;cursor=rows.at(-1).id;}
 return top.map(r=>r.id);
}
