package cn.roamind.journal;
import android.app.*;
import android.appwidget.*;
import android.content.*;
import org.json.*;
import static cn.roamind.journal.Json.*;

final class WidgetPinController {
    private static WidgetPinState state(Context context){SharedPreferences p=context.getSharedPreferences("widget-pin-state",Context.MODE_PRIVATE);return new WidgetPinState(new WidgetSnapshotState.Storage(){public String read(){return p.getString("requests",null);}public boolean write(String value){return p.edit().putString("requests",value).commit();}public void restore(String value){SharedPreferences.Editor e=p.edit();if(value==null)e.remove("requests");else e.putString("requests",value);e.apply();}});}
    private static ComponentName component(Context c,String kind)throws Exception{if(kind.equals("board"))return new ComponentName(c,TodayWidgetProvider.class);if(kind.equals("quick"))return new ComponentName(c,QuickWidgetProvider.class);throw WidgetQueuePayload.invalid();}
    static JSONObject status(Context context,String owner,String requestId)throws Exception{synchronized(NativeOwnerSession.LOCK){
        NativeOwnerSession.require(context,owner);AppWidgetManager manager=AppWidgetManager.getInstance(context);JSONObject result=obj("supported",manager.isRequestPinAppWidgetSupported(),"board_count",manager.getAppWidgetIds(component(context,"board")).length,"quick_count",manager.getAppWidgetIds(component(context,"quick")).length);
        if(requestId!=null&&!requestId.isEmpty()){JSONObject request=state(context).get(owner,requestId,System.currentTimeMillis());for(java.util.Iterator<String> it=request.keys();it.hasNext();){String key=it.next();result.put(key,request.get(key));}}
        return result;
    }}
    static JSONObject request(Activity activity,String owner,String kind)throws Exception{synchronized(NativeOwnerSession.LOCK){
        NativeOwnerSession.require(activity,owner);ComponentName provider=component(activity,kind);AppWidgetManager manager=AppWidgetManager.getInstance(activity);
        if(!manager.isRequestPinAppWidgetSupported())return obj("supported",false,"requested",false,"request_id","","state","failed","message","这款桌面不支持应用内添加。可长按桌面，找到游心的小组件后手动添加。");
        WidgetPinState store=state(activity);JSONObject record=store.create(owner,kind,System.currentTimeMillis());String id=record.getString("id"),nonce=record.getString("nonce");
        Intent callback=WidgetViews.identified(activity,WidgetActionReceiver.class,WidgetViews.action(activity,"PINNED"),"pin/"+id+"/"+nonce).putExtra("request_id",id).putExtra("nonce",nonce).putExtra("owner",owner);
        PendingIntent pending=PendingIntent.getBroadcast(activity,id.hashCode(),callback,WidgetViews.mutable());boolean accepted=false;String message="";
        try{accepted=manager.requestPinAppWidget(provider,null,pending);}catch(RuntimeException unavailable){message="系统暂时没有打开添加窗口。可长按桌面手动添加，或回到游心后重试。";}
        store.result(owner,id,accepted);JSONObject result=store.get(owner,id,System.currentTimeMillis());result.put("supported",true);if(!accepted)result.put("message",message.isEmpty()?"系统没有接受这次添加，可长按桌面手动添加。":message);return result;
    }}
    static void complete(Context context,Intent intent)throws Exception{synchronized(NativeOwnerSession.LOCK){
        String owner=intent.getStringExtra("owner"),id=intent.getStringExtra("request_id"),nonce=intent.getStringExtra("nonce");NativeOwnerSession.require(context,owner);WidgetQueuePayload.uuid(obj("id",id),"id");WidgetPinState store=state(context);JSONObject request=store.callbackRecord(owner,id);
        if(nonce==null||!nonce.equals(request.optString("nonce")))throw WidgetQueuePayload.invalid();int widgetId=intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,AppWidgetManager.INVALID_APPWIDGET_ID);AppWidgetProviderInfo info=AppWidgetManager.getInstance(context).getAppWidgetInfo(widgetId);
        if(info==null||!component(context,request.getString("kind")).equals(info.provider))return;
        store.confirm(owner,id,nonce,request.getString("kind"),widgetId);
    }}
}
