package cn.roamind.journal;

import static cn.roamind.journal.Json.*;

import android.app.*;
import android.view.*;
import android.widget.*;

import org.json.*;

import java.util.*;

final class NativeServices {
    static void travel(MainActivity a) {
        boolean tour = a.tab.equals("跟团");
        a.header(tour ? "目的地与行程" : "旅行事务", tour ? "跟团出发" : "游心服务");
        if (a.api == null) {
            a.body.addView(
                    a.text("连接服务器后查看" + (tour ? "在售团期、出发日期与余位。" : "可咨询的住宿、交通及当地体验。"), 16, a.muted));
            a.space(a.body, 16);
            a.action(a.body, "连接服务器", true, a::login);
            return;
        }
        if (!tour) {
            a.link(a.body, "行程、报价与售后", () -> NativeOrders.open(a));
            a.link(a.body, "提交定制咨询", () -> inquire(a));
            a.link(a.body, "我的需求及订单", () -> orders(a));
            a.rule(a.body);
        }
        String path = tour ? "/tours" : "/experiences";
        TextView status = a.text("正在读取可用资源…", 15, a.muted);
        a.body.addView(status);
        Gateway api = a.api;
        a.task(
                () -> api.get(path),
                res -> {
                    JSONArray items = arr(res, "items");
                    status.setText(
                            items.length() == 0
                                    ? "当前没有可用" + (tour ? "团期" : "服务")
                                    : "共 " + items.length() + " 项");
                    for (int i = 0; i < items.length(); i++) {
                        JSONObject item = items.optJSONObject(i);
                        if (item == null) continue;
                        LinearLayout row = a.box(1);
                        a.pad(row, 0, 16, 12);
                        row.addView(
                                a.text(
                                        val(item, "destination") + "   " + val(item, "category"),
                                        13,
                                        a.muted));
                        String title = title(item);
                        row.addView(a.text(title, 21, a.ink));
                        row.setOnClickListener(
                                v ->
                                        a.task(
                                                () ->
                                                        api.get(
                                                                path
                                                                        + "/"
                                                                        + Gateway.enc(
                                                                                val(item, "id"))),
                                                r -> offer(a, r.optJSONObject("item"), tour)));
                        a.body.addView(row);
                        a.rule(a.body);
                    }
                });
        a.link(a.body, "刷新资源", a::render);
    }

    static String title(JSONObject p) {
        String s = val(p, "title");
        return s.isEmpty() ? val(p, "name") : s;
    }

