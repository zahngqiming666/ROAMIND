package cn.roamind.journal;

import java.io.IOException;
import java.util.*;
import org.json.*;
import static cn.roamind.journal.Json.*;

/** Atomic visible projection and private owner queues. All business merging stays in JS. */
final class WidgetSnapshotState {
    interface Storage {String read()throws Exception;boolean write(String value)throws Exception;void restore(String previous)throws Exception;}
    private final Storage storage;private boolean quarantined;
    WidgetSnapshotState(Storage storage){this.storage=storage;}
    private static JSONObject empty(){return obj("version",2,"active_owner","","snapshot",JSONObject.NULL,"owners",new JSONObject(),"bindings",new JSONObject());}
    private static void checkOwner(String owner)throws IOException{if(owner==null||owner.length()>4096)throw new IOException("桌面记录账号无效。");}
    private JSONObject decode(String raw)throws Exception{
        if(raw==null||raw.isEmpty())return empty();
        if(raw.length()>WidgetQueuePayload.MAX_STATE_LENGTH)throw new IOException("桌面记录暂时无法读取，请保留本机数据并重试。");
        JSONObject value=new JSONObject(raw);Object version=value.opt("version");
        if(!(version instanceof Number)||!(value.opt("active_owner") instanceof String)||!value.has("snapshot"))throw WidgetQueuePayload.invalid();
        String owner=value.getString("active_owner");checkOwner(owner);
        if(((Number)version).doubleValue()==1&&value.length()==3){value.put("version",2).put("owners",new JSONObject()).put("bindings",new JSONObject());}
        else if(((Number)version).doubleValue()!=2||value.length()!=5)throw WidgetQueuePayload.invalid();
        if(!value.isNull("snapshot"))value.put("snapshot",WidgetSnapshotPayload.validate(value.optJSONObject("snapshot"),owner));
        JSONObject owners=value.optJSONObject("owners"),bindings=value.optJSONObject("bindings");
        if(owners==null||owners.length()>WidgetQueuePayload.MAX_OWNERS||bindings==null||bindings.length()>128)throw WidgetQueuePayload.invalid();
        for(Iterator<String> it=owners.keys();it.hasNext();){
            String scope=it.next();checkOwner(scope);if(scope.isEmpty())throw WidgetQueuePayload.invalid();JSONObject q=owners.optJSONObject(scope);
            if(q==null||q.length()!=2)throw WidgetQueuePayload.invalid();
            for(String type:new String[]{"deltas","inbox"}){
                JSONArray rows=q.optJSONArray(type);int cap=type.equals("deltas")?WidgetQueuePayload.MAX_DELTAS:WidgetQueuePayload.MAX_CAPTURES;if(rows==null||rows.length()>cap)throw WidgetQueuePayload.invalid();Set<String> ids=new HashSet<>();JSONArray safe=new JSONArray();
                for(int i=0;i<rows.length();i++){JSONObject row=type.equals("deltas")?WidgetQueuePayload.delta(rows.optJSONObject(i)):WidgetQueuePayload.capture(rows.optJSONObject(i));if(!ids.add(row.getString("id")))throw WidgetQueuePayload.invalid();safe.put(row);}q.put(type,safe);
            }
        }
        for(Iterator<String> it=bindings.keys();it.hasNext();){String key=it.next();JSONObject b=bindings.optJSONObject(key);if(!key.matches("[1-9][0-9]{0,9}")||b==null||b.length()!=3||!(b.opt("owner") instanceof String)||!Arrays.asList("board","quick").contains(b.opt("kind")))throw WidgetQueuePayload.invalid();checkOwner(b.getString("owner"));WidgetQueuePayload.uuid(b,"nonce");}
        return value;
    }
    private JSONObject record(String raw)throws Exception{if(quarantined)throw new IOException("桌面记录尚未安全保存，请重新打开游心后重试。");return decode(raw);}
    private void commit(String previous,JSONObject next)throws Exception{
        String encoded=next.toString();if(encoded.length()>WidgetQueuePayload.MAX_STATE_LENGTH)throw new IOException("桌面小兜已满，请先打开游心收好现有记录，再继续添加。");
        try{if(storage.write(encoded))return;}catch(Exception problem){try{storage.restore(previous);}catch(Exception restore){quarantined=true;}throw new IOException("桌面记录暂未保存，请检查本机空间后重试。",problem);}
        try{storage.restore(previous);}catch(Exception restore){quarantined=true;}throw new IOException("桌面记录暂未保存，请检查本机空间后重试。");
    }
    private void requireOwner(JSONObject state,String owner)throws Exception{if(owner==null||owner.isEmpty()||!owner.equals(state.getString("active_owner")))throw new IOException("账号已变化，请重新打开游心后再试。");}
    private JSONObject queue(JSONObject state,String owner,boolean create)throws Exception{
        JSONObject owners=state.getJSONObject("owners"),q=owners.optJSONObject(owner);if(q!=null)return q;
        q=obj("deltas",new JSONArray(),"inbox",new JSONArray());if(create){if(owners.length()>=WidgetQueuePayload.MAX_OWNERS)throw new IOException("桌面小兜已满，请先进入原账号收好记录。");owners.put(owner,q);}return q;
    }
    synchronized boolean activateOwner(String owner)throws Exception{
        checkOwner(owner);boolean wasQuarantined=quarantined;quarantined=true;String previous=storage.read();JSONObject state=decode(previous);
        if(!wasQuarantined&&owner.equals(state.getString("active_owner"))){quarantined=false;return false;}
        state.put("active_owner",owner).put("snapshot",JSONObject.NULL).put("bindings",new JSONObject());commit(previous,state);quarantined=false;return true;
    }
    synchronized JSONObject sync(String owner,JSONObject payload)throws Exception{
        String previous=storage.read();JSONObject state=record(previous);requireOwner(state,owner);JSONObject safe=WidgetSnapshotPayload.validate(payload,owner);
        if(queue(state,owner,false).getJSONArray("deltas").length()>0)return obj("ok",false,"code","pending_deltas","message","桌面操作正在收好，合并完成后会更新行程。");
        state.put("snapshot",safe);commit(previous,state);return obj("ok",true,"owner",owner,"generated_at",safe.getLong("generated_at"),"trip_id",safe.getString("trip_id"),"item_count",safe.getJSONArray("items").length());
    }
    synchronized JSONObject read(String owner)throws Exception{
        JSONObject state=record(storage.read());boolean active=owner!=null&&!owner.isEmpty()&&owner.equals(state.getString("active_owner"));
        return obj("version",1,"owner",owner==null?"":owner,"active",active,"snapshot",active?state.opt("snapshot"):JSONObject.NULL);
    }
    synchronized JSONObject binding(String owner,int widgetId,String kind)throws Exception{
        if(widgetId<=0||!Arrays.asList("board","quick").contains(kind))throw WidgetQueuePayload.invalid();String previous=storage.read();JSONObject state=record(previous);requireOwner(state,owner);JSONObject bindings=state.getJSONObject("bindings"),binding=bindings.optJSONObject(String.valueOf(widgetId));
        if(binding!=null&&owner.equals(binding.optString("owner"))&&kind.equals(binding.optString("kind")))return binding;
        if(bindings.length()>=128&&!bindings.has(String.valueOf(widgetId)))throw new IOException("桌面控件数量已达上限。");
        binding=obj("owner",owner,"kind",kind,"nonce",UUID.randomUUID().toString());bindings.put(String.valueOf(widgetId),binding);commit(previous,state);return binding;
    }
    private void authorized(JSONObject state,String owner,int widgetId,String nonce,String kind)throws Exception{
        requireOwner(state,owner);JSONObject binding=state.getJSONObject("bindings").optJSONObject(String.valueOf(widgetId));
        if(binding==null||!owner.equals(binding.optString("owner"))||!kind.equals(binding.optString("kind"))||nonce==null||!nonce.equals(binding.optString("nonce")))throw new IOException("桌面控件已更新，请稍后再试。");
    }
    synchronized boolean authorize(String owner,int widgetId,String nonce,String kind)throws Exception{authorized(record(storage.read()),owner,widgetId,nonce,kind);return true;}
    synchronized void removeBinding(int widgetId)throws Exception{String previous=storage.read();JSONObject state=record(previous);if(state.getJSONObject("bindings").remove(String.valueOf(widgetId))!=null)commit(previous,state);}
    synchronized JSONObject mark(String owner,int widgetId,String nonce,String itemId,String status,long expectedUpdated,long snapshotGeneration,String today,long now)throws Exception{
        if(!status.equals("done")&&!status.equals("skipped"))throw WidgetQueuePayload.invalid();String previous=storage.read();JSONObject state=record(previous);authorized(state,owner,widgetId,nonce,"board");JSONObject snapshot=state.optJSONObject("snapshot");
        if(snapshot==null||!today.equals(snapshot.optString("date"))||snapshotGeneration!=snapshot.optLong("generated_at",-1))throw new IOException("打开游心更新今日安排后，就能继续打钩了。");
        JSONArray rows=snapshot.getJSONArray("items");JSONObject row=null;for(int i=0;i<rows.length();i++)if(itemId.equals(rows.getJSONObject(i).getString("id"))){row=rows.getJSONObject(i);break;}
        if(row==null||row.getLong("updated_at")!=expectedUpdated)throw new IOException("这项安排已更新，请稍后再试。");if(row.getString("status").equals(status))return obj("ok",true,"changed",false);
        JSONArray deltas=queue(state,owner,true).getJSONArray("deltas");if(deltas.length()>=WidgetQueuePayload.MAX_DELTAS)throw new IOException("桌面操作已满，请先打开游心收好，再继续打钩。");
        long changed=Math.max(now,expectedUpdated+1);JSONObject delta=WidgetQueuePayload.delta(obj("id",UUID.randomUUID().toString(),"trip_id",row.getString("trip_id"),"item_id",itemId,"day_index",row.getLong("day_index"),"status",status,"base_updated_at",expectedUpdated,"changed_at",changed));
        row.put("status",status).put("updated_at",changed);
        for(String key:new String[]{"next_hard_anchor","wayfinder_next"})if(snapshot.optJSONObject(key)!=null&&itemId.equals(snapshot.getJSONObject(key).optString("id")))snapshot.put(key,JSONObject.NULL);
        deltas.put(delta);state.put("snapshot",WidgetSnapshotPayload.validate(snapshot,owner));commit(previous,state);return obj("ok",true,"changed",true,"id",delta.getString("id"));
    }
    synchronized JSONObject readQueue(String owner,String type)throws Exception{JSONObject state=record(storage.read());requireOwner(state,owner);if(!type.equals("deltas")&&!type.equals("inbox"))throw WidgetQueuePayload.invalid();return obj("owner",owner,"items",queue(state,owner,false).getJSONArray(type));}
    synchronized JSONObject enqueueCapture(String owner,JSONObject payload)throws Exception{
        JSONObject capture=WidgetQueuePayload.capture(payload);String previous=storage.read();JSONObject state=record(previous);requireOwner(state,owner);JSONArray rows=queue(state,owner,true).getJSONArray("inbox");
        for(int i=0;i<rows.length();i++){JSONObject old=rows.getJSONObject(i);if(old.getString("id").equals(capture.getString("id"))){if(!WidgetQueuePayload.same(old,capture))throw new IOException("这条快记编号已有其他内容，请保留草稿并重新打开游心。");return obj("ok",true,"id",old.getString("id"),"created_at",old.getLong("captured_at"));}}
        if(rows.length()>=WidgetQueuePayload.MAX_CAPTURES)throw new IOException("快记小兜已满，请先打开游心收好已有记录，再继续添加。");
        rows.put(capture);commit(previous,state);return obj("ok",true,"id",capture.getString("id"),"created_at",capture.getLong("captured_at"));
    }
    synchronized JSONObject capture(String owner,String id)throws Exception{JSONArray rows=readQueue(owner,"inbox").getJSONArray("items");for(int i=0;i<rows.length();i++)if(id.equals(rows.getJSONObject(i).getString("id")))return rows.getJSONObject(i);throw new IOException("未找到这条本机快记，原记录不会被自动删除。");}
    synchronized JSONObject ack(String owner,String type,JSONArray ids)throws Exception{
        if(!type.equals("deltas")&&!type.equals("inbox"))throw WidgetQueuePayload.invalid();Set<String> remove=WidgetQueuePayload.ackIds(ids,type.equals("deltas")?WidgetQueuePayload.MAX_DELTAS:WidgetQueuePayload.MAX_CAPTURES);
        String previous=storage.read();JSONObject state=record(previous);requireOwner(state,owner);JSONObject q=queue(state,owner,false);JSONArray rows=q.getJSONArray(type),keep=new JSONArray(),removed=new JSONArray();
        for(int i=0;i<rows.length();i++){JSONObject row=rows.getJSONObject(i);if(remove.contains(row.getString("id")))removed.put(row);else keep.put(row);}
        if(removed.length()>0){q.put(type,keep);JSONObject owners=state.getJSONObject("owners");if(q.getJSONArray("deltas").length()==0&&q.getJSONArray("inbox").length()==0)owners.remove(owner);else owners.put(owner,q);commit(previous,state);}
        return obj("ok",true,"count",removed.length(),"removed",removed);
    }
}
