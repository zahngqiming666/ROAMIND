package cn.roamind.journal;
import android.content.BroadcastReceiver;
import java.util.concurrent.*;
final class WidgetWork {
    private static final ExecutorService IO=Executors.newSingleThreadExecutor();
    static void run(BroadcastReceiver.PendingResult pending,Runnable task){IO.execute(()->{try{task.run();}catch(RuntimeException ignored){}finally{pending.finish();}});}
}
