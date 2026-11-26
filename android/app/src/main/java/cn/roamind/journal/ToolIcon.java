package cn.roamind.journal;

import android.content.Context;
import android.graphics.*;
import android.view.View;

final class ToolIcon extends View {
    final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    final String type;

    ToolIcon(Context context, String type, int color) {
        super(context);
        this.type = type;
        p.setColor(color);
        p.setStrokeWidth(1.8f);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeJoin(Paint.Join.ROUND);
        p.setStrokeCap(Paint.Cap.ROUND);
    }

    void path(Canvas c, float... pts) {
        Path path = new Path();
        path.moveTo(pts[0], pts[1]);
        for (int n = 2; n < pts.length; n += 2) path.lineTo(pts[n], pts[n + 1]);
        c.drawPath(path, p);
    }

    protected void onDraw(Canvas c) {
        float scale = Math.min(getWidth(), getHeight()) / 26f;
        c.save();
        c.translate((getWidth() - 26 * scale) / 2, (getHeight() - 26 * scale) / 2);
        c.scale(scale, scale);
        switch (type) {
            case "拍照":
                c.drawRoundRect(2, 7, 24, 22, 3, 3, p);
                path(c, 7, 7, 9, 4, 16, 4, 18, 7);
                c.drawCircle(13, 14, 4, p);
                break;
            case "上传影像":
                c.drawRoundRect(3, 3, 23, 23, 3, 3, p);
                c.drawCircle(9, 9, 1.5f, p);
                path(c, 4, 19, 10, 13, 14, 17, 18, 12, 23, 17);
                break;
            case "拍视频":
                c.drawRoundRect(2, 6, 17, 20, 3, 3, p);
                path(c, 17, 10, 24, 7, 24, 19, 17, 16);
                break;
            case "录音":
                c.drawRoundRect(10, 2, 16, 16, 3, 3, p);
                c.drawArc(6, 5, 20, 20, 0, 180, false, p);
                path(c, 13, 20, 13, 24, 9, 24, 17, 24);
                break;
            case "历史":
                c.drawCircle(13, 13, 10, p);
                path(c, 13, 6, 13, 14, 8, 14);
                break;
            case "写下此刻":
                path(c, 3, 13, 22, 13);
                path(c, 15, 6, 22, 13, 15, 20);
                break;
            case "补充信息":
                path(c, 13, 5, 13, 21);
                path(c, 5, 13, 21, 13);
                break;
            case "问游心":
                c.drawRoundRect(3, 3, 23, 21, 8, 8, p);
                path(c, 6, 20, 5, 24, 12, 21);
                for (int i=0;i<3;i++) c.drawCircle(8+5*i,12,.7f,p);
                break;
            case "关闭":
                path(c, 6, 6, 20, 20);
                path(c, 20, 6, 6, 20);
                break;
        }
        c.restore();
    }
}
