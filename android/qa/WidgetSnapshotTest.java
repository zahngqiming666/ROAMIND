package cn.roamind.journal;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import org.json.*;
import static cn.roamind.journal.Json.*;

/** Wire, identity and durable-write behavior; no widget UI or itinerary business rules. */
public final class WidgetSnapshotTest {
    interface Check {void run()throws Exception;}
    private static final JSONArray results=new JSONArray();
    private static final String A=WidgetSnapshotPayload.owner("https://api.example.test/v1","user-a",true,false,false,false);
    private static final String B=WidgetSnapshotPayload.owner("https://api.example.test/v1","user-b",true,false,false,false);
    private static void require(boolean value,String message){if(!value)throw new AssertionError(message);}
    private static void run(String name,Check test)throws Exception{test.run();results.put(obj("name",name,"passed",true));}
    private static void reject(Check test,String message)throws Exception{try{test.run();}catch(IOException expected){return;}throw new AssertionError(message);}
    private static JSONObject copy(JSONObject value)throws JSONException{return new JSONObject(value.toString());}
    private static JSONObject item(String id,boolean hard){return obj("id",id,"trip_id","trip-1","day_index",1,"title",hard?"去码头":"随便逛逛","location_name","海边","address","环海路 8 号","node_type",hard?"hard_anchor":"flex_pool","exact_time",hard?"14:00":JSONObject.NULL,"fuzzy_slot",hard?"anytime":"afternoon","status","pending","postponed_from_day",JSONObject.NULL,"updated_at",1000);}
    private static JSONObject snapshot(String owner)throws JSONException{
        JSONObject hard=item("node-1",true),flex=item("node-2",false);flex.put("status","skipped");
        return obj("version",1,"owner",owner,"generated_at",1000,"trip_id","trip-1","trip_title","慢慢走","day_index",1,"city","大理","date","2026-12-10","items",new JSONArray().put(hard).put(flex),"next_hard_anchor",copy(hard),"wayfinder_next",copy(hard),"total_items",2,"truncated",false);
    }
    private static JSONObject empty(String owner)throws JSONException{
        return snapshot(owner).put("trip_id","").put("trip_title","").put("city","").put("day_index",0).put("items",new JSONArray()).put("next_hard_anchor",JSONObject.NULL).put("wayfinder_next",JSONObject.NULL).put("total_items",0);
    }
    private static final class Disk implements WidgetSnapshotState.Storage {
        String cache,durable,privateQueue="private-queue-kept";String failure="";boolean failRestore;int writes,restores;
        public String read(){return cache;}
        public boolean write(String value)throws Exception{
            // SharedPreferences updates the process cache before commit reports disk failure.
            cache=value;writes++;String mode=failure;failure="";
            if(mode.equals("throw"))throw new IOException("synthetic disk exception");if(mode.equals("false"))return false;
            durable=value;return true;
        }
        public void restore(String previous)throws Exception{restores++;cache=previous;if(failRestore)throw new IOException("synthetic restore disk failure");durable=previous;}
        Disk restarted(){Disk next=new Disk();next.cache=durable;next.durable=durable;next.privateQueue=privateQueue;return next;}
    }
    public static void main(String[] args)throws Exception{
        run("native owners use the exact JavaScript tuple and distinguish local demo from signed profiles",()->{
            require(A.equals("[\"https://api.example.test/v1\",\"user-a\",true,false,false]"),"URL escaping changed native owner identity");
            require(WidgetSnapshotPayload.owner("","guest",false,true,true,false).equals("[\"\",\"local-demo\",false,true,true]"),"Demo scope depends on a service identity");
            require(!A.equals(B)&&!A.equals(WidgetSnapshotPayload.owner("https://other.example.test","user-a",true,false,false,false)),"Separate accounts or services share an owner");
            require(WidgetSnapshotPayload.owner("","guest",false,true,false,true).isEmpty()&&WidgetSnapshotPayload.owner("","guest",false,true,false,false).isEmpty(),"Preview or unsigned guest may publish a snapshot");
            require(WidgetSnapshotPayload.owner("x/\"\\\n","u🌿",true,false,false,false).equals("[\"x/\\\"\\\\\\n\",\"u🌿\",true,false,false]"),"Owner escaping differs from JSON.stringify");
        });
        run("valid snapshot values and JS order survive without sorting or status normalization",()->{
            JSONObject raw=snapshot(A);JSONArray rows=raw.getJSONArray("items");raw.put("items",new JSONArray().put(rows.getJSONObject(1)).put(rows.getJSONObject(0)));String before=raw.toString();
            JSONObject safe=WidgetSnapshotPayload.validate(raw,A);
            require(raw.toString().equals(before)&&safe.getJSONArray("items").getJSONObject(0).getString("id").equals("node-2")&&safe.getJSONArray("items").getJSONObject(0).getString("status").equals("skipped"),"Native reordered or changed the JS model");
            require(safe.getString("date").equals("2026-12-10")&&safe.getLong("generated_at")==1000,"Native recomputed date or generation");
        });
        run("no selected trip and a selected trip outside today are valid empty snapshots",()->{
            WidgetSnapshotPayload.validate(empty(A),A);
            JSONObject future=empty(A).put("trip_id","trip-1").put("trip_title","下次出发").put("city","大理");require(WidgetSnapshotPayload.validate(future,A).getInt("day_index")==0,"Inactive selected trip was rejected");
            reject(()->WidgetSnapshotPayload.validate(empty(A).put("city","偷偷带出旧城市"),A),"No-trip snapshot retained private trip data");
            reject(()->WidgetSnapshotPayload.validate(snapshot(A).put("day_index",0),A),"Unscheduled day accepted today's items");
        });
        run("owner spoofing unknown fields and arbitrary media trees are rejected before persistence",()->{
            reject(()->WidgetSnapshotPayload.validate(snapshot(B),A),"Payload owner spoofed current session");
            for(String key:new String[]{"__proto__","prototype","constructor","image","audio","token"}){JSONObject raw=snapshot(A);raw.put(key,obj("private","data:audio/wav;base64,SECRET"));reject(()->WidgetSnapshotPayload.validate(raw,A),"Unknown snapshot field survived: "+key);}
            JSONObject raw=snapshot(A);raw.getJSONArray("items").getJSONObject(0).put("url","https://private.example.test/file");reject(()->WidgetSnapshotPayload.validate(raw,A),"Unknown item attachment survived");
        });
        run("strict numeric enums references and exact-time rules reject malformed wire data",()->{
            Object[][] invalid={{"node_type","hard"},{"status","completed"},{"fuzzy_slot","night"},{"day_index",0},{"day_index",2},{"updated_at","1000"},{"updated_at",-1},{"updated_at",9007199254740992L},{"postponed_from_day",0},{"postponed_from_day",1.5},{"trip_id","other-trip"},{"id","__proto__"},{"exact_time","24:00"},{"exact_time",JSONObject.NULL},{"title",new JSONArray()},{"address","路".repeat(241)}};
            for(Object[] pair:invalid){JSONObject raw=snapshot(A);raw.getJSONArray("items").getJSONObject(0).put((String)pair[0],pair[1]);reject(()->WidgetSnapshotPayload.validate(raw,A),"Invalid item field accepted: "+pair[0]);}
            JSONObject flex=snapshot(A);flex.getJSONArray("items").getJSONObject(1).put("exact_time","");reject(()->WidgetSnapshotPayload.validate(flex,A),"Flex exact_time must be null, not a fixed string");
            for(String key:new String[]{"version","generated_at","day_index"}){JSONObject raw=snapshot(A);raw.put(key,"1");reject(()->WidgetSnapshotPayload.validate(raw,A),"Numeric string was coerced: "+key);}
            reject(()->WidgetSnapshotPayload.validate(snapshot(A).put("date","2026-02-30"),A),"Impossible date accepted");
        });
        run("text caps preserve valid Unicode but reject broken pairs or encoded media",()->{
            JSONObject raw=snapshot(A);raw.put("trip_title","题".repeat(158)+"🌿");require(WidgetSnapshotPayload.validate(raw,A).getString("trip_title").endsWith("🌿"),"Valid Unicode was clipped");
            for(String value:new String[]{"题".repeat(161),"题\ud83c","题\udf3f","data:image/png;base64,SECRET","content://private/recording.wav","sk-synthetic_1234567890123456"}){JSONObject bad=snapshot(A).put("trip_title",value);reject(()->WidgetSnapshotPayload.validate(bad,A),"Unsafe or oversized text accepted");}
        });
        run("complete next references must match a visible lean item and cannot silently differ",()->{
            JSONObject bad=snapshot(A);bad.getJSONObject("next_hard_anchor").put("title","不同内容");reject(()->WidgetSnapshotPayload.validate(bad,A),"Conflicting next item accepted");
            JSONObject outside=snapshot(A).put("next_hard_anchor",item("outside",true));reject(()->WidgetSnapshotPayload.validate(outside,A),"Complete snapshot allowed an absent next item");
            JSONObject duplicate=snapshot(A);duplicate.getJSONArray("items").put(item("node-1",true));duplicate.put("total_items",3);reject(()->WidgetSnapshotPayload.validate(duplicate,A),"Duplicate item IDs accepted");
            JSONObject numbers=snapshot(A);numbers.getJSONArray("items").getJSONObject(0).put("postponed_from_day",1);numbers.getJSONObject("next_hard_anchor").put("postponed_from_day",1L);numbers.getJSONObject("wayfinder_next").put("postponed_from_day",1.0);WidgetSnapshotPayload.validate(numbers,A);
        });
        run("truncation diagnostics permit a complete next item beyond the clipped list",()->{
            JSONObject raw=snapshot(A).put("truncated",true).put("total_items",900);raw.put("next_hard_anchor",item("outside",true));raw.put("wayfinder_next",item("outside",true));JSONObject safe=WidgetSnapshotPayload.validate(raw,A);
            require(safe.getInt("total_items")==900&&safe.getBoolean("truncated")&&safe.getJSONObject("next_hard_anchor").getString("id").equals("outside"),"Truncated snapshot lost a valid next item");
            WidgetSnapshotPayload.validate(snapshot(A).put("truncated",true),A);
            reject(()->WidgetSnapshotPayload.validate(snapshot(A).put("total_items",3),A),"Omitted rows lacked truncation flag");reject(()->WidgetSnapshotPayload.validate(snapshot(A).put("total_items",1),A),"Count smaller than list accepted");
            reject(()->WidgetSnapshotPayload.validate(snapshot(A).put("truncated","true"),A),"String diagnostics were coerced");
        });
        run("512 item and 307200 UTF16 bounds apply without confusing UTF8 bytes",()->{
            JSONObject raw=snapshot(A);JSONArray rows=new JSONArray();for(int i=0;i<512;i++)rows.put(item("node-"+i,false));raw.put("items",rows).put("next_hard_anchor",JSONObject.NULL).put("wayfinder_next",JSONObject.NULL).put("total_items",512);WidgetSnapshotPayload.validate(raw,A);
            rows.put(item("node-512",false));raw.put("total_items",513);reject(()->WidgetSnapshotPayload.validate(raw,A),"More than 512 items accepted");
            rows=new JSONArray();for(int i=0;i<300;i++)rows.put(item("node-"+i,false).put("title","题".repeat(100)).put("location_name","地".repeat(100)).put("address","路".repeat(100)));
            raw.put("items",rows).put("total_items",300);require(raw.toString().length()<WidgetSnapshotPayload.MAX_JSON_LENGTH&&raw.toString().getBytes(StandardCharsets.UTF_8).length>WidgetSnapshotPayload.MAX_JSON_LENGTH,"Fixture does not distinguish UTF16 and UTF8 budgets");WidgetSnapshotPayload.validate(raw,A);
            rows=new JSONArray();for(int i=0;i<512;i++)rows.put(item("node-"+i,false).put("title","题".repeat(160)).put("location_name","地".repeat(160)).put("address","路".repeat(240)));
            raw.put("items",rows).put("total_items",512);require(raw.toString().length()>WidgetSnapshotPayload.MAX_JSON_LENGTH,"Fixture is not oversized");reject(()->WidgetSnapshotPayload.validate(raw,A),"Oversized bounded items escaped total cap");
        });
        run("successful writes survive reconstruction and do not retain mutable source objects",()->{
            Disk disk=new Disk();WidgetSnapshotState state=new WidgetSnapshotState(disk);state.activateOwner(A);JSONObject input=snapshot(A),ack=state.sync(A,input);
            require(ack.getBoolean("ok")&&ack.getInt("item_count")==2&&ack.getString("owner").equals(A),"Durable success ack is incomplete");input.put("trip_title","changed after save");
            WidgetSnapshotState next=new WidgetSnapshotState(disk.restarted());JSONObject read=next.read(A);require(read.getBoolean("active")&&read.getJSONObject("snapshot").getString("trip_title").equals("慢慢走"),"Snapshot did not survive process reconstruction");
            read.getJSONObject("snapshot").put("trip_title","changed after read");require(next.read(A).getJSONObject("snapshot").getString("trip_title").equals("慢慢走"),"Read result aliases persistent state");
            int writes=disk.writes;require(!state.activateOwner(A)&&writes==disk.writes,"Same owner unnecessarily erased visible snapshot");
        });
        run("account switch signout and late requests cannot expose or replace another owner's snapshot",()->{
            Disk disk=new Disk();WidgetSnapshotState state=new WidgetSnapshotState(disk);state.activateOwner(A);state.sync(A,snapshot(A));state.activateOwner(B);
            require(!state.read(A).getBoolean("active")&&state.read(A).isNull("snapshot")&&state.read(B).isNull("snapshot"),"Account switch exposed the previous owner");
            reject(()->state.sync(A,snapshot(A)),"Late old-owner write was accepted");state.sync(B,snapshot(B));state.activateOwner("");
            require(!state.read(B).getBoolean("active")&&state.read(B).isNull("snapshot"),"Signout left a visible private snapshot");
            state.activateOwner(A);require(state.read(A).isNull("snapshot")&&disk.privateQueue.equals("private-queue-kept"),"Reactivation restored stale visible data or deleted a private queue");
        });
        run("false and throwing commits roll back an already-mutated process cache",()->{
            for(String failure:new String[]{"false","throw"}){
                Disk disk=new Disk();WidgetSnapshotState state=new WidgetSnapshotState(disk);state.activateOwner(A);state.sync(A,snapshot(A));String previous=disk.durable;disk.failure=failure;
                reject(()->state.sync(A,snapshot(A).put("trip_title","not committed")),"Failed commit reported success");
                require(disk.restores==1&&previous.equals(disk.cache)&&previous.equals(disk.durable),"Failed write remained in process or durable storage");
                require(new WidgetSnapshotState(disk).read(A).getJSONObject("snapshot").getString("trip_title").equals("慢慢走")&&new WidgetSnapshotState(disk.restarted()).read(A).getJSONObject("snapshot").getString("trip_title").equals("慢慢走"),"A new store observed false success");
                require(disk.privateQueue.equals("private-queue-kept"),"Rollback cleared unrelated queued data");
                state.sync(A,snapshot(A).put("trip_title","retry committed"));require(state.read(A).getJSONObject("snapshot").getString("trip_title").equals("retry committed"),"Retry could not recover after a failed sync");
            }
        });
        run("failed owner activation quarantines reads until a new durable activation",()->{
            Disk disk=new Disk();WidgetSnapshotState state=new WidgetSnapshotState(disk);state.activateOwner(A);state.sync(A,snapshot(A));disk.failure="false";
            reject(()->state.activateOwner(B),"Failed activation reported success");reject(()->state.read(A),"Failed activation left previous snapshot readable");reject(()->state.sync(B,snapshot(B)),"Quarantined new owner could write");
            JSONObject other=new WidgetSnapshotState(disk).read(B);require(!other.getBoolean("active")&&other.isNull("snapshot"),"Reconstructed store exposed previous-owner data to new owner");
            state.activateOwner(B);require(state.read(B).isNull("snapshot")&&state.read(B).getBoolean("active"),"Durable activation could not recover");
        });
        run("restoring cache before a second disk error still never reports uncommitted success",()->{
            Disk disk=new Disk();WidgetSnapshotState state=new WidgetSnapshotState(disk);state.activateOwner(A);state.sync(A,snapshot(A));String previous=disk.cache;disk.failure="false";disk.failRestore=true;
            reject(()->state.sync(A,snapshot(A).put("trip_title","uncommitted")),"Restore failure became successful sync");require(previous.equals(disk.cache),"Restore error retained uncommitted cache");reject(()->state.read(A),"Uncertain persistence was not quarantined");
            disk.failRestore=false;state.activateOwner(A);require(state.read(A).isNull("snapshot"),"Recovery claimed uncertain snapshot was durable");
        });
        run("corrupted stored envelopes fail closed without resetting potentially queued records",()->{
            for(String corrupt:new String[]{"not-json",obj("version","1","active_owner",A,"snapshot",JSONObject.NULL).toString(),obj("version",1,"active_owner",A,"snapshot",snapshot(B)).toString()}){
                Disk disk=new Disk();disk.cache=corrupt;disk.durable=corrupt;WidgetSnapshotState state=new WidgetSnapshotState(disk);
                try{state.read(A);throw new AssertionError("Corrupted persisted data was exposed");}catch(JSONException|IOException expected){}
                try{state.activateOwner(A);throw new AssertionError("Activation erased unreadable durable records");}catch(JSONException|IOException expected){}
                require(corrupt.equals(disk.durable)&&disk.privateQueue.equals("private-queue-kept"),"Unreadable data was silently reset");
            }
        });
        System.out.println(obj("passed",results.length(),"failed",0,"results",results).toString());
    }
}