    static void offer(MainActivity a, JSONObject item, boolean tour) {
        if (item == null) return;
        LinearLayout p = a.dialogBox();
        ScrollView scroll = new ScrollView(a);
        scroll.addView(p);
        for (String key : new String[] {"destination", "description"})
            if (!val(item, key).isEmpty()) p.addView(a.text(val(item, key), 16, a.ink));
        if (tour) {
            JSONObject agency = item.optJSONObject("agency");
            if (agency != null)
                for (String[] field :
                        new String[][] {
                            {"name", "旅行社"},
                            {"contract_entity", "合同主体"},
                            {"payment_entity", "收款主体"},
                            {"refund_entity", "退款主体"}
                        })
                    if (!val(agency, field[0]).isEmpty())
                        p.addView(a.text(field[1] + " · " + val(agency, field[0]), 14, a.muted));
            JSONArray days = arr(item, "itinerary");
            for (int i = 0; i < days.length(); i++) {
                JSONObject day = days.optJSONObject(i);
                if (day == null) continue;
                a.rule(p);
                p.addView(
                        a.text(
                                "第 "
                                        + day.optInt("day_number", i + 1)
                                        + " 天 · "
                                        + val(day, "title"),
                                18,
                                a.ink));
                JSONArray stops = arr(day, "stops");
                for (int j = 0; j < stops.length(); j++) {
                    JSONObject stop = stops.optJSONObject(j);
                    if (stop == null) continue;
                    p.addView(
                            a.text(val(stop, "name") + "  " + val(stop, "description"), 15, a.ink));
                }
                for (String[] field :
                        new String[][] {
                            {"transport", "交通"},
                            {"meals", "餐饮"},
                            {"accommodation", "住宿"},
                            {"intensity", "活动强度"},
                            {"free_time", "自由活动"}
                        })
                    if (!val(day, field[0]).isEmpty())
                        p.addView(a.text(field[1] + " · " + val(day, field[0]), 14, a.muted));
            }
            a.rule(p);
            for (String[] field :
                    new String[][] {
                        {"includes", "费用包含"},
                        {"excludes", "费用不含"},
                        {"cancellation_policy", "取消规则"},
                        {"inventory_notice", "报名说明"}
                    })
                if (!val(item, field[0]).isEmpty())
                    p.addView(a.text(field[1] + " · " + val(item, field[0]), 15, a.ink));
            JSONArray dates = arr(item, "departures");
            if (dates.length() == 0) p.addView(a.text("目前没有开放报名的班期", 15, a.muted));
            for (int i = 0; i < dates.length(); i++) {
                JSONObject r = dates.optJSONObject(i);
                if (r == null) continue;
                a.rule(p);
                p.addView(a.text(val(r, "start_date") + " 至 " + val(r, "end_date"), 17, a.ink));
                String seats =
                        r.isNull("available_seats")
                                ? "余位需旅行社核验"
                                : "可用 " + r.optInt("available_seats") + " 位";
                String price =
                        r.isNull("price_cents")
                                ? "价格待核验"
                                : "¥"
                                        + java.math.BigDecimal.valueOf(r.optLong("price_cents"), 2)
                                                .toPlainString()
                                        + " / 人";
                p.addView(a.text(price + " · " + seats, 15, a.ink));
                for (String k : new String[] {"meeting_point", "conditions"})
                    if (!val(r, k).isEmpty()) p.addView(a.text(val(r, k), 14, a.muted));
                if (r.isNull("available_seats") || r.optInt("available_seats") > 0)
                    a.link(p, "申请此班期", () -> book(a, val(r, "id"), true));
            }
        } else {
            if (!item.isNull("min_price_cents"))
                p.addView(
                        a.text(
                                "参考起价 ¥"
                                        + java.math.BigDecimal.valueOf(
                                                        item.optLong("min_price_cents"), 2)
                                                .toPlainString(),
                                17,
                                a.ink));
            JSONObject info = item.optJSONObject("details");
            for (String[] f :
                    new String[][] {
                        {"audience", "适合人群"},
                        {"booking_requirements", "预约条件"},
                        {"safety_notes", "体验提示"},
                        {"cancellation_policy", "退改说明"}
                    })
                if (!val(info, f[0]).isEmpty())
                    p.addView(a.text(f[1] + " · " + val(info, f[0]), 15, a.ink));
            if ("bookable".equals(val(item, "status")))
                a.link(p, "提交预约询价", () -> book(a, val(item, "id"), false));
            else
                a.link(
                        p,
                        "咨询这项服务",
                        () -> {
                            LinearLayout form = a.dialogBox();
                            EditText note = a.field(form, "想了解什么", "向运营人员说明需求", "", true);
                            new AlertDialog.Builder(a)
                                    .setTitle(title(item))
                                    .setView(form)
                                    .setNegativeButton("取消", null)
                                    .setPositiveButton(
                                            "确认提交咨询",
                                            (d, w) ->
                                                    submit(
                                                            a,
                                                            "/trip-requests",
                                                            obj(
                                                                    "destination",
                                                                    val(item, "destination"),
                                                                    "details",
                                                                    obj(
                                                                            "preferred_sku_id",
                                                                            val(item, "id"),
                                                                            "description",
                                                                            a.str(note))),
                                                            "已提交咨询"))
                                    .show();
                        });
        }
        new AlertDialog.Builder(a)
                .setTitle(title(item))
                .setView(scroll)
                .setPositiveButton("关闭", null)
                .show();
    }

