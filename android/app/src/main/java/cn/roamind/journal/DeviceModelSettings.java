package cn.roamind.journal;

import java.io.IOException;
import java.net.URI;
import java.util.Iterator;
import java.util.Locale;
import org.json.*;
import static cn.roamind.journal.Json.*;

/** Pure credential schema and migration; only the Android boundary can seal keys. */
final class DeviceModelSettings {
    static final String DEEPSEEK_BASE="https://api.deepseek.com",QWEN_BASE="https://dashscope.aliyuncs.com/compatible-mode/v1";
    static final String DEEPSEEK_MODEL="deepseek-flash",QWEN_TEXT="qwen-plus",QWEN_VL="qwen3-vl-plus";
    interface Seal {String apply(String plain)throws Exception;}
    private static JSONObject copy(JSONObject value)throws JSONException{return new JSONObject(value.toString());}
    static boolean provider(String value){return "deepseek".equals(value)||"qwen".equals(value);}
    static String baseURL(String value)throws IOException{
        try{
            if(value==null||value.length()>2048)throw new Exception();
            URI uri=new URI(value.trim());String path=uri.getPath();
            if(!"https".equalsIgnoreCase(uri.getScheme())||uri.getHost()==null||uri.getHost().isEmpty()||uri.getRawUserInfo()!=null||uri.getRawQuery()!=null||uri.getRawFragment()!=null||uri.getPort()==0||uri.getPort()>65535)throw new Exception();
            if(path==null)path="";
            if(path.contains("\\")||path.chars().anyMatch(c->c<32||c==127)||!uri.normalize().getPath().equals(path))throw new Exception();
            for(String segment:path.split("/"))if(segment.equals(".")||segment.equals(".."))throw new Exception();
            while(path.endsWith("/"))path=path.substring(0,path.length()-1);
            if(path.endsWith("/chat/completions"))throw new IOException("请填写 API 基础地址，不包含 /chat/completions");
            return new URI("https",null,uri.getHost().toLowerCase(Locale.ROOT),uri.getPort(),path,null,null).toASCIIString();
        }catch(IOException error){throw error;}catch(Exception error){throw new IOException("API 基础地址须为有效 HTTPS 地址，可包含路径；不能包含账号、查询参数或片段");}
    }
    private static String model(String value)throws IOException{if(value==null||!value.matches("[a-zA-Z0-9._:-]{1,100}"))throw new IOException("模型名称无效");return value;}
    private static JSONObject defaults(String provider)throws JSONException{
        return provider.equals("qwen")?obj("base_url",QWEN_BASE,"text_model",QWEN_TEXT,"vl_model",QWEN_VL):obj("base_url",DEEPSEEK_BASE,"model",DEEPSEEK_MODEL);
    }
    static JSONObject migrate(JSONObject previous)throws Exception{
        JSONObject result=obj("version",2,"memory_consent",previous.optBoolean("memory_consent")),providers=new JSONObject();
        JSONObject stored=previous.optJSONObject("providers");
        for(String name:new String[]{"deepseek","qwen"}){
            JSONObject value=defaults(name),old=stored==null?null:stored.optJSONObject(name);
            if(old!=null){
                if(old.has("base_url"))value.put("base_url",baseURL(old.getString("base_url")));
                for(String field:name.equals("qwen")?new String[]{"text_model","vl_model"}:new String[]{"model"})if(old.has(field))value.put(field,model(old.getString(field)));
                String sealed=old.optString("sealed","");if(!sealed.isEmpty())value.put("sealed",sealed);
            }else if(stored==null&&name.equals(previous.optString("provider"))){
                String sealed=previous.optString("sealed","");if(!sealed.isEmpty())value.put("sealed",sealed);
                if(previous.has("model"))value.put(name.equals("qwen")?"text_model":"model",model(previous.getString("model")));
                if(previous.has("base_url"))value.put("base_url",baseURL(previous.getString("base_url")));
            }
            providers.put(name,value);
        }
        result.put("providers",providers);return result;
    }
    static JSONObject view(JSONObject settings)throws Exception{
        JSONObject value=migrate(settings),providers=value.getJSONObject("providers"),safe=new JSONObject();
        boolean hasKey=false;
        for(String name:new String[]{"deepseek","qwen"}){
            JSONObject entry=copy(providers.getJSONObject(name));boolean saved=!entry.optString("sealed","").isEmpty();hasKey|=saved;entry.remove("sealed");entry.put("has_key",saved);safe.put(name,entry);
        }
        String preferred=safe.getJSONObject("deepseek").getBoolean("has_key")?"deepseek":safe.getJSONObject("qwen").getBoolean("has_key")?"qwen":"deepseek";
        JSONObject current=safe.getJSONObject(preferred);
        return obj("version",2,"providers",safe,"has_key",hasKey,"memory_consent",value.optBoolean("memory_consent"),"provider",preferred,"model",current.getString(preferred.equals("qwen")?"text_model":"model"));
    }
    static JSONObject update(JSONObject previous,JSONObject input,Seal seal)throws Exception{
        JSONObject next=migrate(previous),providers=next.getJSONObject("providers"),patch=input.optJSONObject("providers");
        if(input.has("providers")&&patch==null)throw new IOException("供应商配置须为对象");
        if(input.has("memory_consent")){if(!(input.opt("memory_consent") instanceof Boolean))throw new IOException("记忆授权须明确开启或关闭");next.put("memory_consent",input.getBoolean("memory_consent"));}
        // Legacy single-provider clients remain usable while the settings UI moves
        // to the two independent provider slots. Removal never clears another slot.
        if(patch==null&&(input.has("provider")||input.has("api_key")||input.optBoolean("remove_key"))){
            String name=input.optString("provider",view(next).getString("provider"));if(!provider(name))throw new IOException("请选择 DeepSeek 或千问");
            JSONObject legacy=new JSONObject();
            for(String field:new String[]{"api_key","remove_key","base_url"})if(input.has(field))legacy.put(field,input.get(field));
            if(input.has("model"))legacy.put(name.equals("qwen")?"text_model":"model",input.get("model"));
            patch=new JSONObject().put(name,legacy);
        }
        if(patch!=null){
            for(Iterator<String> names=patch.keys();names.hasNext();){String name=names.next();if(!provider(name)||!(patch.opt(name) instanceof JSONObject))throw new IOException("供应商配置无效");}
            for(String name:new String[]{"deepseek","qwen"}){
                JSONObject changes=patch.optJSONObject(name);if(changes==null)continue;JSONObject entry=providers.getJSONObject(name);
                if(changes.has("base_url"))entry.put("base_url",baseURL(changes.getString("base_url")));
                for(String field:name.equals("qwen")?new String[]{"text_model","vl_model"}:new String[]{"model"})if(changes.has(field))entry.put(field,model(changes.getString(field)));
                if(changes.has("remove_key")&&!(changes.opt("remove_key") instanceof Boolean))throw new IOException("移除密钥须明确确认");
                String key="";if(changes.has("api_key")){if(!(changes.opt("api_key") instanceof String))throw new IOException("API Key 须为文字");key=changes.getString("api_key").trim();}
                if(changes.optBoolean("remove_key")){if(!key.isEmpty())throw new IOException("不能同时移除和替换同一供应商的密钥");entry.remove("sealed");}
                else if(!key.isEmpty()){
                    if(key.length()<8||key.length()>512||!key.matches("[!-~]+"))throw new IOException("API Key 格式无效");
                    entry.put("sealed",seal.apply(key));
                }
            }
        }
        return next;
    }
}
