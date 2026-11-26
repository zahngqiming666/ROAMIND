package cn.roamind.journal;

import static cn.roamind.journal.Json.*;

import android.app.*;
import android.graphics.*;
import android.view.View;
import android.widget.*;

import org.json.*;

import java.time.LocalDate;
import java.util.*;

final class ArchiveViews {
    static void show(MainActivity a) {
        new AlertDialog.Builder(a)
                .setTitle("回看自己的片刻")
                .setItems(
                        new String[] {"日历", "那年今日", "年度手账", "地点标记"},
                        (d, w) -> {
                            List<JSONObject> rows = a.db.list(a.owner, "");
                            LocalDate t = LocalDate.now();
                            if (w == 0)
                                new DatePickerDialog(
                                                a,
                                                (v, y, m, day) ->
                                                        list(
                                                                a,
                                                                "按日回看",
                                                                rows,
                                                                LocalDate.of(y, m + 1, day)
                                                                        .toString(),
                                                                false),
                                                t.getYear(),
                                                t.getMonthValue() - 1,
                                                t.getDayOfMonth())
                                        .show();
                            if (w == 1) list(a, "那年今日", rows, t.toString(), true);
                            if (w == 2) {
                                TreeSet<String> years = new TreeSet<>(Collections.reverseOrder());
                                for (JSONObject r : rows) {
                                    String s = val(r, "local_date");
                                    if (s.length() >= 4) years.add(s.substring(0, 4));
                                }
                                if (years.isEmpty()) {
                                    a.toast("还没有有明确年份的片刻");
                                    return;
                                }
                                String[] y = years.toArray(new String[0]);
                                new AlertDialog.Builder(a)
                                        .setTitle("年度手账")
                                        .setItems(
                                                y,
                                                (x, index) ->
                                                        list(
                                                                a,
                                                                y[index] + "年",
                                                                rows,
                                                                y[index],
                                                                false))
                                        .show();
                            }
                            if (w == 3) map(a, rows);
                        })
                .show();
    }

    static void list(
            MainActivity a, String title, List<JSONObject> rows, String date, boolean anniversary) {
        ScrollView scroll = new ScrollView(a);
        LinearLayout p = a.dialogBox();
        scroll.addView(p);
        int n = 0;
        for (JSONObject row : rows) {
            String day = val(row, "local_date");
            if (anniversary
                    ? day.length() == 10
                            && day.compareTo(date) < 0
                            && day.substring(4).equals(date.substring(4))
                    : day.startsWith(date)) {
                a.momentRow(p, row);
                n++;
            }
        }
        if (n == 0) p.addView(a.text("这个日期没有已记录的片刻", 16, a.muted));
        new AlertDialog.Builder(a)
                .setTitle(title)
                .setView(scroll)
                .setPositiveButton("关闭", null)
                .show();
    }

    static void map(MainActivity a, List<JSONObject> rows) {
        List<JSONObject> pins = new ArrayList<>();
        ScrollView scroll = new ScrollView(a);
        LinearLayout p = a.dialogBox();
        scroll.addView(p);
        for (JSONObject r : rows) {
            JSONObject place = r.optJSONObject("place");
            if (place != null && place.has("latitude") && place.has("longitude")) pins.add(r);
        }
        if (!pins.isEmpty()) {
            p.addView(new Markers(a, pins), -1, a.dp(170));
            p.addView(a.text("经纬度标记图 · 只显示记录中的坐标", 13, a.muted));
        } else p.addView(a.text("目前没有带坐标的片刻。", 16, a.muted));
        for (JSONObject r : rows) {
            JSONObject place = r.optJSONObject("place");
            if (place != null)
                a.link(p, val(place, "name") + "   " + val(r, "local_date"), () -> a.detail(r));
        }
        new AlertDialog.Builder(a)
                .setTitle("地点标记")
                .setView(scroll)
                .setPositiveButton("关闭", null)
                .show();
    }

    static final class Markers extends View {
        final MainActivity a;
        final List<JSONObject> pins;
        final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);

        Markers(MainActivity a, List<JSONObject> pins) {
            super(a);
            this.a = a;
            this.pins = pins;
            setContentDescription("经纬度图，" + pins.size() + " 个已标记地点");
        }

        protected void onDraw(Canvas c) {
            float w = getWidth(), h = getHeight();
            p.setColor(a.card);
            c.drawRect(0, 0, w, h, p);
            p.setColor(a.line);
            for (int i = 1; i < 6; i++) c.drawLine(w * i / 6, 0, w * i / 6, h, p);
            for (int i = 1; i < 4; i++) c.drawLine(0, h * i / 4, w, h * i / 4, p);
            p.setColor(a.accent);
            for (JSONObject r : pins) {
                JSONObject loc = r.optJSONObject("place");
                float x = (float) ((loc.optDouble("longitude") + 180) / 360 * w),
                        y = (float) ((90 - loc.optDouble("latitude")) / 180 * h);
                c.drawCircle(x, y, a.dp(4), p);
            }
        }
    }
}