    static void book(MainActivity a, String id, boolean tour) {
        LinearLayout p = a.dialogBox();
        EditText date = tour ? null : a.field(p, "使用日期", "YYYY-MM-DD", "", false);
        EditText count = a.field(p, "人数", "", "1", false);
        new AlertDialog.Builder(a)
                .setTitle(tour ? "登记跟团报名" : "提交服务询价")
                .setView(p)
                .setNegativeButton("取消", null)
                .setPositiveButton(
                        "确认提交",
                        (d, w) -> {
                            int n;
                            try {
                                n = Integer.parseInt(a.str(count));
                                if (n < 1) throw new Exception();
                                if (!tour) java.time.LocalDate.parse(a.str(date));
                            } catch (Exception e) {
                                a.toast("请核对人数和日期");
                                return;
                            }
                            Gateway api = a.api;
                            JSONObject body =
                                    tour
                                            ? obj("departure_id", id, "people", n)
                                            : obj("sku_id", id, "date", a.str(date), "people", n);
                            submit(a, tour ? "/tour-bookings" : "/bookings", body, "已提交，请等待人工确认");
                        })
                .show();
    }

    static void submit(MainActivity a, String path, JSONObject body, String label) {
        String key = "order-intent:" + path + ":" + body.toString();
        String old = a.db.get(a.owner, key, "");
        final String op = old.isEmpty() ? uuid() : old;
        a.db.set(a.owner, key, op);
        Gateway api = a.api;
        a.task(
                () -> api.call(path, "POST", body, op),
                r -> {
                    a.db.set(a.owner, key, "");
                    a.toast(label);
                });
    }

    static void inquire(MainActivity a) {
        LinearLayout p = a.dialogBox();
        EditText dest = a.field(p, "目的地", "想去哪里", "", false),
                text = a.field(p, "旅行需求", "交通、日期或其他需要", "", true);
        new AlertDialog.Builder(a)
                .setTitle("定制咨询")
                .setView(p)
                .setNegativeButton("取消", null)
                .setPositiveButton(
                        "提交需求",
                        (d, w) ->
                                submit(
                                        a,
                                        "/trip-requests",
                                        obj(
                                                "destination",
                                                a.str(dest),
                                                "details",
                                                obj("notes", a.str(text))),
                                        "需求已提交"))
                .show();
    }

    static void orders(MainActivity a) {
        Gateway api = a.api;
        a.task(
                () ->
                        obj(
                                "requests",
                                api.get("/me/trip-requests"),
                                "orders",
                                api.get("/me/orders")),
                res -> {
                    StringBuilder b = new StringBuilder();
                    for (String kind : new String[] {"requests", "orders"}) {
                        b.append(kind.equals("orders") ? "\n订单\n" : "旅行需求\n");
                        JSONArray list = arr(res.optJSONObject(kind), "items");
                        if (list.length() == 0) b.append("暂无\n");
                        for (int i = 0; i < list.length(); i++) {
                            JSONObject row = list.optJSONObject(i);
                            b.append(val(row, "destination"))
                                    .append(" ")
                                    .append(val(row, "id"))
                                    .append(" · ")
                                    .append(val(row, "status"))
                                    .append("\n");
                        }
                    }
                    new AlertDialog.Builder(a)
                            .setTitle("我的旅行事务")
                            .setMessage(b.toString())
                            .setPositiveButton("关闭", null)
                            .show();
                });
    }

