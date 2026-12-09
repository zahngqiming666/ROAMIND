package cn.roamind.journal;
import java.io.IOException;
import java.util.*;
import org.json.*;
import static cn.roamind.journal.Json.*;

/** A launcher request is not a pin. Only an authenticated callback can mark it pinned. */
final class WidgetPinState {
    private final WidgetSnapshotState.Storage storage;
    WidgetPinState(WidgetSnapshotState.Storage storage){this.storage=storage;}
    private JSONArray read()throws Exception{String raw=storage.read();if(raw==null||raw.isEmpty())return new JSONArray();if(raw.length()>200000)throw WidgetQueuePayload.invalid();JSONArray rows=new JSONArray(raw);if(rows.length()>32)throw WidgetQueuePayload.invalid();return rows;}
    private void save(String previous,JSONArray value)throws Exception{try{if(storage.write(value.toString()))return;}catch(Exception error){storage.restore(previous);throw new IOException("添加请求暂未保存，请稍后重试。",error);}storage.restore(previous);throw new IOException("添加请求暂未保存，请稍后重试。");}
    private JSONObject match(JSONArray rows,String owner,String id)throws Exception{for(int i=0;i<rows.length();i++){JSONObject row=rows.getJSONObject(i);if(id.equals(row.optString("id"))&&owner.equals(row.optString("owner")))return row;}throw new IOException("这次添加请求已结束，请从设置重新添加。");}
    synchronized JSONObject create(String owner,String kind,long now)throws Exception{
        if(owner==null||owner.isEmpty()||owner.length()>4096||!Arrays.asList("board","quick").contains(kind)||now<0)throw WidgetQueuePayload.invalid();String previous=storage.read();JSONArray old=read(),rows=new JSONArray();
        for(int i=0;i<old.length();i++){JSONObject row=old.getJSONObject(i);if(now-row.optLong("created_at")<7L*86400000)rows.put(row);}
        if(rows.length()>=32)throw new IOException("添加请求较多，请先在桌面查看已有控件，或长按桌面手动添加。");
        JSONObject row=obj("id",UUID.randomUUID().toString(),"nonce",UUID.randomUUID().toString(),"owner",owner,"kind",kind,"created_at",now,"requested",false,"state","requested","widget_id",JSONObject.NULL);rows.put(row);save(previous,rows);return row;
    }
    synchronized JSONObject result(String owner,String id,boolean accepted)throws Exception{String previous=storage.read();JSONArray rows=read();JSONObject row=match(rows,owner,id);if(!row.optString("state").equals("pinned")){row.put("requested",accepted).put("state",accepted?"requested":"failed");save(previous,rows);}return row;}
    synchronized void confirm(String owner,String id,String nonce,String kind,int widgetId)throws Exception{
        String previous=storage.read();JSONArray rows=read();JSONObject row=match(rows,owner,id);
        if(widgetId<=0||nonce==null||!nonce.equals(row.optString("nonce"))||!kind.equals(row.optString("kind")))throw WidgetQueuePayload.invalid();
        row.put("requested",true).put("state","pinned").put("widget_id",widgetId);save(previous,rows);
    }
    synchronized JSONObject get(String owner,String id,long now)throws Exception{
        JSONObject row=match(read(),owner,id);String state=row.getString("state");if(state.equals("requested")&&now-row.getLong("created_at")>=8000)state="unconfirmed";
        return obj("request_id",id,"kind",row.getString("kind"),"requested",row.getBoolean("requested"),"state",state);
    }
    synchronized JSONObject callbackRecord(String owner,String id)throws Exception{return match(read(),owner,id);}
}
