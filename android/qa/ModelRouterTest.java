package cn.roamind.journal;

import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;
import org.json.*;
import static cn.roamind.journal.Json.*;

/** Runs production settings, routing and cancellation with synthetic keys only. */
public final class ModelRouterTest {
    interface Check {void run()throws Exception;}
    static final JSONArray results=new JSONArray();
    static void require(boolean value,String message){if(!value)throw new AssertionError(message);}
    static void run(String name,Check check)throws Exception{check.run();results.put(obj("name",name,"passed",true));}
    static void fails(Check check,String expected)throws Exception{try{check.run();throw new AssertionError("Expected rejection");}catch(IOException error){require(error.getMessage().contains(expected),"Unexpected validation failure");}}
    static JSONObject settings(boolean deepseek,boolean qwen)throws Exception{
        JSONObject providers=new JSONObject();if(deepseek)providers.put("deepseek",obj("api_key","synthetic-deepseek-key"));if(qwen)providers.put("qwen",obj("api_key","synthetic-qwen-key"));
        return DeviceModelSettings.update(new JSONObject(),obj("providers",providers),plain->"sealed:"+plain);
    }
    static JSONObject entry(JSONObject settings,String provider)throws JSONException{return settings.getJSONObject("providers").getJSONObject(provider);}
    static String image(int size){byte[] bytes=new byte[Math.max(8,size)];System.arraycopy(new byte[]{(byte)137,80,78,71,13,10,26,10},0,bytes,0,8);return "data:image/png;base64,"+Base64.getEncoder().encodeToString(bytes);}
    static JSONObject request(String task)throws JSONException{return obj("task",task,"message","测试文字","consent",true);}
    static void await(CountDownLatch latch)throws Exception{require(latch.await(3,TimeUnit.SECONDS),"Task did not reach expected state");}
    static void hold(CountDownLatch latch){boolean interrupted=false;for(;;)try{latch.await();break;}catch(InterruptedException ignored){interrupted=true;}if(interrupted)Thread.currentThread().interrupt();}
    static final class Result implements ModelJobs.Result{
        final CountDownLatch done=new CountDownLatch(1);final AtomicInteger count=new AtomicInteger();Object value;Exception error;
        public void success(ModelJobs.Job job,Object value){this.value=value;count.incrementAndGet();done.countDown();}
        public void failure(ModelJobs.Job job,Exception error){this.error=error;count.incrementAndGet();done.countDown();}
        void finished()throws Exception{await(done);require(count.get()==1,"Delivered more than once");}
    }
    public static void main(String[] args)throws Exception{
        run("legacy single-provider keys migrate without decrypting or losing model and consent",()->{
            for(String name:new String[]{"deepseek","qwen"}){
                JSONObject old=obj("provider",name,"model",name+"-custom","sealed","old-cipher","memory_consent",true);String before=old.toString();
                JSONObject next=DeviceModelSettings.migrate(old);require(entry(next,name).getString("sealed").equals("old-cipher"),"Cipher changed during migration");require(entry(next,name).getString(name.equals("qwen")?"text_model":"model").equals(name+"-custom"),"Custom model lost");require(next.getBoolean("memory_consent")&&old.toString().equals(before),"Migration changed original or consent");require(next.getInt("version")==2&&!next.has("sealed"),"Legacy copy retained outside provider slot");
            }
        });
        run("two keys persist independently and blank fields preserve rather than replace them",()->{
            JSONObject both=settings(true,true);String ds=entry(both,"deepseek").getString("sealed"),qw=entry(both,"qwen").getString("sealed");AtomicInteger seals=new AtomicInteger();
            JSONObject changed=DeviceModelSettings.update(both,obj("providers",obj("deepseek",obj("api_key","  ","model","deepseek-chat"),"qwen",obj("api_key","","text_model","qwen-plus","vl_model","qwen3-vl-plus")),"memory_consent",true),plain->{seals.incrementAndGet();return "new-cipher";});
            require(entry(changed,"deepseek").getString("sealed").equals(ds)&&entry(changed,"qwen").getString("sealed").equals(qw)&&seals.get()==0,"Blank Key replaced credentials");
            JSONObject removed=DeviceModelSettings.update(changed,obj("providers",obj("qwen",obj("remove_key",true))),plain->"unused");require(!entry(removed,"qwen").has("sealed")&&entry(removed,"deepseek").getString("sealed").equals(ds)&&removed.getBoolean("memory_consent"),"Removing Qwen affected another provider or consent");
        });
        run("invalid batch settings never mutate prior credentials and incompatible removal is rejected",()->{
            JSONObject old=settings(true,true);String before=old.toString();fails(()->DeviceModelSettings.update(old,obj("providers",obj("deepseek",obj("api_key","replacement-key"),"qwen",obj("base_url","http://unsafe.example"))),plain->"new-cipher"),"HTTPS");require(old.toString().equals(before),"Partial settings changed original");
            fails(()->DeviceModelSettings.update(old,obj("providers",obj("qwen",obj("api_key","replacement-key","remove_key",true))),plain->"unused"),"同时");
        });
        run("settings view is complete but never exposes plaintext or encrypted credentials",()->{
            JSONObject view=DeviceModelSettings.view(settings(true,true));String encoded=view.toString();require(view.getBoolean("has_key")&&view.getJSONObject("providers").getJSONObject("qwen").getBoolean("has_key"),"Status does not reflect both slots");require(!encoded.contains("synthetic-")&&!encoded.contains("sealed")&&!encoded.contains("api_key"),"Credentials leaked in status");require(entry(view,"deepseek").getString("model").equals("deepseek-flash")&&entry(view,"qwen").getString("vl_model").equals("qwen3-vl-plus"),"Unexpected defaults");
        });
        run("HTTPS bases support custom paths and ports without credentials query fragments or path traversal",()->{
            require(DeviceModelSettings.baseURL(" https://API.Example.com:8443/custom/v1/ ").equals("https://api.example.com:8443/custom/v1"),"Valid custom base rejected");
            for(String value:new String[]{"http://api.example.com","https://user:pass@api.example.com/v1","https://api.example.com/v1?key=private","https://api.example.com/#x","https://api.example.com/a/../b","https://api.example.com/%2e%2e/v1","https://api.example.com/a%5cb","https://api.example.com:0"})fails(()->DeviceModelSettings.baseURL(value),"HTTPS");
            fails(()->DeviceModelSettings.baseURL("https://api.example.com/chat/completions"),"基础地址");
        });
        run("every explicit task routes to its intended provider and model",()->{
            JSONObject both=settings(true,true);
            for(ModelRouter.Task task:ModelRouter.Task.values()){
                JSONObject input=request(task.name());if(task==ModelRouter.Task.vision)input.put("images",new JSONArray().put(image(8)));
                ModelRouter.Route route=ModelRouter.select(both,input,false,false);boolean qwen=Set.of(ModelRouter.Task.vision,ModelRouter.Task.pre_trip_summary,ModelRouter.Task.post_trip_summary,ModelRouter.Task.journal_digest).contains(task);
                require(route.provider.equals(qwen?"qwen":"deepseek")&&!route.fallback,"Wrong preferred provider");require(route.model.equals(!qwen?"deepseek-flash":task==ModelRouter.Task.vision?"qwen3-vl-plus":"qwen-plus"),"Wrong model family");String meta=route.metadata().toString();require(!meta.contains("sealed")&&!meta.contains("synthetic-")&&!meta.contains("base_url"),"Route metadata leaked credentials");
            }
        });
        run("one-key text fallback is explicit while vision never falls back to DeepSeek",()->{
            ModelRouter.Route ds=ModelRouter.select(settings(true,false),request("journal_digest"),false,false),qw=ModelRouter.select(settings(false,true),request("chat"),false,false);require(ds.provider.equals("deepseek")&&ds.fallback&&qw.provider.equals("qwen")&&qw.fallback,"Single-Key text fallback missing");
            fails(()->ModelRouter.select(settings(true,false),request("vision").put("images",new JSONArray().put(image(8))),false,false),"千问 API Key");fails(()->ModelRouter.select(settings(false,false),request("chat"),false,false),"尚未配置");
        });
        run("provider connection tests never silently test a different saved key",()->{
            fails(()->ModelRouter.select(settings(true,false),obj("provider","qwen"),true,false),"所选供应商");ModelRouter.Route route=ModelRouter.select(settings(true,true),obj("provider","qwen"),true,false);require(route.provider.equals("qwen")&&route.model.equals("qwen-plus")&&!route.fallback,"Provider test was rerouted");
        });
        run("explicit task wins over classifier and background is opt-in for ordinary generation",()->{
            JSONObject input=obj("task","chat","message","规划行程","journey_mode",true);ModelRouter.Route route=ModelRouter.select(settings(true,true),input,false,false);require(route.task==ModelRouter.Task.chat&&!route.background,"Classifier overrode explicit task");
            require(ModelRouter.task(obj("images",new JSONArray().put(image(8))),false)==ModelRouter.Task.vision,"Image task was not inferred");require(ModelRouter.select(settings(true,true),request("post_trip_summary"),false,false).background==false,"A user summary became background");require(ModelRouter.select(settings(true,true),request("journal_digest").put("background",true),false,false).background,"Explicit background ignored");require(!ModelRouter.select(settings(true,true),new JSONObject(),false,true).background,"Legacy manual layout was labeled automatic background");fails(()->ModelRouter.select(settings(true,true),request("unknown"),false,false),"不支持");
        });
        run("vision sends selected bounded image data URLs and rejects audio fields and data URLs",()->{
            String photo=image(8);JSONObject input=request("vision").put("images",new JSONArray().put(photo));ModelRouter.Route route=ModelRouter.select(settings(true,true),input,false,false);JSONArray content=(JSONArray)ModelRouter.userContent(route,"看看这张图",input);require(content.length()==2&&content.getJSONObject(1).getString("type").equals("image_url")&&content.getJSONObject(1).getJSONObject("image_url").getString("url").equals(photo),"Image payload changed");
            fails(()->ModelRouter.select(settings(true,true),request("chat").put("images",new JSONArray().put(photo)),false,false),"vision");
            for(String value:new String[]{"https://example.com/photo.jpg","data:audio/wav;base64,UklGRg==","data:image/png;base64,UklGRg=="})fails(()->ModelRouter.select(settings(true,true),request("vision").put("images",new JSONArray().put(value)),false,false),value.contains("audio")?"原始音频":value.startsWith("https")?"远程 URL":"格式不符");
            fails(()->ModelRouter.select(settings(true,true),request("chat").put("audio",obj("bytes","AA==")),false,false),"原始音频");fails(()->ModelRouter.select(settings(true,true),request("chat").put("history",new JSONArray().put(obj("content","data:audio/mp3;base64,AAAA"))),false,false),"原始音频");
            fails(()->ModelRouter.images(obj("images",new JSONArray().put(photo).put(photo).put(photo).put(photo).put(photo))),"4 张");fails(()->ModelRouter.images(obj("images",new JSONArray().put(image(ModelRouter.MAX_IMAGE_BYTES+1)))),"2 MiB");String full=image(ModelRouter.MAX_IMAGE_BYTES);fails(()->ModelRouter.images(obj("images",new JSONArray().put(full).put(full).put(full).put(full))),"6 MiB");
        });
        run("front chat and background digest remain live independently and targeted stop cannot cancel the other",()->{
            try(ModelJobs jobs=new ModelJobs()){
                CountDownLatch ready=new CountDownLatch(2),release=new CountDownLatch(1);Result chat=new Result(),digest=new Result();
                ModelJobs.Job front=jobs.submit(ModelJobs.Lane.GENERATION,"same-profile","pre_trip_summary",2000,job->{ready.countDown();hold(release);return "chat";},chat);
                ModelJobs.Job back=jobs.submit(ModelJobs.Lane.SUMMARY,"same-profile","journal_digest",2000,job->{ready.countDown();hold(release);return "digest";},digest);await(ready);require(front.canDeliver()&&back.canDeliver(),"Background cancelled foreground");
                jobs.cancel(ModelJobs.Lane.SUMMARY,"post_trip_summary","wrong task");require(back.canDeliver(),"Unrelated task stop cancelled digest");jobs.cancel(ModelJobs.Lane.GENERATION,null,"stop chat");chat.finished();require(chat.error!=null&&back.canDeliver(),"Foreground stop cancelled digest");release.countDown();digest.finished();require(digest.error==null&&digest.value.equals("digest"),"Background result lost");
            }
        });
        run("account cancellation invalidates foreground background and test lanes together",()->{
            try(ModelJobs jobs=new ModelJobs()){
                CountDownLatch ready=new CountDownLatch(ModelJobs.Lane.values().length),release=new CountDownLatch(1);List<Result> responses=new ArrayList<>();List<ModelJobs.Job> running=new ArrayList<>();
                for(ModelJobs.Lane lane:ModelJobs.Lane.values()){Result result=new Result();responses.add(result);running.add(jobs.submit(lane,"old-owner","journal_digest",2000,job->{ready.countDown();hold(release);return "late";},result));}await(ready);jobs.cancelAll("account changed");for(Result result:responses){result.finished();require(result.error!=null,"An old account returned success");}for(ModelJobs.Job job:running)require(!job.canDeliver(),"Late delivery remained active");release.countDown();
            }
        });
        run("stopping a background digest preserves the active foreground answer",()->{
            try(ModelJobs jobs=new ModelJobs()){
                CountDownLatch ready=new CountDownLatch(2),release=new CountDownLatch(1);Result chat=new Result(),digest=new Result();
                ModelJobs.Job front=jobs.submit(ModelJobs.Lane.GENERATION,"same-profile","chat",2000,job->{ready.countDown();hold(release);return "answer";},chat);
                jobs.submit(ModelJobs.Lane.SUMMARY,"same-profile","journal_digest",2000,job->{ready.countDown();hold(release);return "late digest";},digest);await(ready);
                jobs.cancel(ModelJobs.Lane.SUMMARY,"journal_digest","stop digest");digest.finished();require(digest.error!=null&&front.canDeliver(),"Background stop affected the chat");release.countDown();chat.finished();require(chat.error==null&&chat.value.equals("answer"),"Active chat was lost");
            }
        });
        run("closing manual composition cannot cancel automatic digest of the same task type",()->{
            try(ModelJobs jobs=new ModelJobs()){
                CountDownLatch ready=new CountDownLatch(3),release=new CountDownLatch(1);Result chat=new Result(),manual=new Result(),automatic=new Result();
                ModelJobs.Job front=jobs.submit(ModelJobs.Lane.GENERATION,"same-profile","chat",2000,job->{ready.countDown();hold(release);return "answer";},chat);
                jobs.submit(ModelJobs.Lane.SUMMARY,"same-profile","journal_digest",2000,job->{ready.countDown();hold(release);return "manual";},manual);
                ModelJobs.Job queued=jobs.submit(ModelJobs.Lane.BACKGROUND,"same-profile","journal_digest",2000,job->{ready.countDown();hold(release);return "automatic";},automatic);await(ready);
                jobs.cancel(ModelJobs.Lane.SUMMARY,"journal_digest","editor closed");manual.finished();require(manual.error!=null&&front.canDeliver()&&queued.canDeliver(),"Editor cancelled another surface");release.countDown();chat.finished();automatic.finished();require(chat.error==null&&automatic.error==null,"Independent work was lost");
            }
        });
        System.out.println(obj("passed",true,"count",results.length(),"tests",results));
    }
}
