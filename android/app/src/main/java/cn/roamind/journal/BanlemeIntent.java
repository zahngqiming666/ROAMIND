package cn.roamind.journal;

import android.app.Activity;
import android.content.*;
import android.net.Uri;
import android.provider.CalendarContract;
import org.json.JSONObject;

/** Platform adapter for actual scheme resolution and a single user-visible calendar editor. */
final class BanlemeIntent {
    private static Intent intent(BanlemeDispatch.Request request){
        if(request.target==BanlemeDispatch.Target.BANLEME)return new Intent(Intent.ACTION_VIEW,Uri.parse(request.uri));
        Intent edit=new Intent(Intent.ACTION_INSERT).setDataAndType(CalendarContract.Events.CONTENT_URI,"vnd.android.cursor.dir/event");
        if(!request.title.isEmpty())edit.putExtra(CalendarContract.Events.TITLE,request.title).putExtra(CalendarContract.Events.DESCRIPTION,request.notes).putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME,request.begin);
        return edit;
    }
    private static BanlemeDispatch.Launcher launcher(Activity activity){return new BanlemeDispatch.Launcher(){
        public boolean available(BanlemeDispatch.Request request){return intent(request).resolveActivity(activity.getPackageManager())!=null;}
        public void open(BanlemeDispatch.Request request)throws Exception{
            Intent target=intent(request);if(target.resolveActivity(activity.getPackageManager())==null)throw new BanlemeDispatch.NoHandler();
            try{activity.startActivity(target);}catch(ActivityNotFoundException removed){throw new BanlemeDispatch.NoHandler();}
        }
    };}
    static JSONObject status(Activity activity,BanlemeDispatch.Guard guard)throws Exception{return BanlemeDispatch.status(launcher(activity),guard);}
    static JSONObject open(Activity activity,BanlemeDispatch.Request request,BanlemeDispatch.Guard guard)throws Exception{return BanlemeDispatch.open(request,launcher(activity),guard);}
}
