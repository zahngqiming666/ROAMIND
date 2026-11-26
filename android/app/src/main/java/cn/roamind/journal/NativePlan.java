package cn.roamind.journal;

import android.app.AlertDialog;
import android.widget.EditText;
import android.widget.LinearLayout;
import org.json.JSONArray;
import org.json.JSONObject;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import static cn.roamind.journal.Json.*;

final class NativePlan {
    private final NativeOrders nav;
    private final MainActivity a;
    private String journeyId, journeyName;
    private JSONObject plan;
    private int version;
    private final ArrayList<Stop> stops = new ArrayList<>();

    NativePlan(NativeOrders parent) { nav = parent; a = parent.a; }

    void journeys(String cursor) {
        nav.readPath("/journeys?limit=30" + (cursor.isEmpty() ? "" : "&cursor=" + Gateway.enc(cursor)), data -> {
            nav.show("选择私人行程", nav::home);
            nav.link("新建私人行程", this::create);
            JSONArray rows = arr(data, "items");
            for (int i = 0; i < rows.length(); i++) {
                JSONObject item = rows.optJSONObject(i);
                if (!"owner".equals(val(item, "role"))) continue;
                nav.link(val(item, "title"), () -> load(item));
            }
            String next = val(data, "next_cursor");
            if (!next.isEmpty()) nav.link("下一页", () -> journeys(next));
        });
    }

    private void create() {
        LinearLayout page = nav.show("新建私人行程", () -> journeys(""));
        EditText name = a.field(page, "行程名", "给行程起一个名字", "", false);
        nav.link("创建行程", () -> {
            String value = a.str(name);
            if (value.isEmpty()) { name.setError("请填写行程名"); return; }
            nav.write("/journeys", "POST", obj("title", value), res -> load(res.optJSONObject("item")));
        });
    }

    private String path() { return "/journeys/" + Gateway.enc(journeyId) + "/plan"; }

    private void load(JSONObject journey) {
        journeyId = val(journey, "id");
        journeyName = val(journey, "title");
        nav.readPath(path(), data -> {
            JSONObject item = data.optJSONObject("item");
            version = item == null ? 0 : item.optInt("version");
            plan = item == null ? obj("title", journeyName, "duration_days", 1) : item.optJSONObject("plan");
            if (version == 0) edit(); else saved();
        });
    }

    private void saved() {
        nav.show("已保存的私人计划", () -> journeys(""));
        nav.line(val(plan, "title"));
        nav.field(plan, "destination", "目的地");
        nav.field(plan, "duration_days", "天数");
        nav.field(plan, "start_date", "出发"); nav.field(plan, "end_date", "结束");
        nav.link("编辑日程", this::edit);
        nav.link("转为定制咨询", this::consult);
        JSONArray rows = arr(plan, "stops");
        for (int i = 0; i < rows.length(); i++) {
            JSONObject s = rows.optJSONObject(i);
            nav.line("第 " + s.optInt("day") + " 天 · " + val(s, "title"));
            nav.line(val(s, "note"));
        }
    }

    private final class Stop {
        final JSONObject source;
        final EditText day, title, note;
        Stop(LinearLayout parent, JSONObject item) {
            source = item;
            LinearLayout row = a.box(1);
            parent.addView(row);
            a.rule(row);
            day = a.field(row, "第几天", "1", Integer.toString(item.optInt("day", 1)), false);
            title = a.field(row, "日程地点或活动", "例如，晨间市集", val(item, "title"), false);
            note = a.field(row, "私人备注", "可选", val(item, "note"), false);
            a.link(row, "移除此项", () -> { stops.remove(this); parent.removeView(row); });
        }
        JSONObject value() {
            JSONObject s = read(source.toString());
            int n = positive(day);
            String name = a.str(title);
            if (name.isEmpty()) { title.setError("请填写活动"); throw new IllegalArgumentException("请填写活动"); }
            put(s, "day", n); put(s, "title", name); put(s, "note", a.str(note));
            return s;
        }
    }

    private int positive(EditText field) {
        try {
            int n = Integer.parseInt(a.str(field));
            if (n > 0) return n;
        } catch (NumberFormatException ignored) { }
        field.setError("请输入正整数");
        throw new IllegalArgumentException("请输入正整数");
    }

