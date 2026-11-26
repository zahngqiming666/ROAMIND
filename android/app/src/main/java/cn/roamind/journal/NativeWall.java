package cn.roamind.journal;

import static cn.roamind.journal.Json.*;
import android.graphics.*;
import android.graphics.drawable.*;
import android.os.Build;
import android.text.TextUtils;
import android.view.*;
import android.widget.*;
import android.app.AlertDialog;
import org.json.JSONObject;
import java.io.*;
import java.util.*;

/** Paper, photography and readable live text use the same original material files as the web journal. */
final class NativeWall {
    private final MainActivity a;
    private final Map<String,Bitmap> art=new HashMap<>();
    private Typeface hand;
    String section = "瞬间";
    private final NativeCalendar calendar = new NativeCalendar();
    NativeWall(MainActivity a){this.a=a;}
    void insets(View root){
        if(Build.VERSION.SDK_INT<35)return;
        root.setOnApplyWindowInsetsListener((v,i)->{
            android.graphics.Insets edge=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
            v.setPadding(edge.left,edge.top,edge.right,edge.bottom);
            return i;
        });root.requestApplyInsets();
    }
    Bitmap bitmap(String asset){
        if(!art.containsKey(asset))try(InputStream in=a.getAssets().open(asset)){
            Bitmap b=BitmapFactory.decodeStream(in);art.put(asset,b);
        }catch(IOException ignored){return null;}
        return art.get(asset);
    }
    Typeface handwriting(){
        if(hand==null) try{hand=Typeface.createFromAsset(a.getAssets(),"fonts/LongCang-Regular.ttf");}catch(RuntimeException e){hand=Typeface.SERIF;}
        return hand;
    }
    ImageView photo(String asset){ImageView i=new ImageView(a);i.setImageBitmap(bitmap(asset));i.setScaleType(ImageView.ScaleType.CENTER_CROP);return i;}
    void clickable(View v,String label,Runnable go){v.setFocusable(true);v.setContentDescription(label);v.setOnClickListener(ignored->go.run());}
    void header(LinearLayout dest){
        FrameLayout bar=new FrameLayout(a);dest.addView(bar,-1,a.dp(79));
        ImageView mark=new ImageView(a);mark.setImageResource(R.drawable.roamind_mark);mark.setColorFilter(a.ink);mark.setScaleType(ImageView.ScaleType.FIT_CENTER);
        FrameLayout.LayoutParams pos=new FrameLayout.LayoutParams(a.dp(26),a.dp(26),Gravity.LEFT|Gravity.CENTER_VERTICAL);pos.leftMargin=a.dp(20);bar.addView(mark,pos);
        LinearLayout tabs=a.box(0);tabs.setGravity(Gravity.CENTER);
        String[] assets={"moments","book","calendar"};
        String[] labels={"瞬间","手账","日历"};
        for(int index=0;index<labels.length;index++){
            String label=labels[index];
            boolean selected=section.equals(label);
            FrameLayout tab=new FrameLayout(a);
            LinearLayout glyph=a.box(1);glyph.setGravity(Gravity.CENTER);
            ImageView object=photo("travel-icons/"+assets[index]+".png");
            object.setScaleType(ImageView.ScaleType.FIT_CENTER);
            glyph.addView(object,a.dp(36),a.dp(36));
            TextView t=a.text(label,13,selected?a.ink:a.muted);
            if(selected)t.setTypeface(Typeface.DEFAULT,Typeface.BOLD);
            t.setGravity(Gravity.CENTER);glyph.addView(t);
            tab.addView(glyph,new FrameLayout.LayoutParams(-1,-1));
            if(selected){
                View underline=new View(a);underline.setBackground(a.bg(a.ink,2));
                FrameLayout.LayoutParams rule=new FrameLayout.LayoutParams(a.dp(23),a.dp(2),Gravity.BOTTOM|Gravity.CENTER_HORIZONTAL);
                rule.bottomMargin=a.dp(4);tab.addView(underline,rule);
            }
            clickable(tab,label,()->{section=label;a.needle="";a.wallLimit=24;a.render();});
            tab.setSelected(selected);tabs.addView(tab,a.dp(49),a.dp(76));
        }
        bar.addView(tabs,new FrameLayout.LayoutParams(-2,-1,Gravity.CENTER));
        LinearLayout tools=a.box(0);tools.setGravity(Gravity.CENTER);
        FrameLayout avatar=new FrameLayout(a);ImageView frog=photo("brand/avatar-frog.png");frog.setScaleType(ImageView.ScaleType.FIT_CENTER);
        avatar.addView(frog,new FrameLayout.LayoutParams(a.dp(25),a.dp(25),Gravity.CENTER));
        clickable(avatar,a.owner.equals("guest")?"设置":"我的",a::settings);tools.addView(avatar,a.dp(40),a.dp(48));
        FrameLayout ask=new FrameLayout(a);ask.addView(new ToolIcon(a,"问游心",a.ink),new FrameLayout.LayoutParams(a.dp(21),a.dp(21),Gravity.CENTER));clickable(ask,"问游心",a::assistant);tools.addView(ask,a.dp(38),a.dp(48));
        FrameLayout.LayoutParams end=new FrameLayout.LayoutParams(-2,-1,Gravity.RIGHT);end.rightMargin=a.dp(5);bar.addView(tools,end);
    }
    void archive(){
        final List<JSONObject> records=a.db.list(a.owner,a.needle);
        if(section.equals("日历")){calendar.show(a,records);return;}
        boolean books=section.equals("手账");
        if(books){
            TextView title=a.text("我的手账",30,a.ink);title.setTypeface(Typeface.SERIF);a.body.addView(title);
            LinearLayout actions=a.box(0);a.body.addView(actions);
            a.action(actions,"查找片刻",false,this::search);a.action(actions,"日历与年度",false,()->ArchiveViews.show(a));
            a.link(a.body,"旅程与同行  ›",()->JourneyDesk.open(a));a.space(a.body,8);
        }else if(!a.needle.isEmpty())a.link(a.body,"清除搜索 · "+a.needle,()->{a.needle="";a.render();});
        JSONObject pending=read(a.db.get(a.owner,"draft","{}"));
        if(!val(pending,"text").isEmpty()||!val(pending,"file").isEmpty()){
            TextView d=a.text("有一段尚未保存的记录。     继续写  ›",14,a.ink);a.pad(d,16,12,12);
            d.setBackground(a.bg(a.darkTheme?a.card:a.col("#F5F5F3"),16));clickable(d,"继续写",this::write);a.body.addView(d);a.space(a.body,16);
        }
        if(records.isEmpty()&&a.needle.isEmpty()){empty();return;}
        if(records.isEmpty()){a.body.addView(a.text("没有找到匹配记录",18,a.ink));return;}
        if(books){
            String year="";for(JSONObject row:records.subList(0,Math.min(a.wallLimit,records.size()))){
                String day=val(row,"local_date"), stamp=day.length()>=4?day.substring(0,4):"日期未定";
                if(!stamp.equals(year)){year=stamp;a.space(a.body,18);a.body.addView(a.text(stamp,23,a.ink));}
                a.momentRow(a.body,row);
            }
        }else gallery(a.body,records.subList(0,Math.min(a.wallLimit,records.size())));
        if(records.size()>a.wallLimit)a.link(a.body,"查看更多片刻",()->{a.wallLimit+=24;a.render();});
        else {a.space(a.body,22);TextView end=a.text("这些是目前的全部记录。",12,a.muted);end.setGravity(Gravity.CENTER);a.body.addView(end);}
    }
    void search(){
        LinearLayout p=a.dialogBox();EditText field=a.field(p,"搜索我的记忆","文字、地点、同行者、年份",a.needle,false);
        new AlertDialog.Builder(a).setView(p).setPositiveButton("查找",(d,w)->{a.needle=field.getText().toString().trim();a.wallLimit=24;a.render();}).setNegativeButton("取消",null).show();
    }
    void write(){a.tab="记录";a.render();}
    void empty(){
        a.space(a.body,6);
        FrameLayout cover=new FrameLayout(a);cover.setBackground(a.bg(a.card,19));cover.setClipToOutline(true);
        ImageView shot=photo("images/v13/shaxi-old-town.jpg");cover.addView(shot,new FrameLayout.LayoutParams(-1,-1));
        View shade=new View(a);shade.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,new int[]{0x00000000,0x05000000,0xB91C180F}));cover.addView(shade,new FrameLayout.LayoutParams(-1,-1));
        LinearLayout label=a.box(1);a.pad(label,21,0,17);TextView small=a.text("示例手账　·　沙溪与丽江",12,0xfff1ede3),headline=a.text("山与水之间",33,-1);
        headline.setTypeface(Typeface.SERIF);label.addView(small);label.addView(headline);
        cover.addView(label,new FrameLayout.LayoutParams(-2,-2,Gravity.BOTTOM|Gravity.LEFT));
        TextView open=a.text("打开  ↗",14,-1);a.pad(open,14,10,10);open.setBackground(a.bg(0x55333333,24));
        FrameLayout.LayoutParams b=new FrameLayout.LayoutParams(-2,-2,Gravity.BOTTOM|Gravity.RIGHT);b.rightMargin=a.dp(16);b.bottomMargin=a.dp(20);cover.addView(open,b);
        clickable(cover,"打开示例手账",()->NativeExample.open(a));a.body.addView(cover,-1,a.dp(a.getResources().getConfiguration().screenWidthDp<350?176:210));
        a.space(a.body,28);LinearLayout prompt=a.box(1);a.pad(prompt,8,0,0);a.body.addView(prompt);
        TextView title=a.text("从这一刻开始",25,a.ink);title.setTypeface(Typeface.SERIF);prompt.addView(title);a.space(prompt,8);
        prompt.addView(a.text("一张照片，一段声音，或一句话。\n先留下，以后再慢慢整理。",15,a.muted));a.space(prompt,14);
        TextView begin=a.text("记下这一刻  ›",15,a.paper);begin.setGravity(Gravity.CENTER);a.pad(begin,16,8,8);begin.setMinHeight(a.dp(44));begin.setBackground(a.bg(a.ink,24));clickable(begin,"记下这一刻",this::write);prompt.addView(begin,-2,-2);
    }
    void gallery(LinearLayout list,List<JSONObject> rows){
        LinearLayout columns=a.box(0);list.addView(columns);LinearLayout[] wall={a.box(1),a.box(1)};
        for(LinearLayout col:wall){LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,-2,1);lp.setMargins(a.dp(5),0,a.dp(5),0);columns.addView(col,lp);}
        for(int i=0;i<rows.size();i++)addCard(wall[i%2],rows.get(i),i);
    }
    void addCard(LinearLayout column,JSONObject row,int index){
        FrameLayout item=new FrameLayout(a);item.setClipChildren(false);item.setClipToPadding(false);
        column.setClipChildren(false);column.setClipToPadding(false);
        LinearLayout.LayoutParams margin=new LinearLayout.LayoutParams(-1,-2);margin.setMargins(0,a.dp(14),0,a.dp(7));column.addView(item,margin);
        String file=val(row,"file"),mime=val(row,"mime");boolean image=mime.startsWith("image")&&!file.isEmpty();boolean video=mime.startsWith("video")&&!file.isEmpty();LinearLayout content=a.box(1);
        if(video){
            ImageView poster=new ImageView(a);poster.setScaleType(ImageView.ScaleType.CENTER_CROP);
            content.addView(poster,-1,a.dp(148));
            NativeVideoPoster.show(a,poster,new File(a.getFilesDir(),file));
        }
        if(image){
            ImageView pic=new ImageView(a);pic.setScaleType(ImageView.ScaleType.CENTER_CROP);
            BitmapFactory.Options o=new BitmapFactory.Options();String name=new File(a.getFilesDir(),file).getPath();o.inJustDecodeBounds=true;BitmapFactory.decodeFile(name,o);int size=1;while(Math.max(o.outWidth,o.outHeight)/size>760)size*=2;
            o.inSampleSize=size;o.inJustDecodeBounds=false;pic.setImageBitmap(BitmapFactory.decodeFile(name,o));content.addView(pic,-1,a.dp(148+index%3*9));
        }
        FrameLayout slip=new FrameLayout(a);int tint=a.darkTheme?0xffd9c9a5:new int[]{0xfff0db9c,0xffe3d4b6,0xfff4e1b2,0xffdbe0cd}[Math.floorMod(row.optString("id","").hashCode(),4)];
        slip.setMinimumHeight(a.dp(image?76:161+index%3*14));slip.addView(new Paper(a,tint,index),new FrameLayout.LayoutParams(-1,-1));
        LinearLayout copy=a.box(1);a.pad(copy,image?10:15,image?7:22,10);TextView n=a.text(a.summary(row),image?19:24,0xff302c24);n.setTypeface(handwriting());n.setLineSpacing(0,1.03f);n.setMaxLines(image?4:7);n.setEllipsize(TextUtils.TruncateAt.END);
        copy.addView(n);View grow=new View(a);copy.addView(grow,new LinearLayout.LayoutParams(1,0,1));TextView date=a.text(val(row,"local_date").isEmpty()?"日期未定":val(row,"local_date"),11,0xff61594a);copy.addView(date);
        slip.addView(copy,new FrameLayout.LayoutParams(-1,-1));content.addView(slip,-1,-2);item.addView(content,new FrameLayout.LayoutParams(-1,-2));
        item.setRotation(index%2==0?-.9f:.7f);ImageView tape=photo("textures/tape-scan.png");tape.setScaleType(ImageView.ScaleType.FIT_XY);tape.setRotation(-7);
        FrameLayout.LayoutParams t=new FrameLayout.LayoutParams(a.dp(56),a.dp(21),Gravity.TOP|Gravity.CENTER_HORIZONTAL);t.topMargin=-a.dp(9);item.addView(tape,t);
        clickable(item,a.summary(row),()->a.detail(row));
    }
    private final class Paper extends View {
        final int tint,index;final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG|Paint.FILTER_BITMAP_FLAG);
        Paper(MainActivity ctx,int color,int variant){super(ctx);tint=color;index=variant;}
        @Override protected void onDraw(Canvas c){
            int w=getWidth(),h=getHeight();RectF dst=new RectF(0,0,w,h);int layer=c.saveLayer(dst,null);
            c.drawColor(tint);Bitmap grain=bitmap("textures/paper-scan-grain.jpg");
            if(grain!=null){paint.setAlpha(115);paint.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.MULTIPLY));c.drawBitmap(grain,null,dst,paint);paint.setXfermode(null);paint.setAlpha(255);}
            Bitmap edge=bitmap(index%3==0?"textures/paper-scan-edge-worn.png":"textures/paper-scan-edge-fresh.png");
            if(edge!=null){paint.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.DST_IN));c.drawBitmap(edge,null,dst,paint);paint.setXfermode(null);}
            c.restoreToCount(layer);
        }
    }
}
