package cn.roamind.journal;
import android.appwidget.*;
import android.content.*;
import android.os.Bundle;
public final class TodayWidgetProvider extends AppWidgetProvider {
    private void refresh(Context c){AppWidgetManager manager=AppWidgetManager.getInstance(c);for(int id:manager.getAppWidgetIds(new ComponentName(c,TodayWidgetProvider.class)))WidgetViews.board(c,manager,id);}
    @Override public void onReceive(Context c,Intent intent){String action=intent.getAction();if(WidgetSnapshotStore.refreshAction(c).equals(action)||Intent.ACTION_DATE_CHANGED.equals(action)||Intent.ACTION_TIME_CHANGED.equals(action)||Intent.ACTION_TIMEZONE_CHANGED.equals(action)){WidgetWork.run(goAsync(),()->refresh(c));return;}super.onReceive(c,intent);}
    @Override public void onUpdate(Context c,AppWidgetManager manager,int[] ids){WidgetWork.run(goAsync(),()->{for(int id:ids)WidgetViews.board(c,manager,id);});}
    @Override public void onAppWidgetOptionsChanged(Context c,AppWidgetManager manager,int id,Bundle options){WidgetWork.run(goAsync(),()->WidgetViews.board(c,manager,id));}
    @Override public void onDeleted(Context c,int[] ids){WidgetWork.run(goAsync(),()->{WidgetSnapshotStore store=new WidgetSnapshotStore(c);for(int id:ids)try{store.removeBinding(id);}catch(Exception ignored){}});}
}
