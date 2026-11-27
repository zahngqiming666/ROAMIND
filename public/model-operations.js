const $ = id => document.getElementById(id);
const providers = {deepseek:'DeepSeek',qwen:'通义千问'};
const operations = {reflection:'游心对话',media_index:'媒体理解',connection:'模型连接测试',dialogue:'行程问答',embedding:'语义索引'};
let version=0,sequence=0;
async function request(path,method='GET',body){
  const headers={};
  const token=sessionStorage.getItem('yx-token');if(token)headers.Authorization='Bearer '+token;
  if(body){headers['Content-Type']='application/json';headers['Idempotency-Key']=[...crypto.getRandomValues(new Uint8Array(16))].map(n=>n.toString(16).padStart(2,'0')).join('');}
  const res=await fetch('/api/v1/admin/'+path,{credentials:'same-origin',cache:'no-store',method,
    headers,
    body:body?JSON.stringify(body):undefined});
  const data=await res.json();
  if(!res.ok)throw Error(data.error?.message||'读取失败');
  return data;
}
function render(policy){
  version=policy.version;$('limit').value=policy.daily_user_limit;
  for(const input of document.querySelectorAll('[name=provider]'))input.checked=policy.allowed_providers.includes(input.value);
}
function count(total,known,count){return known==null?'未知':known.toLocaleString()+'（'+count+'/'+total+' 次有计量）';}
async function report(){
  const ticket=++sequence;try{
    const res=await request('model-usage?days='+encodeURIComponent($('days').value));if(ticket!==sequence)return;
    const requests=res.items.reduce((sum,item)=>sum+item.requests,0);
    $('request-count').textContent=requests.toLocaleString();
    $('period').textContent=res.from+' 至 '+res.to+' · '+requests+' 次请求';
    const rows=$('rows');rows.replaceChildren();for(const r of res.items){
      const row=rows.insertRow();
      for(const value of [r.utc_day,providers[r.provider],operations[r.operation],r.requests,
        count(r.requests,r.known_input_tokens,r.input_metered_requests),count(r.requests,r.known_output_tokens,r.output_metered_requests)])row.insertCell().textContent=value;
    }
    if(!res.items.length){const cell=rows.insertRow().insertCell();cell.colSpan=6;cell.textContent='所选日期内没有模型请求';}
  }catch(e){if(ticket===sequence){$('rows').replaceChildren();$('request-count').textContent='—';$('period').textContent=e.message;}}
}
$('days').addEventListener('change',report);
$('policy').addEventListener('submit',async e=>{
  e.preventDefault();const btn=e.submitter;btn.disabled=true;
  try{const data=await request('model-policy','PUT',{version,daily_user_limit:Number($('limit').value),allowed_providers:[...document.querySelectorAll('[name=provider]:checked')].map(i=>i.value)});
    render(data.policy);$('notice').textContent='策略已生效';}
  catch(err){$('notice').textContent=err.message;try{render((await request('model-policy')).policy);}catch{/* Preserve the authorization failure. */}}
  finally{btn.disabled=false;}
});
try{const r=await request('model-policy');render(r.policy);$('workspace').hidden=false;$('notice').textContent='';await report();}
catch(e){$('notice').textContent=e.message;}
