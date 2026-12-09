package cn.roamind.journal;

import java.time.LocalDate;
import java.util.*;
import java.util.regex.Pattern;
import org.json.*;
import static cn.roamind.journal.Json.*;

/** Bounded v2 data projection. Selection is scoped by the caller; rules never come from here. */
final class YouyouContext {
    // Avoid Java 9 collection factories: minSdk 29 has no core-library desugaring.
    private static Set<String> set(String... values){return Collections.unmodifiableSet(new HashSet<>(Arrays.asList(values)));}
    static final int CONTEXT_LIMIT=24000,HISTORY_LIMIT=6000,HISTORY_MESSAGES=16,HISTORY_TEXT=1000;
    private static final int MAX_OBJECT_KEYS=64,MAX_TEXT_SCAN=32768,MAX_HISTORY_SCAN=128;
    private static final Set<String> BAD_KEYS=set("__proto__","constructor","prototype","deleted");
    private static final Set<String> ROOT_KEYS=set("version","explicit_selection","selected_book_id","selected_moment_ids","dismissed_tags","active_plan","active_journal","authorized_moments","active_plan_incomplete","context_incomplete");
    private static final Pattern MEDIA=Pattern.compile("(?i)\\b(?:data\\s*:|(?:blob|file|content)\\s*://)");
    private static final Pattern KEY=Pattern.compile("(?i)\\bsk-[A-Za-z0-9_-]{12,}|\\bBearer\\s+[A-Za-z0-9._~+/=-]{8,}|(?:api[_ -]?key|authorization|access[_ -]?token|refresh[_ -]?token|password)\\s*[\"']?\\s*[:=]\\s*[\"']?[^\\s\"',;}]+|[A-Za-z0-9+/_-]{256,}={0,2}");
    private static final Pattern CONTROL=Pattern.compile("[\\x00-\\x08\\x0b\\x0c\\x0e-\\x1f\\x7f]");
    private static final class State {boolean incomplete;void mark(){incomplete=true;}}
    static final class Projected {
        final JSONObject data;final JSONArray history;final boolean contextual;
        Projected(JSONObject data,JSONArray history,boolean contextual){this.data=data;this.history=history;this.contextual=contextual;}
    }
    private static final class History {
        final JSONArray messages;final boolean contextual;
        History(JSONArray messages,boolean contextual){this.messages=messages;this.contextual=contextual;}
    }
    private static boolean poison(String key){return BAD_KEYS.contains(key.toLowerCase(Locale.ROOT));}
    private static boolean shape(JSONObject value,Set<String> allowed,State state){
        if(value==null||value.length()>MAX_OBJECT_KEYS){state.mark();return false;}
        for(Iterator<String> it=value.keys();it.hasNext();){String key=it.next();if(poison(key)){state.mark();return false;}if(!allowed.contains(key))state.mark();}
        return true;
    }
    private static String clip(String value,int max){
        if(value.length()<=max)return value;int end=max;
        if(end>0&&Character.isHighSurrogate(value.charAt(end-1)))end--;
        return value.substring(0,end);
    }
    private static String text(Object raw,int max,State state){
        if(!(raw instanceof String)){state.mark();return "";}
        String original=(String)raw,value=original.trim();
        if(value.length()>MAX_TEXT_SCAN){value=clip(value,MAX_TEXT_SCAN);state.mark();}
        // Local attachment locators and encoded media are never a textual memory substitute.
        if(MEDIA.matcher(value).find()){state.mark();return "";}
        String clean=KEY.matcher(CONTROL.matcher(value).replaceAll("")).replaceAll("[敏感内容已省略]");
        if(!clean.equals(value))state.mark();
        if(clean.length()>max){clean=clip(clean,max);state.mark();}
        // Broken UTF-16 cannot be repaired into a different user fact.
        for(int i=0;i<clean.length();i++){
            char c=clean.charAt(i);
            if(Character.isHighSurrogate(c)){if(i+1>=clean.length()||!Character.isLowSurrogate(clean.charAt(i+1))){state.mark();return "";}i++;}
            else if(Character.isLowSurrogate(c)){state.mark();return "";}
        }
        return clean;
    }
    private static String field(JSONObject source,String key,int max,State state,boolean required){
        if(!source.has(key)&&!required)return "";return text(source.opt(key),max,state);
    }
    private static boolean validId(Object raw){return raw instanceof String&&((String)raw).matches("[A-Za-z0-9_-]{1,160}")&&!poison((String)raw);}
    private static String id(Object raw,State state,boolean empty){
        if(empty&&"".equals(raw))return "";if(!validId(raw)){state.mark();return "";}return (String)raw;
    }
    private static JSONArray array(JSONObject source,String key,State state,boolean required){
        Object raw=source.opt(key);if(raw instanceof JSONArray)return (JSONArray)raw;
        if(required||source.has(key))state.mark();return new JSONArray();
    }
    private static long count(JSONObject source,String key,State state){
        Object raw=source.opt(key);if(raw instanceof Number){double value=((Number)raw).doubleValue();if(Double.isFinite(value)&&value>=0&&value<=9007199254740991d&&Math.rint(value)==value)return ((Number)raw).longValue();}
        state.mark();return 0;
    }
    private static String date(JSONObject source,String key,State state){
        Object raw=source.opt(key);if(!(raw instanceof String)){state.mark();return "";}
        String value=((String)raw).trim();if(value.isEmpty())return "";
        try{if(value.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}")&&LocalDate.parse(value).toString().equals(value))return value;}catch(Exception invalid){}
        state.mark();return "";
    }
    private static JSONArray ids(JSONArray raw,int max,State state,Set<String> allowed){
        JSONArray out=new JSONArray();Set<String> seen=new HashSet<>();if(raw.length()>max)state.mark();
        for(int i=0;i<Math.min(max,raw.length());i++){
            String value=id(raw.opt(i),state,false);if(value.isEmpty())continue;
            if(!seen.add(value)||allowed!=null&&!allowed.contains(value)){state.mark();continue;}out.put(value);
        }
        return out;
    }
    private static Set<String> idSet(JSONArray values){Set<String> out=new HashSet<>();for(int i=0;i<values.length();i++)out.add(values.optString(i));return out;}
    private static JSONArray tags(JSONObject raw,State state){
        JSONArray input=array(raw,"dismissed_tags",state,false),out=new JSONArray();Set<String> seen=new HashSet<>();
        if(input.length()>128)state.mark();
        for(int i=0;i<Math.min(128,input.length());i++){
            String value=text(input.opt(i),32,state);if(value.isEmpty()){state.mark();continue;}
            if(!seen.add(value)){state.mark();continue;}out.put(value);
        }
        return out;
    }
    private static boolean integer(Object value,long min,long max){
        if(!(value instanceof Number))return false;double n=((Number)value).doubleValue();return Double.isFinite(n)&&n>=min&&n<=max&&n==Math.rint(n);
    }
    private static boolean exactTime(Object value){return value instanceof String&&((String)value).matches("(?:[01][0-9]|2[0-3]):[0-5][0-9]");}
    private static void elasticText(JSONObject source,JSONObject target,String key,int max,State state)throws JSONException{
        if(!source.has(key))return;Object raw=source.opt(key);State check=new State();String safe=text(raw,max,check);
        if(!(raw instanceof String)||((String)raw).length()>max||check.incomplete||!safe.equals(((String)raw).trim())){state.mark();return;}target.put(key,raw);
    }
    /** Compatibility fields are copied exactly; JS alone owns defaults and state transitions. */
    private static void elastic(JSONObject source,JSONObject target,String selected,String time,State state)throws JSONException{
        for(String key:new String[]{"node_type","fuzzy_slot","status"})if(source.has(key)){
            Object value=source.opt(key);Set<String> allowed=key.equals("node_type")?set("hard_anchor","flex_pool"):key.equals("status")?set("pending","done","skipped"):set("morning","afternoon","evening","anytime");
            if(!(value instanceof String)||!allowed.contains(value))state.mark();else target.put(key,value);
        }
        if(source.has("exact_time")){Object value=source.opt("exact_time");if(value!=JSONObject.NULL&&!exactTime(value))state.mark();else target.put("exact_time",value);}
        if(source.has("trip_id")){Object value=source.opt("trip_id");if(!validId(value)||!selected.equals(value))state.mark();else target.put("trip_id",value);}
        if(source.has("day_index")){Object value=source.opt("day_index");if(!integer(value,0,3660))state.mark();else target.put("day_index",value);}
        if(source.has("updated_at")){Object value=source.opt("updated_at");if(!integer(value,0,9007199254740991L))state.mark();else target.put("updated_at",value);}
        if(source.has("postponed_from_day")){Object value=source.opt("postponed_from_day");if(value!=JSONObject.NULL&&!integer(value,1,3660))state.mark();else target.put("postponed_from_day",value);}
        elasticText(source,target,"location_name",160,state);elasticText(source,target,"address",240,state);
        Object kind=source.opt("node_type"),exact=source.opt("exact_time");
        if("hard_anchor".equals(kind)&&(!exactTime(exact)||!exact.equals(time)))state.mark();
        if("flex_pool".equals(kind)&&(!time.isEmpty()||source.has("exact_time")&&exact!=JSONObject.NULL))state.mark();
    }
    private static JSONObject plan(JSONObject raw,String selected,State outer)throws JSONException{
        State state=new State();
        if(!shape(raw,set("id","title","startDate","destinations","day_count","entry_count","itinerary","complete"),state)||!selected.equals(id(raw.opt("id"),state,false))){outer.mark();return null;}
        if(!Boolean.TRUE.equals(raw.opt("complete")))state.mark();
        JSONObject source=raw.optJSONObject("itinerary");if(!shape(source,set("days","entries"),state)){outer.mark();return null;}
        JSONArray rawDays=array(source,"days",state,true),rawEntries=array(source,"entries",state,true),days=new JSONArray(),entries=new JSONArray();
        Set<String> dayIds=new HashSet<>(),entryIds=new HashSet<>();
        long dayCount=count(raw,"day_count",state),entryCount=count(raw,"entry_count",state);
        if(rawDays.length()>16||rawEntries.length()>32||dayCount!=rawDays.length()||entryCount!=rawEntries.length())state.mark();
        for(int i=0;i<Math.min(16,rawDays.length());i++){
            JSONObject row=rawDays.optJSONObject(i);if(!shape(row,set("id","title"),state))continue;
            String key=id(row.opt("id"),state,false);if(key.isEmpty())continue;
            if(!dayIds.add(key)){state.mark();continue;}
            days.put(obj("id",key,"title",field(row,"title",80,state,true)));
        }
        for(int i=0;i<Math.min(32,rawEntries.length());i++){
            JSONObject row=rawEntries.optJSONObject(i);if(!shape(row,set("id","dayId","kind","refId","title","time","place","note","leg","node_type","exact_time","fuzzy_slot","status","updated_at","postponed_from_day","address","location_name","trip_id","day_index"),state))continue;
            String key=id(row.opt("id"),state,false),day=id(row.opt("dayId"),state,true);
            if(key.isEmpty()||!day.isEmpty()&&!dayIds.contains(day)){state.mark();continue;}
            if(!entryIds.add(key)){state.mark();continue;}
            Object kind= row.opt("kind");if(!(kind instanceof String)||!set("activity","route","service").contains(kind)){state.mark();continue;}
            String ref=id(row.has("refId")?row.opt("refId"):"",state,true);
            if(kind.equals("activity")&&!ref.isEmpty()){ref="";state.mark();}
            if(!kind.equals("activity")&&ref.isEmpty()){state.mark();continue;}
            String time=field(row,"time",5,state,false);if(!time.isEmpty()&&!time.matches("(?:[01][0-9]|2[0-3]):[0-5][0-9]")){time="";state.mark();}
            String leg=field(row,"leg",12,state,false);if(!set("","plan","departure","return").contains(leg)||kind.equals("service")&&!leg.isEmpty()){leg="";state.mark();}
            JSONObject entry=obj("id",key,"dayId",day,"kind",kind,"refId",ref,"title",field(row,"title",120,state,true),"time",time,"place",field(row,"place",100,state,false),"note",field(row,"note",160,state,false),"leg",leg);
            elastic(row,entry,selected,time,state);entries.put(entry);
        }
        JSONArray destinations=array(raw,"destinations",state,true),places=new JSONArray();if(destinations.length()>8)state.mark();
        for(int i=0;i<Math.min(8,destinations.length());i++){String place=text(destinations.opt(i),64,state);if(place.isEmpty()){state.mark();continue;}places.put(place);}
        JSONObject out=obj("id",selected,"title",field(raw,"title",60,state,true),"startDate",date(raw,"startDate",state),"destinations",places,"day_count",dayCount,"entry_count",entryCount,"itinerary",obj("days",days,"entries",entries));
        if(days.length()!=dayCount||entries.length()!=entryCount)state.mark();
        out.put("complete",!state.incomplete);if(state.incomplete)outer.mark();return out;
    }
    private static JSONObject journal(JSONObject raw,String selected,Set<String> moments,State outer)throws JSONException{
        State state=new State();
        if(!shape(raw,set("id","title","page_count","pages","complete"),state)||!selected.equals(id(raw.opt("id"),state,false))){outer.mark();return null;}
        if(!Boolean.TRUE.equals(raw.opt("complete")))state.mark();
        JSONArray source=array(raw,"pages",state,true),pages=new JSONArray();Set<String> seen=new HashSet<>();long pageCount=count(raw,"page_count",state);
        if(source.length()>8||pageCount!=source.length())state.mark();
        for(int i=0;i<Math.min(8,source.length());i++){
            JSONObject row=source.optJSONObject(i);if(!shape(row,set("id","title","text","place","date","moment_ids"),state))continue;
            String key=id(row.opt("id"),state,false);if(key.isEmpty())continue;if(!seen.add(key)){state.mark();continue;}
            JSONArray references=ids(array(row,"moment_ids",state,true),8,state,moments);
            pages.put(obj("id",key,"title",field(row,"title",80,state,true),"text",field(row,"text",160,state,true),"place",field(row,"place",100,state,true),"date",date(row,"date",state),"moment_ids",references));
        }
        JSONObject out=obj("id",selected,"title",field(raw,"title",80,state,true),"page_count",pageCount,"pages",pages);
        if(pages.length()!=pageCount)state.mark();out.put("complete",!state.incomplete);if(state.incomplete)outer.mark();return out;
    }
    private static JSONArray moments(JSONArray source,String selected,Set<String> allowed,State outer)throws JSONException{
        JSONArray out=new JSONArray();Set<String> seen=new HashSet<>();if(source.length()>8)outer.mark();
        for(int i=0;i<Math.min(8,source.length());i++){
            State state=new State();JSONObject row=source.optJSONObject(i);
            if(!shape(row,set("id","book_id","title","text","place","date","complete"),state)){outer.mark();continue;}
            String key=id(row.opt("id"),state,false);if(key.isEmpty()||!allowed.contains(key)||!seen.add(key)){outer.mark();continue;}
            Object bookValue=row.has("book_id")?row.opt("book_id"):"";
            if(!"".equals(bookValue)&&!validId(bookValue)){outer.mark();continue;}
            String book=id(bookValue,state,true);
            if(!book.isEmpty()&&!book.equals(selected)){outer.mark();continue;}
            if(!Boolean.TRUE.equals(row.opt("complete")))state.mark();
            JSONObject value=obj("id",key,"title",field(row,"title",80,state,true),"text",field(row,"text",240,state,true),"place",field(row,"place",100,state,true),"date",date(row,"date",state));
            if(!book.isEmpty())value.put("book_id",book);value.put("complete",!state.incomplete);out.put(value);if(state.incomplete)outer.mark();
        }
        if(out.length()!=allowed.size())outer.mark();return out;
    }
    private static History history(JSONArray source,boolean memoryAllowed,State state)throws JSONException{
        if(source==null)return new History(new JSONArray(),false);
        List<JSONObject> accepted=new ArrayList<>();int chars=0,scanned=0;boolean contextual=false;
        for(int i=source.length()-1;i>=0;i--){
            if(++scanned>MAX_HISTORY_SCAN){state.mark();break;}
            JSONObject row=source.optJSONObject(i);if(!shape(row,set("role","text","status","partial","demo","contextual"),state))continue;
            Object role=row.opt("role"),status=row.opt("status");
            if(!(role instanceof String)||!set("user","assistant").contains(role)||row.has("status")&&!"complete".equals(status)||row.has("partial")&&!Boolean.FALSE.equals(row.opt("partial"))||row.has("demo")&&!Boolean.FALSE.equals(row.opt("demo"))){state.mark();continue;}
            if(row.has("contextual")&&!(row.opt("contextual") instanceof Boolean)){state.mark();continue;}
            boolean remembered=Boolean.TRUE.equals(row.opt("contextual"));if(remembered&&!memoryAllowed){state.mark();continue;}
            String value=field(row,"text",HISTORY_TEXT,state,true);if(value.isEmpty())continue;
            if(accepted.size()>=HISTORY_MESSAGES||chars+value.length()>HISTORY_LIMIT){state.mark();break;}
            accepted.add(obj("role",role,"content",value));chars+=value.length();contextual|=remembered;
        }
        JSONArray out=new JSONArray();for(int i=accepted.size()-1;i>=0;i--)out.put(accepted.get(i));return new History(out,contextual);
    }
    static Projected project(JSONObject raw,JSONArray rawHistory,boolean memoryAllowed)throws JSONException{
        State state=new State();History recent=history(rawHistory,memoryAllowed,state);
        JSONObject out=obj("version",2,"dismissed_tags",new JSONArray());boolean planIncomplete=false;
        boolean valid=raw!=null&&shape(raw,ROOT_KEYS,state)&&raw.opt("version") instanceof Number&&raw.optDouble("version")==2;
        if(raw!=null&&!valid){state.mark();planIncomplete=raw.has("active_plan");}
        if(valid){
            out.put("dismissed_tags",tags(raw,state));
            if(Boolean.TRUE.equals(raw.opt("context_incomplete")))state.mark();
            planIncomplete=Boolean.TRUE.equals(raw.opt("active_plan_incomplete"));
            if(raw.has("context_incomplete")&&!(raw.opt("context_incomplete") instanceof Boolean))state.mark();
            if(raw.has("active_plan_incomplete")&&!(raw.opt("active_plan_incomplete") instanceof Boolean)){state.mark();planIncomplete=true;}
            boolean explicit=Boolean.TRUE.equals(raw.opt("explicit_selection"));
            if(raw.has("explicit_selection")&&!(raw.opt("explicit_selection") instanceof Boolean))state.mark();
            if(memoryAllowed||explicit){
                String selected=id(raw.has("selected_book_id")?raw.opt("selected_book_id"):"",state,true);
                JSONArray selectedMoments=ids(array(raw,"selected_moment_ids",state,false),8,state,null);Set<String> selectedIds=idSet(selectedMoments);
                out.put("explicit_selection",explicit);out.put("selected_book_id",selected);out.put("selected_moment_ids",selectedMoments);
                if(raw.has("active_plan")){
                    JSONObject value=selected.isEmpty()?null:plan(raw.optJSONObject("active_plan"),selected,state);
                    if(value==null){state.mark();planIncomplete=true;}else{if(planIncomplete)value.put("complete",false);out.put("active_plan",value);planIncomplete|=!value.getBoolean("complete");}
                }
                if(raw.has("active_journal")){
                    JSONObject value=selected.isEmpty()?null:journal(raw.optJSONObject("active_journal"),selected,selectedIds,state);
                    if(value==null)state.mark();else out.put("active_journal",value);
                }
                out.put("authorized_moments",moments(array(raw,"authorized_moments",state,false),selected,selectedIds,state));
            }else if(raw.has("active_plan")||raw.has("active_journal")||raw.optJSONArray("authorized_moments")!=null&&raw.optJSONArray("authorized_moments").length()>0){
                state.mark();planIncomplete|=raw.has("active_plan");
            }
        }
        if(planIncomplete){out.put("active_plan_incomplete",true);state.mark();}
        if(state.incomplete)out.put("context_incomplete",true);
        // Do not turn a shortened plan into an apparently complete replacement target.
        if(out.toString().length()>CONTEXT_LIMIT&&out.has("active_plan")){out.remove("active_plan");out.put("active_plan_incomplete",true);out.put("context_incomplete",true);}
        if(out.toString().length()>CONTEXT_LIMIT&&out.has("active_journal")){out.remove("active_journal");out.put("context_incomplete",true);}
        // All remaining arrays and text are independently bounded; fail closed if that contract changes.
        if(out.toString().length()>CONTEXT_LIMIT){out=obj("version",2,"dismissed_tags",out.getJSONArray("dismissed_tags"),"context_incomplete",true);if(planIncomplete||raw!=null&&raw.has("active_plan"))out.put("active_plan_incomplete",true);}
        JSONArray material=out.optJSONArray("authorized_moments");
        boolean contextual=recent.contextual||out.has("active_plan")||out.has("active_journal")||material!=null&&material.length()>0;
        return new Projected(out,recent.messages,contextual);
    }
}