    static void companion(MainActivity a) {
        if (a.recorder != null) {
            a.toast("请先结束录音");
            return;
        }
        LinearLayout p = a.dialogBox();
        ScrollView scroll = new ScrollView(a);
        scroll.addView(p);
        JSONObject thread = read(a.db.get(a.owner, "thread", "{}"));
        String welcome = val(thread, "welcome");
        if (welcome.isEmpty()) {
            int hour = java.time.LocalTime.now().getHour();
            String[] openings = {"有什么想留下，或想找回的片刻？", "今天想从哪个地方聊起？", "想查一段行程，还是慢慢说说近况？"};
            int index = Integer.parseInt(a.db.get(a.owner, "greeting-count", "0"));
            welcome =
                    (hour < 6 ? "夜深了" : hour < 12 ? "早上好" : hour < 18 ? "下午好" : "晚上好")
                            + "。"
                            + openings[Math.floorMod(index, openings.length)];
            a.db.set(a.owner, "greeting-count", Integer.toString(index + 1));
            put(thread, "welcome", welcome);
            a.db.set(a.owner, "thread", thread.toString());
        }
        TextView intro = a.text(welcome, 17, a.ink);
        intro.setTextIsSelectable(true);
        p.addView(intro);
        LinearLayout history = a.box(1);
        p.addView(history);
        for (int i = 0; i < arr(thread, "turns").length(); i++)
            message(a, history, arr(thread, "turns").optString(i));
        EditText e = a.field(p, "问游心", "输入问题或回忆线索", "", true);
        TextView status = a.text("", 13, a.muted);
        p.addView(status);
        a.link(
                p,
                "在我的片刻中查找",
                () -> {
                    String q = a.str(e);
                    if (q.isEmpty()) return;
                    history.removeAllViews();
                    if (a.api == null) {
                        List<JSONObject> hits = a.db.list(a.owner, q);
                        for (JSONObject d : hits) a.momentRow(history, d);
                        status.setText(
                                hits.isEmpty() ? "此设备没有找到匹配的片刻" : "此设备匹配 " + hits.size() + " 条");
                        return;
                    }
                    Gateway api = a.api;
                    a.task(
                            () -> api.get("/companion/search?q=" + Gateway.enc(q)),
                            r -> {
                                JSONArray hits = arr(r, "items");
                                status.setText(
                                        r.optBoolean("ambiguous_person")
                                                ? "请确认你指的是哪位同行者"
                                                : hits.length() == 0
                                                        ? "没有找到有依据的回忆"
                                                        : "找到 " + hits.length() + " 条原始记录");
                                for (int i = 0; i < hits.length(); i++) {
                                    JSONObject hit = hits.optJSONObject(i);
                                    a.link(
                                            history,
                                            val(hit, "local_date") + "  " + a.summary(hit),
                                            () ->
                                                    a.task(
                                                            () ->
                                                                    api.get(
                                                                            "/moments/"
                                                                                    + Gateway.enc(
                                                                                            val(
                                                                                                    hit,
                                                                                                    "id"))),
                                                            src -> {
                                                                JSONObject m =
                                                                        src.optJSONObject("item");
                                                                new AlertDialog.Builder(a)
                                                                        .setTitle("原始记录")
                                                                        .setMessage(
                                                                                val(m, "text")
                                                                                        + "\n"
                                                                                        + val(
                                                                                                m,
                                                                                                "emotion")
                                                                                        + " "
                                                                                        + val(
                                                                                                m
                                                                                                        .optJSONObject(
                                                                                                                "place"),
                                                                                                "name"))
                                                                        .setPositiveButton(
                                                                                "关闭", null)
                                                                        .show();
                                                            }));
                                }
                            });
                });
        CheckBox consent = new CheckBox(a);
        consent.setText("允许本会话将必要问题字段发送给配置的模型");
        consent.setTextColor(a.ink);
        consent.setChecked(thread.optBoolean("consent"));
        p.addView(consent);
        final ModelPanel.Stream[] active = {null};
        final boolean[] sending = {false};
        TextView response = a.text("", 16, a.ink);
        response.setTextIsSelectable(true);
        p.addView(response);
        a.action(
                p,
                "发送问题",
                true,
                () -> {
                    if (sending[0]) return;
                    String q = a.str(e);
                    if (q.isEmpty()) return;
                    if (a.api == null) {
                        a.toast("请先连接服务器，或使用本机片刻检索");
                        return;
                    }
                    Gateway api = a.api;
                    boolean allow = consent.isChecked();
                    String scope = a.owner;
                    sending[0] = true;
                    ModelPanel.Stream stream = new ModelPanel.Stream();
                    active[0] = stream;
                    status.setText(allow ? "正在连接已授权的模型…" : "正在检索本地规则…");
                    response.setText("");
                    a.io.execute(
                            () -> {
                                try {
                                    String id = val(thread, "id");
                                    if (id.isEmpty()) {
                                        id =
                                                api.call(
                                                                "/ai/conversations",
                                                                "POST",
                                                                obj("model_consent", allow),
                                                                null)
                                                        .getJSONObject("item")
                                                        .getString("id");
                                        put(thread, "id", id);
                                        a.db.set(scope, "welcome:" + id, val(thread, "welcome"));
                                    } else if (allow != thread.optBoolean("consent"))
                                        api.call(
                                                "/ai/conversations/" + Gateway.enc(id) + "/consent",
                                                "PATCH",
                                                obj("model_consent", allow),
                                                null);
                                    put(thread, "consent", allow);
                                    a.db.set(scope, "thread", thread.toString());
                                    JSONObject body = obj("conversation_id", id, "message", q);
                                    String reply =
                                            allow
                                                    ? stream.run(
                                                            api,
                                                            body,
                                                            delta ->
                                                                    a.main.post(
                                                                            () -> {
                                                                                if (active[0]
                                                                                        == stream)
                                                                                    response
                                                                                            .setText(
                                                                                                    delta);
                                                                            }))
                                                    : val(
                                                            api.call(
                                                                    "/ai/dialogue",
                                                                    "POST",
                                                                    body,
                                                                    null),
                                                            "answer");
                                    JSONArray turns = arr(thread, "turns");
                                    turns.put("我 · " + q);
                                    turns.put("游心 · " + reply);
                                    put(thread, "turns", turns);
                                    a.db.set(scope, "thread", thread.toString());
                                    a.main.post(
                                            () -> {
                                                if (active[0] != stream) return;
                                                active[0] = null;
                                                sending[0] = false;
                                                e.setText("");
                                                response.setText("");
                                                status.setText(allow ? "模型回复已保存" : "本地规则回复");
                                                message(a, history, "我 · " + q);
                                                message(a, history, "游心 · " + reply);
                                            });
                                } catch (Exception err) {
                                    a.main.post(
                                            () -> {
                                                if (active[0] != stream) return;
                                                active[0] = null;
                                                sending[0] = false;
                                                status.setText(
                                                        (err.getMessage() == null
                                                                        ? "连接失败"
                                                                        : err.getMessage())
                                                                + " · 可重新发送");
                                            });
                                }
                            });
                });
        a.link(
                p,
                "停止生成",
                () -> {
                    if (active[0] != null) {
                        active[0].cancel();
                        active[0] = null;
                        sending[0] = false;
                        status.setText("已停止显示。请核对会话历史确认服务器保存状态。");
                    }
                });
        if (a.api != null) a.link(p, "模型与记忆授权", () -> ModelPanel.settings(a));
        AlertDialog dlg =
                new AlertDialog.Builder(a)
                        .setTitle("游心")
                        .setView(scroll)
                        .setPositiveButton("关闭", null)
                        .create();
        if (a.api != null) {
            a.link(
                    p,
                    "历史对话",
                    () -> {
                        if (!sending[0]) ChatHistory.open(a, dlg);
                    });
            a.link(
                    p,
                    "开始新对话",
                    () -> {
                        if (!sending[0]) {
                            a.db.set(a.owner, "thread", "{}");
                            dlg.dismiss();
                            companion(a);
                        }
                    });
        }
        a.link(
                p,
                "删除当前会话",
                () ->
                        new AlertDialog.Builder(a)
                                .setMessage("删除本次对话及已保存的消息？")
                                .setNegativeButton("保留", null)
                                .setPositiveButton(
                                        "删除",
                                        (d, w) -> {
                                            String id = val(thread, "id");
                                            if (id.isEmpty()) {
                                                a.db.set(a.owner, "thread", "{}");
                                                dlg.dismiss();
                                            } else if (a.api != null) {
                                                Gateway api = a.api;
                                                a.task(
                                                        () ->
                                                                api.call(
                                                                        "/ai/conversations/"
                                                                                + Gateway.enc(id),
                                                                        "DELETE",
                                                                        obj(),
                                                                        null),
                                                        r -> {
                                                            a.db.set(a.owner, "thread", "{}");
                                                            dlg.dismiss();
                                                        });
                                            }
                                        })
                                .show());
        dlg.setOnDismissListener(
                x -> {
                    if (active[0] != null) {
                        active[0].cancel();
                        active[0] = null;
                    }
                });
        dlg.show();
    }

    static void message(MainActivity a, LinearLayout p, String s) {
        TextView v = a.text(s, 16, a.ink);
        v.setTextIsSelectable(true);
        a.pad(v, 0, 6, 8);
        p.addView(v);
    }
}
