package cn.roamind.journal;

import java.util.*;
import java.util.function.Consumer;
import org.json.JSONArray;
import org.json.JSONObject;

/** Production speech orchestration with synthetic permission, engine and clock boundaries. */
public final class SpeechInputSessionTest {
    interface Check {void run()throws Exception;}
    private static final List<Map<String,Object>> results=new ArrayList<>();
    private static void check(boolean value,String message){if(!value)throw new AssertionError(message);}
    private static void run(String name,Check test)throws Exception{test.run();results.add(SpeechInputSession.data("name",name,"passed",true));}
    private static void ok(Map<String,Object> result){check(Boolean.TRUE.equals(result.get("ok")),"Expected success: "+result);}
    private static void error(Map<String,Object> result,String code){check(Boolean.FALSE.equals(result.get("ok"))&&code.equals(result.get("code")),"Expected "+code+": "+result);}
    private static final class Task {final long due;final Runnable work;boolean active=true;Task(long due,Runnable work){this.due=due;this.work=work;}}
    private static final class Engine implements VoiceInputProvider.Engine {
        VoiceInputProvider.Listener listener;int starts,stops,cancels,destroys;String language;RuntimeException startFailure,stopFailure;boolean errorWhileCancel;
        public void start(String language,VoiceInputProvider.Listener listener){this.listener=listener;this.language=language;starts++;if(startFailure!=null)throw startFailure;}
        public void stop(){stops++;if(stopFailure!=null)throw stopFailure;}
        public void cancel(){cancels++;if(errorWhileCancel&&listener!=null)listener.error("client","synthetic cancellation callback");}
        public void destroy(){destroys++;}
    }
    private static final class Platform implements SpeechInputSession.Platform {
        final List<Engine> engines=new ArrayList<>();final List<Map<String,Object>> events=new ArrayList<>();final List<Task> tasks=new ArrayList<>();
        int page=1,api=36,permissionCalls,engineRequests;long now;boolean foreground=true,systemAvailable=true,onDevice=true,checkFailed,permissionPending;String permission="granted";
        Consumer<Boolean> permissionReply;RuntimeException factoryFailure,nextStartFailure;VoiceInputProvider.Unavailable factoryUnavailable;
        public boolean current(int generation){return page==generation;}
        public boolean foreground(){return foreground;}
        public SpeechInputSession.Availability availability(){return new SpeechInputSession.Availability(VoiceInputProvider.Capability.android(api,systemAvailable,onDevice,checkFailed),permission,permissionPending);}
        public void permission(Consumer<Boolean> result){permissionCalls++;permissionPending=true;permissionReply=result;}
        void grant(boolean allowed){Consumer<Boolean> callback=permissionReply;permissionReply=null;permissionPending=false;permission=allowed?"granted":"denied";if(callback!=null)callback.accept(allowed);}
        public VoiceInputProvider.Engine engine()throws Exception{engineRequests++;if(factoryUnavailable!=null)throw factoryUnavailable;if(factoryFailure!=null)throw factoryFailure;Engine engine=new Engine();engine.startFailure=nextStartFailure;nextStartFailure=null;engines.add(engine);return engine;}
        public SpeechInputSession.Ticket after(long delay,Runnable work){Task task=new Task(now+delay,work);tasks.add(task);return ()->task.active=false;}
        public void emit(int generation,Map<String,Object> event){if(current(generation))events.add(new LinkedHashMap<>(event));}
        void advance(long millis){long end=now+millis;for(int guard=0;guard<1000;guard++){Task next=null;for(Task task:tasks)if(task.active&&task.due<=end&&(next==null||task.due<next.due))next=task;if(next==null){now=end;return;}now=next.due;next.active=false;next.work.run();}throw new AssertionError("Timer loop");}
        Engine latest(){return engines.get(engines.size()-1);}
        long count(String status){return events.stream().filter(e->status.equals(e.get("status"))).count();}
        Map<String,Object> last(){return events.get(events.size()-1);}
        long timers(){return tasks.stream().filter(t->t.active).count();}
    }
    private static final String A="speech_session_A",B="speech_session_B",P="permission_session";
    public static void main(String[] args)throws Exception{
        run("status checks availability without requesting permission or starting an engine",()->{
            Platform p=new Platform();p.permission="prompt";SpeechInputSession s=new SpeechInputSession(p);Map<String,Object> status=s.status();ok(status);check(status.get("permission").equals("prompt")&&p.permissionCalls==0&&p.engines.isEmpty(),"Status requested recording");p.onDevice=false;check(Boolean.FALSE.equals(s.status().get("available")),"Unavailable service hidden");
        });
        run("API 29 and 30 never create a recognizer even when a generic system service exists",()->{
            for(int api:new int[]{29,30}){
                Platform p=new Platform();p.api=api;p.permission="prompt";SpeechInputSession s=new SpeechInputSession(p);Map<String,Object> status=s.status();ok(status);
                check(Boolean.FALSE.equals(status.get("available"))&&Boolean.FALSE.equals(status.get("onDevice"))&&Boolean.TRUE.equals(status.get("systemRecognitionAvailable")),"Legacy API advertised a local engine");
                check("on_device_unsupported".equals(status.get("code"))&&"text".equals(status.get("fallback")),"Legacy API did not explain text fallback");
                List<Map<String,Object>> replies=new ArrayList<>();s.prepare(1,P,replies::add);error(replies.get(0),"on_device_unsupported");error(s.start(1,A,"zh-CN"),"on_device_unsupported");
                check(p.permissionCalls==0&&p.engineRequests==0&&p.timers()==0&&!s.active(),"Legacy API requested permission or opened a recognizer");
            }
        });
        run("generic service availability cannot substitute for missing on-device capability",()->{
            for(boolean system:new boolean[]{false,true}){
                Platform p=new Platform();p.api=31;p.systemAvailable=system;p.onDevice=false;p.permission="prompt";SpeechInputSession s=new SpeechInputSession(p);
                Map<String,Object> status=s.status();check(Boolean.FALSE.equals(status.get("available"))&&Boolean.valueOf(system).equals(status.get("systemRecognitionAvailable")),"System diagnostic changed capability decision");
                List<Map<String,Object>> replies=new ArrayList<>();s.prepare(1,P,replies::add);error(replies.get(0),"on_device_unavailable");Map<String,Object> start=s.start(1,A,"zh-CN");error(start,"on_device_unavailable");
                check(Boolean.FALSE.equals(start.get("onDevice"))&&"text".equals(start.get("fallback"))&&p.engineRequests==0&&p.permissionCalls==0,"Missing local engine fell back to a generic recognizer");
            }
            Platform p=new Platform();p.systemAvailable=false;SpeechInputSession s=new SpeechInputSession(p);ok(s.start(1,A,"zh-CN"));check(p.engineRequests==1,"Independent local capability was disabled by the generic diagnostic");s.close();
        });
        run("an unverifiable on-device probe fails closed before permission and capture",()->{
            Platform p=new Platform();p.checkFailed=true;p.permission="prompt";SpeechInputSession s=new SpeechInputSession(p);Map<String,Object> status=s.status();check(Boolean.FALSE.equals(status.get("onDevice"))&&"on_device_check_failed".equals(status.get("code")),"Probe exception advertised local availability");
            List<Map<String,Object>> replies=new ArrayList<>();s.prepare(1,P,replies::add);error(replies.get(0),"on_device_check_failed");error(s.start(1,A,"zh-CN"),"on_device_check_failed");check(p.permissionCalls==0&&p.engineRequests==0,"Unverified provider recorded");
        });
        run("capability is checked again after status and after microphone permission resolves",()->{
            Platform p=new Platform();p.permission="prompt";SpeechInputSession s=new SpeechInputSession(p);ok(s.status());List<Map<String,Object>> replies=new ArrayList<>();s.prepare(1,P,replies::add);p.onDevice=false;p.grant(true);
            error(replies.get(0),"on_device_unavailable");check(Boolean.FALSE.equals(replies.get(0).get("onDevice"))&&p.engineRequests==0&&p.timers()==0&&!s.active(),"Permission grant reused stale capability");
            error(s.start(1,A,"zh-CN"),"on_device_unavailable");p.onDevice=true;ok(s.start(1,B,"zh-CN"));check(p.engineRequests==1,"Restored provider could not be retried explicitly");s.close();
        });
        run("provider disappearance at creation returns explicit local failure and releases every timer",()->{
            Platform p=new Platform();p.factoryUnavailable=new VoiceInputProvider.Unavailable(VoiceInputProvider.Capability.android(36,true,false,false));SpeechInputSession s=new SpeechInputSession(p);
            Map<String,Object> reply=s.start(1,A,"zh-CN");error(reply,"on_device_unavailable");check(Boolean.FALSE.equals(reply.get("available"))&&Boolean.FALSE.equals(reply.get("onDevice"))&&"text".equals(reply.get("fallback")),"Factory race kept stale success fields");
            check("error".equals(p.last().get("status"))&&Boolean.FALSE.equals(p.last().get("onDevice"))&&p.engines.isEmpty()&&p.engineRequests==1&&p.timers()==0&&!s.active(),"Factory race retried or leaked resources");
            p.factoryUnavailable=null;ok(s.start(1,B,"zh-CN"));s.close();
        });
        run("permission preparation never records and a new explicit hold is required",()->{
            Platform p=new Platform();p.permission="prompt";SpeechInputSession s=new SpeechInputSession(p);List<Map<String,Object>> replies=new ArrayList<>();s.prepare(1,P,replies::add);check(replies.isEmpty()&&p.permissionCalls==1&&p.engines.isEmpty(),"Preparation started recording");p.grant(true);check(replies.size()==1,"Permission reply missing");ok(replies.get(0));check(Boolean.TRUE.equals(replies.get(0).get("available"))&&Boolean.TRUE.equals(replies.get(0).get("onDevice")),"Prepared result omitted local capability");check(p.engines.isEmpty()&&!s.active()&&p.timers()==0,"Permission grant auto-started microphone");error(s.start(1,P,"zh-CN"),"session_expired");Map<String,Object> started=s.start(1,A,"zh-CN");ok(started);check(Boolean.TRUE.equals(started.get("available"))&&Boolean.TRUE.equals(started.get("onDevice"))&&p.engines.size()==1,"Explicit new hold failed local contract");s.close();
        });
        run("cancelled preparation rejects late permission success without recording",()->{
            Platform p=new Platform();p.permission="prompt";SpeechInputSession s=new SpeechInputSession(p);List<Map<String,Object>> replies=new ArrayList<>();s.prepare(1,P,replies::add);ok(s.cancel(1,P));error(replies.get(0),"cancelled");p.grant(true);check(replies.size()==1&&p.engines.isEmpty()&&!s.active()&&p.count("final")==0,"Late grant restarted cancelled speech");ok(s.start(1,A,"zh-CN"));s.close();
        });
        run("page close and permission timeout both invalidate their pending grant",()->{
            Platform p=new Platform();p.permission="prompt";SpeechInputSession s=new SpeechInputSession(p);List<Map<String,Object>> replies=new ArrayList<>();s.prepare(1,P,replies::add);s.reset();p.page=2;p.grant(true);error(replies.get(0),"page_closed");check(p.engines.isEmpty(),"Page close followed by permission grant recorded");
            p.permission="prompt";replies.clear();s.prepare(2,A,replies::add);p.advance(SpeechInputSession.PERMISSION_TIMEOUT_MS);error(replies.get(0),"permission_timeout");p.grant(true);check(replies.size()==1&&p.engines.isEmpty(),"Timed out permission was revived");
        });
        run("denied permissions unavailable services and pending dialogs return bounded failures",()->{
            Platform p=new Platform();p.permission="denied";SpeechInputSession s=new SpeechInputSession(p);List<Map<String,Object>> replies=new ArrayList<>();s.prepare(1,P,replies::add);error(replies.get(0),"permission_denied");check(p.permissionCalls==0,"Permanent denial re-prompted");p.permission="prompt";p.onDevice=false;replies.clear();s.prepare(1,A,replies::add);error(replies.get(0),"on_device_unavailable");check(p.permissionCalls==0,"Missing service still requested microphone");p.onDevice=true;replies.clear();s.prepare(1,B,replies::add);s.prepare(1,"another_permission",replies::add);error(replies.get(0),"busy");p.grant(false);error(replies.get(1),"permission_denied");check(p.engines.isEmpty(),"Denied or pending permission recorded");
        });
        run("start never prompts for missing permission and respects foreground and scope",()->{
            Platform p=new Platform();p.permission="prompt";SpeechInputSession s=new SpeechInputSession(p);error(s.start(1,A,"zh-CN"),"permission_required");check(p.permissionCalls==0&&p.engines.isEmpty(),"Start bypassed separate preparation");p.permission="granted";p.foreground=false;error(s.start(1,A,"zh-CN"),"inactive");p.foreground=true;error(s.start(2,A,"zh-CN"),"inactive");error(s.start(1,"bad","zh-CN"),"invalid_session");check(p.engines.isEmpty(),"Invalid context recorded");
        });
        run("partial text is a complete candidate and final is delivered only after release",()->{
            Platform p=new Platform();SpeechInputSession s=new SpeechInputSession(p);ok(s.start(1,A,"zh-CN"));Engine e=p.latest();e.listener.ready();e.listener.partial("去大理");e.listener.partial("去大理看海");check(p.count("partial")==2&&p.last().get("text").equals("去大理看海")&&p.count("final")==0,"Partial text was incorrectly committed");ok(s.stop(1,A));check(e.stops==1&&s.active(),"Release skipped transcribing");e.listener.result("去大理看海。");check(p.count("final")==1&&p.last().get("text").equals("去大理看海。")&&!s.active(),"Final result missing or duplicated");check(e.cancels==1&&e.destroys==1&&p.timers()==0,"Terminal resources retained");e.listener.result("late");check(p.count("final")==1,"Duplicate final committed twice");
        });
        run("system early final stays cancelable until the user's stop command",()->{
            Platform p=new Platform();SpeechInputSession s=new SpeechInputSession(p);ok(s.start(1,A,"zh-CN"));Engine e=p.latest();e.listener.ready();e.listener.ended();e.listener.result("仍在按住");check(s.active()&&p.count("final")==0&&e.destroys==1,"Early result committed before release");ok(s.cancel(1,A));check(p.count("final")==0&&!s.active()&&e.destroys==1,"Cancelling buffered text committed or re-destroyed it");ok(s.start(1,B,"zh-CN"));Engine next=p.latest();next.listener.result("等松手再填入");ok(s.stop(1,B));check(p.count("final")==1&&p.last().get("text").equals("等松手再填入")&&next.destroys==1,"Buffered final did not complete once");
        });
        run("system ended while held marks waiting-for-release and stop does not restart or re-stop it",()->{
            Platform p=new Platform();SpeechInputSession s=new SpeechInputSession(p);ok(s.start(1,A,"zh-CN"));Engine e=p.latest();e.listener.ready();e.listener.ended();check(Boolean.TRUE.equals(p.last().get("waitingForRelease"))&&Boolean.FALSE.equals(p.last().get("released")),"Early end looks like finger release");ok(s.stop(1,A));check(Boolean.FALSE.equals(p.last().get("waitingForRelease"))&&Boolean.TRUE.equals(p.last().get("released"))&&e.stops==0,"Release re-stopped an already ended recognizer");e.listener.result("在系统结束后松手");check(p.count("final")==1&&Boolean.TRUE.equals(p.last().get("released"))&&!s.active(),"Result after end and release failed to settle");
        });
        run("cancel during capture invalidates before synchronous errors and late callbacks",()->{
            Platform p=new Platform();SpeechInputSession s=new SpeechInputSession(p);ok(s.start(1,A,"zh-CN"));Engine e=p.latest();e.errorWhileCancel=true;e.listener.ready();ok(s.cancel(1,A));int count=p.events.size();e.listener.ready();e.listener.partial("late partial");e.listener.ended();e.listener.result("late final");e.listener.error("server","late error");check(p.events.size()==count&&p.count("final")==0&&p.count("error")==0,"Cancelled engine callback escaped");ok(s.cancel(1,A));check(e.cancels==1&&e.destroys==1&&p.timers()==0,"Cancel was not idempotent");
        });
        run("cancel remains available throughout final transcription",()->{
            Platform p=new Platform();SpeechInputSession s=new SpeechInputSession(p);ok(s.start(1,A,"zh-CN"));Engine e=p.latest();e.listener.ready();ok(s.stop(1,A));p.advance(1000);ok(s.cancel(1,A));e.listener.result("must not replace draft");p.advance(SpeechInputSession.FINAL_TIMEOUT_MS);check(p.count("final")==0&&p.count("error")==0&&p.count("cancelled")==1&&!s.active(),"Transcription cancellation leaked a result");
        });
        run("replacement sessions isolate old completion and duplicate start is idempotent",()->{
            Platform p=new Platform();SpeechInputSession s=new SpeechInputSession(p);ok(s.start(1,A,"zh-CN"));Engine old=p.latest();ok(s.start(1,B,"en-US"));Engine fresh=p.latest();check(old.destroys==1&&p.engines.size()==2,"Old capture not replaced");ok(s.start(1,B,"zh-CN"));check(p.engines.size()==2&&fresh.starts==1&&fresh.language.equals("en-US"),"Duplicate start created another microphone");old.listener.result("old result");old.listener.error("old","old failure");fresh.listener.ready();ok(s.stop(1,B));fresh.listener.result("new result");check(p.count("final")==1&&p.last().get("sessionId").equals(B)&&p.last().get("text").equals("new result"),"Old callback affected new session");
        });
        run("cancel before queued start and reused completed ids cannot record",()->{
            Platform p=new Platform();SpeechInputSession s=new SpeechInputSession(p);ok(s.cancel(1,A));error(s.start(1,A,"zh-CN"),"session_expired");check(p.engines.isEmpty(),"Cancelled queued request started later");ok(s.start(1,B,"zh-CN"));Engine e=p.latest();ok(s.stop(1,B));e.listener.result("done");error(s.start(1,B,"zh-CN"),"session_expired");check(p.engines.size()==1,"Completed id was reused");
        });
        run("release before recognizer ready never re-enters listening",()->{
            Platform p=new Platform();SpeechInputSession s=new SpeechInputSession(p);ok(s.start(1,A,"zh-CN"));Engine e=p.latest();ok(s.stop(1,A));e.listener.ready();check(p.count("listening")==0&&e.stops==1,"Late ready re-enabled microphone UI");e.listener.result("短句");check(p.count("final")==1&&!s.active(),"Early release failed to settle");
        });
        run("page reload account change and background release engines and reject late text",()->{
            Platform p=new Platform();SpeechInputSession s=new SpeechInputSession(p);ok(s.start(1,A,"zh-CN"));Engine e=p.latest();s.reset();p.page=2;e.listener.result("previous page");check(e.destroys==1&&p.count("final")==0,"Old page delivered text");ok(s.start(2,A,"zh-CN"));Engine fresh=p.latest();p.foreground=false;s.pause();fresh.listener.result("background");check(fresh.destroys==1&&p.count("final")==0&&!s.active(),"Background result committed");p.foreground=true;ok(s.start(2,B,"zh-CN"));Engine account=p.latest();s.cancelAll("account_changed","changed");account.listener.result("old account");check(p.count("final")==0&&account.destroys==1,"Account switch retained capture");
        });
        run("a background stop cancels permission preparation and destroy cannot restart",()->{
            Platform p=new Platform();p.permission="prompt";SpeechInputSession s=new SpeechInputSession(p);List<Map<String,Object>> replies=new ArrayList<>();s.prepare(1,P,replies::add);s.pause();check(replies.isEmpty()&&p.engines.isEmpty(),"Permission overlay was treated as recording");s.cancelAll("background","background");p.grant(true);error(replies.get(0),"background");check(p.engines.isEmpty(),"Late permission recorded after stop");ok(s.start(1,A,"zh-CN"));Engine e=p.latest();s.close();e.listener.result("destroyed");error(s.start(1,B,"zh-CN"),"inactive");check(e.destroys==1&&p.count("final")==0&&p.timers()==0,"Destroy retained native work");
        });
        run("ready timeout releases a recognizer that never becomes usable",()->{
            Platform p=new Platform();SpeechInputSession s=new SpeechInputSession(p);ok(s.start(1,A,"zh-CN"));Engine e=p.latest();p.advance(SpeechInputSession.READY_TIMEOUT_MS);check(p.last().get("code").equals("start_timeout")&&"text".equals(p.last().get("fallback"))&&!s.active()&&e.destroys==1,"Startup timeout left recorder alive");e.listener.ready();e.listener.result("late");check(p.count("final")==0&&p.timers()==0&&p.engineRequests==1,"Timed-out start revived or selected another engine");
        });
        run("missing language resources return to text without promoting partial text or trying another engine",()->{
            Platform p=new Platform();SpeechInputSession s=new SpeechInputSession(p);ok(s.start(1,A,"zh-CN"));Engine e=p.latest();e.listener.ready();e.listener.partial("尚未确认的候选");e.listener.error("language_unavailable","当前语言端侧资源不可用，可以继续打字。");
            check("language_unavailable".equals(p.last().get("code"))&&"text".equals(p.last().get("fallback"))&&Boolean.TRUE.equals(p.last().get("onDevice")),"Language failure did not preserve accurate local-engine metadata");
            e.listener.result("late result");p.advance(SpeechInputSession.MAX_DURATION_MS+SpeechInputSession.FINAL_TIMEOUT_MS);check(p.count("final")==0&&p.engineRequests==1&&e.destroys==1&&p.timers()==0&&!s.active(),"Language failure retried, committed partial text or retained microphone");
        });
        run("a ready provider with no further callbacks stops at the duration limit and then falls back to text",()->{
            Platform p=new Platform();SpeechInputSession s=new SpeechInputSession(p);ok(s.start(1,A,"zh-CN"));Engine e=p.latest();e.listener.ready();p.advance(SpeechInputSession.MAX_DURATION_MS+SpeechInputSession.FINAL_TIMEOUT_MS);
            check(e.stops==1&&e.destroys==1&&p.count("final")==0&&"result_timeout".equals(p.last().get("code"))&&"text".equals(p.last().get("fallback"))&&!s.active()&&p.timers()==0&&p.engineRequests==1,"Silent provider did not terminate without another engine");
        });
        run("sixty-second limit stops capture and final timeout remains cancelable",()->{
            Platform p=new Platform();SpeechInputSession s=new SpeechInputSession(p);ok(s.start(1,A,"zh-CN"));Engine e=p.latest();e.listener.ready();p.advance(SpeechInputSession.MAX_DURATION_MS);check(e.stops==1&&Boolean.TRUE.equals(p.last().get("autoStop"))&&p.last().get("status").equals("processing"),"Capture limit did not stop");e.listener.result("一分钟以内的草稿");check(p.count("final")==1&&Boolean.TRUE.equals(p.last().get("autoStop")),"Limit did not retain bounded final result");
            ok(s.start(1,B,"zh-CN"));Engine waiting=p.latest();waiting.listener.ready();ok(s.stop(1,B));p.advance(SpeechInputSession.FINAL_TIMEOUT_MS);check(p.last().get("code").equals("result_timeout")&&waiting.destroys==1&&!s.active(),"Final-result timeout did not clean up");waiting.listener.result("late");check(p.count("final")==1,"Result after final timeout committed");
        });
        run("system end-of-speech without a result has a bounded processing deadline",()->{
            Platform p=new Platform();SpeechInputSession s=new SpeechInputSession(p);ok(s.start(1,A,"zh-CN"));Engine e=p.latest();e.listener.ready();e.listener.ended();p.advance(SpeechInputSession.FINAL_TIMEOUT_MS-1);check(s.active(),"System-end deadline finished too early");ok(s.cancel(1,A));p.advance(1);check(p.count("error")==0&&e.destroys==1&&p.timers()==0,"Cancellation lost to end-of-speech timeout");
        });
        run("empty and oversized results do not silently promote or truncate partial text",()->{
            Platform p=new Platform();SpeechInputSession s=new SpeechInputSession(p);ok(s.start(1,A,"zh-CN"));Engine first=p.latest();first.listener.partial("暂时的候选");ok(s.stop(1,A));first.listener.result("  ");check(p.count("final")==0&&p.last().get("code").equals("no_match"),"Empty final promoted partial text");ok(s.start(1,B,"zh-CN"));Engine second=p.latest();ok(s.stop(1,B));second.listener.result("字".repeat(SpeechInputSession.MAX_TEXT_CHARS+1));check(p.count("final")==0&&p.last().get("code").equals("text_too_long"),"Oversized text was truncated into a draft");
        });
        run("full multilingual results longer than composer limit remain intact for frontend review",()->{
            Platform p=new Platform();SpeechInputSession s=new SpeechInputSession(p);ok(s.start(1,A,"not a locale"));Engine e=p.latest();check(e.language.equals("zh-CN"),"Malformed language reached service");String text="你好，大理。🌿\nTomorrow at 09:30. "+"字".repeat(1900);ok(s.stop(1,A));e.listener.result(text);check(p.last().get("text").equals(text)&&p.count("final")==1,"Native truncated composer-length text");
        });
        run("engine creation start and stop failures settle with no retained timer or microphone",()->{
            Platform p=new Platform();SpeechInputSession s=new SpeechInputSession(p);p.factoryFailure=new IllegalStateException("service missing");error(s.start(1,A,"zh-CN"),"start_failed");check(!s.active()&&p.timers()==0,"Factory failure leaked session");p.factoryFailure=null;p.nextStartFailure=new SecurityException("permission revoked");error(s.start(1,B,"zh-CN"),"permission_denied");check(p.latest().destroys==1&&!s.active()&&p.timers()==0,"Start failure leaked engine");ok(s.start(1,"third_speech_session","zh-CN"));Engine e=p.latest();e.stopFailure=new IllegalStateException("service disconnected");ok(s.stop(1,"third_speech_session"));check(p.last().get("code").equals("stop_failed")&&e.destroys==1&&!s.active()&&p.timers()==0,"Stop failure leaked engine");
        });
        System.out.println(new JSONObject(SpeechInputSession.data("passed",results.size(),"failed",0,"results",new JSONArray(results))).toString());
    }
}
