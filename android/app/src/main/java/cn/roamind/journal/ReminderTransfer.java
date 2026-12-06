package cn.roamind.journal;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import org.json.JSONArray;
import org.json.JSONObject;

/** Bounds and validates an explicit task transfer before opening another app. */
final class ReminderTransfer {
    static int version(String text) throws IOException {
        try {
            if(text==null||text.length()>48012||!text.matches("bangtask:v[123]:[A-Za-z0-9_-]+"))throw new IllegalArgumentException();
            int version=text.charAt(10)-'0';
            String encoded=text.substring(12);
            if(encoded.length()>(version==1?24000:48000))throw new IllegalArgumentException();
            byte[] bytes=Base64.getUrlDecoder().decode(encoded);
            if(bytes.length>(version==1?18000:36000))throw new IllegalArgumentException();
            String json=StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT).onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(bytes)).toString();
            JSONObject payload=new JSONObject(json);
            if(integer(payload,"v")!=version)throw new IllegalArgumentException();
            if(version==1)checkTask(payload);
            else if(version==2){
                JSONArray items=payload.getJSONArray("items");
                if(items.length()<1||items.length()>50)throw new IllegalArgumentException();
                for(int i=0;i<items.length();i++)checkTask(items.getJSONObject(i));
            }else checkItinerary(payload);
            return version;
        } catch(Exception e) { throw new IOException("提醒内容无效或过大，请重新选择行程安排。",e); }
    }
    private static long integer(JSONObject object,String key) throws Exception {
        Object value=object.get(key);
        if(!(value instanceof Number)||!value.toString().matches("-?[0-9]+"))throw new IllegalArgumentException();
        return Long.parseLong(value.toString());
    }
    private static String string(JSONObject object,String key,int max) throws Exception {
        Object value=object.get(key);
        if(!(value instanceof String)||((String)value).length()>max)throw new IllegalArgumentException();
        return (String)value;
    }
    private static void checkTask(JSONObject task) throws Exception {
        if(integer(task,"v")!=1||string(task,"title",120).trim().isEmpty())throw new IllegalArgumentException();
        long due=integer(task,"due"),duration=integer(task,"durationMinutes"),lead=integer(task,"lead");
        if(due<1||due>4102444800000L||duration<1||duration>10080||lead<0||lead>43200||integer(task,"priority")!=1)throw new IllegalArgumentException();
        string(task,"notes",3000);string(task,"location",200);
        if(!"OUT_OF_TOWN".equals(task.getString("tripKind")))throw new IllegalArgumentException();
        String day=string(task,"tripDay",10);
        if(!day.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}"))throw new IllegalArgumentException();
        java.time.LocalDate.parse(day);
    }
    static String subject(String text) throws IOException {
        version(text);
        if(text==null||text.charAt(10)!='3')return "";
        try {return new JSONObject(new String(Base64.getUrlDecoder().decode(text.substring(12)),StandardCharsets.UTF_8)).getString("title");}
        catch(Exception error){throw new IOException("提醒内容无效或过大，请重新选择行程安排。",error);}
    }
    private static void checkItinerary(JSONObject payload) throws Exception {
        if(integer(payload,"v")!=3||!"roamind.itinerary-reminders".equals(payload.getString("protocol"))||!"ITINERARY".equals(payload.getString("kind"))||!"FREE".equals(payload.getString("charge")))throw new IllegalArgumentException();
        if(payload.has("services")||payload.has("price")||payload.has("priceCents"))throw new IllegalArgumentException();
        String tripKind=payload.getString("tripKind"),title=string(payload,"title",60).trim();
        if((!"OUT_OF_TOWN".equals(tripKind)&&!"LOCAL".equals(tripKind))||title.isEmpty())throw new IllegalArgumentException();
        JSONArray items=payload.getJSONArray("items");
        if(items.length()<1||items.length()>50)throw new IllegalArgumentException();
        long planStart=Long.MAX_VALUE,planEnd=Long.MIN_VALUE;int plans=0,departures=0,returns=0;
        for(int i=0;i<items.length();i++){
            JSONObject task=items.getJSONObject(i);
            for(String banned:new String[]{"price","priceCents","priceHint","serviceId","kind","provider"})if(task.has(banned))throw new IllegalArgumentException();
            checkTask(task);
            if(!"FREE".equals(task.getString("charge")))throw new IllegalArgumentException();
            String leg=task.getString("leg");long due=integer(task,"due");
            if("DEPARTURE".equals(leg))departures++;
            else if("PLAN".equals(leg)){plans++;planStart=Math.min(planStart,due);planEnd=Math.max(planEnd,due);}
            else if("RETURN".equals(leg))returns++;
            else throw new IllegalArgumentException();
        }
        if(plans<1)throw new IllegalArgumentException();
        if("LOCAL".equals(tripKind)){if(departures!=0||returns!=0)throw new IllegalArgumentException();return;}
        if(departures<1||returns<1)throw new IllegalArgumentException();
        for(int i=0;i<items.length();i++){
            JSONObject task=items.getJSONObject(i);long due=integer(task,"due");String leg=task.getString("leg");
            if("DEPARTURE".equals(leg)&&!(due<planStart))throw new IllegalArgumentException();
            if("RETURN".equals(leg)&&!(due>planEnd))throw new IllegalArgumentException();
        }
    }
}
