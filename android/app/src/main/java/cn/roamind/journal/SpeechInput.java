package cn.roamind.journal;

import android.Manifest;
import android.app.Activity;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Handler;
import android.os.Looper;
import org.json.JSONObject;
import java.util.Map;
import java.util.function.BooleanSupplier;
import java.util.function.Consumer;
import java.util.function.IntSupplier;

/** Android permission/bridge boundary. A replaceable local provider owns the recognizer. */
final class SpeechInput {
    interface Events {void emit(int generation,JSONObject detail);}
    private final Activity activity;private final int permissionRequest;
    private final Handler main=new Handler(Looper.getMainLooper());
    private final SharedPreferences preferences;
    private final VoiceInputProvider provider;
    private final SpeechInputSession session;
    private Consumer<Boolean> permissionResult;
    private boolean disposed;
    SpeechInput(Activity activity,int request,IntSupplier generation,BooleanSupplier foreground,Events events){
        this.activity=activity;permissionRequest=request;preferences=activity.getSharedPreferences("device",Activity.MODE_PRIVATE);provider=new AndroidOnDeviceVoiceInputProvider(activity);
        session=new SpeechInputSession(new SpeechInputSession.Platform(){
            public boolean current(int page){return !disposed&&!activity.isDestroyed()&&page==generation.getAsInt();}
            public boolean foreground(){return foreground.getAsBoolean();}
            public SpeechInputSession.Availability availability(){return inspect();}
            public void permission(Consumer<Boolean> result){
                if(permissionResult!=null)throw new IllegalStateException("Permission request already active");
                permissionResult=result;preferences.edit().putBoolean("speech-microphone-asked",true).apply();
                try{activity.requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},permissionRequest);}catch(RuntimeException error){permissionResult=null;throw error;}
            }
            public VoiceInputProvider.Engine engine()throws Exception{return provider.create();}
            public SpeechInputSession.Ticket after(long delay,Runnable action){main.postDelayed(action,delay);return ()->main.removeCallbacks(action);}
            public void emit(int page,Map<String,Object> value){if(current(page))try{events.emit(page,new JSONObject(value));}catch(RuntimeException ignored){}}
        });
    }
    private void mainThread(){if(Looper.myLooper()!=Looper.getMainLooper())throw new IllegalStateException("Speech must run on main thread");}
    private boolean granted(){return activity.checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED;}
    private SpeechInputSession.Availability inspect(){
        String permission=granted()?"granted":preferences.getBoolean("speech-microphone-asked",false)&&!activity.shouldShowRequestPermissionRationale(Manifest.permission.RECORD_AUDIO)?"denied":"prompt";
        return new SpeechInputSession.Availability(provider.availability(),permission,permissionResult!=null);
    }
    void request(int generation,String action,JSONObject payload,Consumer<JSONObject> reply){
        mainThread();JSONObject p=payload==null?new JSONObject():payload;String id=p.optString("sessionId","");
        try{
            if("status".equals(action)){reply.accept(new JSONObject(session.status()));return;}
            if("prepare".equals(action)){session.prepare(generation,id,result->reply.accept(new JSONObject(result)));return;}
            Map<String,Object> result;
            if("start".equals(action))result=session.start(generation,id,p.optString("language","zh-CN"));
            else if("stop".equals(action))result=session.stop(generation,id);
            else if("cancel".equals(action))result=session.cancel(generation,id);
            else result=SpeechInputSession.failure(id,"unknown_action","未知的语音操作。");
            reply.accept(new JSONObject(result));
        }catch(RuntimeException ignored){reply.accept(new JSONObject(SpeechInputSession.failure(id,"speech_error","端侧语音暂时不可用，可以继续打字，或使用输入法自带的语音输入。")));}
    }
    void permissionResult(){mainThread();Consumer<Boolean> pending=permissionResult;permissionResult=null;if(pending!=null)pending.accept(granted());}
    boolean active(){mainThread();return session.active();}
    void pause(){mainThread();session.pause();}
    void cancelAll(String code,String message){mainThread();session.cancelAll(code,message);}
    void reset(){mainThread();session.reset();}
    void close(){mainThread();session.close();disposed=true;permissionResult=null;main.removeCallbacksAndMessages(null);}
}
