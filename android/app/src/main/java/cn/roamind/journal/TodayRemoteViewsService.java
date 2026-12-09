package cn.roamind.journal;
import android.content.*;
import android.widget.*;
import java.time.LocalDate;
import java.util.*;
import org.json.*;
public final class TodayRemoteViewsService extends RemoteViewsService {
    @Override public RemoteViewsFactory onGetViewFactory(Intent intent){return new Factory(getApplicationContext(),intent);}
    private static final class Factory implements RemoteViewsFactory {
        private final Context context;private final int widgetId;private final String owner,nonce;private List<JSONObject> rows=Collections.emptyList();private long generation;
        Factory(Context c,Intent intent){context=c;widgetId=intent.getIntExtra("widget_id",-1);owner=intent.getStringExtra("owner");nonce=intent.getStringExtra("nonce");}
        public void onCreate(){}
        public void onDataSetChanged(){rows=Collections.emptyList();try{WidgetSnapshotStore store=new WidgetSnapshotStore(context);store.authorize(owner,widgetId,nonce,"board");JSONObject snapshot=store.read(owner).optJSONObject("snapshot");if(snapshot!=null&&LocalDate.now().toString().equals(snapshot.optString("date"))){generation=snapshot.getLong("generated_at");rows=WidgetViews.rows(snapshot.getJSONArray("items"));}}catch(Exception ignored){}}
        public void onDestroy(){rows=Collections.emptyList();}
        public int getCount(){return rows.size();}
        public RemoteViews getViewAt(int position){if(position<0||position>=rows.size()||!Objects.equals(owner,NativeOwnerSession.current(context)))return WidgetViews.row(context,null,0);return WidgetViews.row(context,rows.get(position),generation);}
        public RemoteViews getLoadingView(){return WidgetViews.row(context,null,0);}
        public int getViewTypeCount(){return 1;}
        public long getItemId(int position){return position;}
        public boolean hasStableIds(){return false;}
    }
}
