package cn.roamind.journal;

import java.io.IOException;
import java.util.Base64;
import java.util.Iterator;
import java.util.Locale;
import org.json.*;
import static cn.roamind.journal.Json.*;

/** Explicit, deterministic task routing. No SDK, remote classifier or audio lane. */
final class ModelRouter {
    static final int MAX_IMAGES=4,MAX_IMAGE_BYTES=2*1024*1024,MAX_TOTAL_IMAGE_BYTES=6*1024*1024;
    static final int MAX_VISION_REQUEST_CHARS=9*1024*1024;
    enum Task {chat,plan_trip,edit_itinerary,recommend_only,normalize_speech,vision,pre_trip_summary,post_trip_summary,journal_digest}
    static Task task(JSONObject input,boolean legacyLayout)throws IOException{
        if(input.has("task")){
            Object raw=input.opt("task");if(!(raw instanceof String))throw new IOException("模型任务类型无效");
            try{return Task.valueOf((String)raw);}catch(IllegalArgumentException error){throw new IOException("不支持这项模型任务");}
        }
        if(input.optJSONArray("images")!=null&&input.optJSONArray("images").length()>0)return Task.vision;
        if(legacyLayout)return Task.journal_digest;
        String message=input.optString("message","");
        if(message.matches("(?s).*(行前|出发前).*(总结|摘要|提醒|清单).*"))return Task.pre_trip_summary;
        if(message.matches("(?s).*(行后|旅行结束|回来后).*(总结|摘要|回顾).*"))return Task.post_trip_summary;
        JSONObject context=input.optJSONObject("conversation_context");
        if(context!=null&&context.has("active_plan")&&message.matches("(?s).*(改|调整|替换|挪|删|增加|减少).*"))return Task.edit_itinerary;
        if(input.optBoolean("journey_mode")||message.matches("(?s).*(规划|安排|制定).*(行程|路线|旅行).*"))return Task.plan_trip;
        if(message.matches("(?s).*(推荐|有什么好玩|去哪玩).*"))return Task.recommend_only;
        return Task.chat;
    }
    static final class Route {
        final Task task;final String provider,model,base,sealed;final boolean fallback,background;
        Route(Task task,String provider,String model,JSONObject config,boolean fallback,boolean background)throws JSONException{
            this.task=task;this.provider=provider;this.model=model;this.base=config.getString("base_url");this.sealed=config.optString("sealed","");this.fallback=fallback;this.background=background;
        }
        JSONObject metadata()throws JSONException{return obj("task",task.name(),"provider",provider,"model",model,"fallback",fallback,"background",background);}
        String endpoint(){return base+"/chat/completions";}
    }
    static Route select(JSONObject settings,JSONObject input,boolean test,boolean legacyLayout)throws Exception{
        if(input.has("background")&&!(input.opt("background") instanceof Boolean))throw new IOException("后台任务标记须为布尔值");
        rejectAudio(input,0);Task task=task(input,legacyLayout);JSONArray images=images(input);
        if(task==Task.vision&&images.length()==0&&!test)throw new IOException("识图需要至少一张明确选择的图片");
        if(task!=Task.vision&&images.length()>0)throw new IOException("图片只可用于 vision 任务，请明确选择识图");
        JSONObject providers=DeviceModelSettings.migrate(settings).getJSONObject("providers");
        boolean qwenFirst=task==Task.vision||task==Task.pre_trip_summary||task==Task.post_trip_summary||task==Task.journal_digest;
        String preferred=qwenFirst?"qwen":"deepseek",chosen=preferred;
        if(test&&input.has("provider")){chosen=input.getString("provider");if(!DeviceModelSettings.provider(chosen))throw new IOException("请选择要测试的供应商");preferred=chosen;}
        JSONObject config=providers.getJSONObject(chosen);
        if(config.optString("sealed","").isEmpty()){
            if(task==Task.vision)throw new IOException("识图需要配置千问 API Key，不能使用纯文字模型替代");
            if(test&&input.has("provider"))throw new IOException("请先保存所选供应商的 API Key");
            chosen=chosen.equals("qwen")?"deepseek":"qwen";config=providers.getJSONObject(chosen);
            if(config.optString("sealed","").isEmpty())throw new IOException("尚未配置模型：请至少保存 DeepSeek 或千问的 API Key");
        }
        if(task==Task.vision&&!chosen.equals("qwen"))throw new IOException("识图只能使用已配置的千问视觉模型");
        String model=config.getString(chosen.equals("deepseek")?"model":task==Task.vision?"vl_model":"text_model");
        return new Route(task,chosen,model,config,!chosen.equals(preferred),input.optBoolean("background"));
    }
    static void rejectAudio(Object value,int depth)throws IOException{
        if(depth>20)throw new IOException("模型输入层级过多");
        if(value instanceof JSONObject){JSONObject object=(JSONObject)value;String type=object.optString("type","");if(type.equals("audio")||type.equals("input_audio"))throw new IOException("只接受端侧转写文字，不能向模型发送原始音频");for(Iterator<String> keys=object.keys();keys.hasNext();){String key=keys.next();String lower=key.toLowerCase(Locale.ROOT);if(lower.startsWith("audio")||lower.equals("input_audio")||lower.equals("pcm"))throw new IOException("只接受端侧转写文字，不能向模型发送原始音频");rejectAudio(object.opt(key),depth+1);}}
        else if(value instanceof JSONArray){JSONArray array=(JSONArray)value;for(int i=0;i<array.length();i++)rejectAudio(array.opt(i),depth+1);}
        else if(value instanceof String&&((String)value).toLowerCase(Locale.ROOT).contains("data:audio/"))throw new IOException("只接受端侧转写文字，不能向模型发送原始音频");
    }
    static Object userContent(Route route,String question,JSONObject input)throws Exception{
        if(route.task!=Task.vision)return question;
        JSONArray content=new JSONArray().put(obj("type","text","text",question)),images=images(input);
        for(int i=0;i<images.length();i++)content.put(obj("type","image_url","image_url",obj("url",images.getString(i))));
        return content;
    }
    static JSONArray images(JSONObject input)throws IOException{
        if(!input.has("images"))return new JSONArray();JSONArray values=input.optJSONArray("images");if(values==null||values.length()>MAX_IMAGES)throw new IOException("识图最多选择 4 张图片");
        long total=0;
        for(int i=0;i<values.length();i++){
            Object raw=values.opt(i);if(!(raw instanceof String))throw new IOException("图片须为本次选择的图片 data URL");String url=(String)raw;
            if(url.length()>((MAX_IMAGE_BYTES+2)/3)*4+64)throw new IOException("单张图片不能超过 2 MiB，请先缩小图片");
            int comma=url.indexOf(',');String header=comma<0?"":url.substring(0,comma);
            if(!header.matches("data:image/(jpeg|png|webp);base64"))throw new IOException("识图只接受 JPEG、PNG 或 WebP 图片，不接受音频或远程 URL");
            byte[] bytes;try{bytes=Base64.getDecoder().decode(url.substring(comma+1));}catch(IllegalArgumentException error){throw new IOException("图片编码无效");}
            if(bytes.length==0||bytes.length>MAX_IMAGE_BYTES||(total+=bytes.length)>MAX_TOTAL_IMAGE_BYTES)throw new IOException("图片合计不能超过 6 MiB，单张不能超过 2 MiB");
            boolean valid=header.contains("jpeg")?bytes.length>=3&&(bytes[0]&255)==255&&(bytes[1]&255)==216&&(bytes[2]&255)==255:header.contains("png")?bytes.length>=8&&(bytes[0]&255)==137&&bytes[1]==80&&bytes[2]==78&&bytes[3]==71&&bytes[4]==13&&bytes[5]==10&&bytes[6]==26&&bytes[7]==10:bytes.length>=12&&bytes[0]==82&&bytes[1]==73&&bytes[2]==70&&bytes[3]==70&&bytes[8]==87&&bytes[9]==69&&bytes[10]==66&&bytes[11]==80;
            if(!valid)throw new IOException("图片内容与声明格式不符");
        }
        return values;
    }
}
