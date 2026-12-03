package cn.roamind.journal;

import static cn.roamind.journal.Json.*;
import android.app.Dialog;
import android.graphics.*;
import android.view.*;
import android.widget.*;
import org.json.JSONObject;
import java.util.*;

/** The route belongs to the open book. Only the coordinates its moments actually carry are plotted. */
final class BookRoute {
    final MainActivity a;
    final String title;
    final List<JSONObject> pins=new ArrayList<>();
    final List<TextView> stops=new ArrayList<>();
    final Dialog dialog;
    TextView caption;
    LinearLayout entry;
    MapFace face;
    int selected;

    BookRoute(MainActivity a,String title,List<JSONObject> rows){
        this.a=a;this.title=title;dialog=new Dialog(a);
        for(JSONObject row:rows){
            JSONObject loc=row.optJSONObject("place");if(loc==null)continue;
            double lat=loc.optDouble("latitude"),lon=loc.optDouble("longitude");
            if(Math.abs(lat)<=90 && Math.abs(lon)<=180)pins.add(row);
        }
        pins.sort(Comparator.comparing(x->val(x,"local_date")+" "+val(x,"sample_time")+val(x,"occurred_at")));
    }
    void open(){
        dialog.requestWindowFeature(Window.FEATURE_NO_TITLE);
        LinearLayout page=a.box(1);page.setBackgroundColor(a.paper);a.visual.insets(page);
        LinearLayout bar=a.box(0);bar.setGravity(Gravity.CENTER_VERTICAL);a.pad(bar,16,6,6);page.addView(bar);
        TextView back=a.text("‹  返回手账",15,a.ink);back.setGravity(Gravity.CENTER_VERTICAL);back.setMinHeight(a.dp(44));a.visual.clickable(back,"返回手账",dialog::dismiss);bar.addView(back);
        TextView heading=a.text(title+" · 路线",17,a.ink);heading.setGravity(Gravity.END);bar.addView(heading,new LinearLayout.LayoutParams(0,-2,1));
        ScrollView scroll=new ScrollView(a);page.addView(scroll);LinearLayout content=a.box(1);scroll.addView(content);
        face=new MapFace();content.addView(face,-1,a.dp(270));
        LinearLayout paper=a.box(1);a.pad(paper,19,16,25);paper.setBackground(a.bg(a.card,17));
        LinearLayout.LayoutParams overlap=new LinearLayout.LayoutParams(-1,-2);overlap.topMargin=-a.dp(12);content.addView(paper,overlap);
        TextView label=a.text("路线手记",26,a.ink);label.setTypeface(a.journalFace,Typeface.BOLD);paper.addView(label);
        caption=a.text("",14,a.muted);a.pad(caption,0,6,12);paper.addView(caption);
        entry=a.box(1);paper.addView(entry);
        for(int i=0;i<pins.size();i++){
            final int n=i;JSONObject row=pins.get(i);JSONObject loc=row.optJSONObject("place");
            String place=val(loc,"name");if(place.isEmpty())place="记录的位置";
            TextView stop=a.text((i+1)+"　"+place+"　·　"+a.summary(row),15,a.ink);a.pad(stop,10,8,8);
            stop.setSingleLine(true);stop.setEllipsize(android.text.TextUtils.TruncateAt.END);stop.setMinHeight(a.dp(44));
            a.visual.clickable(stop,"查看地图地点 "+(i+1)+" "+place,()->select(n));stops.add(stop);paper.addView(stop);
        }
        select(0);
        dialog.setContentView(page);dialog.show();Window win=dialog.getWindow();
        if(win!=null){win.setBackgroundDrawableResource(android.R.color.transparent);win.setLayout(-1,-1);win.setStatusBarColor(a.paper);win.setNavigationBarColor(a.paper);}
    }
    void select(int index){
        selected=index;face.invalidate();entry.removeAllViews();
        for(int i=0;i<stops.size();i++){TextView stop=stops.get(i);stop.setSelected(i==index);stop.setBackground(i==index?a.bg(a.darkTheme?0xff385344:0xffe2eadc,8):null);}
        if(pins.isEmpty()){caption.setText("本册还没有带坐标的片刻。保存位置后，可在这里查看路线。");return;}
        JSONObject row=pins.get(index),loc=row.optJSONObject("place");
        String place=val(loc,"name");caption.setText(String.format(Locale.CHINA,"%s　%s　%.4f°, %.4f°",place,val(row,"local_date"),loc.optDouble("latitude"),loc.optDouble("longitude")));
        a.momentRow(entry,row);
    }
    final class MapFace extends View {
        final Paint pen=new Paint(Paint.ANTI_ALIAS_FLAG|Paint.FILTER_BITMAP_FLAG);
        final List<PointF> hit=new ArrayList<>();
        MapFace(){super(a);setContentDescription("行程坐标示意图，共 "+pins.size()+" 个地点");}
        protected void onDraw(Canvas canvas){
            float w=getWidth(),h=getHeight(),d=getResources().getDisplayMetrics().density;
            canvas.drawColor(a.darkTheme?0xff294338:0xffd5dfd0);
            pen.setColor(a.darkTheme?0x456d8977:0x557c9685);pen.setStrokeWidth(d);
            for(float x=0;x<w;x+=29*d)canvas.drawLine(x,0,x,h,pen);
            for(float y=0;y<h;y+=29*d)canvas.drawLine(0,y,w,y,pen);
            pen.setColor(a.ink);pen.setTextSize(12*d);canvas.drawText("N ↑",w-38*d,21*d,pen);
            hit.clear();if(pins.isEmpty())return;
            double firstLon=pins.get(0).optJSONObject("place").optDouble("longitude"),avg=0;
            for(JSONObject pin:pins)avg+=pin.optJSONObject("place").optDouble("latitude");avg/=pins.size();
            double ratio=Math.max(.01,Math.cos(Math.toRadians(avg))),xmin=Double.POSITIVE_INFINITY,xmax=Double.NEGATIVE_INFINITY,ymin=xmin,ymax=xmax;
            List<PointF> values=new ArrayList<>();
            for(JSONObject pin:pins){JSONObject loc=pin.optJSONObject("place");double x=Math.IEEEremainder(loc.optDouble("longitude")-firstLon,360)*ratio,y=loc.optDouble("latitude")-avg;
                values.add(new PointF((float)x,(float)y));xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);ymin=Math.min(ymin,y);ymax=Math.max(ymax,y);}
            double scale=Math.min((w-104*d)/Math.max(.003,xmax-xmin),(h-80*d)/Math.max(.003,ymax-ymin));
            Path route=new Path();for(PointF p:values){PointF dot=new PointF((float)(w/2+(p.x-(xmin+xmax)/2)*scale),(float)(h/2-(p.y-(ymin+ymax)/2)*scale));
                if(hit.isEmpty())route.moveTo(dot.x,dot.y);else route.lineTo(dot.x,dot.y);hit.add(dot);}
            pen.setStyle(Paint.Style.STROKE);pen.setStrokeWidth(2*d);pen.setColor(0xfff8ebc8);canvas.drawPath(route,pen);
            pen.setPathEffect(new DashPathEffect(new float[]{6*d,4*d},0));pen.setColor(0xffa25a44);canvas.drawPath(route,pen);pen.setPathEffect(null);pen.setStyle(Paint.Style.FILL);
            for(int n=1;n<=hit.size();n++){int i=(selected+n)%hit.size();PointF p=hit.get(i);
                pen.setColor(0xfff6efdc);canvas.drawCircle(p.x,p.y,12*d,pen);pen.setColor(i==selected?0xffab503f:0xff53674e);canvas.drawCircle(p.x,p.y,10*d,pen);
                pen.setTextAlign(Paint.Align.CENTER);pen.setColor(0xffffffff);pen.setTextSize(12*d);canvas.drawText(""+(i+1),p.x,p.y+4*d,pen);pen.setTextAlign(Paint.Align.LEFT);
                if(i==selected){String name=val(pins.get(i).optJSONObject("place"),"name");float length=Math.min(pen.measureText(name)+12*d,w-16*d);
                    float x=Math.max(4*d,Math.min(w-length-4*d,p.x-length/2));pen.setColor(0xfff8efda);canvas.drawRoundRect(x,p.y+13*d,x+length,p.y+32*d,5*d,5*d,pen);
                    pen.setColor(0xff263c2d);canvas.drawText(name,x+6*d,p.y+27*d,pen);}
            }
        }
        float startX,startY;
        @Override public boolean onTouchEvent(MotionEvent event){
            if(event.getAction()==MotionEvent.ACTION_DOWN){startX=event.getX();startY=event.getY();return true;}
            if(event.getAction()==MotionEvent.ACTION_UP&&Math.hypot(event.getX()-startX,event.getY()-startY)<a.dp(12)){
                int nearest=-1;double radius=a.dp(26);
                for(int i=0;i<hit.size();i++){double dist=Math.hypot(hit.get(i).x-startX,hit.get(i).y-startY);if(dist<radius){radius=dist;nearest=i;}}
                if(nearest>=0){performClick();select(nearest);}return true;
            }
            return true;
        }
        @Override public boolean performClick(){super.performClick();return true;}
    }
}
