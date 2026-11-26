package cn.roamind.journal;

import android.app.AlertDialog;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.util.LruCache;
import android.view.View;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import java.io.IOException;
import java.io.InputStream;
import java.util.Locale;

final class NativeTravelPhoto {
    private static final LruCache<String, Bitmap> cache = new LruCache<String, Bitmap>(12 * 1024 * 1024) {
        @Override protected int sizeOf(String name, Bitmap bitmap) { return bitmap.getAllocationByteCount(); }
    };

    final String file, location, title, description, credit, source, license;
    NativeTravelPhoto(String file, String location, String title, String description, String credit, String source, String license) {
        this.file=file; this.location=location; this.title=title; this.description=description;
        this.credit=credit; this.source=source; this.license=license;
    }
    static final NativeTravelPhoto[] places = {
        new NativeTravelPhoto("images/v13/blue-moon-valley.jpg", "云南 · 丽江", "蓝月谷，山影落入湖中",
                "水面的一抹蓝绿，向上是深色的林木，再远处是玉龙山脉。沿着画面把目光从水边移向山脊。", "Liuxingy",
                "https://commons.wikimedia.org/wiki/File:丽江玉龙蓝月谷_04.jpg","4.0"),
        new NativeTravelPhoto("images/v13/shaxi-old-town.jpg", "云南 · 剑川", "在沙溪，沿屋脊看过去",
                "晴空下的沙溪古镇，屋檐的线条一道接着一道。土墙的暖色和天空的蓝，把同一条街分出了层次。", "Matthieu Lelievre",
                "https://commons.wikimedia.org/wiki/File:Shaxi,_Yunnan,_China.jpg","2.0"),
        new NativeTravelPhoto("images/v12/yuanyang-terraces.jpg", "云南 · 元阳", "梯田里有另一片天空",
                "箐口的水田随山势展开。看得见水面，也看得见田埂把倒影分成细小的形状。", "Chensiyuan",
                "https://commons.wikimedia.org/wiki/File:1_yuanyang_rice_terrace_qingkou_2012b.jpg","4.0"),
        new NativeTravelPhoto("images/v12/songzanlin-monastery.jpg", "云南 · 香格里拉", "从湖岸望向松赞林寺",
                "寺院、山坡与湖面收入同一幅画面。岸上的建筑在水中有了第二道轮廓。", "Chensiyuan",
                "https://commons.wikimedia.org/wiki/File:1_songzanlin_monastery_yunnan_2018.jpg","4.0")
    };

    static ImageView image(MainActivity a,String name,String label,int width,int height,int radius) {
        ImageView view=new ImageView(a);
        view.setScaleType(ImageView.ScaleType.CENTER_CROP);
        view.setBackground(a.bg(a.card,radius));
        view.setClipToOutline(true);
        view.setContentDescription(label);
        String file=name.startsWith("/")?name.substring(1):name;
        if (!file.matches("images/[A-Za-z0-9_./-]+") || file.contains("..")) return view;
        int targetW=Math.min(1440,Math.max(220,width)), targetH=Math.min(1440,Math.max(220,height));
        String key=file+":"+targetW+"x"+targetH;
        Bitmap bitmap=cache.get(key);
        if(bitmap==null) {
            BitmapFactory.Options opt=new BitmapFactory.Options();opt.inJustDecodeBounds=true;
            try(InputStream bounds=a.getAssets().open(file)) { BitmapFactory.decodeStream(bounds,null,opt); }
            catch(IOException ignored){return view;}
            opt.inJustDecodeBounds=false;opt.inSampleSize=1;
            while(opt.outWidth/(2*opt.inSampleSize)>=targetW && opt.outHeight/(2*opt.inSampleSize)>=targetH) opt.inSampleSize*=2;
            opt.inPreferredConfig=Bitmap.Config.RGB_565;
            try(InputStream stream=a.getAssets().open(file)) { bitmap=BitmapFactory.decodeStream(stream,null,opt); }
            catch(IOException ignored){return view;}
            if(bitmap!=null)cache.put(key,bitmap);
        }
        if(bitmap!=null){
            view.setImageBitmap(bitmap);
            if(file.endsWith("/blue-moon-valley.jpg")){
                // The shore is in the bottom quarter of this portrait original.
                view.addOnLayoutChangeListener((v,left,top,right,bottom,oldLeft,oldTop,oldRight,oldBottom)->{
                    if(view.getScaleType()==ImageView.ScaleType.FIT_CENTER)return;
                    int w=right-left,h=bottom-top;
                    int iw=view.getDrawable().getIntrinsicWidth(),ih=view.getDrawable().getIntrinsicHeight();
                    if(w<1||h<1||iw<1||ih<1)return;
                    float scale=Math.max((float)w/iw,(float)h/ih);
                    android.graphics.Matrix crop=new android.graphics.Matrix();crop.setScale(scale,scale);
                    crop.postTranslate((w-iw*scale)*.5f,(h-ih*scale)*.97f);
                    view.setScaleType(ImageView.ScaleType.MATRIX);view.setImageMatrix(crop);
                });
            }
        }
        return view;
    }
    boolean matches(String query){return (location+title+description).toLowerCase(Locale.ROOT).contains(query.toLowerCase(Locale.ROOT));}
    void open(MainActivity a) {
        LinearLayout page=a.dialogBox();
        ScrollView scroll=new ScrollView(a);scroll.addView(page);
        int w=a.getResources().getDisplayMetrics().widthPixels;
        ImageView photo=image(a,file,title,w,w,10);photo.setScaleType(ImageView.ScaleType.FIT_CENTER);photo.setAdjustViewBounds(true);
        page.addView(photo,-1,-2);
        a.space(page,12);page.addView(a.text(location,13,a.muted));a.space(page,6);
        page.addView(a.text(description,16,a.ink));a.space(page,18);
        page.addView(a.text("摄影 "+credit+" · Wikimedia Commons · CC BY-SA "+license+" · 列表显示裁切",12,a.muted));
        a.link(page,"摄影原作",()->openUrl(a,source));
        a.link(page,"使用许可",()->openUrl(a,"https://creativecommons.org/licenses/by-sa/"+license+"/"));
        new AlertDialog.Builder(a).setTitle(title).setView(scroll).setPositiveButton("看完了",null).show();
    }
    static void openUrl(MainActivity a,String url){
        try{a.startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(url)));}
        catch(android.content.ActivityNotFoundException error){a.toast("此设备没有可打开链接的应用");}
    }
}
