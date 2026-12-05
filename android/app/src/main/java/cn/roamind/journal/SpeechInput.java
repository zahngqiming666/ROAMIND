package cn.roamind.journal;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import org.json.JSONObject;
import java.util.ArrayList;
import java.util.Map;
import java.util.function.BooleanSupplier;
import java.util.function.Consumer;
import java.util.function.IntSupplier;

/** Android boundary for one-shot system speech. It neither saves audio nor calls an app AI endpoint. */
final class SpeechInput {
    interface Events {void emit(int generation,JSONObject detail);}
    private final Activity activity;private final int permissionRequest;
    private final Handler main=new Handler(Looper.getMainLooper());
    private final SharedPreferences preferences;
    private final SpeechInputSession session;
    private Consumer<Boolean> permissionResult;
    private boolean disposed;
    SpeechInput(Activity activity,int request,IntSupplier generation,BooleanSupplier foreground,Events events){
        this.activity=activity;permissionRequest=request;preferences=activity.getSharedPreferences("device",Activity.MODE_PRIVATE);
        session=new SpeechInputSession(new SpeechInputSession.Platform(){
            public boolean current(int page){return !disposed&&!activity.isDestroyed()&&page==generation.getAsInt();}
            public boolean foreground(){return foreground.getAsBoolean();}
            public SpeechInputSession.Availability availability(){return inspect();}
            public void permission(Consumer<Boolean> result){
                if(permissionResult!=null)throw new IllegalStateException("Permission request already active");
                permissionResult=result;preferences.edit().putBoolean("speech-microphone-asked",true).apply();
                try{activity.requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},permissionRequest);}catch(RuntimeException error){permissionResult=null;throw error;}
            }
            public SpeechInputSession.Engine engine(boolean onDevice){return new AndroidEngine(onDevice);}
            public SpeechInputSession.Ticket after(long delay,Runnable action){main.postDelayed(action,delay);return ()->main.removeCallbacks(action);}
            public void emit(int page,Map<String,Object> value){if(current(page))try{events.emit(page,new JSONObject(value));}catch(RuntimeException ignored){}}
        });
    }
    private void mainThread(){if(Looper.myLooper()!=Looper.getMainLooper())throw new IllegalStateException("Speech must run on main thread");}
    private boolean granted(){return activity.checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED;}
    private SpeechInputSession.Availability inspect(){
        boolean onDevice=false,available=false;
        try{onDevice=Build.VERSION.SDK_INT>=31&&Api31.available(activity);}catch(RuntimeException ignored){}
        try{available=onDevice||SpeechRecognizer.isRecognitionAvailable(activity);}catch(RuntimeException ignored){}
        String permission=granted()?"granted":preferences.getBoolean("speech-microphone-asked",false)&&!activity.shouldShowRequestPermissionRationale(Manifest.permission.RECORD_AUDIO)?"denied":"prompt";
        return new SpeechInputSession.Availability(available,onDevice,permission,permissionResult!=null);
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
        }catch(RuntimeException ignored){reply.accept(new JSONObject(SpeechInputSession.failure(id,"speech_error","暂时无法使用系统语音输入，请稍后重试。")));}
    }
    void permissionResult(){mainThread();Consumer<Boolean> pending=permissionResult;permissionResult=null;if(pending!=null)pending.accept(granted());}
    boolean active(){mainThread();return session.active();}
    void pause(){mainThread();session.pause();}
    void cancelAll(String code,String message){mainThread();session.cancelAll(code,message);}
    void reset(){mainThread();session.reset();}
    void close(){mainThread();session.close();disposed=true;permissionResult=null;main.removeCallbacksAndMessages(null);}
    private final class AndroidEngine implements SpeechInputSession.Engine {
        private SpeechRecognizer recognizer;
        AndroidEngine(boolean onDevice){recognizer=onDevice&&Build.VERSION.SDK_INT>=31?Api31.create(activity):SpeechRecognizer.createSpeechRecognizer(activity);}
        public void start(String language,SpeechInputSession.Listener callback){
            recognizer.setRecognitionListener(new RecognitionListener(){
                public void onReadyForSpeech(Bundle params){callback.ready();}
                public void onBeginningOfSpeech(){}
                public void onRmsChanged(float rmsdB){}
                public void onBufferReceived(byte[] buffer){}
                public void onEndOfSpeech(){callback.ended();}
                public void onError(int error){String[] detail=errorDetail(error);callback.error(detail[0],detail[1]);}
                public void onResults(Bundle results){callback.result(text(results));}
                public void onPartialResults(Bundle results){callback.partial(text(results));}
                public void onEvent(int eventType,Bundle params){}
            });
            Intent intent=new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE,language)
                .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS,true)
                .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS,1)
                .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE,true);
            // A system recognizer may ignore the offline preference. The UI discloses this.
            recognizer.startListening(intent);
        }
        public void stop(){if(recognizer!=null)recognizer.stopListening();}
        public void cancel(){if(recognizer!=null)recognizer.cancel();}
        public void destroy(){SpeechRecognizer previous=recognizer;recognizer=null;if(previous!=null)previous.destroy();}
    }
    private static String text(Bundle results){if(results==null)return "";ArrayList<String> choices=results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);return choices==null||choices.isEmpty()||choices.get(0)==null?"":choices.get(0);}
    static String[] errorDetail(int error){
        switch(error){
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:return new String[]{"permission_denied","麦克风权限不可用，请在系统设置中允许游心使用麦克风。"};
            case SpeechRecognizer.ERROR_AUDIO:return new String[]{"microphone_unavailable","麦克风暂时不可用，请结束其他录音后重试。"};
            case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:return new String[]{"no_speech","没有听到声音，请靠近麦克风再试一次。"};
            case SpeechRecognizer.ERROR_NO_MATCH:return new String[]{"no_match","没能识别出文字，请再说一次或继续打字。"};
            case SpeechRecognizer.ERROR_RECOGNIZER_BUSY:return new String[]{"busy","系统语音服务正忙，请稍后重新按住说话。"};
            case SpeechRecognizer.ERROR_NETWORK:case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:return new String[]{"network","系统语音识别的网络连接不可用，请检查网络后重试。"};
            case SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED:case SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE:return new String[]{"language_unavailable","系统语音服务暂不支持当前语言，请在系统设置中检查语音语言或继续打字。"};
            case SpeechRecognizer.ERROR_TOO_MANY_REQUESTS:return new String[]{"busy","系统语音请求较多，请稍后重试。"};
            case SpeechRecognizer.ERROR_SERVER:case SpeechRecognizer.ERROR_SERVER_DISCONNECTED:return new String[]{"service_unavailable","系统语音服务暂时不可用，请稍后重试或继续打字。"};
            default:return new String[]{"recognizer_error","这段语音未能完成转写，请重新按住说话。"};
        }
    }
    /** Kept in a separate class so Android 10 never resolves the API 31 entry points. */
    private static final class Api31 {
        static boolean available(Activity context){return SpeechRecognizer.isOnDeviceRecognitionAvailable(context);}
        static SpeechRecognizer create(Activity context){return SpeechRecognizer.createOnDeviceSpeechRecognizer(context);}
    }
}
