package cn.roamind.journal;

import static cn.roamind.journal.Json.*;
import android.app.Dialog;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.inputmethod.InputMethodManager;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.text.InputFilter;
import android.text.TextUtils;
import android.view.*;
import android.widget.*;
import org.json.JSONObject;
import java.util.List;

/** The shelf and entry sheet share a book's color and stable local identity. */
final class NativeBooks {
    private final MainActivity a;
    private static final String[] COLORS={"paper","ocean","coral","sand","moss"};
    private static final String[] NAMES={"墨灰","湖蓝","游心红","赭黄","苔绿"};
    private static final int[] INKS={0xff464b49,0xff436476,0xffa34436,0xff886943,0xff52684e};
    private static final String[] OBJECTS={"book","lake","lantern","compass","mountain"};
    NativeBooks(MainActivity a){this.a=a;}
    private int index(String color){for(int i=0;i<COLORS.length;i++)if(COLORS[i].equals(color))return i;return 0;}
    private TextView title(String value,int size){TextView t=a.text(value,size,a.ink);t.setTypeface(Typeface.DEFAULT,Typeface.BOLD);return t;}
    private TextView button(String name,String accessibility,Runnable go){
        TextView b=a.text(name,15,0xffffffff);b.setGravity(Gravity.CENTER);b.setTypeface(Typeface.DEFAULT,Typeface.BOLD);
        a.pad(b,15,2,2);b.setMinHeight(a.dp(48));b.setTextColor(a.darkTheme?JournalReader.BG:0xffffffff);b.setBackground(a.bg(a.darkTheme?JournalReader.GOLD:0xff456651,15));a.visual.clickable(b,accessibility,go);return b;
    }
    private void heading(String name,boolean home){
        LinearLayout bar=a.box(0);bar.setGravity(Gravity.CENTER_VERTICAL);bar.addView(title(name,home?27:30),new LinearLayout.LayoutParams(0,-2,1));
        bar.addView(button("＋ 新建手账","新建手账",this::create),-2,-2);a.body.addView(bar);a.space(a.body,16);
    }
    void homeHeader(){heading("最近片刻",true);}
    void shelf(){
        heading("我的手账",false);
        a.featured.tile(a.body,true);
        List<JSONObject> books=a.db.books.list(a.owner);
        if(books.isEmpty()){
            FrameLayout c=cover("我的第一本手账","paper",0,true,"");a.body.addView(c,-1,a.dp(185));
            a.visual.clickable(c,"创建第一本手账",this::create);
            a.space(a.body,14);a.body.addView(a.text("给手账起个名字，就可以往里写、拍照和录音。",15,a.muted));
        }else{
            LinearLayout row=null;
            for(int i=0;i<books.size();i++){
                if(i%2==0){row=a.box(0);a.body.addView(row);a.space(a.body,20);}
                else{View gap=new View(a);row.addView(gap,a.dp(14),1);}
                JSONObject book=books.get(i);LinearLayout slot=a.box(1);row.addView(slot,new LinearLayout.LayoutParams(0,-2,1));
                FrameLayout art=cover(val(book,"title"),val(book,"color"),book.optInt("count"),false,val(book,"cover_file"));
                slot.addView(art,-1,a.dp(a.getResources().getConfiguration().screenWidthDp<350?169:198));
                a.space(slot,6);TextView below=title(val(book,"title"),17);below.setMaxLines(2);below.setEllipsize(TextUtils.TruncateAt.END);slot.addView(below);
                JSONObject itinerary=LocalItinerary.load(a,val(book,"id"));
                slot.addView(a.text(itinerary==null?book.optInt("count")+" 个片刻":arr(LocalItinerary.schedule(itinerary),"entries").length()+" 项行程安排",13,a.muted));
                a.visual.clickable(slot,"打开手账 · "+val(book,"title"),()->open(val(book,"id")));
                if(i%2==0 && i==books.size()-1){row.addView(new View(a),a.dp(14),1);row.addView(new View(a),new LinearLayout.LayoutParams(0,1,1));}
            }
        }
        a.space(a.body,22);a.rule(a.body);a.link(a.body,"查找片刻",()->{a.visual.section="瞬间";a.visual.search();});
        a.link(a.body,"旅程与同行",()->JourneyDesk.open(a));

    }
    private void open(String id){a.visual.activeBook=id;a.visual.section="手账";a.tab="回忆";a.wallLimit=24;a.needle="";a.render();}
    boolean detail(String id){
        JSONObject book=a.db.books.find(a.owner,id);if(book==null)return false;
        TextView back=a.text("‹  全部手账",15,a.muted);back.setGravity(Gravity.CENTER_VERTICAL);back.setMinHeight(a.dp(44));a.body.addView(back);
        a.visual.clickable(back,"返回全部手账",()->{a.visual.activeBook="";a.render();});
        JSONObject itinerary=LocalItinerary.load(a,id);
        List<JSONObject> moments=a.db.list(a.owner,"",id);
        a.link(a.body,"查看本册路线地图",()->new BookRoute(a,val(book,"title"),moments).open());
        if(itinerary!=null)LocalItinerary.display(a,id,itinerary);
        else a.body.addView(cover(val(book,"title"),val(book,"color"),book.optInt("count"),true,val(book,"cover_file")),-1,a.dp(213));
        a.space(a.body,22);LinearLayout tools=a.box(0);tools.setGravity(Gravity.CENTER_VERTICAL);a.body.addView(tools);
        tools.addView(title("本册片刻",23),new LinearLayout.LayoutParams(0,-2,1));
        if(!"viewer".equals(val(book,"role"))) {
            String label=book.optInt("count")==0?"写第一条记录":"写一条记录";
            tools.addView(button(label,label,()->a.selectDock("记录")));
        }
        a.space(a.body,12);
        if(moments.isEmpty())a.body.addView(a.text("这本手账还没有片刻。",15,a.muted));
        else{
            int end=Math.min(moments.size(),a.wallLimit);
            timeline(moments.subList(0,end));
            if(end<moments.size())a.link(a.body,"更多片刻",()->{a.wallLimit+=24;a.render();});
        }
        return true;
    }
    private void timeline(List<JSONObject> moments) {
        String lastDay=null;
        for(JSONObject moment:moments){
            String day=val(moment,"local_date");
            if(!day.equals(lastDay)){
                a.space(a.body,10);
                TextView date=title(day.isEmpty()?"日期未定":day.replace("-"," / "),14);
                date.setLetterSpacing(.04f);date.setTextColor(a.muted);a.body.addView(date);
                lastDay=day;
            }
            String mime=val(moment,"mime"),file=val(moment,"file");
            LinearLayout entry=a.box(0);a.pad(entry,0,12,12);entry.setGravity(Gravity.CENTER_VERTICAL);
            LinearLayout copy=a.box(1);entry.addView(copy,new LinearLayout.LayoutParams(0,-2,1));
            TextView headline=title(a.summary(moment),18);headline.setMaxLines(3);
            headline.setEllipsize(TextUtils.TruncateAt.END);copy.addView(headline);
            String place=val(moment.optJSONObject("place"),"name");
            String type=mime.isEmpty()?"文字":a.kind(mime);
            copy.addView(a.text(place.isEmpty()?type:type+"  ·  "+place,13,a.muted));
            if(!file.isEmpty() && (mime.startsWith("image/")||mime.startsWith("video/"))){
                ImageView preview=new ImageView(a);preview.setScaleType(ImageView.ScaleType.CENTER_CROP);
                preview.setBackground(a.bg(a.card,10));preview.setClipToOutline(true);
                LinearLayout.LayoutParams thumb=new LinearLayout.LayoutParams(a.dp(74),a.dp(64));thumb.leftMargin=a.dp(12);entry.addView(preview,thumb);
                if(mime.startsWith("video/"))NativeVideoPoster.show(a,preview,new java.io.File(a.getFilesDir(),file));
                else preview.setImageBitmap(coverPhoto(a,file,360));
            }
            a.visual.clickable(entry,a.summary(moment),()->a.detail(moment));a.body.addView(entry);a.rule(a.body);
        }
    }
    private FrameLayout cover(String name,String color,int count,boolean wide,String coverFile){
        int idx=index(color);
        FrameLayout sheet=new FrameLayout(a);sheet.setBackground(a.bg(INKS[idx],10));sheet.setClipToOutline(true);
        Bitmap personal=coverPhoto(a,coverFile);
        if(personal!=null){
            ImageView picture=new ImageView(a);picture.setScaleType(ImageView.ScaleType.CENTER_CROP);picture.setImageBitmap(personal);sheet.addView(picture,-1,-1);
            View overlay=new View(a);overlay.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,new int[]{0x04000000,0x08000000,0xd6181712}));sheet.addView(overlay,-1,-1);
        }else{
        sheet.addView(new Cloth(idx),new FrameLayout.LayoutParams(-1,-1));
        ImageView obj=a.visual.photo("travel-icons/"+OBJECTS[idx]+".png");obj.setScaleType(ImageView.ScaleType.FIT_CENTER);
        FrameLayout.LayoutParams mark=new FrameLayout.LayoutParams(a.dp(wide?120:93),a.dp(wide?120:93),Gravity.TOP|Gravity.RIGHT);
        mark.rightMargin=a.dp(wide?17:9);mark.topMargin=a.dp(wide?9:12);sheet.addView(obj,mark);
        }
        LinearLayout type=a.box(1);type.setGravity(Gravity.BOTTOM);
        TextView brand=a.text("游心  /  旅行手账",11,0xfff1e8d9);brand.setLetterSpacing(.11f);type.addView(brand);
        a.space(type,5);TextView heading=a.text(name,wide?29:23,0xfffffaf0);
        heading.setTypeface(Typeface.SERIF,Typeface.BOLD);heading.setMaxLines(wide?2:3);heading.setEllipsize(TextUtils.TruncateAt.END);type.addView(heading);
        if(wide){a.space(type,3);type.addView(a.text(count+" 个片刻",13,0xfff3ede3));}
        FrameLayout.LayoutParams words=new FrameLayout.LayoutParams(-1,-2,Gravity.BOTTOM);
        words.leftMargin=a.dp(wide?25:15);words.rightMargin=a.dp(10);words.bottomMargin=a.dp(wide?16:13);sheet.addView(type,words);
        return sheet;
    }
    static Bitmap coverPhoto(MainActivity a,String file) {return coverPhoto(a,file,960);}
    private static Bitmap coverPhoto(MainActivity a,String file,int bound) {
        if(file.isEmpty())return null;
        java.io.File source=new java.io.File(a.getFilesDir(),file);
        try{
            if(!source.getCanonicalPath().startsWith(a.getFilesDir().getCanonicalPath()+java.io.File.separator)||!source.isFile())return null;
            BitmapFactory.Options options=new BitmapFactory.Options();options.inJustDecodeBounds=true;
            String p=source.getPath();BitmapFactory.decodeFile(p,options);
            int scale=1;while(Math.max(options.outWidth,options.outHeight)/scale>bound)scale*=2;
            options.inJustDecodeBounds=false;options.inSampleSize=scale;return BitmapFactory.decodeFile(p,options);
        }catch(java.io.IOException ignored){return null;}
    }
    private class Cloth extends View {
        private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
        final int variation;
        Cloth(int idx){super(a);variation=idx;setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);}
        @Override protected void onDraw(Canvas c){
            int w=getWidth(),h=getHeight(); Bitmap paper=a.visual.bitmap("textures/paper-scan-grain.jpg");
            if(paper!=null){paint.setColor(0xffffffff);paint.setAlpha(29);c.drawBitmap(paper,null,new Rect(0,0,w,h),paint);}
            // Slender blind-embossed contours curve around the stamped travel illustration.
            float cx=w*.85f,cy=h*.24f;
            paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(Math.max(1,a.dp(1)*.57f));paint.setColor(0x32f8e8c8);
            for(int band=0;band<12;band++){
                float rad=(.13f+band*.061f)*w;Path line=new Path();
                for(int step=0;step<=104;step++){
                    double t=step*Math.PI*2/104;
                    double swell=1+.13*Math.sin(t*3+.6*variation)+.068*Math.cos(t*5+band*.1);
                    float x=cx+(float)(Math.cos(t)*rad*swell),y=cy+(float)(Math.sin(t)*rad*.71*swell);
                    if(step==0)line.moveTo(x,y);else line.lineTo(x,y);
                }
                c.drawPath(line,paint);
            }
            paint.setStyle(Paint.Style.FILL);paint.setColor(0x28000000);c.drawRect(0,0,a.dp(7),h,paint);
            paint.setColor(0x4bffffff);c.drawRect(a.dp(7),0,a.dp(8),h,paint);
        }
    }
    void create(){
        DialogBuilder form=new DialogBuilder();form.show();
    }
    private final class DialogBuilder {
        int choice=2;
        void show(){
            LinearLayout panel=a.box(1);a.pad(panel,22,20,18);
            Dialog d=new Dialog(a);
            d.requestWindowFeature(Window.FEATURE_NO_TITLE);
            panel.setBackground(a.bg(a.paper,18));
            LinearLayout top=a.box(0);top.setGravity(Gravity.CENTER_VERTICAL);
            top.addView(title("新建手账",27),new LinearLayout.LayoutParams(0,-2,1));
            TextView cancel=a.text("取消",15,a.muted);cancel.setMinHeight(a.dp(46));cancel.setGravity(Gravity.CENTER);cancel.setMinWidth(a.dp(48));
            a.visual.clickable(cancel,"取消",d::dismiss);top.addView(cancel);panel.addView(top);a.space(panel,13);
            EditText name=a.field(panel,"手账名称","例如，春天的杭州","",false);
            name.setSingleLine();name.setFilters(new InputFilter[]{new InputFilter.LengthFilter(160)});
            a.space(panel,14);panel.addView(a.text("封面颜色",14,a.muted));a.space(panel,4);
            LinearLayout palette=a.box(0);panel.addView(palette);TextView[] dots=new TextView[COLORS.length];
            for(int i=0;i<COLORS.length;i++){
                final int n=i;TextView dot=a.text("",18,0xffffffff);dot.setGravity(Gravity.CENTER);dot.setMinHeight(a.dp(48));
                GradientDrawable swatch=a.bg(INKS[i],11);
                android.graphics.drawable.InsetDrawable inset=new android.graphics.drawable.InsetDrawable(swatch,a.dp(4));
                dot.setBackground(inset);palette.addView(dot,new LinearLayout.LayoutParams(0,a.dp(48),1));dots[i]=dot;
                a.visual.clickable(dot,"封面 · "+NAMES[i],()->{choice=n;paintChoice(dots);});
            }
            paintChoice(dots);a.space(panel,16);
            ScrollView scrolling=new ScrollView(a);scrolling.addView(panel);
            TextView submit=button("创建手账","创建手账",()->{
                String text=name.getText().toString().trim();
                if(text.isEmpty()){name.setError("请填写手账名称");name.requestFocus();return;}
                String id=a.db.books.create(a.owner,text,COLORS[choice]);d.dismiss();open(id);a.sync(false);
            });
            panel.addView(submit,-1,-2);submit.setEnabled(false);submit.setAlpha(.4f);
            name.addTextChangedListener(new TextWatcher(){
                public void beforeTextChanged(CharSequence s,int st,int n,int after){}
                public void onTextChanged(CharSequence s,int st,int before,int count){boolean ready=!s.toString().trim().isEmpty();submit.setEnabled(ready);submit.setAlpha(ready?1f:.4f);}
                public void afterTextChanged(Editable s){}
            });
            d.setContentView(scrolling);Window w=d.getWindow();w.setBackgroundDrawableResource(android.R.color.transparent);
            w.setGravity(Gravity.BOTTOM);w.setLayout(-1,-2);w.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE|WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE);
            name.setImeOptions(android.view.inputmethod.EditorInfo.IME_ACTION_DONE);
            name.setOnEditorActionListener((v,act,event)->{if(act==android.view.inputmethod.EditorInfo.IME_ACTION_DONE && submit.isEnabled()){submit.performClick();return true;}return false;});
            name.requestFocus();d.show();w.setLayout(-1,-2);
            name.post(()->{if(d.isShowing())((InputMethodManager)a.getSystemService(MainActivity.INPUT_METHOD_SERVICE)).showSoftInput(name,InputMethodManager.SHOW_IMPLICIT);});
        }
        void paintChoice(TextView[] dots){for(int i=0;i<dots.length;i++)if(dots[i]!=null){dots[i].setText(i==choice?"✓":"");dots[i].setSelected(i==choice);}}
    }
}
