package cn.roamind.journal;

import static cn.roamind.journal.Json.*;
import android.database.sqlite.SQLiteDatabase;
import android.view.Gravity;
import android.widget.*;
import java.util.*;
import org.json.*;

/** A copied arrangement belongs to a normal local notebook. Only public planning fields cross over. */
final class LocalItinerary {
    private static final String KEY="itinerary:";
    static JSONArray strings(JSONArray input){JSONArray out=new JSONArray();for(int i=0;i<input.length();i++)if(input.opt(i) instanceof String)out.put(input.optString(i));return out;}
    static JSONObject fields(JSONObject in,String...keys){
        JSONObject out=obj(); for(String key:keys)if(in!=null&&in.opt(key) instanceof String)put(out,key,in.optString(key));return out;
    }
    static JSONArray rows(JSONArray in,String...keys){
        JSONArray out=new JSONArray();for(int i=0;i<in.length();i++)if(in.optJSONObject(i)!=null)out.put(fields(in.optJSONObject(i),keys));return out;
    }
    static JSONObject schedule(JSONObject plan){JSONObject it=plan==null?null:plan.optJSONObject("itinerary");return it==null?obj():it;}
    static boolean hasPlan(JSONObject plan){JSONObject it=schedule(plan);return arr(it,"entries").length()>0||arr(it,"days").length()>0;}
    static String source(JSONObject plan){
        JSONArray ids=new JSONArray();ids.put(val(plan,"title")).put(strings(arr(plan,"destinations")));
        JSONObject it=schedule(plan);for(String key:new String[]{"days","entries","routes","services"}){
            JSONArray items=arr(key.equals("days")||key.equals("entries")?it:plan,key),refs=new JSONArray();
            for(int n=0;n<items.length();n++)refs.put(val(items.optJSONObject(n),"id"));ids.put(refs);
        }
        try{return "public-itinerary:"+JournalMedia.hash(ids.toString());}catch(Exception e){throw new IllegalStateException(e);}
    }
    static String existing(MainActivity a,JSONObject plan){String id=a.db.get(a.owner,source(plan),"");return !id.isEmpty()&&a.db.books.find(a.owner,id)!=null?id:"";}
    static String copy(MainActivity a,JSONObject plan){
        SQLiteDatabase db=a.db.getWritableDatabase();db.beginTransaction();
        try{
            String existing=existing(a,plan);if(!existing.isEmpty()){db.setTransactionSuccessful();return existing;}
            JSONObject it=schedule(plan);
            JSONArray routes=new JSONArray(),sources=arr(plan,"routes");
            for(int i=0;i<sources.length();i++){
                JSONObject route=sources.optJSONObject(i);if(route==null)continue;
                JSONObject out=fields(route,"id","title","provider","place");put(out,"stops",strings(arr(route,"stops")));
                put(out,"segments",rows(arr(route,"segments"),"when","where","note"));routes.put(out);
            }
            JSONObject owned=obj("title",val(plan,"title"),"startDate","","destinations",strings(arr(plan,"destinations")),"routes",routes,
                "services",rows(arr(plan,"services"),"id","title","provider","place","duration","includes"),
                "itinerary",obj("days",rows(arr(it,"days"),"id","title"),"entries",rows(arr(it,"entries"),"id","kind","dayId","refId","title","time","place","note")));
            String id=a.db.books.create(a.owner,val(owned,"title"),"moss");
            a.db.set(a.owner,KEY+id,owned.toString());a.db.set(a.owner,source(plan),id);
            db.setTransactionSuccessful();return id;
        }finally{db.endTransaction();}
    }
    static JSONObject load(MainActivity a,String id){String raw=a.db.get(a.owner,KEY+id,"");return raw.isEmpty()?null:read(raw);}
    static void display(MainActivity a,String id,JSONObject plan){
        JSONObject it=schedule(plan);JSONArray days=arr(it,"days"),entries=arr(it,"entries");
        TextView title=a.text("我的行程安排",25,a.ink);a.body.addView(title);a.space(a.body,4);
        a.body.addView(a.text(FeaturedJournal.join(arr(plan,"destinations"))+"    /    "+days.length()+" 天 · "+entries.length()+" 项",14,a.muted));
        String date=val(plan,"startDate");a.link(a.body,date.isEmpty()?"设置出发日期":"出发日期  ·  "+date,()->{
            java.time.LocalDate d;try{d=java.time.LocalDate.parse(date);}catch(Exception e){d=java.time.LocalDate.now();}
            new android.app.DatePickerDialog(a,(picker,y,m,day)->{put(plan,"startDate",java.time.LocalDate.of(y,m+1,day).toString());save(a,id,plan);},d.getYear(),d.getMonthValue()-1,d.getDayOfMonth()).show();
        });
        for(int i=0;i<=days.length();i++){
            JSONObject day=days.optJSONObject(i);String did=val(day,"id");
            boolean unassigned=day==null;
            if(unassigned){boolean any=false;for(int n=0;n<entries.length();n++)any|=val(entries.optJSONObject(n),"dayId").isEmpty();if(!any)continue;}
            a.space(a.body,15);TextView name=a.text(unassigned?"待安排":"DAY "+(i+1)+"    "+val(day,"title"),17,a.darkTheme?JournalReader.GOLD:a.ink);a.body.addView(name);
            ArrayList<JSONObject> group=new ArrayList<>();for(int j=0;j<entries.length();j++){JSONObject entry=entries.optJSONObject(j);if(entry!=null&&did.equals(val(entry,"dayId")))group.add(entry);}
            group.sort(Comparator.comparing(e->val(e,"time").isEmpty()?"99:99":val(e,"time")));
            for(JSONObject e:group){
                String time=val(e,"time");LinearLayout row=a.box(0);row.setGravity(Gravity.CENTER_VERTICAL);a.pad(row,12,10,10);row.setBackground(a.bg(a.card,12));a.space(a.body,5);a.body.addView(row);
                TextView stamp=a.text(time.isEmpty()?"待定":time,14,a.muted);row.addView(stamp,a.dp(50),-2);
                LinearLayout words=a.box(1);row.addView(words,new LinearLayout.LayoutParams(0,-2,1));words.addView(a.text(val(e,"title"),16,a.ink));
                if(!val(e,"place").isEmpty())words.addView(a.text(val(e,"place"),12,a.muted));
                a.visual.clickable(row,"编辑安排 · "+val(e,"title"),()->edit(a,id,plan,e));
            }
        }
        a.space(a.body,13);int n=arr(plan,"routes").length(),m=arr(plan,"services").length();
        if(n+m>0)a.link(a.body,"关联路线与服务   "+n+" 条路线 · "+m+" 项服务",()->details(a,plan));
        a.space(a.body,17);
    }
    static void save(MainActivity a,String id,JSONObject plan){a.db.set(a.owner,KEY+id,plan.toString());a.render();}
    static void details(MainActivity a,JSONObject plan){
        LinearLayout body=a.dialogBox();
        for(String key:new String[]{"routes","services"}){
            JSONArray items=arr(plan,key);for(int i=0;i<items.length();i++){JSONObject item=items.optJSONObject(i);a.space(body,12);body.addView(a.text(val(item,"title"),17,a.ink));
                body.addView(a.text(val(item,"provider")+"   "+val(item,"place"),13,a.muted));
                String text=key.equals("routes")?FeaturedJournal.join(arr(item,"stops")):val(item,"includes");if(!text.isEmpty())body.addView(a.text(text,14,a.ink));}
        }
        new InteriorDialog(a).setTitle("已保存的路线与服务").setView(body).setPositiveButton("完成",null).show();
    }
    static void edit(MainActivity a,String id,JSONObject plan,JSONObject e){
        LinearLayout p=a.dialogBox();EditText title=a.field(p,"项目名称","要做什么",val(e,"title"),false);
        EditText time=a.field(p,"时间","HH:mm，可留空",val(e,"time"),false),place=a.field(p,"地点","可留空",val(e,"place"),false),note=a.field(p,"安排说明","可留空",val(e,"note"),false);
        JSONArray days=arr(schedule(plan),"days");String[] labels=new String[days.length()+1];labels[0]="待安排";int selected=0;
        for(int i=0;i<days.length();i++){JSONObject d=days.optJSONObject(i);labels[i+1]="第 "+(i+1)+" 天 · "+val(d,"title");if(val(d,"id").equals(val(e,"dayId")))selected=i+1;}
        Spinner day=new Spinner(a);day.setContentDescription("安排到哪一天");day.setAdapter(new ArrayAdapter<String>(a,android.R.layout.simple_spinner_dropdown_item,labels));day.setSelection(selected);p.addView(day);
        android.app.AlertDialog dialog=new InteriorDialog(a).setTitle("编辑行程安排").setView(p).setPositiveButton("保存修改",null).setNegativeButton("取消",null).create();dialog.show();
        dialog.getButton(-1).setOnClickListener(v->{
            String value=a.str(time),name=a.str(title);if(name.isEmpty()){title.setError("请填写项目名称");return;}
            if(!value.isEmpty()&&!value.matches("(?:[01][0-9]|2[0-3]):[0-5][0-9]")){time.setError("请输入 HH:mm");return;}
            put(e,"title",name);put(e,"time",value);put(e,"place",a.str(place));put(e,"note",a.str(note));
            put(e,"dayId",day.getSelectedItemPosition()==0?"":val(days.optJSONObject(day.getSelectedItemPosition()-1),"id"));
            dialog.dismiss();save(a,id,plan);
        });
    }
}
