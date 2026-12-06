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
            if(text==null||text.length()>48012||!text.matches("bangtask:v[12]:[A-Za-z0-9_-]+"))throw new IllegalArgumentException();
            int version=text.charAt(10)-'0';
            String encoded=text.substring(12);
            if(encoded.length()>(version==2?48000:24000))throw new IllegalArgumentException();
            byte[] bytes=Base64.getUrlDecoder().decode(encoded);
            if(bytes.length>(version==2?36000:18000))throw new IllegalArgumentException();
            String json=StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT).onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(bytes)).toString();
            JSONObject payload=new JSONObject(json);
            if(integer(payload,"v")!=version)throw new IllegalArgumentException();
            if(version==1)checkTask(payload);
            else {
                JSONArray items=payload.getJSONArray("items");
                if(items.length()<1||items.length()>50)throw new IllegalArgumentException();
                for(int i=0;i<items.length();i++)checkTask(items.getJSONObject(i));
            }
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
}
