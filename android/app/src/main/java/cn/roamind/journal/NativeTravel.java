package cn.roamind.journal;

import static cn.roamind.journal.Json.*;

import android.app.AlertDialog;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Typeface;
import android.view.Gravity;
import android.view.View;
import android.widget.*;
import org.json.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

/** Native layouts of the original November travel and local-service pages. */
final class NativeTravel {
    final MainActivity a;
    final boolean tours;
    final Gateway readApi;
    final LinearLayout page;
    LinearLayout results, sections, categoryBar;
    TextView queryLabel;
    String search="", depart="", budget="";
    String category="全部";
    JSONArray latest=new JSONArray();
    String latestStatus="";
    int request;
    static final String[][] services={
        {"一项在地服务","包车接送、向导、旅拍与妆造"},
        {"从所在的地方出发","围绕酒店、民宿或景区寻找帮助"},
        {"安排其中的一天","保留自己的节奏，补上一段体验"},
        {"规划一整段旅行","目的地、日期与想做的事，一起理清"}
    };

    NativeTravel(MainActivity a) {
        this.a=a;
        tours="跟团".equals(a.tab);
        String saved=a.prefs.getString("base","");
        readApi=a.api!=null?a.api:saved.isEmpty()?null:new Gateway(saved,"");
        page=a.box(1);
    }

    void draw() {
        String label=tours?"跟团旅行":"游心服务";
        LinearLayout bar=a.box(0);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        a.pad(bar,4,0,0);
        ImageView logo=new ImageView(a);
        logo.setImageResource(R.drawable.roamind_mark);
        logo.setScaleType(ImageView.ScaleType.CENTER_INSIDE);
        int pad=a.dp(12);logo.setPadding(pad,pad,pad,pad);
        activate(logo,a.owner.equals("guest")?"设置":"我的",a::settings);
        bar.addView(logo,a.dp(50),a.dp(50));
        TextView center=a.text(label,16,a.ink);center.setGravity(Gravity.CENTER);
        bar.addView(center,new LinearLayout.LayoutParams(0,-2,1));
        icon(bar,"bolt","问游心",a::assistant,48);
        a.body.addView(bar,-1,a.dp(66));
        a.pad(page,14,18,18);a.body.addView(page);
        LinearLayout heading=a.box(0);
        heading.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout intro=a.box(1);
        TextView title=a.text(tours?"跟团":"游心服务",28,a.ink);title.setIncludeFontPadding(false);
        intro.addView(title);
        a.space(intro,12);
        intro.addView(a.text(tours?"去看新的风景，也遇见同行的人。":"旅途中的小事，有人认真回应。",13,a.muted));
        heading.addView(intro,new LinearLayout.LayoutParams(0,-2,1));
        icon(heading,"ticket","行程、报价与售后",()->account(()->NativeOrders.open(a)),44);
        page.addView(heading);
        {
            a.space(page,12);
            LinearLayout filter=a.box(0);filter.setGravity(Gravity.CENTER_VERTICAL);
            a.pad(filter,12,0,0);filter.setBackground(a.bg(surface(),13));
            symbol(filter,"search",22,a.muted);
            queryLabel=a.text(tours?"  目的地、日期与预算":"  搜索住宿、交通或体验",14,a.muted);
            filter.addView(queryLabel,new LinearLayout.LayoutParams(0,-2,1));
            if(tours)filter.addView(a.text("筛选",13,a.ink));
            activate(filter,tours?"筛选跟团线路":"搜索服务",()->{if(tours)filters();else searchServices();});
            page.addView(filter,-1,a.dp(48));
        }
        categoryBar=a.box(0);page.addView(categoryBar,-1,a.dp(82));categories();
        sections=a.box(1);page.addView(sections);
        results=a.box(1);page.addView(results);
        load();
    }

