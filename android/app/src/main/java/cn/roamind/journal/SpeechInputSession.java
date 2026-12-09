package cn.roamind.journal;

import java.util.*;
import java.util.function.Consumer;
import cn.roamind.journal.VoiceInputProvider.Engine;
import cn.roamind.journal.VoiceInputProvider.Listener;

/** Main-thread, one-shot speech input. An engine result never sends a chat message. */
final class SpeechInputSession {
    static final long MAX_DURATION_MS=60000, READY_TIMEOUT_MS=10000, FINAL_TIMEOUT_MS=15000, PERMISSION_TIMEOUT_MS=60000;
    static final int MAX_TEXT_CHARS=8192;
    interface Ticket {void cancel();}
    static final class Availability {
        final VoiceInputProvider.Capability capability;final boolean available,onDevice,permissionPending;final String permission;
        Availability(VoiceInputProvider.Capability capability,String permission,boolean pending){this.capability=capability;this.available=capability.available;this.onDevice=capability.onDevice;this.permission=permission;this.permissionPending=pending;}
    }
    interface Platform {
        boolean current(int page);boolean foreground();Availability availability();
        void permission(Consumer<Boolean> result)throws Exception;
        Engine engine()throws Exception;
        Ticket after(long delay,Runnable action);
        void emit(int page,Map<String,Object> event);
    }
    private static final class Capture {
        final int page;final String id,language;VoiceInputProvider.Capability capability;
        String phase="starting",finalText,terminalCode,terminalMessage;boolean released,autoStop,engineEnded;Engine engine;
        Ticket readyTimer,limitTimer,finalTimer;
        Capture(int page,String id,String language,VoiceInputProvider.Capability capability){this.page=page;this.id=id;this.language=language;this.capability=capability;}
    }
    private static final class Preparation {
        final int page;final String id;final Consumer<Map<String,Object>> reply;Ticket timer;
        Preparation(int page,String id,Consumer<Map<String,Object>> reply){this.page=page;this.id=id;this.reply=reply;}
    }
    private final Platform platform;
    private final LinkedHashSet<String> retired=new LinkedHashSet<>();
    private Capture capture;
    private Preparation preparation;
    private boolean closed;
    SpeechInputSession(Platform platform){this.platform=platform;}
    static Map<String,Object> data(Object... pairs){Map<String,Object> value=new LinkedHashMap<>();for(int i=0;i<pairs.length;i+=2)value.put(String.valueOf(pairs[i]),pairs[i+1]);return value;}
    static Map<String,Object> failure(String id,String code,String message){Map<String,Object> result=data("ok",false,"code",code,"message",message,"fallback","text");if(id!=null&&!id.isEmpty())result.put("sessionId",id);return result;}
    private static Map<String,Object> unavailable(String id,VoiceInputProvider.Capability capability){Map<String,Object> result=failure(id,capability.code,capability.message);result.putAll(capability.fields());return result;}
    private static boolean validId(String id){return id!=null&&id.matches("[a-zA-Z0-9_-]{8,128}");}
    private static String key(int page,String id){return page+":"+id;}
    private void remember(int page,String id){retired.add(key(page,id));while(retired.size()>256)retired.remove(retired.iterator().next());}
    private Map<String,Object> status(Availability a){Map<String,Object> result=data("ok",true,"permission",a.permission,"permissionPending",a.permissionPending,"maxDurationMs",MAX_DURATION_MS,"finalTimeoutMs",FINAL_TIMEOUT_MS);result.putAll(a.capability.fields());return result;}
    Map<String,Object> status(){return closed?failure(null,"closed","语音输入已关闭，请重新打开聊天。"):status(platform.availability());}
    private Map<String,Object> gate(int page,String id){
        if(!validId(id))return failure(id,"invalid_session","语音会话标识无效，请重新按住说话。");
        if(closed||!platform.current(page)||!platform.foreground())return failure(id,"inactive","当前页面已离开，请返回聊天后重新按住说话。");
        if(retired.contains(key(page,id)))return failure(id,"session_expired","这次语音已结束，请重新按住说话。");
        return null;
    }
    void prepare(int page,String id,Consumer<Map<String,Object>> reply){
        Map<String,Object> error=gate(page,id);if(error!=null){reply.accept(error);return;}
        Availability a=platform.availability();
        if(!a.available||!a.onDevice){remember(page,id);reply.accept(unavailable(id,a.capability));return;}
        if(capture!=null||preparation!=null||a.permissionPending){reply.accept(failure(id,"busy","上一项语音操作还没结束，请稍后重试。"));return;}
        if("granted".equals(a.permission)){remember(page,id);Map<String,Object> ready=status(a);ready.put("status","prepared");ready.put("sessionId",id);reply.accept(ready);return;}
        if("denied".equals(a.permission)){remember(page,id);reply.accept(failure(id,"permission_denied","麦克风权限未获允许，请在系统设置中允许游心使用麦克风，或继续打字。"));return;}
        final Preparation p=new Preparation(page,id,reply);preparation=p;
        p.timer=platform.after(PERMISSION_TIMEOUT_MS,()->finishPreparation(p,failure(id,"permission_timeout","麦克风授权还未完成，请完成授权后重新按住说话。")));
        try{platform.permission(granted->{
            if(preparation!=p)return;
            if(!platform.current(page)||closed){cancelPreparation("page_closed","页面已关闭，本次语音已取消。");return;}
            if(!granted){finishPreparation(p,failure(id,"permission_denied","麦克风权限未获允许，可以在系统设置中开启，或继续打字。"));return;}
            Availability current=platform.availability();if(!current.available||!current.onDevice){finishPreparation(p,unavailable(id,current.capability));return;}
            Map<String,Object> ready=status(current);ready.put("status","prepared");ready.put("sessionId",id);finishPreparation(p,ready);
        });}catch(Exception errorIgnored){finishPreparation(p,failure(id,"permission_error","暂时无法请求麦克风权限，请重新打开聊天后重试。"));}
    }
    private void finishPreparation(Preparation p,Map<String,Object> result){if(preparation!=p)return;preparation=null;if(p.timer!=null)p.timer.cancel();remember(p.page,p.id);p.reply.accept(result);}
    private void cancelPreparation(String code,String message){Preparation p=preparation;if(p==null)return;finishPreparation(p,failure(p.id,code,message));platform.emit(p.page,data("sessionId",p.id,"status","cancelled","code",code,"message",message));}
    Map<String,Object> start(int page,String id,String language){
        Map<String,Object> error=gate(page,id);if(error!=null)return error;
        if(capture!=null&&capture.page==page&&capture.id.equals(id))return acknowledgement(capture);
        cancelCapture("replaced","已取消上一段语音。");
        Availability a=platform.availability();
        if(!a.available||!a.onDevice){remember(page,id);return unavailable(id,a.capability);}
        if(preparation!=null||a.permissionPending||!"granted".equals(a.permission))return failure(id,"permission_required","请先允许麦克风权限，然后重新按住说话。");
        String locale=language!=null&&language.length()<=35&&language.matches("[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,8}){0,3}")?language:"zh-CN";
        final Capture s=new Capture(page,id,locale,a.capability);capture=s;event(s,"starting",null,null,null);
        s.readyTimer=platform.after(READY_TIMEOUT_MS,()->fail(s,"start_timeout","端侧语音服务暂时没有响应，可以继续打字，或使用输入法自带的语音输入。"));
        s.limitTimer=platform.after(MAX_DURATION_MS,()->stop(s,true));
        try{
            s.engine=platform.engine();
            s.engine.start(locale,new Listener(){
                public void ready(){if(!callback(s)||s.released||!"starting".equals(s.phase))return;cancelReady(s);s.phase="listening";event(s,"listening",null,null,null);}
                public void partial(String text){if(!callback(s))return;String value=clean(text);if(value.length()>MAX_TEXT_CHARS){fail(s,"text_too_long","识别文字太长，请缩短这一段后重试。");return;}if(!value.isEmpty())event(s,"partial",value,null,null);}
                public void ended(){if(!callback(s))return;s.engineEnded=true;cancelReady(s);processing(s);awaitFinal(s);}
                public void result(String text){
                    if(!callback(s))return;String value=clean(text);
                    if(value.isEmpty()){fail(s,"no_match","没能识别出文字，请靠近麦克风再试一次。");return;}
                    if(value.length()>MAX_TEXT_CHARS){fail(s,"text_too_long","识别文字太长，请缩短这一段后重试。");return;}
                    s.finalText=value;cancelReady(s);if(s.finalTimer!=null){s.finalTimer.cancel();s.finalTimer=null;}releaseEngine(s);
                    if(s.released)finish(s,"final",value,null,null);
                    else{event(s,"partial",value,null,null);processing(s);}
                }
                public void error(String code,String message){if(callback(s))fail(s,code,message);}
            });
        }catch(VoiceInputProvider.Unavailable unavailable){s.capability=unavailable.capability;fail(s,s.capability.code,s.capability.message);}
        catch(SecurityException ignored){fail(s,"permission_denied","麦克风权限不可用，可以继续打字，或允许权限后重试。");}
        catch(Exception ignored){fail(s,"start_failed","端侧语音识别未能启动，可以继续打字，或使用输入法自带的语音输入。");}
        if(capture==s)return acknowledgement(s);
        Map<String,Object> failed=failure(id,s.terminalCode==null?"start_failed":s.terminalCode,s.terminalMessage==null?"端侧语音识别未能启动，可以继续打字。":s.terminalMessage);failed.putAll(s.capability.fields());return failed;
    }
    private static String clean(String text){if(text==null)return "";return text.replaceAll("[\\p{Cntrl}&&[^\\n\\t]]","").trim();}
    private Map<String,Object> acknowledgement(Capture s){Map<String,Object> result=data("ok",true,"sessionId",s.id,"status",s.phase,"maxDurationMs",MAX_DURATION_MS);result.putAll(s.capability.fields());return result;}
    private boolean current(Capture s){return capture==s&&!closed&&platform.current(s.page);}
    private boolean callback(Capture s){return current(s)&&s.engine!=null;}
    private void event(Capture s,String status,String text,String code,String message){Map<String,Object> e=data("sessionId",s.id,"status",status,"released",s.released);e.putAll(s.capability.fields());if("processing".equals(status))e.put("waitingForRelease",!s.released);if(text!=null)e.put("text",text);if(code!=null)e.put("code",code);if(message!=null)e.put("message",message);if("error".equals(status))e.put("fallback","text");if(s.autoStop)e.put("autoStop",true);platform.emit(s.page,e);}
    private void cancelReady(Capture s){if(s.readyTimer!=null){s.readyTimer.cancel();s.readyTimer=null;}}
    private void processing(Capture s){if(!current(s))return;s.phase="processing";event(s,"processing",null,null,null);}
    private void awaitFinal(Capture s){if(s.finalTimer==null&&s.finalText==null)s.finalTimer=platform.after(FINAL_TIMEOUT_MS,()->fail(s,"result_timeout","转写等待较久，已结束本次语音，请重新说一段或继续打字。"));}
    Map<String,Object> stop(int page,String id){
        Capture s=capture;if(s==null||s.page!=page||!s.id.equals(id))return failure(id,"session_inactive","这次语音已结束。");
        if(!platform.current(page)||!platform.foreground()){cancelCapture("inactive","已离开聊天，本次语音已取消。");return failure(id,"inactive","已离开聊天，本次语音已取消。");}
        stop(s,false);return data("ok",true,"sessionId",id,"status",capture==s?s.phase:"finished");
    }
    private void stop(Capture s,boolean automatic){
        if(!current(s)||s.released)return;s.released=true;s.autoStop=automatic;cancelReady(s);if(s.limitTimer!=null){s.limitTimer.cancel();s.limitTimer=null;}processing(s);
        if(s.finalText!=null){finish(s,"final",s.finalText,null,null);return;}
        awaitFinal(s);try{if(s.engine!=null&&!s.engineEnded)s.engine.stop();}catch(Exception ignored){fail(s,"stop_failed","暂时无法完成转写，请重新按住说话。");}
    }
    Map<String,Object> cancel(int page,String id){
        if(!validId(id))return failure(id,"invalid_session","语音会话标识无效。");
        if(preparation!=null&&preparation.page==page&&preparation.id.equals(id))cancelPreparation("cancelled","已取消本次语音。");
        if(capture!=null&&capture.page==page&&capture.id.equals(id))cancelCapture("cancelled","已取消本次语音。");
        remember(page,id);return data("ok",true,"sessionId",id,"status","cancelled");
    }
    private void fail(Capture s,String code,String message){if(capture==s)finish(s,"error",null,code,message);}
    private void finish(Capture s,String status,String text,String code,String message){
        if(capture!=s)return;capture=null;s.terminalCode=code;s.terminalMessage=message;remember(s.page,s.id);cancelReady(s);if(s.limitTimer!=null)s.limitTimer.cancel();if(s.finalTimer!=null)s.finalTimer.cancel();releaseEngine(s);s.finalText=null;event(s,status,text,code,message);
    }
    private void releaseEngine(Capture s){Engine engine=s.engine;s.engine=null;if(engine==null)return;try{engine.cancel();}catch(RuntimeException ignored){}try{engine.destroy();}catch(RuntimeException ignored){}}
    private void cancelCapture(String code,String message){Capture s=capture;if(s!=null)finish(s,"cancelled",null,code,message);}
    boolean active(){return capture!=null||preparation!=null;}
    void pause(){cancelCapture("background","已离开前台，本次语音已取消。");}
    void cancelAll(String code,String message){cancelCapture(code,message);cancelPreparation(code,message);}
    void reset(){cancelAll("page_closed","页面已关闭，本次语音已取消。");retired.clear();}
    void close(){cancelAll("closed","语音输入已关闭。");closed=true;retired.clear();}
}
