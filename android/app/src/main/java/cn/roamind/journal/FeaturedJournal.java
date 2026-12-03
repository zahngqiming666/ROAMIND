package cn.roamind.journal;

import static cn.roamind.journal.Json.*;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.view.*;
import android.widget.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import org.json.*;

final class FeaturedJournal {
    final MainActivity a;
    final JournalMedia media;
    JSONObject item;
    String origin="", revision="bundle";
    private JSONObject sample;
    private String requested=null;
    private long fetched;
    private long requestId;
    JournalReader reader;
    FeaturedJournal(MainActivity a) {
        this.a=a;media=new JournalMedia(a);
        if(a.showDemoContent()){
            try(InputStream in=a.getAssets().open("journal/edition.json");ByteArrayOutputStream out=new ByteArrayOutputStream()){
                MainActivity.copy(in,out);sample=read(out.toString("UTF-8"));
            }catch(Exception ignored){}
        }
    }
    void refresh(boolean force) {
        String endpoint=a.api!=null?a.api.base:a.allowLocalConnection()?a.prefs.getString("base",a.marketOrigin()):a.marketOrigin();
        long now=android.os.SystemClock.elapsedRealtime();
        if(endpoint.equals(requested)&&(!force||now-fetched<15000))return;
        boolean changed=!endpoint.equals(requested);
        requested=endpoint; fetched=now;long ticket=++requestId;
        if(endpoint.isEmpty()){origin="";revision="bundle";item=sample;return;}
        if(changed){item=null;origin=endpoint;}
        media.workers.execute(()->{
            JSONObject result=null;
            try{result=new Gateway(endpoint,"").get("/travel/featured-journal");}catch(Exception ignored){}
            final JSONObject response=result;
            a.main.post(()->{
                if(a.isDestroyed()||ticket!=requestId||!endpoint.equals(requested))return;
                if(response==null){
                    if(item==null&&sample!=null&&!a.prefs.getBoolean("journal-unpublished:"+endpoint,false)){item=sample;origin="";revision="bundle";}
                }else{
                    item=response.optJSONObject("item");origin=endpoint;revision=response.optString("revision","published");
                    if(item!=null&&(item.optJSONObject("plan")==null||item.optJSONArray("pages")==null))item=null;
                    if(reader!=null&&((reader.origin.equals(endpoint)||reader.origin.isEmpty())&&(item==null||!reader.revision.equals(revision)))){reader.close();a.returnPage=-1;}
                    if(item==null)a.returnPage=-1;
                    a.prefs.edit().putBoolean("journal-unpublished:"+endpoint,item==null).apply();
                }
                if(a.sheet==null&&reader==null&&"回忆".equals(a.tab)&&a.visual.activeBook.isEmpty()){a.render();a.restorePosition();}
            });
        });
    }
    boolean tile(LinearLayout parent,boolean shelf) {
        if(item==null)return false;
        JSONObject edition=item,plan=item.optJSONObject("plan");
        JSONArray pages=arr(item,"pages"); if(plan==null)return false;
        FrameLayout tile=new FrameLayout(a);tile.setBackground(a.bg(0xff243a32,18));tile.setClipToOutline(true);
        ImageView art=new ImageView(a);art.setScaleType(ImageView.ScaleType.CENTER_CROP);tile.addView(art,-1,-1);
        String ref=origin.isEmpty()&&!shelf?"asset:journal/shore.webp":val(item,"cover");
        media.image(a,ref,origin,revision,b->{if(b!=null)art.setImageBitmap(b);});
        View gradient=new View(a);gradient.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,new int[]{0x16081511,0x00000000,0xe70b1814}));
        tile.addView(gradient,-1,-1);
        TextView type=a.text(shelf?"旅行手账":"旅行手账  ·  "+pages.length()+" 页",12,0xfff5e9d3);
        type.setLetterSpacing(.11f);a.pad(type,17,13,0);tile.addView(type,new FrameLayout.LayoutParams(-2,-2,Gravity.TOP));
        LinearLayout caption=a.box(1);a.pad(caption,18,0,17);
        TextView title=a.text(!shelf&&pages.length()>0?val(pages.optJSONObject(0),"title"):val(plan,"title"),28,0xfffff4da);
        caption.addView(title); TextView sub=a.text(join(arr(plan,"destinations"))+"    /    "+(shelf?"翻开手账":val(plan,"title")+"  ·  翻开手账")+"  ›",14,0xffffe9c4);
        caption.addView(sub);tile.addView(caption,new FrameLayout.LayoutParams(-1,-2,Gravity.BOTTOM));
        a.visual.clickable(tile,"翻开手账 · "+val(plan,"title"),()->{if(item==edition)open(0);else a.render();});
        parent.addView(tile,-1,a.dp(shelf?176:222));a.space(parent,17);return true;
    }
    static String join(JSONArray values){StringBuilder s=new StringBuilder();for(int i=0;i<values.length();i++){if(i>0)s.append("  ·  ");s.append(values.optString(i));}return s.toString();}
    void open(int at){
        if(item!=null){if(reader!=null)reader.close();reader=new JournalReader(this,item,origin,revision);reader.open(at);}
    }
    void pause(){if(reader!=null)reader.stop();}
    void close(){if(reader!=null)reader.close();media.workers.shutdownNow();}
}
