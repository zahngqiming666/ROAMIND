package cn.roamind.journal;

import java.util.LinkedHashMap;
import java.util.Map;

/** Replaceable, local-only speech engine boundary. Permission and lifecycle belong to the session. */
interface VoiceInputProvider {
    Capability availability();
    Engine create() throws Exception;
    interface Listener {
        void ready();void partial(String text);void ended();void result(String text);void error(String code,String message);
    }
    interface Engine {
        void start(String language,Listener listener)throws Exception;
        void stop()throws Exception;void cancel();void destroy();
    }
    final class Capability {
        static final String ANDROID="android-on-device";
        final String provider,code,message;
        final boolean available,onDevice,systemRecognitionAvailable;
        Capability(String provider,boolean onDevice,boolean systemRecognitionAvailable,String code,String message){
            this.provider=provider;this.onDevice=onDevice;this.systemRecognitionAvailable=systemRecognitionAvailable;this.code=code;this.message=message;
            available=onDevice&&code.isEmpty();
        }
        static Capability android(int api,boolean systemAvailable,boolean onDeviceAvailable,boolean checkFailed){
            if(api<31)return new Capability(ANDROID,false,systemAvailable,"on_device_unsupported","这台设备暂不支持应用内端侧语音，可以继续打字，或使用输入法自带的语音输入。");
            if(checkFailed)return new Capability(ANDROID,false,systemAvailable,"on_device_check_failed","暂时无法确认端侧语音是否可用，可以继续打字，或使用输入法自带的语音输入。");
            if(!onDeviceAvailable)return new Capability(ANDROID,false,systemAvailable,"on_device_unavailable","这台设备没有可用的端侧语音服务，可以继续打字，或使用输入法自带的语音输入。");
            return new Capability(ANDROID,true,systemAvailable,"","");
        }
        Map<String,Object> fields(){
            Map<String,Object> value=new LinkedHashMap<>();value.put("provider",provider);value.put("available",available);value.put("onDevice",onDevice);value.put("systemRecognitionAvailable",systemRecognitionAvailable);
            if(!available){value.put("code",code);value.put("message",message);value.put("fallback","text");}
            return value;
        }
    }
    final class Unavailable extends Exception {
        final Capability capability;
        Unavailable(Capability capability){super(capability.message);this.capability=capability;}
    }
}
