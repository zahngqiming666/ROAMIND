package cn.roamind.journal;
import android.appwidget.*;
import android.content.*;
import android.os.Bundle;
public final class QuickWidgetProvider extends AppWidgetProvider {
    private void refresh(Context c){AppWidgetManager manager=AppWidgetManager.getInstance(c);for(int id:manager.getAppWidgetIds(new ComponentName(c,QuickWidgetProvider.class)))WidgetViews.quick(c,manager,id);}
    @Override public void onReceive(Context c,Intent intent){if(WidgetSnapshotStore.refreshAction(c).equals(intent.getAction())){WidgetWork.run(goAsync(),()->refresh(c));return;}super.onReceive(c,intent);}
    @Override public void onUpdate(Context c,AppWidgetManager manager,int[] ids){WidgetWork.run(goAsync(),()->{for(int id:ids)WidgetViews.quick(c,manager,id);});}
    @Override public void onAppWidgetOptionsChanged(Context c,AppWidgetManager manager,int id,Bundle options){WidgetWork.run(goAsync(),()->WidgetViews.quick(c,manager,id));}
    @Override public void onDeleted(Context c,int[] ids){WidgetWork.run(goAsync(),()->{WidgetSnapshotStore store=new WidgetSnapshotStore(c);for(int id:ids)try{store.removeBinding(id);}catch(Exception ignored){}});}
}
