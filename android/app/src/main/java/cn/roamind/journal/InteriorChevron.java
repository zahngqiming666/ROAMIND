package cn.roamind.journal;

import android.graphics.*;
import android.graphics.drawable.Drawable;

final class InteriorChevron extends Drawable {
    private final int size;
    private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
    InteriorChevron(MainActivity a){
        size=a.dp(16);paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(a.dp(1.5f));paint.setColor(a.muted);
        paint.setStrokeCap(Paint.Cap.ROUND);paint.setStrokeJoin(Paint.Join.ROUND);
    }
    @Override public int getIntrinsicWidth(){return size;}
    @Override public int getIntrinsicHeight(){return size;}
    @Override public void draw(Canvas canvas){
        Rect r=getBounds();float x=r.exactCenterX(),y=r.exactCenterY(),d=r.width()*.22f;
        Path path=new Path();path.moveTo(x-d*.5f,y-d);path.lineTo(x+d*.5f,y);path.lineTo(x-d*.5f,y+d);canvas.drawPath(path,paint);
    }
    @Override public void setAlpha(int a){paint.setAlpha(a);}
    @Override public void setColorFilter(ColorFilter c){paint.setColorFilter(c);}
    @Override public int getOpacity(){return PixelFormat.TRANSLUCENT;}
}
