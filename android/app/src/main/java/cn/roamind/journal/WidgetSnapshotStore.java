package cn.roamind.journal;

import android.content.*;
import android.util.Base64;
import java.io.*;
import java.time.LocalDate;
import org.json.*;
import static cn.roamind.journal.Json.*;

/** Native persistence adapter. Every read/write is bound to freshly committed account state. */
final class WidgetSnapshotStore {
    private static final String PREFS="widget-state",KEY="today-snapshot-v1";
    private final Context context;private final WidgetSnapshotState state;private String writingOwner;
    private interface Work<T>{T run()throws Exception;}
    WidgetSnapshotStore(Context context){
        this.context=context.getApplicationContext();SharedPreferences preferences=this.context.getSharedPreferences(PREFS,Context.MODE_PRIVATE);
        state=new WidgetSnapshotState(new WidgetSnapshotState.Storage(){
            public String read(){return preferences.getString(KEY,null);}
            public boolean write(String value)throws Exception{if(writingOwner==null||!writingOwner.equals(NativeOwnerSession.current(WidgetSnapshotStore.this.context)))throw new IOException("账号已变化，本次桌面操作未保存。");return preferences.edit().putString(KEY,value).commit();}
            public void restore(String value){SharedPreferences.Editor edit=preferences.edit();if(value==null)edit.remove(KEY);else edit.putString(KEY,value);edit.apply();}
        });
    }
    private <T>T current(String owner,boolean authenticated,Work<T> work)throws Exception{synchronized(NativeOwnerSession.LOCK){
        if(authenticated)NativeOwnerSession.require(context,owner);else if(owner==null||!owner.equals(NativeOwnerSession.current(context)))throw new IOException("账号已变化，请重试。");
        writingOwner=owner;try{state.activateOwner(owner);return work.run();}finally{writingOwner=null;}
    }}
    static String refreshAction(Context context){return context.getPackageName()+".WIDGET_SNAPSHOT_CHANGED";}
    private void refresh(){
        context.sendBroadcast(new Intent(context,TodayWidgetProvider.class).setAction(refreshAction(context)));
        context.sendBroadcast(new Intent(context,QuickWidgetProvider.class).setAction(refreshAction(context)));
    }
    void activateOwner(String owner)throws Exception{current(owner,false,()->null);refresh();}
    JSONObject sync(String owner,JSONObject payload)throws Exception{JSONObject result=current(owner,true,()->state.sync(owner,payload));if(result.optBoolean("ok"))refresh();return result;}
    JSONObject read(String owner)throws Exception{return current(owner,true,()->state.read(owner));}
    JSONObject binding(String owner,int widgetId,String kind)throws Exception{return current(owner,true,()->state.binding(owner,widgetId,kind));}
    boolean authorize(String owner,int widgetId,String nonce,String kind)throws Exception{return current(owner,true,()->state.authorize(owner,widgetId,nonce,kind));}
    void removeBinding(int widgetId)throws Exception{String owner=NativeOwnerSession.current(context);current(owner,false,()->{state.removeBinding(widgetId);return null;});}
    JSONObject mark(String owner,int widgetId,String nonce,String id,String status,long base,long generation)throws Exception{
        JSONObject result=current(owner,true,()->state.mark(owner,widgetId,nonce,id,status,base,generation,LocalDate.now().toString(),System.currentTimeMillis()));refresh();return result;
    }
    JSONObject readDeltas(String owner)throws Exception{return current(owner,true,()->state.readQueue(owner,"deltas"));}
    JSONObject readInbox(String owner)throws Exception{return current(owner,true,()->state.readQueue(owner,"inbox"));}
    JSONObject ackDeltas(String owner,JSONArray ids)throws Exception{JSONObject result=current(owner,true,()->state.ack(owner,"deltas",ids));refresh();return obj("ok",true,"count",result.getInt("count"));}
    private File mediaFile(JSONObject media,boolean requireFile)throws Exception{
        String name=media.getString("file"),mime=media.getString("mime"),expected=name.endsWith(".jpg")?"image/jpeg":name.endsWith(".png")?"image/png":name.endsWith(".webp")?"image/webp":"";
        if(!name.matches("[0-9a-f-]{36}\\.(?:jpg|png|webp)")||!mime.equals(expected)||!PrivateFileProvider.uri(context,name).toString().equals(media.getString("uri")))throw new IOException("这张照片不是游心保存的本机原件。");
        File file=new File(context.getFilesDir(),name);if(!file.getCanonicalFile().getParentFile().equals(context.getFilesDir().getCanonicalFile()))throw new IOException("照片路径无效。");
        if(requireFile&&(!file.isFile()||file.length()!=media.getLong("size")||file.length()<1||file.length()>WidgetQueuePayload.MAX_PHOTO_BYTES))throw new IOException("本机照片暂时无法读取，请保留快记后重试。");return file;
    }
    JSONObject enqueueCapture(String owner,JSONObject payload)throws Exception{return current(owner,true,()->{
        JSONObject capture=WidgetQueuePayload.capture(payload);if(capture.optJSONObject("media")!=null)mediaFile(capture.getJSONObject("media"),true);
        return state.enqueueCapture(owner,capture);
    });}
    JSONObject ackInbox(String owner,JSONArray ids)throws Exception{return current(owner,true,()->{
        JSONObject result=state.ack(owner,"inbox",ids);JSONArray removed=result.getJSONArray("removed");
        // No original is removed before the durable queue deletion succeeds. A crash can leave an orphan, never lose an unread capture.
        for(int i=0;i<removed.length();i++){JSONObject media=removed.getJSONObject(i).optJSONObject("media");if(media!=null)try{mediaFile(media,false).delete();}catch(Exception ignored){}}
        return obj("ok",true,"count",result.getInt("count"));
    });}
    JSONObject readMedia(String owner,String id,long offset)throws Exception{return current(owner,true,()->{
        WidgetQueuePayload.uuid(obj("id",id),"id");JSONObject capture=state.capture(owner,id),media=capture.optJSONObject("media");if(media==null)throw new IOException("这条快记没有照片原件。");File file=mediaFile(media,true);long size=file.length();if(offset<0||offset>size)throw new IOException("照片读取位置无效。");
        byte[] data=new byte[(int)Math.min(65536,size-offset)];try(RandomAccessFile source=new RandomAccessFile(file,"r")){source.seek(offset);source.readFully(data);}return obj("data",Base64.encodeToString(data,Base64.NO_WRAP),"length",size,"mime",media.getString("mime"));
    });}
}
