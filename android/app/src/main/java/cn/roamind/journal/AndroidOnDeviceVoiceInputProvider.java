package cn.roamind.journal;

import android.app.Activity;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import java.util.ArrayList;

/** Uses only Android's explicitly on-device factory; never starts the generic recognizer. */
final class AndroidOnDeviceVoiceInputProvider implements VoiceInputProvider {
    private final Activity activity;
    AndroidOnDeviceVoiceInputProvider(Activity activity){this.activity=activity;}
    private static void mainThread(){if(Looper.myLooper()!=Looper.getMainLooper())throw new IllegalStateException("Speech must run on main thread");}
    public Capability availability(){
        mainThread();boolean systemAvailable=false,onDevice=false,checkFailed=false;
        try{systemAvailable=SpeechRecognizer.isRecognitionAvailable(activity);}catch(RuntimeException ignored){}
        if(Build.VERSION.SDK_INT>=31)try{onDevice=Api31.available(activity);}catch(RuntimeException ignored){checkFailed=true;}
        return Capability.android(Build.VERSION.SDK_INT,systemAvailable,onDevice,checkFailed);
    }
    public Engine create()throws Unavailable{
        mainThread();Capability capability=availability();if(!capability.available||!capability.onDevice)throw new Unavailable(capability);
        try{return new AndroidEngine(Api31.create(activity));}
        catch(UnsupportedOperationException ignored){throw new Unavailable(Capability.android(Build.VERSION.SDK_INT,capability.systemRecognitionAvailable,false,false));}
    }
    private static final class AndroidEngine implements Engine {
        private SpeechRecognizer recognizer;
        AndroidEngine(SpeechRecognizer recognizer){this.recognizer=recognizer;}
        public void start(String language,Listener callback){
            mainThread();recognizer.setRecognitionListener(new RecognitionListener(){
                public void onReadyForSpeech(Bundle params){callback.ready();}
                public void onBeginningOfSpeech(){}
                public void onRmsChanged(float rmsdB){}
                public void onBufferReceived(byte[] buffer){} // No audio is retained or passed across the bridge.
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
            recognizer.startListening(intent);
        }
        public void stop(){mainThread();if(recognizer!=null)recognizer.stopListening();}
        public void cancel(){mainThread();if(recognizer!=null)recognizer.cancel();}
        public void destroy(){mainThread();SpeechRecognizer previous=recognizer;recognizer=null;if(previous!=null)previous.destroy();}
    }
    private static String text(Bundle results){if(results==null)return "";ArrayList<String> choices=results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);return choices==null||choices.isEmpty()||choices.get(0)==null?"":choices.get(0);}
    static String[] errorDetail(int error){
        switch(error){
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:return new String[]{"permission_denied","麦克风权限不可用，可以继续打字，或在系统设置中允许游心使用麦克风。"};
            case SpeechRecognizer.ERROR_AUDIO:return new String[]{"microphone_unavailable","麦克风暂时不可用，可以继续打字，或结束其他录音后再试。"};
            case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:return new String[]{"no_speech","没有听到声音，可以继续打字，或靠近麦克风再说一次。"};
            case SpeechRecognizer.ERROR_NO_MATCH:return new String[]{"no_match","没能识别出文字，可以继续打字，或再说一次。"};
            case SpeechRecognizer.ERROR_RECOGNIZER_BUSY:case SpeechRecognizer.ERROR_TOO_MANY_REQUESTS:return new String[]{"busy","端侧语音服务正忙，可以先继续打字。"};
            case SpeechRecognizer.ERROR_NETWORK:case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:return new String[]{"service_unavailable","端侧语音服务暂时不可用，可以继续打字，或使用输入法自带的语音输入。"};
            case SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED:case SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE:return new String[]{"language_unavailable","设备暂未提供当前语言的端侧识别，可以继续打字，或使用输入法自带的语音输入。"};
            case SpeechRecognizer.ERROR_SERVER:case SpeechRecognizer.ERROR_SERVER_DISCONNECTED:return new String[]{"service_unavailable","端侧语音服务暂时不可用，可以继续打字，或使用输入法自带的语音输入。"};
            default:return new String[]{"recognizer_error","这段语音未能完成转写，可以继续打字，或再说一次。"};
        }
    }
    /** Kept separate so API 29/30 never resolve the newer entry points. */
    private static final class Api31 {
        static boolean available(Activity context){return SpeechRecognizer.isOnDeviceRecognitionAvailable(context);}
        static SpeechRecognizer create(Activity context){return SpeechRecognizer.createOnDeviceSpeechRecognizer(context);}
    }
}
