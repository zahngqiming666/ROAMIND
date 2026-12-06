package cn.roamind.journal;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import org.json.JSONArray;
import org.json.JSONObject;

public final class ReminderTransferTest {
    private static int passed;
    private static void valid(String text,int version) throws Exception {if(ReminderTransfer.version(text)!=version)throw new AssertionError("wrong transfer version");passed++;}
    private static void invalid(String text) throws Exception {try{ReminderTransfer.version(text);}catch(java.io.IOException expected){passed++;return;}throw new AssertionError("invalid transfer accepted");}
    private static String token(int version,JSONObject value){return "bangtask:v"+version+":"+Base64.getUrlEncoder().withoutPadding().encodeToString(value.toString().getBytes(StandardCharsets.UTF_8));}
    public static void main(String[] args) throws Exception {
        JSONObject fixture=new JSONObject(Files.readString(Path.of(args[0])));
        valid(fixture.getString("single"),1);valid(fixture.getString("batch"),2);
        JSONObject task=fixture.getJSONArray("tasks").getJSONObject(0),batch=new JSONObject().put("v",2).put("items",fixture.getJSONArray("tasks"));
        invalid(token(2,new JSONObject().put("v",2).put("items",new JSONArray())));
        JSONArray many=new JSONArray();for(int i=0;i<51;i++)many.put(task);invalid(token(2,new JSONObject().put("v",2).put("items",many)));
        JSONObject bad=new JSONObject(task.toString()).put("due",0);invalid(token(2,new JSONObject().put("v",2).put("items",new JSONArray().put(task).put(bad))));
        invalid(token(1,new JSONObject(task.toString()).put("title","风".repeat(121))));
        invalid(token(1,new JSONObject(task.toString()).put("due",4102444800001L)));
        invalid(token(1,new JSONObject(task.toString()).put("due","1893456000000")));
        invalid(token(1,new JSONObject(task.toString()).put("location",JSONObject.NULL)));
        invalid(token(1,new JSONObject(task.toString()).put("tripDay","2030-02-30")));
        invalid(token(1,new JSONObject(task.toString()).put("lead",43201)));
        invalid(token(1,new JSONObject(task.toString()).put("durationMinutes",0)));
        invalid(fixture.getString("single")+"\n"+fixture.getString("single"));
        invalid(token(3,batch));invalid(token(2,new JSONObject(batch.toString()).put("v",1)));
        invalid("bangtask:v2:"+"A".repeat(48001));
        JSONObject body=new JSONObject(task.toString()),departure=new JSONObject(task.toString()).put("due",task.getLong("due")-3600000).put("title","出发").put("location","大理站");
        JSONObject returning=new JSONObject(task.toString()).put("due",task.getLong("due")+task.getLong("durationMinutes")*60000L+60000L).put("title","返程").put("location","沙溪");
        JSONObject handshake=new JSONObject().put("v",2).put("kind","ITINERARY").put("charge","FREE").put("items",new JSONArray().put(body)).put("departure",departure).put("return",returning);
        valid(token(2,handshake),2);
        JSONObject stay=new JSONObject(body.toString()).put("tripKind","LOCAL").put("title","逛宽窄巷子").put("location","成都");
        valid(token(2,new JSONObject(handshake.toString()).put("items",new JSONArray().put(stay))),2);
        invalid(token(2,new JSONObject(handshake.toString()).put("charge","PAID")));
        invalid(token(2,new JSONObject(handshake.toString()).put("items",new JSONArray().put(new JSONObject(body.toString()).put("leg","PLAN")))));
        invalid(token(2,new JSONObject(handshake.toString()).put("items",new JSONArray().put(new JSONObject(body.toString()).put("priceCents",68000)))));
        invalid(token(2,new JSONObject().put("v",2).put("kind","ITINERARY").put("charge","FREE").put("items",new JSONArray().put(body))));
        JSONObject localBody=new JSONObject(body.toString()).put("tripKind","LOCAL");
        valid(token(2,new JSONObject().put("v",2).put("kind","ITINERARY").put("charge","FREE").put("items",new JSONArray().put(localBody).put(new JSONObject(localBody.toString()).put("title","街边喝茶")))),2);
        JSONArray longNotes=new JSONArray();for(int i=0;i<5;i++)longNotes.put(new JSONObject(task.toString()).put("notes","风".repeat(3000)));
        invalid(token(2,new JSONObject().put("v",2).put("items",longNotes)));
        JSONObject report=new JSONObject().put("passed",passed).put("failed",0).put("actualSenderTasks",fixture.getJSONArray("tasks").length()).put("scope","Real Java bridge validator and actual JavaScript sender payloads; no Android runtime or receiving app execution.");
        System.out.println(report);
    }
}
