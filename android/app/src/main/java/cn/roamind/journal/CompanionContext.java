package cn.roamind.journal;

import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import org.json.*;
import static cn.roamind.journal.Json.*;

/** Explicit data projection only. User data never becomes a system instruction. */
final class CompanionContext {
    static final int CONTEXT_LIMIT=20000;
    static final int CATALOGUE_LIMIT=32;
    private static String text(JSONObject source,String key,int limit){Object raw=source.opt(key);if(!(raw instanceof String))return "";String value=((String)raw).trim();return value.substring(0,Math.min(limit,value.length()));}
    private static JSONArray texts(JSONArray source,int count,int limit){JSONArray out=new JSONArray();if(source!=null)for(int i=0;i<Math.min(count,source.length());i++){Object raw=source.opt(i);if(raw instanceof String){String value=((String)raw).trim();if(!value.isEmpty())out.put(value.substring(0,Math.min(limit,value.length())));}}return out;}
    static JSONObject clock(){return clock(Clock.systemDefaultZone());}
    static JSONObject clock(Clock source){ZonedDateTime now=ZonedDateTime.now(source);return obj("date",now.toLocalDate().toString(),"time",now.format(DateTimeFormatter.ofPattern("HH:mm",Locale.ROOT)),"weekday",now.getDayOfWeek().getValue(),"time_zone",now.getZone().getId());}
    static final class History {final JSONArray messages;final boolean contextual;History(JSONArray messages,boolean contextual){this.messages=messages;this.contextual=contextual;}}
    static JSONArray history(JSONArray source,boolean memoryAllowed)throws JSONException{return projectHistory(source,memoryAllowed).messages;}
    static History projectHistory(JSONArray source,boolean memoryAllowed)throws JSONException{
        List<JSONObject> accepted=new ArrayList<>();int total=0;
        if(source!=null)for(int i=source.length()-1;i>=0&&accepted.size()<12;i--){
            JSONObject row=source.optJSONObject(i);if(row==null||row.optBoolean("demo")||row.optBoolean("partial")||row.optBoolean("contextual")&&!memoryAllowed)continue;
            String state=row.optString("status");if(!state.isEmpty()&&!state.equals("complete"))continue;
            String role=row.optString("role");if(!role.equals("user")&&!role.equals("assistant"))continue;
            String value=text(row,"text",1600);if(value.isEmpty())continue;if(total+value.length()>12000)break;
            total+=value.length();accepted.add(obj("role",role,"content",value,"contextual",row.optBoolean("contextual")));
        }
        Collections.reverse(accepted);JSONArray result=new JSONArray();boolean contextual=false;
        for(JSONObject row:accepted){contextual|=row.optBoolean("contextual");result.put(obj("role",row.getString("role"),"content",row.getString("content")));}
        return new History(result,contextual);
    }
    static JSONObject referencePrice(JSONObject source)throws JSONException{
        if(source==null)return null;Object raw=source.opt("cents");if(!(raw instanceof Number))return null;
        if(!(source.opt("unit") instanceof String)||!(source.opt("checked_at") instanceof String))return null;
        double cents=((Number)raw).doubleValue();String unit=text(source,"unit",13),checked=text(source,"checked_at",41);
        if(!Double.isFinite(cents)||cents<0||cents>9007199254740991d||cents!=Math.rint(cents)||unit.length()>12||checked.length()>40)return null;
        return obj("cents",((Number)raw).longValue(),"unit",unit,"checked_at",checked);
    }
    static JSONArray catalogue(JSONArray source)throws JSONException{
        JSONArray result=new JSONArray();if(source==null)return result;
        for(int i=0;i<Math.min(CATALOGUE_LIMIT,source.length());i++){
            JSONObject raw=source.optJSONObject(i),item=card(raw);if(item==null)continue;
            for(String key:new String[]{"title","destination","provider","category","duration","description"})item.put(key,text(raw,key,180));
            item.put("places",texts(raw.optJSONArray("places"),12,64));item.put("tags",texts(raw.optJSONArray("tags"),8,64));
            JSONObject price=referencePrice(raw.optJSONObject("reference_price"));if(price!=null)item.put("reference_price",price);
            if(raw.optBoolean("sample"))item.put("sample",true);result.put(item);
        }
        return result;
    }
    private static JSONObject card(JSONObject source){
        if(source==null)return null;String kind=source.optString("kind"),id=source.optString("id");
        if(!Arrays.asList("service","tour").contains(kind)||!id.matches("[a-zA-Z0-9_-]{1,160}"))return null;
        return obj("kind",kind,"id",id);
    }
    static JSONObject conversation(JSONObject source,boolean memoryAllowed)throws JSONException{
        JSONObject out=obj("version",1);if(source==null||!(source.opt("version") instanceof Number)||source.optDouble("version")!=1||source.optBoolean("contextual")&&!memoryAllowed)return out;
        if(source.optBoolean("contextual"))out.put("contextual",true);
        if(source.optBoolean("active_plan_incomplete"))out.put("active_plan_incomplete",true);
        JSONArray cards=source.optJSONArray("active_cards"),safeCards=new JSONArray();Set<String> seen=new HashSet<>();
        if(cards!=null)for(int i=0;i<Math.min(8,cards.length());i++){JSONObject value=card(cards.optJSONObject(i));if(value!=null&&seen.add(value.optString("kind")+":"+value.optString("id")))safeCards.put(value);}
        if(safeCards.length()>0)out.put("active_cards",safeCards);
        String previous=text(source,"previous_question",240);if(!previous.isEmpty())out.put("previous_question",previous);
        JSONObject raw=source.optJSONObject("active_plan");
        if(raw!=null&&!source.optBoolean("active_plan_incomplete")){
            JSONObject plan;try{plan=plan(raw,memoryAllowed);}catch(IllegalArgumentException invalid){plan=null;}
            if(plan==null){if(!(raw.optBoolean("contextual")&&!memoryAllowed))out.put("active_plan_incomplete",true);}else out.put("active_plan",plan);
        }
        if(raw==null&&source.has("active_plan")&&!source.isNull("active_plan"))out.put("active_plan_incomplete",true);
        // Never turn a shortened plan into an apparently complete replacement context.
        if(out.toString().length()>CONTEXT_LIMIT){out.remove("active_plan");out.put("active_plan_incomplete",true);}
        return out;
    }
    private static String planText(JSONObject source,String key,int limit){
        if(!source.has(key)||source.isNull(key))return "";Object raw=source.opt(key);
        if(!(raw instanceof String))throw new IllegalArgumentException("Invalid plan text");
        String value=((String)raw).trim();if(value.length()>limit)throw new IllegalArgumentException("Incomplete plan text");return value;
    }
    private static JSONArray planTexts(JSONObject source,String key,int count,int limit){
        JSONArray out=new JSONArray();if(!source.has(key)||source.isNull(key))return out;JSONArray raw=source.optJSONArray(key);
        if(raw==null||raw.length()>count)throw new IllegalArgumentException("Incomplete plan list");
        for(int i=0;i<raw.length();i++){Object value=raw.opt(i);if(!(value instanceof String)||((String)value).trim().length()>limit)throw new IllegalArgumentException("Invalid plan list");out.put(((String)value).trim());}
        return out;
    }
    private static JSONObject plan(JSONObject raw,boolean memoryAllowed)throws JSONException{
        if(raw.optBoolean("contextual")&&!memoryAllowed)return null;
        JSONArray days=raw.optJSONArray("days");if(days==null||days.length()==0||days.length()>14)return null;
        String title=planText(raw,"title",60);if(title.isEmpty())return null;
        boolean saved=Boolean.TRUE.equals(raw.opt("saved"));
        JSONObject out=obj("title",title,"destinations",planTexts(raw,"destinations",8,64),"brief",planTexts(raw,"brief",4,80),"assumptions",planTexts(raw,"assumptions",3,120),"contextual",raw.optBoolean("contextual"),"saved",saved);
        String start=planText(raw,"startDate",10);
        if(!start.isEmpty()){try{if(!LocalDate.parse(start).toString().equals(start))return null;out.put("startDate",start);}catch(Exception invalid){return null;}}
        JSONArray safeDays=new JSONArray();Set<String> refs=new HashSet<>();int itemCount=0;
        for(int i=0;i<days.length();i++){
            JSONObject day=days.optJSONObject(i);if(day==null)return null;JSONArray items=day.optJSONArray("items");if(items==null||items.length()>10)return null;
            JSONArray safeItems=new JSONArray();
            for(int j=0;j<items.length();j++){
                JSONObject item=items.optJSONObject(j);if(item==null)return null;String kind=item.optString("kind");if(!Arrays.asList("activity","service","tour").contains(kind))return null;
                JSONObject safe=obj("kind",kind);String id=planText(item,"id",160);if(!kind.equals("activity")){if(!id.matches("[a-zA-Z0-9_-]{1,160}"))return null;safe.put("id",id);refs.add(kind+":"+id);if(refs.size()>16)return null;}
                for(String key:new String[]{"title","place","time","note"}){String value=planText(item,key,key.equals("title")?120:key.equals("time")?5:key.equals("note")?500:100);if(!value.isEmpty())safe.put(key,value);}
                if(safe.optString("title").isEmpty()||!safe.optString("time").isEmpty()&&!safe.optString("time").matches("(?:[01][0-9]|2[0-3]):[0-5][0-9]"))return null;
                safeItems.put(safe);
            }
            String dayTitle=planText(day,"title",80);safeDays.put(obj("title",dayTitle.isEmpty()?"第"+(i+1)+"天":dayTitle,"items",safeItems));itemCount+=safeItems.length();
        }
        // A saved, manually created itinerary may still have no activities.
        // It is request context only; an empty model proposal stays incomplete.
        if(itemCount==0&&!saved)return null;out.put("days",safeDays);return out;
    }
}
