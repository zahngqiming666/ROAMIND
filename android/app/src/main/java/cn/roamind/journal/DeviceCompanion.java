package cn.roamind.journal;

import android.content.*;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.*;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;
import static cn.roamind.journal.Json.*;

/** Personal demo credentials are scoped to the current device profile. */
final class DeviceCompanion {
    private final Context context;
    private final SharedPreferences prefs;
    private volatile HttpsURLConnection active;
    DeviceCompanion(Context app){context=app;prefs=app.getSharedPreferences("youxin-device-credentials",Context.MODE_PRIVATE);}
    private String pref(String scope){return "profile-"+scope;}
    private JSONObject saved(String scope) throws Exception{return new JSONObject(prefs.getString(pref(scope),"{}"));}
    JSONObject status(String scope) throws Exception{
        JSONObject s=saved(scope);
        return obj("provider",s.optString("provider","deepseek"),"model",s.optString("model","deepseek-flash"),
            "memory_consent",s.optBoolean("memory_consent"),"has_key",s.has("sealed"));
    }
    JSONObject save(String scope,JSONObject data) throws Exception{
        if(data.optBoolean("remove_key")){if(!prefs.edit().remove(pref(scope)).commit())throw new IOException("移除失败");return status(scope);}
        JSONObject previous=saved(scope);
        String provider=data.getString("provider");
        if(!provider.equals("qwen")&&!provider.equals("deepseek"))throw new IOException("请选择支持的模型服务");
        String model=data.optString("model",provider.equals("qwen")?"qwen-plus":"deepseek-flash");
        if(!model.matches("[a-zA-Z0-9._:-]{1,100}"))throw new IOException("模型名称无效");
        String cipher=provider.equals(previous.optString("provider"))?previous.optString("sealed"):"";
        if(data.has("api_key")){
            String key=data.getString("api_key").trim();
            if(key.length()<8||key.length()>512||!key.matches("[!-~]+"))throw new IOException("密钥格式无效");
            cipher=Session.seal(key);
        }
        if(cipher.isEmpty())throw new IOException("请填写该供应商的个人 API Key");
        JSONObject value=obj("provider",provider,"model",model,"sealed",cipher,"memory_consent",data.optBoolean("memory_consent"));
        if(!prefs.edit().putString(pref(scope),value.toString()).commit())throw new IOException("未能保存本机设置");
        return status(scope);
    }
    void stop(){HttpsURLConnection c=active;if(c!=null)c.disconnect();}
    private static String readBounded(InputStream stream,int limit)throws Exception{
        try(Reader r=new InputStreamReader(stream,StandardCharsets.UTF_8)){char[] buf=new char[1024];StringBuilder s=new StringBuilder();int n;while((n=r.read(buf))>=0){if(s.length()+n>limit)throw new IOException("响应过长");s.append(buf,0,n);}return s.toString();}
    }
    private static JSONArray strings(JSONArray source,int count,int length){
        JSONArray result=new JSONArray();if(source==null)return result;
        for(int i=0;i<Math.min(count,source.length());i++){
            Object raw=source.opt(i);if(!(raw instanceof String))continue;
            String s=((String)raw).trim().replaceAll("[\\r\\n]"," ").replaceAll("[\\w.+-]+@[\\w.-]+|\\d{6,}","");
            if(!s.isEmpty()&&s.length()<=length)result.put(s);
        }return result;
    }
    private static JSONArray journeyCatalogue(JSONArray source)throws Exception{
        JSONArray result=new JSONArray();if(source==null)return result;
        for(int i=0;i<Math.min(12,source.length());i++){
            JSONObject p=source.optJSONObject(i);if(p==null)continue;
            String kind=p.optString("kind"),id=p.optString("id");
            if(!(kind.equals("service")||kind.equals("tour"))||!id.matches("[a-zA-Z0-9_-]{1,160}"))continue;
            JSONObject item=obj("kind",kind,"id",id);
            for(String field:new String[]{"title","destination","category","duration","description"}){
                String value=p.optString(field,"");if(value.length()>160)value=value.substring(0,160);item.put(field,value);
            }
            item.put("places",strings(p.optJSONArray("places"),12,64));item.put("tags",strings(p.optJSONArray("tags"),8,64));
            if(p.optBoolean("sample"))item.put("sample",true);result.put(item);
        }return result;
    }
    private static JSONObject journeyPreferences(JSONObject source)throws Exception{
        JSONObject result=new JSONObject();if(source==null)return result;
        for(String field:new String[]{"visited_places","saved_places","interests"}){
            JSONArray values=strings(source.optJSONArray(field),12,64);if(values.length()>0)result.put(field,values);
        }
        JSONArray refs=source.optJSONArray("visited_refs"),valid=new JSONArray();
        if(refs!=null)for(int i=0;i<Math.min(30,refs.length());i++){
            String ref=refs.optString(i);if(ref.matches("(?:service|tour):[a-zA-Z0-9_-]{1,160}"))valid.put(ref);
        }
        if(valid.length()>0)result.put("visited_refs",valid);
        String place=source.optString("location_hint","").trim();if(!place.isEmpty()&&place.length()<=64)result.put("location_hint",place);
        return result;
    }
    JSONObject generate(String scope, JSONObject input, boolean test, CompanionTransport.Delta delta)throws Exception{
        JSONObject cfg=saved(scope);String secret=cfg.optString("sealed");
        if(secret.isEmpty())throw new IOException("请先在本机直连设置里保存 API Key");
        boolean qwen="qwen".equals(cfg.getString("provider"));
        String url=qwen?"https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions":"https://api.deepseek.com/chat/completions";
        JSONArray msgs=new JSONArray();boolean used=false;
        if(test)msgs.put(obj("role","user","content","Reply OK."));
        else{
            if(!input.optBoolean("consent"))throw new IOException("请先允许模型处理本次提问");
            String question=input.optString("message").trim();if(question.isEmpty()||question.length()>2000)throw new IOException("请输入 2000 字以内的问题");
            String rules=readBounded(context.getAssets().open("client/ai-persona.txt"),9000);
            msgs.put(obj("role","system","content",rules));
            JSONArray history=input.optJSONArray("history");
            if(history!=null)for(int i=Math.max(0,history.length()-6);i<history.length();i++){
                JSONObject m=history.optJSONObject(i);if(m==null)continue;String role=m.optString("role"),text=m.optString("text");
                if((role.equals("assistant")||role.equals("user"))&&!text.isEmpty())msgs.put(obj("role",role,"content",text.substring(0,Math.min(1200,text.length()))));
            }
            JSONArray places=input.optJSONArray("destinations");
            if(cfg.optBoolean("memory_consent")&&places!=null&&places.length()>0){
                JSONArray limited=new JSONArray();
                for(int i=0;i<Math.min(3,places.length());i++){
                    String p=places.optString(i).trim().replaceAll("[\\r\\n]"," ");if(!p.isEmpty()&&p.length()<=64)limited.put(p);
                }
                if(limited.length()>0){msgs.put(obj("role","user","content",obj("authorized_saved_destinations",limited).toString()));used=true;}
            }
            if(input.optBoolean("journey_mode")){
                JSONObject proposal=obj("catalogue",journeyCatalogue(input.optJSONArray("journey_catalog")));
                if(cfg.optBoolean("memory_consent")){
                    JSONObject preferences=journeyPreferences(input.optJSONObject("authorized_preferences"));
                    if(preferences.length()>0){proposal.put("authorized_preferences",preferences);used=true;}
                }
                msgs.put(obj("role","user","content",proposal.toString()));
            }
            msgs.put(obj("role","user","content",question));
        }
        JSONObject body=obj("model",cfg.getString("model"),"messages",msgs,"stream",!test,"max_tokens",test?32:input.optBoolean("journey_mode")?2400:800);
        if(qwen)body.put("enable_thinking",false);else body.put("thinking",obj("type","disabled"));
        HttpsURLConnection c=(HttpsURLConnection)new URL(url).openConnection();active=c;
        try{
            c.setInstanceFollowRedirects(false);c.setUseCaches(false);c.setConnectTimeout(9000);c.setReadTimeout(45000);c.setDoOutput(true);c.setRequestMethod("POST");
            c.setRequestProperty("Content-Type","application/json");c.setRequestProperty("Authorization","Bearer "+Session.open(secret));
            try(OutputStream out=c.getOutputStream()){out.write(body.toString().getBytes(StandardCharsets.UTF_8));}
            int status=c.getResponseCode();if(status<200||status>=300){
                if(status==401||status==403)throw new IOException("供应商拒绝密钥，请核对账号、地域和模型权限（HTTP "+status+"）");
                if(status==429)throw new IOException("供应商限流或余额不足（HTTP 429）");
                throw new IOException("供应商服务暂不可用（HTTP "+status+"）");
            }
            if(test){JSONObject r=new JSONObject(readBounded(c.getInputStream(),32768));String content=r.getJSONArray("choices").getJSONObject(0).getJSONObject("message").optString("content");if(content.trim().isEmpty())throw new IOException("模型未返回测试答复");return obj("connected",true,"provider",cfg.getString("provider"),"model",cfg.getString("model"));}
            try(BufferedReader reader=new BufferedReader(new InputStreamReader(c.getInputStream(),StandardCharsets.UTF_8))){
                String line;int size=0,count=0;
                while((line=reader.readLine())!=null){
                    size+=line.length();if(size>256000)throw new IOException("响应过长");
                    if(!line.startsWith("data:"))continue;String data=line.substring(5).trim();
                    if("[DONE]".equals(data)&&count>0)return obj("done",true,"provider",cfg.getString("provider"),"used_journey_context",used);
                    if("[DONE]".equals(data))break;
                    JSONObject event=new JSONObject(data);if(event.has("error"))throw new IOException("供应商生成失败");
                    JSONArray choices=event.optJSONArray("choices");if(choices==null||choices.length()==0)continue;
                    JSONObject d=choices.getJSONObject(0).optJSONObject("delta");if(d==null||d.isNull("content"))continue;
                    String text=d.optString("content");if(!text.isEmpty()){count+=text.length();if(count>18000)throw new IOException("生成过长");delta.append(text);}
                }
            }
            throw new IOException("生成中断，可重试");
        }finally{if(active==c)active=null;c.disconnect();}
    }
}
