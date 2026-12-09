package cn.roamind.journal;

import android.app.PendingIntent;
import android.appwidget.*;
import android.content.*;
import android.graphics.Paint;
import android.net.Uri;
import android.os.Build;
import android.view.View;
import android.widget.RemoteViews;
import java.time.LocalDate;
import java.util.*;
import org.json.*;

/** RemoteViews formatting only; sorted display groups never rewrite the JS itinerary. */
final class WidgetViews {
    static String action(Context c,String suffix){return c.getPackageName()+".WIDGET_"+suffix;}
    static int mutable(){return PendingIntent.FLAG_UPDATE_CURRENT|(Build.VERSION.SDK_INT>=31?PendingIntent.FLAG_MUTABLE:0);}
    static int immutable(){return PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE;}
    static Intent identified(Context c,Class<?> component,String action,String path){return new Intent(c,component).setAction(action).setData(new Uri.Builder().scheme("roamind-widget").authority("local").appendEncodedPath(path).build());}
    static PendingIntent open(Context c,int widgetId,String owner,JSONObject binding,JSONObject snapshot){
        Intent intent=identified(c,ClientActivity.class,action(c,"OPEN"),"open/"+widgetId+"/"+(binding==null?"none":binding.optString("nonce"))).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP);
        if(binding!=null&&snapshot!=null)intent.putExtra("widget_id",widgetId).putExtra("owner",owner).putExtra("nonce",binding.optString("nonce")).putExtra("trip_id",snapshot.optString("trip_id"));
        return PendingIntent.getActivity(c,widgetId,intent,immutable());
    }
    static void board(Context c,AppWidgetManager manager,int id){
        RemoteViews view=new RemoteViews(c.getPackageName(),R.layout.widget_today);String owner=NativeOwnerSession.current(c);JSONObject binding=null,snapshot=null;
        try{if(!owner.isEmpty()){WidgetSnapshotStore store=new WidgetSnapshotStore(c);binding=store.binding(owner,id,"board");snapshot=store.read(owner).optJSONObject("snapshot");}}catch(Exception ignored){}
        PendingIntent open=open(c,id,owner,binding,snapshot);view.setOnClickPendingIntent(R.id.widget_header,open);view.setOnClickPendingIntent(R.id.widget_empty,open);view.setOnClickPendingIntent(R.id.widget_footer,open);
        boolean current=snapshot!=null&&LocalDate.now().toString().equals(snapshot.optString("date"));
        view.setTextViewText(R.id.widget_trip,snapshot==null?"旅途随心，片刻收好":snapshot.optString("trip_title"));
        if(!current||binding==null){
            view.setViewVisibility(R.id.widget_list,View.GONE);view.setViewVisibility(R.id.widget_empty,View.VISIBLE);view.setTextViewText(R.id.widget_empty,owner.isEmpty()?"打开游心，进入自己的旅行":"打开游心更新今日安排");view.setTextViewText(R.id.widget_next,"");view.setTextViewText(R.id.widget_day,"游心 · 今天");view.setTextViewText(R.id.widget_footer,"把步子放慢一点。");
        }else{
            view.setViewVisibility(R.id.widget_list,View.VISIBLE);view.setViewVisibility(R.id.widget_empty,View.VISIBLE);
            long day=snapshot.optLong("day_index");String city=snapshot.optString("city");view.setTextViewText(R.id.widget_day,day>0?"Day "+day+(city.isEmpty()?"":" · "+city):"游心 · 今天");
            JSONObject next=snapshot.optJSONObject("next_hard_anchor");boolean pendingHard=false;JSONArray items=snapshot.optJSONArray("items");if(items!=null)for(int i=0;i<items.length();i++){JSONObject item=items.optJSONObject(i);if(item!=null&&item.optString("node_type").equals("hard_anchor")&&item.optString("status").equals("pending")){pendingHard=true;break;}}
            view.setTextViewText(R.id.widget_next,next==null?(pendingHard?"打开游心\n更新下一站":"今日无待办硬安排\n随缘慢逛"):next.optString("exact_time")+"\n"+next.optString("title"));
            view.setTextViewText(R.id.widget_empty,day==0?"今天不在这趟行程里\n打开游心看看新的安排":"今天留点空白，随心走走");
            String nonce=binding.optString("nonce");Intent service=identified(c,TodayRemoteViewsService.class,action(c,"ROWS"),"rows/"+id+"/"+nonce).putExtra("widget_id",id).putExtra("owner",owner).putExtra("nonce",nonce);
            view.setRemoteAdapter(R.id.widget_list,service);view.setEmptyView(R.id.widget_list,R.id.widget_empty);
            Intent template=identified(c,WidgetActionReceiver.class,action(c,"STATUS"),"status/"+id+"/"+nonce).putExtra("widget_id",id).putExtra("owner",owner).putExtra("nonce",nonce);
            view.setPendingIntentTemplate(R.id.widget_list,PendingIntent.getBroadcast(c,id,template,mutable()));
            view.setTextViewText(R.id.widget_footer,snapshot.optBoolean("truncated")?"其余安排，在游心里查看":"打钩后，顺手记个片刻吧。");
        }
        manager.updateAppWidget(id,view);if(current&&binding!=null)manager.notifyAppWidgetViewDataChanged(id,R.id.widget_list);
    }
    static void quick(Context c,AppWidgetManager manager,int id){
        RemoteViews view=new RemoteViews(c.getPackageName(),R.layout.widget_quick);String owner=NativeOwnerSession.current(c);JSONObject binding=null;
        try{if(!owner.isEmpty())binding=new WidgetSnapshotStore(c).binding(owner,id,"quick");}catch(Exception ignored){}
        int[] views={R.id.widget_quick_text,R.id.widget_quick_voice,R.id.widget_quick_photo,R.id.widget_quick_wayfinder};String[] modes={"text","voice","photo","wayfinder"};
        for(int i=0;i<modes.length;i++){
            String nonce=binding==null?"none":binding.optString("nonce");Intent intent=identified(c,QuickCaptureActivity.class,action(c,"QUICK"),"quick/"+id+"/"+nonce+"/"+modes[i]).putExtra("mode",modes[i]).putExtra("owner",owner).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);PendingIntent pending=PendingIntent.getActivity(c,id*8+i,intent,immutable());
            view.setOnClickPendingIntent(views[i],pending);
        }
        manager.updateAppWidget(id,view);
    }
    static List<JSONObject> rows(JSONArray input)throws JSONException{
        List<JSONObject> hard=new ArrayList<>(),flex=new ArrayList<>(),skipped=new ArrayList<>();
        for(int i=0;i<input.length();i++){JSONObject row=input.getJSONObject(i);if(row.optString("status").equals("skipped"))skipped.add(row);else if(row.optString("node_type").equals("hard_anchor"))hard.add(row);else flex.add(row);}hard.addAll(flex);hard.addAll(skipped);return hard;
    }
    static RemoteViews row(Context c,JSONObject item,long generation){
        RemoteViews view=new RemoteViews(c.getPackageName(),R.layout.widget_today_row);if(item==null){view.setTextViewText(R.id.widget_row_title,"");view.setViewVisibility(R.id.widget_done,View.INVISIBLE);view.setViewVisibility(R.id.widget_skip,View.INVISIBLE);return view;}
        String status=item.optString("status");boolean done=status.equals("done"),skipped=status.equals("skipped");view.setTextViewText(R.id.widget_done,done?"✓":"○");view.setTextViewText(R.id.widget_row_title,item.optString("title"));view.setTextColor(R.id.widget_row_title,skipped?0x8070856E:0xff284b3b);view.setInt(R.id.widget_row_title,"setPaintFlags",Paint.ANTI_ALIAS_FLAG|(done?Paint.STRIKE_THRU_TEXT_FLAG:0));
        String time=item.optString("node_type").equals("hard_anchor")?item.optString("exact_time"):item.optString("fuzzy_slot");if(time.equals("morning"))time="上午";else if(time.equals("afternoon"))time="下午";else if(time.equals("evening"))time="晚上";else if(time.equals("anytime"))time="随缘";view.setTextViewText(R.id.widget_row_time,time);
        for(boolean tick:new boolean[]{true,false}){Intent fill=new Intent().putExtra("item_id",item.optString("id")).putExtra("status",tick?"done":"skipped").putExtra("base_updated_at",item.optLong("updated_at")).putExtra("snapshot_generated_at",generation);view.setOnClickFillInIntent(tick?R.id.widget_done:R.id.widget_skip,fill);}
        return view;
    }
}