    void categories(){
        categoryBar.removeAllViews();
        String[] labels=tours?new String[]{"全部","山野","古镇","湖畔"}:new String[]{"全部","住宿","交通","体验","定制"};
        String[] icons=tours?new String[]{"compass","mountain","house","lake"}:new String[]{"compass","house","van","lantern","map"};
        for(int i=0;i<labels.length;i++){String label=labels[i];
            boolean selected=category.equals(label);LinearLayout hit=a.box(1);hit.setGravity(Gravity.CENTER);hit.setSelected(selected);
            ImageView object=a.visual.photo("travel-icons/"+icons[i]+".png");object.setScaleType(ImageView.ScaleType.FIT_CENTER);
            object.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);hit.addView(object,a.dp(38),a.dp(37));
            TextView text=a.text(label,13,selected?a.ink:a.muted);text.setGravity(Gravity.CENTER);if(selected)text.setTypeface(Typeface.DEFAULT,Typeface.BOLD);hit.addView(text);
            a.space(hit,4);View line=new View(a);if(selected)line.setBackgroundColor(a.ink);hit.addView(line,a.dp(19),a.dp(2));
            activate(hit,label,()->{category=label;categories();renderResults(latest,latestStatus);});
            categoryBar.addView(hit,new LinearLayout.LayoutParams(0,-1,1));
        }
    }
    void searchServices(){
        LinearLayout fields=a.dialogBox();EditText text=a.field(fields,"服务关键词","例如：住宿、包车、向导",search,false);
        new AlertDialog.Builder(a).setTitle("搜索服务").setView(fields).setNegativeButton("取消",null)
            .setNeutralButton("清除",(d,w)->{search="";category="全部";categories();renderResults(latest,latestStatus);})
            .setPositiveButton("搜索",(d,w)->{search=a.str(text);renderResults(latest,latestStatus);}).show();
    }
    boolean has(String text,String keys){for(String word:keys.split(" "))if(text.toLowerCase(java.util.Locale.ROOT).contains(word))return true;return false;}
    boolean categoryMatch(String text){
        switch(category){
            case "山野":return has(text,"山 林 田 徒步 自然");
            case "古镇":return has(text,"古镇 古城 老街 沙溪");
            case "湖畔":return has(text,"湖 水面 蓝月谷");
            case "住宿":return has(text,"住宿 酒店 民宿 旅居 stay");
            case "交通":return has(text,"交通 包车 接送 班车 用车 transfer charter");
            case "体验":return has(text,"体验 向导 徒步 旅拍 活动 导览 手工 experience");
            case "定制":return has(text,"定制 规划 diy");
            default:return true;
        }
    }
    void drawServices(){
        LinearLayout page=sections;page.removeAllViews();
        String[][] focused={
            {"住宿与旅居咨询","酒店、民宿与行李寄存"},
            {"包车与接送","行李、人数与碰面地点"},
            {"在地体验与向导","徒步、旅拍与文化体验"},
            {"定制一整段旅行","目的地、日期和私人行程"}
        };
        String[] labels={"住宿","交通","体验","定制"};
        int[] photoIndices={1,3,2,0},serviceKinds={5,1,6,0};
        boolean focusedMode=!category.equals("全部")||!search.isEmpty();
        ArrayList<Integer> choices=new ArrayList<>();
        for(int i=0;i<services.length;i++){
            String[] s=focusedMode?focused[i]:services[i];
            boolean matchesCategory=category.equals("全部")||category.equals(labels[i]);
            if(!focusedMode||matchesCategory&&(labels[i]+s[0]+s[1]).contains(search))choices.add(i);
        }
        if(!choices.isEmpty()){
            a.space(page,7);
            LinearLayout strip=a.box(0);HorizontalScrollView scroll=new HorizontalScrollView(a);
            scroll.setHorizontalScrollBarEnabled(false);scroll.addView(strip);page.addView(scroll);
            int full=a.getResources().getDisplayMetrics().widthPixels-a.dp(28);
            int width=choices.size()==1?full:Math.round(full*.80f),height=Math.round(width*.74f);
            for(int i:choices){
                String[] s=focusedMode?focused[i]:services[i];
                int mode=focusedMode?(i==3?3:0):i,kind=focusedMode?serviceKinds[i]:0;
                NativeTravelPhoto photo=NativeTravelPhoto.places[photoIndices[i]];
                LinearLayout card=a.box(1);
                card.addView(NativeTravelPhoto.image(a,photo.file,photo.title,width,height,15),width,height);
                a.space(card,10);card.addView(a.text(s[0],19,a.ink));
                a.space(card,5);card.addView(a.text(s[1],13,a.muted));
                a.space(card,7);card.addView(a.text("了解与咨询  →",13,a.ink));a.space(card,17);
                activate(card,s[0],()->service(mode,kind,s[0],s[1],photo));
                LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(width,-2);lp.rightMargin=a.dp(12);strip.addView(card,lp);
            }
        }else{page.addView(a.text("没有匹配的咨询项目，可清除搜索或选择其他类别。",14,a.muted));}
        if(!focusedMode){
            a.rule(page);LinearLayout chat=a.box(0);chat.setGravity(Gravity.CENTER_VERTICAL);
            symbol(chat,"chat",26,a.col(a.darkTheme?"#ACBE9D":"#92AB87"));
            LinearLayout copy=a.box(1);a.pad(copy,10,0,0);
            copy.addView(a.text("还没想清楚，也可以先聊聊",15,a.ink));a.space(copy,6);
            copy.addView(a.text("说说你在哪里，想做什么。",13,a.muted));
            chat.addView(copy,new LinearLayout.LayoutParams(0,-2,1));symbol(chat,"arrow",20,a.ink);
            activate(chat,"还没想清楚，也可以先聊聊",a::assistant);
            page.addView(chat,-1,a.dp(72));a.rule(page);
        }
        a.link(page,"我的需求及订单",()->account(()->NativeOrders.open(a)));
    }

    int surface(){return a.col(a.darkTheme?"#252624":"#F4F3F1");}
    void account(Runnable after){if(a.api==null)a.login();else after.run();}

    void filters(){
        LinearLayout p=a.dialogBox();
        EditText dest=a.field(p,"目的地或线路","如：丽江",search,false);
        EditText date=a.field(p,"出发日期","YYYY-MM-DD，可留空",depart,false);
        EditText amount=a.field(p,"人均预算上限（元）","不限",budget,false);
        amount.setInputType(android.text.InputType.TYPE_CLASS_NUMBER|android.text.InputType.TYPE_NUMBER_FLAG_DECIMAL);
        ScrollView scroll=new ScrollView(a);scroll.addView(p);
        AlertDialog dlg=new AlertDialog.Builder(a).setTitle("筛选跟团线路").setView(scroll)
            .setNegativeButton("取消",null).setNeutralButton("清除",(d,w)->{search=depart=budget="";load();})
            .setPositiveButton("查看结果",null).create();dlg.show();
        dlg.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v->{
            String day=a.str(date),money=a.str(amount);
            if(!day.isEmpty())try{LocalDate.parse(day);}catch(Exception ex){date.setError("请输入 YYYY-MM-DD 格式的日期");return;}
            if(!money.isEmpty())try{if(cents(money)<0)throw new ArithmeticException();}catch(Exception ex){amount.setError("请输入有效金额，最多两位小数");return;}
            search=a.str(dest);depart=day;budget=money;dlg.dismiss();load();
        });
    }
    static long cents(String value){return new BigDecimal(value).movePointRight(2).longValueExact();}
    void load(){
        int ticket=++request;
        String route=tours?"/tours":"/experiences";
        if(tours){
            List<String> labels=new ArrayList<>();
            if(!search.isEmpty())labels.add(search);
            if(!depart.isEmpty())labels.add(depart);
            if(!budget.isEmpty())labels.add("¥"+budget+"以内");
            queryLabel.setText(labels.isEmpty()?"  目的地、日期与预算":"  "+String.join(" · ",labels));
            List<String> query=new ArrayList<>();
            if(!search.isEmpty())query.add("q="+Gateway.enc(search));
            if(!depart.isEmpty())query.add("date="+Gateway.enc(depart));
            if(!budget.isEmpty())query.add("budget_cents="+cents(budget));
            if(!query.isEmpty())route+="?"+String.join("&",query);
        }
        renderResults(new JSONArray(),readApi==null?"未连接线路目录":"正在查看最新资源…");
        if(readApi==null)return;
        final String target=route;
        a.task(()->{
            try{return obj("items",arr(readApi.get(target),"items"));}
            catch(Exception error){return obj("offline",true);}
        },res->{if(ticket==request)renderResults(arr(res,"items"),res.optBoolean("offline")?"目录暂不可用，稍后可以重试":"");});
    }

    void renderResults(JSONArray items,String state){
        latest=items;latestStatus=state;results.removeAllViews();
        if(!tours){queryLabel.setText(search.isEmpty()?"  搜索住宿、交通或体验":"  "+search);drawServices();}
        if(!tours && items.length()>0){
            a.space(results,20);results.addView(a.text("已核验的在地体验",20,a.ink));a.space(results,12);
        }
        for(int i=0;i<items.length();i++){
            JSONObject row=items.optJSONObject(i);if(row!=null){String words=NativeServices.title(row)+" "+val(row,"category")+" "+val(row,"destination")+" "+val(row,"description")+" "+arr(row,"highlights").toString();
                if(categoryMatch(words)&&(tours||words.contains(search)))resultCard(row);}
        }
        if(tours){
            if(items.length()>0){a.space(results,12);results.addView(a.text("目的地手记",19,a.ink));a.space(results,14);}
            ArrayList<NativeTravelPhoto> matches=new ArrayList<>();
            for(NativeTravelPhoto place:NativeTravelPhoto.places)if(place.matches(search)&&categoryMatch(place.title+place.description))matches.add(place);
            boolean found=!matches.isEmpty();
            if(found){
                a.space(results,7);LinearLayout strip=a.box(0);
                HorizontalScrollView scroll=new HorizontalScrollView(a);scroll.setHorizontalScrollBarEnabled(false);scroll.addView(strip);results.addView(scroll);
                int width=a.getResources().getDisplayMetrics().widthPixels-a.dp(matches.size()>1?59:28);
                for(NativeTravelPhoto place:matches)story(place,strip,width);
            }
            if(!found&&items.length()==0)results.addView(a.text("没有找到与当前条件相符的线路或手记。",15,a.muted));
        }
        if(tours || !state.isEmpty()){
            a.space(results,9);
            String status=state.isEmpty()?(items.length()==0?"当前没有已核验的可报名班期。":"班期、价格与成团由旅行社核实。"):state;
            if(!tours && readApi==null)status="连接后可以查看当地可预约的体验。";
            results.addView(a.text(status,13,a.muted));
            if(readApi==null)a.link(results,"连接服务器",a::login);
            else a.link(results,"刷新资源",this::load);
        }
    }
    void story(NativeTravelPhoto place,LinearLayout strip,int width){
        LinearLayout panel=a.box(1);
        picture(panel,place.file,"目的地手记",place.title);
        a.space(panel,11);panel.addView(a.text(place.location,13,a.muted));
        a.space(panel,5);panel.addView(a.text(place.title,22,a.ink));
        a.space(panel,4);panel.addView(a.text("查看风景与摄影手记  →",13,a.muted));
        a.space(panel,22);activate(panel,place.title,()->place.open(a));
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(width,-2);lp.rightMargin=a.dp(12);strip.addView(panel,lp);
    }
    void picture(LinearLayout panel,String file,String tag,String alt){
        FrameLayout region=new FrameLayout(a);
        int width=Math.max(a.dp(220),a.getResources().getDisplayMetrics().widthPixels-a.dp(28));
        int height=Math.min(a.dp(355),Math.round(width*.70f));
        ImageView image=NativeTravelPhoto.image(a,file,alt,width,height,13);
        if(image.getDrawable()!=null){
            region.addView(image,-1,-1);
            if(!tag.isEmpty()){
                TextView note=a.text(tag,12,android.graphics.Color.WHITE);a.pad(note,8,4,4);
                note.setBackground(a.bg(0xA832352F,6));FrameLayout.LayoutParams lp=new FrameLayout.LayoutParams(-2,-2,Gravity.TOP|Gravity.START);
                lp.setMargins(a.dp(12),a.dp(12),0,0);region.addView(note,lp);
            }
            panel.addView(region,-1,height);
        }
    }
    void resultCard(JSONObject row){
        LinearLayout panel=a.box(1);
        String title=NativeServices.title(row);
        JSONObject details=row.optJSONObject("details"),agency=row.optJSONObject("agency");
        String file=tours?val(row,"cover_url"):val(details,"image_url");
        String duration=tours&&row.optInt("days")>0?row.optInt("days")+"天 · "+row.optInt("nights")+"晚":"";
        picture(panel,file,duration,title);a.space(panel,9);
        String location=val(row,"destination"),provider=tours?val(agency,"name"):val(row,"category");
        panel.addView(a.text(location+(provider.isEmpty()?"":" · "+provider),13,a.muted));
        a.space(panel,4);panel.addView(a.text(title,21,a.ink));a.space(panel,5);
        JSONArray highlights=arr(row,"highlights");if(highlights.length()>0)panel.addView(a.text(highlights.optString(0),14,a.muted));
        JSONObject d=arr(row,"departures").optJSONObject(0);
        String price=tours?(d==null||d.isNull("price_cents")?"":money(d.optLong("price_cents"))+" / 人"):
            row.isNull("min_price_cents")?"":money(row.optLong("min_price_cents"))+" 起";
        LinearLayout foot=a.box(0);foot.setGravity(Gravity.CENTER_VERTICAL);a.pad(foot,0,10,16);
        TextView value=a.text(price.isEmpty()?"价格待核实":price,17,a.ink);value.setTypeface(Typeface.DEFAULT,Typeface.BOLD);
        foot.addView(value,new LinearLayout.LayoutParams(0,-2,1));
        if(d!=null)foot.addView(a.text(val(d,"start_date")+" 出发",12,a.muted));panel.addView(foot);
        activate(panel,title,()->a.task(()->readApi.get((tours?"/tours/":"/experiences/")+Gateway.enc(val(row,"id"))),r->NativeServices.offer(a,r.optJSONObject("item"),tours)));
        results.addView(panel);a.rule(results);a.space(results,14);
    }
    static String money(long fen){return "¥"+BigDecimal.valueOf(fen,2).toPlainString();}

    void service(int mode,int kind,String title,String subtitle,NativeTravelPhoto photo){
        if(mode==3){if(a.api!=null){NativeOrders.open(a);return;}}
        LinearLayout p=a.dialogBox();
        p.addView(a.text(subtitle,15,a.muted));a.space(p,16);
        if(mode==3){
            p.addView(a.text("在私人行程中添加日期、停靠点和备注。准备好后，可以单独提交希望工作人员协助的内容。",15,a.ink));
        }else{
            String[] keys={"charter","transfer","guide","photo","makeup","stay","experience"};
            String[] typeLabels={"包车","接送","向导","旅拍","妆造","住宿","在地体验"};
            Spinner select=new Spinner(a);
            ArrayAdapter<String> opts=new ArrayAdapter<>(a,android.R.layout.simple_spinner_dropdown_item,typeLabels);
            select.setAdapter(opts);select.setSelection(kind);p.addView(a.text("希望了解的服务",13,a.muted));p.addView(select,-1,a.dp(48));
            EditText dest=a.field(p,"目的地","例如大理", "",false);
            EditText detail=a.field(p,mode==1?"出发地点":"碰面地点（可选）","酒店、民宿、景区或其他地点","",false);
            EditText date=mode==2?a.field(p,"日期","YYYY-MM-DD，可稍后补充","",false):null;
            EditText wishes=a.field(p,"需要什么帮助","希望怎么走、想做什么…","",true);
            a.link(p,"查看封面摄影来源",()->photo.open(a));
            ScrollView scroll=new ScrollView(a);scroll.addView(p);
            AlertDialog dlg=new AlertDialog.Builder(a).setTitle(title).setView(scroll).setNegativeButton("关闭",null)
               .setPositiveButton(a.api==null?"连接账号后咨询":"提交咨询",null).create();dlg.show();
            dlg.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v->{
                if(a.api==null){a.login();return;}
                String message=a.str(wishes);
                if(message.isEmpty()){wishes.setError("写下你希望协助的事情");return;}
                JSONObject payload=obj("service_type",keys[select.getSelectedItemPosition()],"description",message,"destination",a.str(dest),"place",a.str(detail));
                if(date!=null&&!a.str(date).isEmpty())try{put(payload,"service_date",LocalDate.parse(a.str(date)).toString());}catch(Exception error){date.setError("请填写 YYYY-MM-DD 格式的日期");return;}
                String draftKey="service-request:"+payload.toString(), op=a.db.get(a.owner,draftKey,"");
                if(op.isEmpty()){op=uuid();a.db.set(a.owner,draftKey,op);}
                final String idempotency=op;
                Gateway current=a.api;
                a.task(()->current.call("/service-demands","POST",payload,idempotency),r->{
                    a.db.set(a.owner,draftKey,"");dlg.dismiss();
                    new AlertDialog.Builder(a).setTitle("咨询已提交").setMessage(val(r,"message")).setPositiveButton("完成",null).show();
                });
            });return;
        }
        new AlertDialog.Builder(a).setTitle(title).setView(p).setNegativeButton("返回",null)
            .setPositiveButton("连接账号后规划",(d,w)->a.login()).show();
    }
    static void activate(View view,String description,Runnable action){
        view.setContentDescription(description);view.setFocusable(true);view.setOnClickListener(v->action.run());
    }
    void symbol(LinearLayout row,String type,int size,int color){
        row.addView(new Mark(a,type,color),a.dp(size),a.dp(size));
    }
    void icon(LinearLayout row,String type,String description,Runnable action,int size){
        FrameLayout hit=new FrameLayout(a);
        Mark icon=new Mark(a,type,a.ink);
        hit.addView(icon,new FrameLayout.LayoutParams(a.dp(21),a.dp(21),Gravity.CENTER));
        activate(hit,description,action);row.addView(hit,a.dp(size),a.dp(size));
    }
    static final class Mark extends View {
        final String type;final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
        Mark(Context context,String type,int color){super(context);this.type=type;p.setColor(color);p.setStrokeWidth(1.65f);p.setStyle(Paint.Style.STROKE);p.setStrokeCap(Paint.Cap.ROUND);p.setStrokeJoin(Paint.Join.ROUND);}
        void stroke(Canvas c,float... pts){Path path=new Path();path.moveTo(pts[0],pts[1]);for(int i=2;i<pts.length;i+=2)path.lineTo(pts[i],pts[i+1]);c.drawPath(path,p);}
        @Override protected void onDraw(Canvas c){
            c.save();c.scale(getWidth()/24f,getHeight()/24f);
            switch(type){
                case "chat":c.drawRoundRect(3,5,20,18,6,6,p);stroke(c,6,17,4,21,10,18);for(int x=8;x<=16;x+=4)c.drawPoint(x,12,p);break;
                case "search":c.drawCircle(9,10,6,p);stroke(c,14,15,20,21);break;
                case "arrow":stroke(c,4,12,20,12);stroke(c,14,7,20,12,14,17);break;
                case "ticket":c.save();c.rotate(-35,12,12);c.drawRoundRect(3,7,21,17,3,3,p);stroke(c,15,8,15,11);stroke(c,15,14,15,16);c.restore();break;
                case "bolt":p.setStyle(Paint.Style.FILL);stroke(c,14,1,2,14,10,14,8,23,22,9,14,9,16,1);break;
            }
            c.restore();
        }
    }
}