    private void edit() {
        LinearLayout page = nav.show("编辑私人日程", version == 0 ? () -> journeys("") : this::saved);
        EditText name = a.field(page, "计划名", "可选", val(plan, "title"), false);
        EditText dest = a.field(page, "目的地", "想去哪里", val(plan, "destination"), false);
        EditText days = a.field(page, "计划天数", "1", Integer.toString(plan.optInt("duration_days", 1)), false);
        EditText start = a.field(page, "出发日期", "YYYY-MM-DD，可留空", val(plan, "start_date"), false);
        EditText end = a.field(page, "结束日期", "YYYY-MM-DD，可留空", val(plan, "end_date"), false);
        LinearLayout rows = a.box(1);
        page.addView(rows);
        stops.clear();
        JSONArray items = arr(plan, "stops");
        for (int i = 0; i < items.length(); i++) stops.add(new Stop(rows, items.optJSONObject(i)));
        nav.link("添加日程项", () -> stops.add(new Stop(rows, obj("key", uuid(), "day", 1))));
        nav.link("保存私人计划", () -> {
            JSONObject next = read(plan.toString());
            try {
                String from = a.str(start), to = a.str(end);
                if (from.isEmpty() != to.isEmpty()) throw new IllegalArgumentException("请同时填写出发与结束日期");
                int duration = positive(days);
                if (!from.isEmpty()) {
                    long span = ChronoUnit.DAYS.between(LocalDate.parse(from), LocalDate.parse(to)) + 1;
                    if (span < 1 || span > 3652059) throw new IllegalArgumentException("请核对日期范围");
                    duration = (int) span;
                }
                JSONArray result = new JSONArray();
                for (Stop stop : stops) {
                    JSONObject s = stop.value();
                    if (s.optInt("day") > duration) throw new IllegalArgumentException("日程项超出了计划天数");
                    result.put(s);
                }
                put(next, "title", a.str(name)); put(next, "destination", a.str(dest));
                put(next, "duration_days", duration); put(next, "stops", result);
                put(next, "start_date", from.isEmpty() ? JSONObject.NULL : from);
                put(next, "end_date", to.isEmpty() ? JSONObject.NULL : to);
            } catch (java.time.format.DateTimeParseException error) {
                a.toast("日期格式为 YYYY-MM-DD"); return;
            } catch (IllegalArgumentException error) { a.toast(error.getMessage()); return; }
            nav.write(path(), "PUT", obj("version", version, "plan", next), res -> {
                JSONObject item = res.optJSONObject("item");
                plan = item.optJSONObject("plan"); version = item.optInt("version"); saved();
            });
        });
    }

    private void consult() {
        LinearLayout page = nav.show("定制咨询草稿", this::saved);
        nav.line("提交给旅行服务团队的内容如下。私人日程项和备注保留在手账内。");
        EditText dest = a.field(page, "目的地", "想去哪里", val(plan, "destination"), false);
        EditText from = a.field(page, "出发日期", "YYYY-MM-DD，可留空", val(plan, "start_date"), false);
        EditText to = a.field(page, "结束日期", "YYYY-MM-DD，可留空", val(plan, "end_date"), false);
        JSONObject party = plan.optJSONObject("party");
        int adults = party == null ? 1 : party.optInt("adults", 1) + party.optInt("seniors");
        int children = party == null ? 0 : party.optInt("children");
        nav.line("同行 · 成人 " + adults + " 位，儿童 " + children + " 位");
        nav.field(plan, "budget_cents", "预算");
        EditText notes = a.field(page, "给顾问的说明", "可选，只写愿意告诉顾问的内容", "", false);
        nav.link("确认提交咨询", () -> {
            if (a.str(dest).isEmpty()) { dest.setError("请填写目的地"); return; }
            JSONObject details = obj("adults", adults, "children", children, "notes", a.str(notes));
            if (!plan.isNull("budget_cents")) {
                put(details, "budget_min", plan.optLong("budget_cents"));
                put(details, "budget_max", plan.optLong("budget_cents"));
            }
            JSONObject body = obj("destination", a.str(dest), "details", details);
            if (!a.str(from).isEmpty()) put(body, "start_date", a.str(from));
            if (!a.str(to).isEmpty()) put(body, "end_date", a.str(to));
            nav.write("/trip-requests", "POST", body, data -> {
                JSONObject req = data.optJSONObject("item");
                nav.show("咨询已提交", this::saved);
                nav.field(req, "id", "需求编号"); nav.field(req, "destination", "目的地");
                nav.line("可在游心服务的「我的需求及订单」查看进度。");
            });
        });
    }
}
