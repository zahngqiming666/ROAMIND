package cn.roamind.journal;
import android.content.*;
import android.os.*;
import android.widget.Toast;
public final class WidgetActionReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c,Intent intent){
        if(WidgetViews.action(c,"PINNED").equals(intent.getAction())){WidgetWork.run(goAsync(),()->{try{WidgetPinController.complete(c,intent);}catch(Exception ignored){}});return;}
        if(!WidgetViews.action(c,"STATUS").equals(intent.getAction()))return;
        WidgetWork.run(goAsync(),()->{try{
            String owner=intent.getStringExtra("owner"),status=intent.getStringExtra("status");if(status==null)throw WidgetQueuePayload.invalid();
            new WidgetSnapshotStore(c).mark(owner,intent.getIntExtra("widget_id",-1),intent.getStringExtra("nonce"),intent.getStringExtra("item_id"),status,intent.getLongExtra("base_updated_at",-1),intent.getLongExtra("snapshot_generated_at",-1));
            new Handler(Looper.getMainLooper()).post(()->Toast.makeText(c,status.equals("done")?"记好啦，顺手记个片刻？":"随缘跳过，也很好。",Toast.LENGTH_SHORT).show());
        }catch(Exception error){new Handler(Looper.getMainLooper()).post(()->Toast.makeText(c,error.getMessage()==null?"暂未保存，请打开游心后重试。":error.getMessage(),Toast.LENGTH_SHORT).show());}});
    }
}
