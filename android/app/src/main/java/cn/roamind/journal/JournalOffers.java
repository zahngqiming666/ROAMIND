package cn.roamind.journal;

import static cn.roamind.journal.Json.*;
import android.graphics.drawable.GradientDrawable;
import android.view.*;
import android.widget.*;
import org.json.*;

/** Programme lines in the featured edition lead to their public, read-only descriptions. */
final class JournalOffers {
    static void show(NativeTravel travel,LinearLayout parent){
        MainActivity a=travel.a;JSONObject edition=a.featured.item;
        if(edition==null)return;JSONObject plan=edition.optJSONObject("plan");if(plan==null)return;
        boolean tours=travel.tours;JSONArray items=arr(plan,tours?"routes":"services");
        LinearLayout list=a.box(1);boolean any=false;
        for(int i=0;i<items.length();i++){
            JSONObject offer=items.optJSONObject(i);if(offer==null)continue;
            String name=val(offer,"title"),place=val(offer,"place"),provider=val(offer,"provider");
            String corpus=(name+" "+place+" "+provider+" "+val(offer,"includes"));
            String tags=tours?(corpus.contains("湖")?" 湖畔":" 古镇"):"";
            if((!travel.search.isEmpty()&&!corpus.contains(travel.search))||!travel.categoryMatch(corpus+tags))continue;
            if(tours&&(!travel.depart.isEmpty()||!travel.budget.isEmpty()))continue;
            boolean inn=corpus.contains("客房")||corpus.contains("住宿");
            String poster=tours?(i%2==0?"tour-poster-xizhou":"tour-poster-lake"):(inn?"svc-room":"svc-car");
            FrameLayout card=new FrameLayout(a);card.setBackground(a.bg(a.card,17));card.setClipToOutline(true);
            card.addView(art(a,poster),-1,-1);
            View shade=new View(a);shade.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,new int[]{0x12000000,0x17000000,0xee11241e}));card.addView(shade,-1,-1);
            LinearLayout copy=a.box(1);a.pad(copy,15,0,13);copy.addView(a.text(provider,12,0xfff2d6a3));copy.addView(a.text(name,23,0xfffff7e8));
            String pricing=val(offer,"priceHint");copy.addView(a.text(pricing.isEmpty()?place:place+"   ·   "+pricing,13,0xfff6e6cf));
            card.addView(copy,new FrameLayout.LayoutParams(-1,-2,Gravity.BOTTOM));
            a.visual.clickable(card,"查看"+name,()->detail(a,offer,poster,tours));list.addView(card,-1,a.dp(tours?245:167));a.space(list,10);any=true;
        }
        if(any){travel.sectionTitle(parent,tours?"手账里的旅行社线路":"手账里的在地服务");parent.addView(list);}
    }
    static ImageView art(MainActivity a,String bundled){
        if(a.featured.origin.isEmpty())return a.visual.photo("brand/"+bundled+".webp");
        ImageView photo=new ImageView(a);photo.setScaleType(ImageView.ScaleType.CENTER_CROP);
        if(a.featured.item!=null)a.featured.media.image(a,val(a.featured.item,"cover"),a.featured.origin,a.featured.revision,b->{if(b!=null)photo.setImageBitmap(b);});
        return photo;
    }
    static void detail(MainActivity a,JSONObject offer,String poster,boolean tours){
        LinearLayout body=a.dialogBox();ImageView cover=art(a,poster);body.addView(cover,-1,a.dp(220));
        a.space(body,14);body.addView(a.text(val(offer,"provider"),16,a.ink));body.addView(a.text(val(offer,"place"),14,a.muted));
        if(tours){JSONArray segments=arr(offer,"segments");for(int i=0;i<segments.length();i++){JSONObject s=segments.optJSONObject(i);a.space(body,12);body.addView(a.text(val(s,"when")+"   "+val(s,"where"),16,a.ink));if(!val(s,"note").isEmpty())body.addView(a.text(val(s,"note"),14,a.muted));}}
        else {a.space(body,10);body.addView(a.text(val(offer,"includes"),16,a.ink));body.addView(a.text(val(offer,"duration")+"    "+val(offer,"priceHint"),14,a.muted));}
        new InteriorDialog(a).setTitle(val(offer,"title")).setView(body).setPositiveButton("翻开关联手账",(dlg,which)->a.featured.open(0)).setNegativeButton("返回",null).show();
    }
}
