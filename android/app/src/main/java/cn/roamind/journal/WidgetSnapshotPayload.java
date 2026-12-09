package cn.roamind.journal;

import java.io.IOException;
import java.time.LocalDate;
import java.util.*;
import java.util.regex.Pattern;
import org.json.*;
import static cn.roamind.journal.Json.*;

/** Wire schema only. Sorting, today's selection and every itinerary transition stay in JS. */
final class WidgetSnapshotPayload {
    // Avoid Java 9 collection factories: minSdk 29 has no core-library desugaring.
    private static Set<String> set(String... values){return Collections.unmodifiableSet(new HashSet<>(Arrays.asList(values)));}
    static final int MAX_JSON_LENGTH=300*1024,MAX_ITEMS=512;
    private static final Set<String> ROOT=set("version","owner","generated_at","trip_id","trip_title","day_index","city","date","items","next_hard_anchor","wayfinder_next","total_items","truncated");
    private static final Set<String> ITEM=set("id","trip_id","day_index","title","location_name","address","node_type","exact_time","fuzzy_slot","status","postponed_from_day","updated_at");
    private static final Set<String> FORBIDDEN=set("__proto__","constructor","prototype","deleted");
    private static final Pattern MEDIA=Pattern.compile("(?i)\\b(?:data\\s*:|(?:blob|file|content)\\s*://)|\\bBearer\\s+[A-Za-z0-9._~+/=-]{8,}|\\bsk-[A-Za-z0-9_-]{12,}");
    private static IOException invalid(){return new IOException("桌面行程快照无效或过大，请重新打开行程后重试。");}
    /** Match JSON.stringify exactly for owner identity, independent of org.json's slash escaping. */
    private static String quote(String value){
        StringBuilder out=new StringBuilder("\"");
        for(int i=0;i<value.length();i++){
            char c=value.charAt(i);
            if(c=='\"'||c=='\\')out.append('\\').append(c);
            else if(c=='\b')out.append("\\b");else if(c=='\f')out.append("\\f");
            else if(c=='\n')out.append("\\n");else if(c=='\r')out.append("\\r");else if(c=='\t')out.append("\\t");
            else if(c<32||Character.isHighSurrogate(c)&&(i+1>=value.length()||!Character.isLowSurrogate(value.charAt(i+1)))||Character.isLowSurrogate(c)&&(i==0||!Character.isHighSurrogate(value.charAt(i-1)))){
                out.append("\\u");String hex=Integer.toHexString(c);for(int p=hex.length();p<4;p++)out.append('0');out.append(hex);
            }else out.append(c);
        }
        return out.append('"').toString();
    }
    static String owner(String base,String id,boolean signed,boolean demo,boolean demoSigned,boolean preview){
        if(preview||!signed&&!demoSigned||base==null||id==null)return "";
        return "["+quote(base)+","+quote(signed?id:"local-demo")+","+signed+","+demo+","+demoSigned+"]";
    }
    private static void keys(JSONObject value,Set<String> allowed,Set<String> required)throws IOException{
        if(value==null||value.length()>allowed.size())throw invalid();
        for(Iterator<String> it=value.keys();it.hasNext();)if(!allowed.contains(it.next()))throw invalid();
        for(String key:required)if(!value.has(key))throw invalid();
    }
    private static String text(JSONObject object,String key,int max)throws IOException{
        Object raw=object.opt(key);if(!(raw instanceof String))throw invalid();String value=(String)raw;
        if(value.length()>max||MEDIA.matcher(value).find())throw invalid();
        for(int i=0;i<value.length();i++){
            char c=value.charAt(i);if((c<32&&c!='\n'&&c!='\t')||c==127)throw invalid();
            if(Character.isHighSurrogate(c)){if(i+1>=value.length()||!Character.isLowSurrogate(value.charAt(++i)))throw invalid();}
            else if(Character.isLowSurrogate(c))throw invalid();
        }
        return value;
    }
    private static String id(JSONObject object,String key,boolean empty)throws IOException{
        String value=text(object,key,160);if(empty&&value.isEmpty())return value;
        if(!value.matches("[A-Za-z0-9_-]{1,160}")||FORBIDDEN.contains(value.toLowerCase(Locale.ROOT)))throw invalid();return value;
    }
    private static long number(JSONObject object,String key,long min,long max)throws IOException{
        Object raw=object.opt(key);if(!(raw instanceof Number))throw invalid();double value=((Number)raw).doubleValue();
        if(!Double.isFinite(value)||value!=Math.rint(value)||value<min||value>max)throw invalid();return ((Number)raw).longValue();
    }
    private static boolean bool(JSONObject object,String key)throws IOException{Object value=object.opt(key);if(!(value instanceof Boolean))throw invalid();return (Boolean)value;}
    private static JSONObject item(JSONObject source,String trip,long day)throws IOException,JSONException{
        keys(source,ITEM,ITEM);String key=id(source,"id",false),itemTrip=id(source,"trip_id",false);long itemDay=number(source,"day_index",1,3660);
        if(!itemTrip.equals(trip)||itemDay!=day)throw invalid();
        String node=text(source,"node_type",16),slot=text(source,"fuzzy_slot",12),status=text(source,"status",12);
        if(!set("hard_anchor","flex_pool").contains(node)||!set("morning","afternoon","evening","anytime").contains(slot)||!set("pending","done","skipped").contains(status))throw invalid();
        Object exact=source.opt("exact_time");
        if(node.equals("hard_anchor")){if(!(exact instanceof String)||!((String)exact).matches("(?:[01][0-9]|2[0-3]):[0-5][0-9]"))throw invalid();}
        else if(exact!=JSONObject.NULL)throw invalid();
        Object postponed=source.opt("postponed_from_day");if(postponed!=JSONObject.NULL)postponed=number(source,"postponed_from_day",1,3660);
        return obj("id",key,"trip_id",trip,"day_index",itemDay,"title",text(source,"title",160),"location_name",text(source,"location_name",160),"address",text(source,"address",240),"node_type",node,"exact_time",exact,"fuzzy_slot",slot,"status",status,"postponed_from_day",postponed,"updated_at",number(source,"updated_at",0,9007199254740991L));
    }
    static JSONObject validate(JSONObject source,String expectedOwner)throws IOException{
        try{
            if(expectedOwner==null||expectedOwner.isEmpty()||expectedOwner.length()>4096)throw invalid();
            keys(source,ROOT,set("version","owner","generated_at","trip_id","trip_title","day_index","city","date","items","next_hard_anchor","wayfinder_next"));
            if(number(source,"version",1,1)!=1||!expectedOwner.equals(text(source,"owner",4096)))throw new IOException("账号已变化，请重新打开行程后重试。");
            String trip=id(source,"trip_id",true),title=text(source,"trip_title",160),city=text(source,"city",160),date=text(source,"date",10);long day=number(source,"day_index",0,3660);
            if(!date.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}")||!LocalDate.parse(date).toString().equals(date))throw invalid();
            JSONArray raw=source.optJSONArray("items");if(raw==null||raw.length()>MAX_ITEMS)throw invalid();
            JSONArray rows=new JSONArray();Map<String,JSONObject> byId=new HashMap<>();
            for(int i=0;i<raw.length();i++){JSONObject value=item(raw.optJSONObject(i),trip,day);if(byId.put(value.getString("id"),value)!=null)throw invalid();rows.put(value);}
            boolean truncated=source.has("truncated")&&bool(source,"truncated");long total=source.has("total_items")?number(source,"total_items",0,9007199254740991L):rows.length();
            if(total<rows.length()||total>rows.length()&&!truncated)throw invalid();
            JSONObject out=obj("version",1,"owner",expectedOwner,"generated_at",number(source,"generated_at",0,9007199254740991L),"trip_id",trip,"trip_title",title,"day_index",day,"city",city,"date",date,"items",rows);
            for(String key:new String[]{"next_hard_anchor","wayfinder_next"}){
                if(source.opt(key)==JSONObject.NULL){out.put(key,JSONObject.NULL);continue;}
                JSONObject value=item(source.optJSONObject(key),trip,day),match=byId.get(value.getString("id"));
                if(match==null&&!truncated)throw invalid();
                if(match!=null)for(String field:ITEM)if(!Objects.equals(match.opt(field),value.opt(field)))throw invalid();
                if(key.equals("next_hard_anchor")&&(!value.getString("node_type").equals("hard_anchor")||!value.getString("status").equals("pending")))throw invalid();
                out.put(key,value);
            }
            if(day==0&&(rows.length()!=0||total!=0||!out.isNull("next_hard_anchor")||!out.isNull("wayfinder_next")))throw invalid();
            if(trip.isEmpty()&&(day!=0||!title.isEmpty()||!city.isEmpty()))throw invalid();
            if(source.has("total_items"))out.put("total_items",total);if(source.has("truncated"))out.put("truncated",truncated);
            if(out.toString().length()>MAX_JSON_LENGTH)throw invalid();return out;
        }catch(IOException problem){throw problem;}catch(Exception problem){throw invalid();}
    }
}
