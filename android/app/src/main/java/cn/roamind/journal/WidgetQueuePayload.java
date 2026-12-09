package cn.roamind.journal;

import java.io.IOException;
import java.time.LocalDate;
import java.util.*;
import org.json.*;
import static cn.roamind.journal.Json.*;

/** Only bounded wire validation. Captures contain text and a private photo reference, never audio. */
final class WidgetQueuePayload {
    static final int MAX_CAPTURES=128,MAX_DELTAS=512,MAX_PHOTO_BYTES=20*1024*1024,MAX_OWNERS=32,MAX_STATE_LENGTH=4*1024*1024;
    private static Set<String> set(String... values){return Collections.unmodifiableSet(new HashSet<>(Arrays.asList(values)));}
    private static final Set<String> CAPTURE=set("version","id","kind","text","captured_at","local_date","trip_id","day_index","snapshot_generated_at","visibility","media","timezone");
    private static final Set<String> DELTA=set("id","trip_id","item_id","day_index","status","base_updated_at","changed_at");
    static IOException invalid(){return new IOException("桌面记录不完整，请保留内容并重新打开游心后再试。");}
    static void keys(JSONObject value,Set<String> allowed,int required)throws IOException{
        if(value==null||value.length()<required||value.length()>allowed.size())throw invalid();
        for(Iterator<String> it=value.keys();it.hasNext();)if(!allowed.contains(it.next()))throw invalid();
    }
    static String text(JSONObject value,String key,int limit)throws IOException{
        Object raw=value.opt(key);if(!(raw instanceof String)||((String)raw).length()>limit)throw invalid();String text=(String)raw;
        for(int i=0;i<text.length();i++){char c=text.charAt(i);if(c<32&&c!='\n'&&c!='\r'&&c!='\t'||c==127)throw invalid();if(Character.isHighSurrogate(c)){if(++i>=text.length()||!Character.isLowSurrogate(text.charAt(i)))throw invalid();}else if(Character.isLowSurrogate(c))throw invalid();}
        return text;
    }
    static long number(JSONObject value,String key,long min,long max)throws IOException{
        Object raw=value.opt(key);if(!(raw instanceof Number))throw invalid();double n=((Number)raw).doubleValue();if(!Double.isFinite(n)||n<min||n>max||n!=Math.rint(n))throw invalid();return ((Number)raw).longValue();
    }
    static String id(JSONObject value,String key,boolean empty)throws IOException{
        String id=text(value,key,160);if(empty&&id.isEmpty())return id;
        if(!id.matches("[A-Za-z0-9_-]{1,160}")||set("__proto__","prototype","constructor","deleted").contains(id.toLowerCase(Locale.ROOT)))throw invalid();return id;
    }
    static String uuid(JSONObject value,String key)throws IOException{String id=text(value,key,36);try{if(!UUID.fromString(id).toString().equals(id))throw invalid();}catch(IllegalArgumentException bad){throw invalid();}return id;}
    static JSONObject capture(JSONObject raw)throws IOException{
        try{
            keys(raw,CAPTURE,11);if(number(raw,"version",1,1)!=1||!text(raw,"visibility",7).equals("private"))throw invalid();
            String id=uuid(raw,"id"),kind=text(raw,"kind",10),text=text(raw,"text",8192),date=text(raw,"local_date",10),trip=id(raw,"trip_id",true);long day=number(raw,"day_index",0,3660);
            if(!set("text","voice","photo").contains(kind)||!date.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}")||!LocalDate.parse(date).toString().equals(date)||trip.isEmpty()&&day!=0)throw invalid();
            Object media=raw.opt("media");
            if(kind.equals("photo")){
                JSONObject source=raw.optJSONObject("media");keys(source,set("file","uri","mime","size"),4);
                String file=text(source,"file",44),uri=text(source,"uri",512),mime=text(source,"mime",32);
                if(!file.matches("[0-9a-f-]{36}\\.(?:jpg|png|webp)")||!set("image/jpeg","image/png","image/webp").contains(mime)||!uri.startsWith("content://"))throw invalid();
                media=obj("file",file,"uri",uri,"mime",mime,"size",number(source,"size",1,MAX_PHOTO_BYTES));
            }else if(media!=JSONObject.NULL||text.trim().isEmpty())throw invalid();
            JSONObject out=obj("version",1,"id",id,"kind",kind,"text",text,"captured_at",number(raw,"captured_at",0,9007199254740991L),"local_date",date,"trip_id",trip,"day_index",day,"snapshot_generated_at",number(raw,"snapshot_generated_at",0,9007199254740991L),"visibility","private","media",media);
            if(raw.has("timezone"))out.put("timezone",text(raw,"timezone",64));return out;
        }catch(IOException bad){throw bad;}catch(Exception bad){throw invalid();}
    }
    static JSONObject delta(JSONObject raw)throws IOException{
        try{keys(raw,DELTA,7);String status=text(raw,"status",8);if(!status.equals("done")&&!status.equals("skipped"))throw invalid();long base=number(raw,"base_updated_at",0,9007199254740990L),changed=number(raw,"changed_at",1,9007199254740991L);if(changed<=base)throw invalid();return obj("id",uuid(raw,"id"),"trip_id",id(raw,"trip_id",false),"item_id",id(raw,"item_id",false),"day_index",number(raw,"day_index",1,3660),"status",status,"base_updated_at",base,"changed_at",changed);}catch(IOException bad){throw bad;}catch(Exception bad){throw invalid();}
    }
    static Set<String> ackIds(JSONArray ids,int cap)throws IOException{
        if(ids==null||ids.length()>cap)throw invalid();Set<String> out=new HashSet<>();for(int i=0;i<ids.length();i++){Object raw=ids.opt(i);if(!(raw instanceof String))throw invalid();out.add(uuid(obj("id",raw),"id"));}return out;
    }
    static boolean same(JSONObject a,JSONObject b){
        if(a.length()!=b.length())return false;for(Iterator<String> it=a.keys();it.hasNext();){String key=it.next();Object x=a.opt(key),y=b.opt(key);if(x instanceof JSONObject&&y instanceof JSONObject){if(!same((JSONObject)x,(JSONObject)y))return false;}else if(x instanceof Number&&y instanceof Number){if(((Number)x).doubleValue()!=((Number)y).doubleValue())return false;}else if(!Objects.equals(x,y))return false;}return true;
    }
}
