package cn.roamind.journal;

import android.graphics.Typeface;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONObject;

final class NativeCalendar {
    private LocalDate day = LocalDate.now();

    void show(MainActivity a, List<JSONObject> entries) {
        YearMonth month = YearMonth.from(day);
        Map<String,Integer> counts = new HashMap<>();
        for (JSONObject entry : entries) {
            String date = entry.optString("local_date");
            if (date.length() == 10) counts.put(date, counts.getOrDefault(date, 0) + 1);
        }
        LinearLayout heading = a.box(0);
        heading.setGravity(Gravity.CENTER_VERTICAL);
        a.body.addView(heading);
        TextView title = a.text(month.getYear() + " 年 " + month.getMonthValue() + " 月", 24, a.ink);
        title.setTypeface(Typeface.SERIF);
        heading.addView(title,new LinearLayout.LayoutParams(0,-2,1));
        monthButton(a, heading, "‹", "上个月", -1);
        monthButton(a, heading, "›", "下个月", 1);
        a.space(a.body,10);
        LinearLayout week = a.box(0);
        a.body.addView(week);
        for (String name : new String[]{"一","二","三","四","五","六","日"}) {
            TextView label = a.text(name,13,a.muted);
            label.setGravity(Gravity.CENTER);
            week.addView(label,new LinearLayout.LayoutParams(0,a.dp(32),1));
        }
        int offset = month.atDay(1).getDayOfWeek().getValue() - 1;
        int slots = 7 * ((offset + month.lengthOfMonth() + 6) / 7);
        LinearLayout row = null;
        for (int index = 0; index < slots; index++) {
            if (index % 7 == 0) {
                row = a.box(0);
                a.body.addView(row);
            }
            FrameLayout cell = new FrameLayout(a);
            row.addView(cell, new LinearLayout.LayoutParams(0,a.dp(44),1));
            int date = index - offset + 1;
            if (date < 1 || date > month.lengthOfMonth()) continue;
            LocalDate candidate = month.atDay(date);
            boolean selected = candidate.equals(day);
            int count = counts.getOrDefault(candidate.toString(), 0);
            TextView number = a.text(Integer.toString(date),16,selected ? a.paper : a.ink);
            number.setGravity(Gravity.CENTER);
            if (selected) number.setBackground(a.bg(a.ink,20));
            cell.addView(number,new FrameLayout.LayoutParams(a.dp(32),a.dp(32),Gravity.CENTER));
            if (count > 0) {
                View dot = new View(a);
                dot.setBackground(a.bg(a.accent,2));
                FrameLayout.LayoutParams pin = new FrameLayout.LayoutParams(a.dp(4),a.dp(4),Gravity.BOTTOM|Gravity.CENTER_HORIZONTAL);
                pin.bottomMargin = a.dp(1);
                cell.addView(dot,pin);
            }
            cell.setSelected(selected);
            a.visual.clickable(cell,candidate + "，" + count + " 个片刻",()->{day=candidate;a.render();});
        }
        a.space(a.body,16);
        a.rule(a.body);
        a.space(a.body,14);
        String selected = day.toString();
        a.body.addView(a.text(day.getMonthValue() + " 月 " + day.getDayOfMonth() + " 日",19,a.ink));
        if (!counts.containsKey(selected)) {
            a.space(a.body,8);
            a.body.addView(a.text("这一天还没有片刻。",14,a.muted));
        }
        for (JSONObject entry : entries)
            if (entry.optString("local_date").equals(selected)) a.momentRow(a.body,entry);
    }

    private void monthButton(MainActivity a, LinearLayout parent, String symbol, String name, int delta) {
        TextView button = a.text(symbol,26,a.ink);
        button.setGravity(Gravity.CENTER);
        a.visual.clickable(button,name,()->{day=day.plusMonths(delta);a.render();});
        parent.addView(button,a.dp(44),a.dp(44));
    }
}
