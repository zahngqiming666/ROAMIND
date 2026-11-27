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

    String shortName(){
        if(file.endsWith("blue-moon-valley.jpg"))return "蓝月谷";
        if(file.endsWith("shaxi-old-town.jpg"))return "沙溪古镇";
        if(file.endsWith("yuanyang-terraces.jpg"))return "元阳梯田";
        return "松赞林寺";
    }
    static CatalogueCover.Picture image(MainActivity a,String name,String label,int width,int height,int radius) {
        CatalogueCover.Picture view=new CatalogueCover.Picture(a);
        view.setScaleType(ImageView.ScaleType.CENTER_CROP);
        view.setBackground(a.bg(a.card,radius));
        view.setClipToOutline(true);
        view.setContentDescription(label);
        String file=name.startsWith("/")?name.substring(1):name;
        boolean bundled=file.matches("images/[A-Za-z0-9_./-]+") && !file.contains("..");
        int targetW=Math.min(1440,Math.max(220,width)), targetH=Math.min(1440,Math.max(220,height));
        if(!bundled){CatalogueCover.load(a,view,name,targetW,targetH);return view;}
        String key=file+":"+targetW+"x"+targetH;
        Bitmap bitmap=cache.get(key);
        if(bitmap==null) {
            BitmapFactory.Options opt=new BitmapFactory.Options();opt.inJustDecodeBounds=true;
            try(InputStream bounds=a.getAssets().open(file)) { BitmapFactory.decodeStream(bounds,null,opt); }
            catch(IOException ignored){CatalogueCover.load(a,view,name,targetW,targetH);return view;}
            opt.inJustDecodeBounds=false;opt.inSampleSize=1;
            while(opt.outWidth/(2*opt.inSampleSize)>=targetW && opt.outHeight/(2*opt.inSampleSize)>=targetH) opt.inSampleSize*=2;
            opt.inPreferredConfig=Bitmap.Config.RGB_565;
            try(InputStream stream=a.getAssets().open(file)) { bitmap=BitmapFactory.decodeStream(stream,null,opt); }
            catch(IOException ignored){CatalogueCover.load(a,view,name,targetW,targetH);return view;}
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
        android.app.Dialog dialog=new android.app.Dialog(a);
        dialog.requestWindowFeature(android.view.Window.FEATURE_NO_TITLE);
        LinearLayout root=a.box(1);root.setBackgroundColor(a.paper);root.setFitsSystemWindows(true);
        ScrollView scroll=new ScrollView(a);LinearLayout page=a.box(1);scroll.addView(page);
        root.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));
        int w=a.getResources().getDisplayMetrics().widthPixels;
        int h=Math.min(Math.round(w*1.02f),a.getResources().getDisplayMetrics().heightPixels/2);
        android.widget.FrameLayout hero=new android.widget.FrameLayout(a);
        hero.addView(image(a,file,title,w,h,0),-1,-1);page.addView(hero,-1,h);
        android.widget.TextView back=a.text("‹",31,0xFF222322);back.setGravity(android.view.Gravity.CENTER);
        back.setBackground(a.bg(0xF7FFFFFF,24));
        android.widget.FrameLayout.LayoutParams pos=new android.widget.FrameLayout.LayoutParams(a.dp(44),a.dp(44),android.view.Gravity.TOP|android.view.Gravity.START);
        pos.setMargins(a.dp(15),a.dp(14),0,0);hero.addView(back,pos);
        NativeTravel.activate(back,"返回目的地手记",dialog::dismiss);
        LinearLayout copy=a.box(1);a.pad(copy,22,22,20);page.addView(copy);
        copy.addView(a.text(location,14,a.muted));a.space(copy,6);
        android.widget.TextView heading=a.text(title,26,a.ink);
        heading.setTypeface(android.graphics.Typeface.DEFAULT,android.graphics.Typeface.BOLD);
        copy.addView(heading);a.space(copy,15);copy.addView(a.text(description,16,a.ink));a.space(copy,22);
        a.rule(copy);a.space(copy,17);copy.addView(a.text("摄影与授权",17,a.ink));a.space(copy,9);
        copy.addView(a.text(credit+" · Wikimedia Commons · CC BY-SA "+license,14,a.muted));
        a.link(copy,"使用许可",()->openUrl(a,"https://creativecommons.org/licenses/by-sa/"+license+"/"));
        LinearLayout footer=a.box(0);a.pad(footer,18,10,12);footer.setGravity(android.view.Gravity.CENTER_VERTICAL);
        footer.addView(a.text(shortName(),15,a.ink),new LinearLayout.LayoutParams(0,-2,1));
        android.widget.TextView sourceButton=a.text("查看原作",15,0xFFFFFFFF);
        sourceButton.setGravity(android.view.Gravity.CENTER);sourceButton.setBackground(a.bg(0xFF923D36,13));
        NativeTravel.activate(sourceButton,"查看原作",()->openUrl(a,source));
        footer.addView(sourceButton,a.dp(118),a.dp(48));root.addView(footer);
        dialog.setContentView(root);dialog.show();
        android.view.Window win=dialog.getWindow();
        if(win!=null){win.setBackgroundDrawableResource(android.R.color.transparent);win.setLayout(-1,-1);}

    }
    static void openUrl(MainActivity a,String url){
        try{a.startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(url)));}
        catch(android.content.ActivityNotFoundException error){a.toast("此设备没有可打开链接的应用");}
    }
}
