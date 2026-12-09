package cn.roamind.journal;

import java.io.IOException;
import org.json.*;
import static cn.roamind.journal.Json.*;

/** An explicit, one-request handoff. No imports, alarms, storage writes or popup loops. */
final class BanlemeDispatch {
    enum Target {BANLEME,CALENDAR}
    static final class Request {
        final Target target;final String uri,title,notes;final long begin;
        private Request(Target target,String uri,String title,String notes,long begin){this.target=target;this.uri=uri;this.title=title;this.notes=notes;this.begin=begin;}
    }
    interface Launcher {boolean available(Request request)throws Exception;void open(Request request)throws Exception;}
    interface Guard {void check()throws Exception;}
    static final class NoHandler extends Exception {NoHandler(){super("No current intent handler");}}
    static Request send(JSONObject payload)throws IOException{return new Request(Target.BANLEME,BanlemePayload.uri(payload),"","",0);}
    static Request calendar(JSONObject input)throws IOException{
        JSONObject task=BanlemePayload.task(input);String notes=task.optString("notes"),preference="游心提醒偏好：提前 "+task.optLong("remind_before_minutes")+" 分钟（请在日历中核对）";
        return new Request(Target.CALENDAR,"",task.optString("title"),notes+(notes.isEmpty()?"":"\n\n")+preference,BanlemePayload.instant(task.optString("trigger_time_iso")));
    }
    private static Request probe(Target target){return new Request(target,target==Target.BANLEME?"banleme://import_tasks?source=roamind&version=1":"","","",0);}
    private static boolean available(Launcher launcher,Request request){try{return launcher.available(request);}catch(Exception unavailable){return false;}}
    static JSONObject status(Launcher launcher,Guard guard)throws Exception{guard.check();boolean app=available(launcher,probe(Target.BANLEME)),calendar=available(launcher,probe(Target.CALENDAR));guard.check();return obj("available",app,"supported",app,"calendar_available",calendar);}
    private static JSONObject missing(Target target){return obj("opened",false,"available",false,"supported",false,"message",target==Target.BANLEME?"未检测到支持联动的办了么 App":"当前设备没有可接收的日历应用，请先复制提醒文字。");}
    static JSONObject open(Request request,Launcher launcher,Guard guard)throws Exception{
        guard.check();if(!available(launcher,request))return missing(request.target);guard.check();
        try{launcher.open(request);return obj("opened",true,"available",true,"supported",true,"message",request.target==Target.BANLEME?"已打开办了么，请在其中确认提醒。":"已打开系统日历，请核对提醒偏好并保存这一条。");}
        catch(NoHandler unavailable){return missing(request.target);}
        catch(Exception failed){return obj("opened",false,"available",true,"supported",true,"code","open_failed","message",request.target==Target.BANLEME?"暂时未能打开办了么，可先复制提醒文字。":"暂时未能打开日历，可先复制这一条提醒文字。");}
    }
}
