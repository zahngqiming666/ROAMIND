package cn.roamind.journal;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.util.*;
import org.json.*;
import static cn.roamind.journal.Json.*;

/** Version-1 wire schema only. JS chooses tiers, dates, lead times and selected tasks. */
final class BanlemePayload {
    static final int VERSION=1,MAX_BYTES=128*1024,MAX_TASKS=512,MAX_REQUEST_CHARS=MAX_BYTES*6+4096;
    static final String PREFIX="banleme://import_tasks?source=roamind&version=1&payload=";
    private static Set<String> set(String... keys){return Collections.unmodifiableSet(new HashSet<>(Arrays.asList(keys)));}
    private static final Set<String> ROOT=set("source","trip_id","tasks"),TASK=set("external_id","tier","title","notes","trigger_time_iso","remind_before_minutes");
    private static IOException invalid(){return new IOException("提醒内容不完整或过大，请重新选择要发送的条目。");}
    private static void keys(JSONObject value,Set<String> allowed)throws IOException{if(value==null||value.length()!=allowed.size())throw invalid();for(Iterator<String> it=value.keys();it.hasNext();)if(!allowed.contains(it.next()))throw invalid();}
    private static String text(JSONObject value,String key,int limit,boolean required)throws IOException{
        Object raw=value.opt(key);if(!(raw instanceof String))throw invalid();String out=(String)raw;if(out.length()>limit||required&&out.trim().isEmpty())throw invalid();
        for(int i=0;i<out.length();i++){char c=out.charAt(i);if(c<32&&c!='\n'&&c!='\r'&&c!='\t'||c==127)throw invalid();if(Character.isHighSurrogate(c)){if(++i>=out.length()||!Character.isLowSurrogate(out.charAt(i)))throw invalid();}else if(Character.isLowSurrogate(c))throw invalid();}return out;
    }
    private static String id(JSONObject value,String key,int limit)throws IOException{String out=text(value,key,limit,true);if(!out.matches("[A-Za-z0-9_-]+")||set("__proto__","prototype","constructor","deleted").contains(out.toLowerCase(Locale.ROOT)))throw invalid();return out;}
    private static long minutes(JSONObject value)throws IOException{Object raw=value.opt("remind_before_minutes");if(!(raw instanceof Number))throw invalid();double n=((Number)raw).doubleValue();if(!Double.isFinite(n)||n<0||n>1440||n!=Math.rint(n))throw invalid();return ((Number)raw).longValue();}
    static long instant(String iso)throws IOException{
        try{if(iso==null||!iso.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}(?::[0-9]{2}(?:\\.[0-9]{1,3})?)?(?:Z|[+-][0-9]{2}:[0-9]{2})"))throw invalid();return OffsetDateTime.parse(iso).toInstant().toEpochMilli();}catch(Exception bad){throw invalid();}
    }
    static JSONObject task(JSONObject raw)throws IOException{
        try{keys(raw,TASK);String external=id(raw,"external_id",400),tier=text(raw,"tier",20,true),title=text(raw,"title",200,true),notes=text(raw,"notes",2000,false),iso=text(raw,"trigger_time_iso",35,true);
            if(!external.startsWith("roamind_")||!set("preflight","morning_brief","hard_anchor").contains(tier))throw invalid();instant(iso);
            return obj("external_id",external,"tier",tier,"title",title,"notes",notes,"trigger_time_iso",iso,"remind_before_minutes",minutes(raw));
        }catch(IOException bad){throw bad;}catch(Exception bad){throw invalid();}
    }
    static JSONObject validate(JSONObject raw)throws IOException{
        try{keys(raw,ROOT);if(!"roamind".equals(text(raw,"source",7,true)))throw invalid();String trip=id(raw,"trip_id",160);JSONArray source=raw.optJSONArray("tasks");if(source==null||source.length()<1||source.length()>MAX_TASKS)throw invalid();JSONArray tasks=new JSONArray();Set<String> seen=new HashSet<>();
            for(int i=0;i<source.length();i++){JSONObject item=task(source.optJSONObject(i));if(!seen.add(item.getString("external_id")))throw invalid();tasks.put(item);}
            JSONObject safe=obj("source","roamind","trip_id",trip,"tasks",tasks);if(safe.toString().getBytes(StandardCharsets.UTF_8).length>MAX_BYTES)throw invalid();return safe;
        }catch(IOException bad){throw bad;}catch(Exception bad){throw invalid();}
    }
    static String uri(JSONObject raw)throws IOException{return PREFIX+Base64.getUrlEncoder().withoutPadding().encodeToString(validate(raw).toString().getBytes(StandardCharsets.UTF_8));}
}
