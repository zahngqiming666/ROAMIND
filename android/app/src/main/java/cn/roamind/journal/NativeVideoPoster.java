package cn.roamind.journal;

import android.graphics.Bitmap;
import android.media.MediaMetadataRetriever;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.io.File;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Derive time zero from the device-private original. There is no second on-disk copy to leak or orphan. */
final class NativeVideoPoster {
    private static final ExecutorService decoder = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r,"roamind-video-poster"); t.setDaemon(true); return t;
    });
    interface Ready { void finish(boolean success); }
    static void show(MainActivity a, ImageView view, File file) { show(a,view,file,ok -> {}); }
    private static void show(MainActivity a, ImageView view, File file, Ready ready) {
        Object ticket=new Object();
        String owner=a.owner;
        view.setTag(ticket);view.setImageDrawable(null);
        view.setContentDescription("正在读取视频首帧");
        decoder.execute(()->{
            Bitmap frame=decode(a,file);
            a.main.post(()->{
                if (a.isDestroyed() || !owner.equals(a.owner) || view.getTag()!=ticket || !file.isFile()) {
                    if(frame!=null)frame.recycle(); return;
                }
                view.setImageBitmap(frame);
                view.setContentDescription(frame==null?"视频首帧读取失败":"视频首帧");
                ready.finish(frame!=null);
            });
        });
    }

    private static Bitmap decode(MainActivity a,File input) {
        MediaMetadataRetriever r=new MediaMetadataRetriever();
        try {
            if(!input.isFile())return null;
            String p=input.getCanonicalPath();
            if(!p.startsWith(a.getFilesDir().getCanonicalPath()+File.separator)
                    && !p.startsWith(a.getCacheDir().getCanonicalPath()+File.separator))return null;
            r.setDataSource(p);
            int width=Integer.parseInt(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH));
            int height=Integer.parseInt(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT));
            if(width<1 || height<1)return null;
            String rotation=r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION);
            if("90".equals(rotation)||"270".equals(rotation)){int copy=width;width=height;height=copy;}
            double scale=Math.min(1.0,768.0/Math.max(width,height));
            return r.getScaledFrameAtTime(0L,MediaMetadataRetriever.OPTION_CLOSEST,
                    Math.max(1,(int)Math.round(width*scale)),Math.max(1,(int)Math.round(height*scale)));
        } catch(Exception e){return null;}
        finally{try{r.release();}catch(Exception ignored){}}
    }

    static void add(MainActivity a,LinearLayout container,String name,String mime){
        if(name.isEmpty()||!mime.startsWith("video/"))return;
        FrameLayout frame=new FrameLayout(a);
        frame.setBackground(a.bg(a.card,14));frame.setClipToOutline(true);
        ImageView image=new ImageView(a);image.setScaleType(ImageView.ScaleType.CENTER_CROP);
        frame.addView(image,-1,-1);
        TextView play=a.text("▶  播放视频",14,android.graphics.Color.WHITE);a.pad(play,10,4,4);
        play.setBackground(a.bg(0xAA222222,16));
        FrameLayout.LayoutParams label=new FrameLayout.LayoutParams(-2,-2,Gravity.BOTTOM|Gravity.START);
        label.setMargins(a.dp(10),0,0,a.dp(10));frame.addView(play,label);
        frame.setFocusable(true);frame.setContentDescription("播放视频");frame.setOnClickListener(v->a.viewFile(name,mime));
        container.addView(frame,-1,a.dp(148));
        TextView retry=a.link(container,"重新提取视频首帧",()->{});retry.setVisibility(View.GONE);
        Runnable extract=()->{retry.setVisibility(View.GONE);show(a,image,new File(a.getFilesDir(),name),
                success->retry.setVisibility(success?View.GONE:View.VISIBLE));};
        retry.setOnClickListener(v->extract.run());extract.run();
    }
}
