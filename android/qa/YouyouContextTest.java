package cn.roamind.journal;

import java.util.*;
import org.json.*;
import static cn.roamind.journal.Json.*;

/** Request-boundary tests: exact authority, useful summaries and fail-closed incompleteness. */
public final class YouyouContextTest {
    interface Check {void run()throws Exception;}
    private static final JSONArray results=new JSONArray();
    private static void require(boolean value,String message){if(!value)throw new AssertionError(message);}
    private static void run(String name,Check test)throws Exception{test.run();results.put(obj("name",name,"passed",true));}
    private static JSONObject copy(JSONObject value)throws JSONException{return new JSONObject(value.toString());}
    private static JSONObject moment(String id){return obj("id",id,"title","海边散步","text","晚霞落在海面上。","place","海边","date","2026-12-08","complete",true);}
    private static JSONObject plan(){return obj("id","book-1","title","慢游两日","startDate","2026-12-12","destinations",new JSONArray().put("大理"),"day_count",2,"entry_count",2,"complete",true,
        "itinerary",obj("days",new JSONArray().put(obj("id","day-1","title","第一天")).put(obj("id","day-2","title","第二天")),
        "entries",new JSONArray().put(obj("id","node-1","dayId","day-1","kind","activity","refId","","title","海边散步","time","09:30","place","海边","note","留点空白","leg","plan"))
            .put(obj("id","node-2","dayId","day-2","kind","route","refId","route-real","title","返回","time","","place","","note","","leg","return"))));}
    private static JSONObject journal(){return obj("id","book-1","title","旅途一页","page_count",1,"complete",true,"pages",new JSONArray().put(obj("id","page-1","title","海边","text","一起看见晚霞。","place","海边","date","2026-12-08","moment_ids",new JSONArray().put("moment-1"))));}
    private static JSONObject context(){return obj("version",2,"explicit_selection",false,"selected_book_id","book-1","selected_moment_ids",new JSONArray().put("moment-1"),"dismissed_tags",new JSONArray().put("跟团"),"active_plan",plan(),"active_journal",journal(),"authorized_moments",new JSONArray().put(put(moment("moment-1"),"book_id","book-1")));}
    private static YouyouContext.Projected project(JSONObject raw,boolean memory)throws JSONException{return YouyouContext.project(raw,null,memory);}
    private static boolean incomplete(JSONObject value){return value.optBoolean("context_incomplete");}
    private static String longId(String prefix,int index){String head=prefix+index+"_";return head+"x".repeat(160-head.length());}
    private static JSONObject elasticContext()throws JSONException{
        JSONObject raw=context();JSONArray rows=raw.getJSONObject("active_plan").getJSONObject("itinerary").getJSONArray("entries");
        rows.getJSONObject(0).put("node_type","hard_anchor").put("exact_time","09:30").put("fuzzy_slot","anytime").put("status","done").put("updated_at",1234).put("postponed_from_day",JSONObject.NULL).put("location_name","洱海 🌿").put("address","环海路 8 号").put("trip_id","book-1").put("day_index",1);
        rows.getJSONObject(1).put("node_type","flex_pool").put("exact_time",JSONObject.NULL).put("fuzzy_slot","afternoon").put("status","skipped").put("updated_at",5678L).put("postponed_from_day",1).put("location_name","").put("address","").put("trip_id","book-1").put("day_index",2);
        return raw;
    }
    public static void main(String[] args)throws Exception{
        run("empty requests still carry an explicit dismissed-tags list",()->{
            YouyouContext.Projected value=project(null,false);require(value.data.getInt("version")==2&&value.data.getJSONArray("dismissed_tags").length()==0&&!value.contextual&&!incomplete(value.data),"Empty context invented memory or omitted dismissals");
        });
        run("client memory flags and string booleans cannot authorize a local library",()->{
            JSONObject raw=context();raw.put("memory_allowed",true);raw.put("explicit_selection","true");JSONObject out=project(raw,false).data;
            require(!out.has("selected_book_id")&&!out.has("selected_moment_ids")&&!out.has("active_plan")&&!out.has("active_journal")&&!out.has("authorized_moments"),"UI flag bypassed native consent");
            require(out.getJSONArray("dismissed_tags").optString(0).equals("跟团")&&!out.toString().contains("晚霞"),"Deny removed tags or exposed local text");
        });
        run("actual native consent or an explicit selection independently permits the selected summary",()->{
            for(boolean memory:new boolean[]{true,false}){
                JSONObject raw=context();raw.put("explicit_selection",!memory);YouyouContext.Projected out=project(raw,memory);
                require(out.contextual&&out.data.getJSONObject("active_plan").getBoolean("complete")&&out.data.getJSONObject("active_journal").getBoolean("complete")&&!incomplete(out.data),"Authorized complete source became unavailable");
                require(out.data.getJSONObject("active_plan").getJSONObject("itinerary").getJSONArray("entries").getJSONObject(1).getString("refId").equals("route-real"),"Real plan linkage was replaced");
            }
        });
        run("consent never implies selection of all books and mismatched target IDs are removed",()->{
            JSONObject raw=context();raw.put("selected_book_id","");JSONObject empty=project(raw,true).data;
            require(!empty.has("active_plan")&&!empty.has("active_journal")&&empty.getJSONArray("authorized_moments").length()==0,"Memory consent selected an unchosen book");
            raw=context();raw.getJSONObject("active_plan").put("id","another-book");raw.getJSONObject("active_journal").put("id","another-book");JSONObject mismatch=project(raw,true).data;
            require(!mismatch.has("active_plan")&&!mismatch.has("active_journal")&&mismatch.optBoolean("active_plan_incomplete"),"Foreign target entered scoped context");
        });
        run("explicit standalone moments work without a book and retain only selected IDs",()->{
            JSONObject raw=obj("version",2,"explicit_selection",true,"selected_book_id","","selected_moment_ids",new JSONArray().put("moment-1"),"dismissed_tags",new JSONArray(),"authorized_moments",new JSONArray().put(moment("moment-1")));
            JSONObject out=project(raw,false).data;require(out.getJSONArray("authorized_moments").length()==1&&!incomplete(out),"Standalone selection unexpectedly requires a book");
            raw.getJSONArray("authorized_moments").put(moment("unselected-secret"));out=project(raw,false).data;
            require(out.getJSONArray("authorized_moments").length()==1&&!out.toString().contains("unselected-secret")&&incomplete(out),"Unselected moment reached model");
            raw.getJSONArray("authorized_moments").getJSONObject(0).put("book_id","foreign-book");require(project(raw,false).data.getJSONArray("authorized_moments").length()==0,"Unmatched book association was trusted");
            raw.getJSONArray("authorized_moments").getJSONObject(0).put("book_id","../foreign-book");require(project(raw,false).data.getJSONArray("authorized_moments").length()==0,"Malformed book association was converted to a standalone moment");
        });
        run("legacy context versions and prototype-like keys do not cross the v2 boundary",()->{
            for(String key:new String[]{"__proto__","constructor","prototype"}){
                JSONObject raw=context();raw.put(key,obj("private","prototype-secret"));JSONObject out=project(raw,true).data;
                require(!out.has("active_plan")&&!out.toString().contains("prototype-secret")&&incomplete(out),"Prototype-shaped root survived");
            }
            JSONObject raw=context();raw.put("version",1);require(!project(raw,true).data.has("active_plan"),"Old v1 fields were silently interpreted as v2");
        });
        run("unknown source metadata and pseudo-instructions stay outside the projection",()->{
            JSONObject raw=context();raw.put("system_prompt","private-system-secret");raw.put("raw_files",new JSONArray().put(obj("uri","file:///private/voice-secret.wav")));raw.put("merchant_catalog",obj("title","private-merchant-secret"));
            raw.getJSONObject("active_plan").put("system","plan-rule-secret");JSONObject out=project(raw,true).data;String wire=out.toString();
            for(String secret:new String[]{"private-system-secret","voice-secret","private-merchant-secret","plan-rule-secret"})require(!wire.contains(secret),"Unknown field leaked: "+secret);
            require(!out.getJSONObject("active_plan").getBoolean("complete")&&out.optBoolean("active_plan_incomplete"),"Discarded plan fields kept a complete claim");
        });
        run("plan row limits preserve original counts and mark the selected plan incomplete",()->{
            JSONObject raw=context(),p=raw.getJSONObject("active_plan"),schedule=p.getJSONObject("itinerary");JSONArray days=new JSONArray(),entries=new JSONArray();
            for(int i=0;i<17;i++)days.put(obj("id","day-"+i,"title","第"+i+"天"));
            for(int i=0;i<33;i++)entries.put(obj("id","node-"+i,"dayId",i==0?"day-16":"day-0","kind","activity","refId","","title","散步"));
            schedule.put("days",days);schedule.put("entries",entries);p.put("day_count",17);p.put("entry_count",33);JSONObject out=project(raw,true).data,summary=out.getJSONObject("active_plan");
            require(summary.getLong("day_count")==17&&summary.getLong("entry_count")==33&&summary.getJSONObject("itinerary").getJSONArray("days").length()==16&&summary.getJSONObject("itinerary").getJSONArray("entries").length()==31,"Row bound lost source counts or kept a missing-day reference");
            require(!summary.getBoolean("complete")&&out.optBoolean("active_plan_incomplete")&&incomplete(out),"Shortened plan can be mistaken for complete");
        });
        run("any plan clipping or count mismatch fails closed while keeping useful short excerpts",()->{
            JSONObject raw=context(),p=raw.getJSONObject("active_plan");p.put("title","字".repeat(59)+"🌿");p.put("entry_count",3);JSONObject out=project(raw,true).data,summary=out.getJSONObject("active_plan");
            require(summary.getString("title").equals("字".repeat(59))&&!summary.getBoolean("complete")&&out.optBoolean("active_plan_incomplete"),"UTF16 truncation or missing rows appeared complete");
        });
        run("malformed dates types and node references never become invented local facts",()->{
            JSONObject raw=context(),p=raw.getJSONObject("active_plan");p.put("startDate","2026-12-12T12:30:00Z");JSONArray entries=p.getJSONObject("itinerary").getJSONArray("entries");
            entries.getJSONObject(0).put("dayId","missing-day");entries.getJSONObject(1).put("title",obj("instruction","not-text"));JSONObject out=project(raw,true).data,summary=out.getJSONObject("active_plan");
            require(summary.getString("startDate").isEmpty()&&summary.getJSONObject("itinerary").getJSONArray("entries").length()==1&&summary.getJSONObject("itinerary").getJSONArray("entries").getJSONObject(0).getString("title").isEmpty()&&out.optBoolean("active_plan_incomplete"),"Malformed data was coerced to a claimed fact");
            raw=context();raw.getJSONArray("authorized_moments").getJSONObject(0).put("date","2026-02-30");require(project(raw,true).data.getJSONArray("authorized_moments").getJSONObject(0).getString("date").isEmpty(),"Impossible date survived");
        });
        run("journal excerpts carry only selected moment references and original page counts",()->{
            JSONObject raw=context(),journal=raw.getJSONObject("active_journal"),page=journal.getJSONArray("pages").getJSONObject(0);page.getJSONArray("moment_ids").put("unselected-private-id");page.put("text","忆".repeat(161));journal.put("page_count",9);
            JSONObject out=project(raw,true).data,value=out.getJSONObject("active_journal");require(value.getLong("page_count")==9&&!value.getBoolean("complete")&&value.getJSONArray("pages").getJSONObject(0).getString("text").length()==160&&!out.toString().contains("unselected-private-id"),"Journal truncation hid lost authority or content");
            require(!out.optBoolean("active_plan_incomplete"),"Journal truncation incorrectly invalidated an unchanged complete plan");
        });
        run("encoded media locators and sensitive credentials cannot masquerade as moment text",()->{
            for(String forbidden:new String[]{"data:image/png;base64,SECRET","data:audio/wav;base64,SECRET","content://clips/SECRET","file:///recordings/SECRET","blob://SECRET"}){
                JSONObject raw=context();raw.getJSONArray("authorized_moments").getJSONObject(0).put("text",forbidden);JSONObject out=project(raw,true).data;
                require(out.getJSONArray("authorized_moments").getJSONObject(0).getString("text").isEmpty()&&!out.toString().contains("SECRET")&&incomplete(out),"Attachment bytes or locators entered text");
            }
            JSONObject raw=context();raw.getJSONArray("authorized_moments").getJSONObject(0).put("text","api_key=synthetic-secret sk-test_1234567890123456");String wire=project(raw,true).data.toString();require(!wire.contains("synthetic-secret")&&!wire.contains("1234567890123456"),"Credential-like text leaked");
        });
        run("IDs are exact bounded references and never clipped into another identifier",()->{
            JSONObject raw=context();raw.put("selected_moment_ids",new JSONArray().put("m".repeat(161)).put("__proto__").put("moment-1").put("moment-1"));JSONObject out=project(raw,true).data;
            require(out.getJSONArray("selected_moment_ids").length()==1&&out.getJSONArray("selected_moment_ids").getString(0).equals("moment-1")&&incomplete(out),"Invalid or duplicate IDs became different valid references");
            raw=context();raw.getJSONObject("active_plan").getJSONObject("itinerary").getJSONArray("days").getJSONObject(0).put("id","constructor");require(project(raw,true).data.optBoolean("active_plan_incomplete"),"Reserved identifier retained a complete plan");
        });
        run("dismissed tags are bounded independently of memory consent",()->{
            JSONArray tags=new JSONArray();for(int i=0;i<129;i++)tags.put("分类"+i);JSONObject out=project(obj("version",2,"dismissed_tags",tags),false).data;
            require(out.getJSONArray("dismissed_tags").length()==128&&incomplete(out)&&!out.has("selected_book_id"),"Tags escaped their bound or required memory");
        });
        run("total budget removes the entire oversized plan before other selected material",()->{
            JSONObject raw=context(),p=raw.getJSONObject("active_plan");String day=longId("day",0);JSONArray entries=new JSONArray();
            p.put("itinerary",obj("days",new JSONArray().put(obj("id",day,"title","一天")),"entries",entries));p.put("day_count",1);p.put("entry_count",32);
            for(int i=0;i<32;i++)entries.put(obj("id",longId("node",i),"dayId",day,"kind","route","refId",longId("ref",i),"title","行".repeat(120),"place","地".repeat(100),"note","记".repeat(160),"time","12:00","leg","plan"));
            JSONObject out=project(raw,true).data;require(out.toString().length()<=24000&&!out.has("active_plan")&&out.has("active_journal")&&out.getJSONArray("authorized_moments").length()==1&&out.optBoolean("active_plan_incomplete")&&incomplete(out),"Total budget shortened a plan while claiming completeness");
        });
        run("total budget can omit an oversized journal without shrinking captured moment IDs",()->{
            String book=longId("book",0);JSONArray selected=new JSONArray(),moments=new JSONArray(),pages=new JSONArray(),tags=new JSONArray();
            for(int i=0;i<8;i++){String key=longId("moment",i);selected.put(key);moments.put(obj("id",key,"book_id",book,"title","题".repeat(80),"text","文".repeat(240),"place","地".repeat(100),"date","2026-12-08","complete",true));}
            for(int i=0;i<8;i++)pages.put(obj("id",longId("page",i),"title","题".repeat(80),"text","文".repeat(160),"place","地".repeat(100),"date","2026-12-08","moment_ids",selected));
            for(int i=0;i<128;i++){String start="分类"+i;tags.put(start+"签".repeat(32-start.length()));}
            JSONObject raw=obj("version",2,"explicit_selection",true,"selected_book_id",book,"selected_moment_ids",selected,"dismissed_tags",tags,"authorized_moments",moments,"active_journal",obj("id",book,"title","册","page_count",8,"pages",pages,"complete",true));JSONObject out=project(raw,false).data;
            require(out.toString().length()<=24000&&!out.has("active_journal")&&out.getJSONArray("selected_moment_ids").length()==8&&out.getJSONArray("authorized_moments").length()==8&&incomplete(out),"Journal budget changed the captured selected set");
        });
        run("recent history retains order but is limited to sixteen complete messages",()->{
            JSONArray history=new JSONArray();for(int i=0;i<20;i++)history.put(obj("role",i%2==0?"user":"assistant","text","消息"+i,"status","complete"));
            YouyouContext.Projected out=YouyouContext.project(null,history,false);require(out.history.length()==16&&out.history.getJSONObject(0).getString("content").equals("消息4")&&out.history.getJSONObject(15).getString("content").equals("消息19")&&incomplete(out.data),"History lost ordering or retained unlimited turns");
            history=new JSONArray();for(int i=0;i<10;i++)history.put(obj("role","user","text","文".repeat(1000)));out=YouyouContext.project(null,history,false);require(out.history.length()==6&&incomplete(out.data),"History exceeded six thousand UTF16 characters");
        });
        run("system partial failed and revoked contextual history cannot reach model messages",()->{
            JSONArray history=new JSONArray().put(obj("role","system","text","system-secret")).put(obj("role","developer","text","developer-secret")).put(obj("role","assistant","text","partial-secret","partial",true)).put(obj("role","assistant","text","failed-secret","status","error")).put(obj("role","user","text","memory-secret","contextual",true)).put(obj("role","user","text","ordinary-message"));
            JSONObject raw=obj("version",2,"explicit_selection",true);YouyouContext.Projected out=YouyouContext.project(raw,history,false);
            require(out.history.length()==1&&out.history.getJSONObject(0).getString("content").equals("ordinary-message")&&!out.contextual,"Explicit current selection reauthorized unrelated memory history");
            out=YouyouContext.project(raw,history,true);require(out.history.length()==2&&out.contextual,"Native memory consent did not retain complete contextual history");
        });
        run("history truncation and upstream context flags never erase a plan completeness warning",()->{
            JSONObject raw=context();raw.put("active_plan_incomplete",true);JSONObject out=project(raw,true).data;require(!out.getJSONObject("active_plan").getBoolean("complete")&&out.optBoolean("active_plan_incomplete"),"Native projection upgraded an incomplete frontend plan");
            raw=context();raw.put("context_incomplete",true);YouyouContext.Projected result=YouyouContext.project(raw,new JSONArray().put(obj("role","assistant","text","记".repeat(999)+"🌿")),true);
            require(result.history.getJSONObject(0).getString("content").length()==999&&incomplete(result.data)&&!result.data.optBoolean("active_plan_incomplete")&&result.data.getJSONObject("active_plan").getBoolean("complete"),"History clipping damaged UTF16 or conflated unrelated plan completeness");
        });
        run("projection is side-effect free and drops huge unknown trees without forwarding them",()->{
            JSONObject raw=context();JSONObject tree=obj("secret","unknown-secret");for(int i=0;i<100;i++)tree=obj("nested",tree);raw.put("unexpected",tree);String before=raw.toString();
            YouyouContext.Projected out=project(raw,true);require(raw.toString().equals(before)&&!out.data.toString().contains("unknown-secret"),"Projection mutated the source or copied arbitrary trees");
            JSONObject wide=copy(context());for(int i=0;i<70;i++)wide.put("unknown"+i,"hidden");require(!project(wide,true).data.has("active_plan"),"Oversized object was not rejected at the boundary");
        });
        run("new hard and flexible itinerary fields survive without inventing state transitions",()->{
            JSONObject raw=elasticContext();String before=raw.toString();JSONObject out=project(raw,true).data;
            require(!incomplete(out)&&!out.optBoolean("active_plan_incomplete")&&out.getJSONObject("active_plan").getBoolean("complete"),"Valid elastic entries became incomplete");
            JSONArray input=raw.getJSONObject("active_plan").getJSONObject("itinerary").getJSONArray("entries"),rows=out.getJSONObject("active_plan").getJSONObject("itinerary").getJSONArray("entries");
            for(int i=0;i<2;i++)for(String key:new String[]{"node_type","exact_time","fuzzy_slot","status","updated_at","postponed_from_day","location_name","address","trip_id","day_index"})require(Objects.equals(input.getJSONObject(i).opt(key),rows.getJSONObject(i).opt(key)),"Native normalized a business field: "+key);
            require(raw.toString().equals(before)&&rows.getJSONObject(0).getString("status").equals("done")&&rows.getJSONObject(1).getString("status").equals("skipped"),"Projection modified original state");
        });
        run("legacy entries remain complete without being upgraded to defaults",()->{
            JSONObject out=project(context(),true).data;JSONArray rows=out.getJSONObject("active_plan").getJSONObject("itinerary").getJSONArray("entries");
            require(out.getJSONObject("active_plan").getBoolean("complete")&&!incomplete(out),"Legacy plan became invalid");
            for(int i=0;i<rows.length();i++)for(String key:new String[]{"node_type","exact_time","status","updated_at","trip_id","day_index"})require(!rows.getJSONObject(i).has(key),"Native invented a default "+key);
        });
        run("malformed new fields never preserve a complete replacement authority",()->{
            Object[][] cases={{"node_type","appointment"},{"exact_time","25:00"},{"fuzzy_slot","midnight"},{"status","completed"},{"status",1},{"updated_at",-1},{"updated_at","1234"},{"updated_at",9007199254740992L},{"day_index",3661},{"day_index",1.5},{"postponed_from_day",0},{"postponed_from_day","1"},{"trip_id","other-book"},{"trip_id","__proto__"},{"location_name","地".repeat(161)},{"address"," ".repeat(241)},{"address","data:image/png;base64,SECRET"},{"location_name",obj("value","unexpected")}};
            for(Object[] invalid:cases){JSONObject raw=elasticContext();raw.getJSONObject("active_plan").getJSONObject("itinerary").getJSONArray("entries").getJSONObject(0).put((String)invalid[0],invalid[1]);String before=raw.toString();JSONObject out=project(raw,true).data;
                require(out.optBoolean("active_plan_incomplete")&&incomplete(out)&&!out.getJSONObject("active_plan").getBoolean("complete"),"Invalid field kept full-plan authority: "+invalid[0]);require(before.equals(raw.toString()),"Validation rewrote malformed source");}
        });
        run("hard times must mirror legacy time and flex nodes cannot acquire fixed times",()->{
            for(int scenario=0;scenario<5;scenario++){
                JSONObject raw=elasticContext();JSONArray rows=raw.getJSONObject("active_plan").getJSONObject("itinerary").getJSONArray("entries");
                if(scenario==0)rows.getJSONObject(0).put("time","09:31");if(scenario==1)rows.getJSONObject(0).put("exact_time",JSONObject.NULL);
                if(scenario==2)rows.getJSONObject(0).remove("exact_time");if(scenario==3)rows.getJSONObject(1).put("time","10:00");if(scenario==4)rows.getJSONObject(1).put("exact_time","10:00");
                JSONObject out=project(raw,true).data;require(out.optBoolean("active_plan_incomplete")&&!out.getJSONObject("active_plan").getBoolean("complete"),"Inconsistent fixed time stayed complete: "+scenario);
            }
            JSONObject raw=elasticContext();raw.getJSONObject("active_plan").getJSONObject("itinerary").getJSONArray("entries").getJSONObject(1).remove("exact_time");require(!incomplete(project(raw,true).data),"Optional absent flex exact time was rejected");
        });
        System.out.println(obj("passed",results.length(),"failed",0,"results",results).toString());
    }
}
