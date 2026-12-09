package cn.roamind.journal;

import android.content.*;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;
import static cn.roamind.journal.Json.*;

/** Independent local provider credentials, encrypted and scoped to the device profile. */
final class DeviceCompanion {
    private final Context context;
    private final SharedPreferences prefs;
    DeviceCompanion(Context app){context=app;prefs=app.getSharedPreferences("youxin-device-credentials",Context.MODE_PRIVATE);}
    private String pref(String scope){return "profile-"+scope;}
    private synchronized JSONObject saved(String scope) throws Exception{
        String previous=prefs.getString(pref(scope),"{}");JSONObject migrated=DeviceModelSettings.migrate(new JSONObject(previous));
        if(!migrated.toString().equals(previous)&&!prefs.edit().putString(pref(scope),migrated.toString()).commit())throw new IOException("未能迁移本机模型设置，旧密钥仍保留，请稍后重试");
        return migrated;
    }
    JSONObject status(String scope) throws Exception{
        return DeviceModelSettings.view(saved(scope));
    }
    synchronized JSONObject save(String scope,JSONObject data) throws Exception{
        JSONObject value=DeviceModelSettings.update(saved(scope),data,Session::seal);
        if(!prefs.edit().putString(pref(scope),value.toString()).commit())throw new IOException("未能保存本机设置");
        return DeviceModelSettings.view(value);
    }
    private static String readBounded(InputStream stream,int limit)throws Exception{
        return ModelStreams.readAll(new InputStreamReader(stream,StandardCharsets.UTF_8),null,limit);
    }
    JSONObject generate(String scope, JSONObject input, boolean test,boolean journalLayout,ModelJobs.Job job,CompanionTransport.Delta delta)throws Exception{
        job.check();
        JSONObject cfg=saved(scope);ModelRouter.Route route=ModelRouter.select(cfg,input,test,journalLayout);
        String secret=route.sealed;boolean qwen="qwen".equals(route.provider);String url=route.endpoint();
        if((context.getApplicationInfo().flags&android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE)!=0)android.util.Log.d("YouxinModel","task="+route.task.name()+" provider="+route.provider+" model="+route.model);
        JSONArray msgs=new JSONArray();boolean used=false;
        boolean memoryAllowed=cfg.optBoolean("memory_consent");
        JSONObject conversation=obj("version",2);
        if(test)msgs.put(obj("role","user","content","Reply OK."));
        else{
            YouyouPrompts.Prepared prompt=YouyouPrompts.prepare(route,journalLayout,input,memoryAllowed,
                path->readBounded(context.getAssets().open(path),YouyouPrompts.MAX_PROMPT_CHARS),Clock.systemDefaultZone());
            msgs=prompt.messages;conversation=prompt.conversation;used=prompt.contextual;
        }
        JSONObject body=obj("model",route.model,"messages",msgs,"stream",!test,"max_tokens",test?32:6000);
        if(!test&&YouyouPrompts.journalTool(route.task,journalLayout))body.put("response_format",obj("type","json_object"));
        if(qwen)body.put("enable_thinking",false);else body.put("thinking",obj("type","disabled"));
        HttpsURLConnection c=(HttpsURLConnection)new URL(url).openConnection();
        try{
            job.attach(c);
            c.setInstanceFollowRedirects(false);c.setUseCaches(false);c.setConnectTimeout(9000);c.setReadTimeout(test?15000:45000);c.setDoOutput(true);c.setRequestMethod("POST");
            c.setRequestProperty("Content-Type","application/json");c.setRequestProperty("Authorization","Bearer "+Session.open(secret));
            try(OutputStream out=c.getOutputStream()){out.write(body.toString().getBytes(StandardCharsets.UTF_8));}
            int status=c.getResponseCode();if(status<200||status>=300){
                if(status==401||status==403)throw new IOException("供应商拒绝密钥，请核对账号、地域和模型权限（HTTP "+status+"）");
                if(status==429)throw new IOException("供应商限流或余额不足（HTTP 429）");
                throw new IOException("供应商服务暂不可用（HTTP "+status+"）");
            }
            if(test){
                JSONObject r=new JSONObject(ModelStreams.readAll(new InputStreamReader(c.getInputStream(),StandardCharsets.UTF_8),job,32768));
                JSONObject choice=r.getJSONArray("choices").getJSONObject(0);ModelStreams.requireCompleteReason(choice.optString("finish_reason",""));
                String content=choice.getJSONObject("message").optString("content");if(content.trim().isEmpty())throw new IOException("模型未返回测试答复");
                return obj("connected",true,"provider",route.provider,"model",route.model,"route",route.metadata());
            }
            String finish=ModelStreams.completion(new InputStreamReader(c.getInputStream(),StandardCharsets.UTF_8),job,delta::append);
            JSONObject result=obj("done",true,"provider",route.provider,"model",route.model,"route",route.metadata(),"used_journey_context",used,"active_plan_incomplete",conversation.optBoolean("active_plan_incomplete"),"context_incomplete",conversation.optBoolean("context_incomplete"));
            if(!finish.isEmpty())result.put("finish_reason",finish);return result;
        }finally{job.release(c);}
    }
}
