package cn.roamind.journal;

import static cn.roamind.journal.Json.*;

import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.net.URI;

final class JourneyDesk {
    static void open(MainActivity a) {
        if (a.api == null) {
            a.login();
            return;
        }
        new AlertDialog.Builder(a)
                .setTitle("旅程与同行")
                .setItems(
                        new String[] {"我的旅程与私密计划", "收到的邀请", "发出的邀请", "分享我的同行编号", "从分享链接创建计划"},
                        (dialog, index) -> {
                            switch (index) {
                                case 0:
                                    journeys(a, "");
                                    break;
                                case 1:
                                    invitations(a, false, "");
                                    break;
                                case 2:
                                    invitations(a, true, "");
                                    break;
                                case 3:
                                    myNumber(a);
                                    break;
                                default:
                                    linkForm(a);
                            }
                        })
                .setNegativeButton("关闭", null)
                .show();
    }

    private static AlertDialog panel(MainActivity a, String title, LinearLayout body) {
        ScrollView scroll = new ScrollView(a);
        scroll.addView(body);
        return new AlertDialog.Builder(a)
                .setTitle(title)
                .setView(scroll)
                .setNegativeButton("关闭", null)
                .show();
    }

    private static String segment(String id) {
        return Gateway.enc(id);
    }

    private static String query(String cursor) {
        return cursor.isEmpty() ? "" : "&cursor=" + segment(cursor);
    }

    private static String role(String value) {
        if ("owner".equals(value)) return "创建者";
        return "editor".equals(value) ? "可协作记录" : "仅可查看";
    }

    private static String name(JSONObject value) {
        String title = val(value, "title");
        return title.isEmpty() ? "未命名旅程" : title;
    }

    private static void myNumber(MainActivity a) {
        Gateway g = a.api;
        a.task(
                () -> g.get("/me").getJSONObject("customer").getString("id"),
                id ->
                        new AlertDialog.Builder(a)
                                .setTitle("我的同行编号")
                                .setMessage(id + "\n\n把编号发给认识的人，以便对方向你定向发出邀请。")
                                .setNegativeButton("关闭", null)
                                .setPositiveButton(
                                        "复制编号",
                                        (d, w) -> {
                                            ClipboardManager manager =
                                                    (ClipboardManager)
                                                            a.getSystemService(
                                                                    Context.CLIPBOARD_SERVICE);
                                            manager.setPrimaryClip(
                                                    ClipData.newPlainText("游心同行编号", id));
                                            a.toast("已复制同行编号");
                                        })
                                .show());
    }

    private static void journeys(MainActivity a, String cursor) {
        Gateway g = a.api;
        a.task(
                () -> g.get("/journeys?limit=30" + query(cursor)),
                res -> {
                    LinearLayout box = a.dialogBox();
                    AlertDialog d = panel(a, "我的旅程与私密计划", box);
                    JSONArray rows = arr(res, "items");
                    if (rows.length() == 0)
                        box.addView(a.text("暂无已同步旅程。可先在记录页保存片刻并同步。", 15, a.muted));
                    for (int i = 0; i < rows.length(); i++) {
                        JSONObject j = rows.optJSONObject(i);
                        if (j == null) continue;
                        a.link(
                                box,
                                name(j),
                                () -> {
                                    d.dismiss();
                                    journey(a, j);
                                });
                    }
                    String next = val(res, "next_cursor");
                    if (!next.isEmpty())
                        a.link(
                                box,
                                "下一页",
                                () -> {
                                    d.dismiss();
                                    journeys(a, next);
                                });
                });
    }

    private static void journey(MainActivity a, JSONObject j) {
        String id = val(j, "id");
        String path = "/journeys/" + segment(id);
        Gateway g = a.api;
        a.task(
                () -> g.get(path + "/members?limit=30"),
                res -> {
                    LinearLayout box = a.dialogBox();
                    AlertDialog d = panel(a, name(j), box);
                    String self = val(res, "self_role");
                    box.addView(a.text("我的权限 · " + role(self), 15, a.muted));
                    if ("owner".equals(self)) {
                        a.link(
                                box,
                                "定向邀请亲友",
                                () -> {
                                    d.dismiss();
                                    invite(a, id);
                                });
                        a.link(
                                box,
                                "查看我的私密计划",
                                () -> {
                                    d.dismiss();
                                    a.task(
                                            () -> g.get(path + "/plan"),
                                            r -> {
                                                JSONObject item = r.optJSONObject("item");
                                                if (item == null) {
                                                    a.toast("此旅程尚未保存独立计划");
                                                    return;
                                                }
                                                readPlan(
                                                        a,
                                                        item.optJSONObject("plan"),
                                                        item.optJSONArray("services"),
                                                        "私密计划");
                                            });
                                });
                    }
                    members(a, j, res, box, d);
                    JSONObject mine = res.optJSONObject("self_member");
                    if (mine != null && !"owner".equals(self))
                        a.link(
                                box,
                                "退出共同旅程",
                                () ->
                                        confirm(
                                                a,
                                                d,
                                                "退出共同旅程？",
                                                "退出后将失去共同内容访问权，自己所写片刻仍归自己。",
                                                path + "/leave",
                                                "POST",
                                                obj("version", mine.optInt("version")),
                                                () -> journeys(a, "")));
                });
    }

    private static void members(
            MainActivity a, JSONObject j, JSONObject res, LinearLayout box, AlertDialog d) {
        String id = val(j, "id"), self = val(res, "self_role");
        JSONArray rows = arr(res, "items");
        for (int i = 0; i < rows.length(); i++) {
            JSONObject m = rows.optJSONObject(i);
            if (m == null) continue;
            String memberRole = val(m, "role"), memberName = val(m, "display_name");
            if (memberName.isEmpty()) memberName = "同行成员";
            String label = memberName + " · " + role(memberRole);
            if (!"owner".equals(self)
                    || "owner".equals(memberRole)
                    || val(m, "customer_id").equals(val(res, "owner_id"))) {
                box.addView(a.text(label, 16, a.ink));
                continue;
            }
            String path = "/journeys/" + segment(id) + "/members/" + segment(val(m, "id"));
            String changed = "editor".equals(memberRole) ? "viewer" : "editor";
            a.link(
                    box,
                    label,
                    () ->
                            new AlertDialog.Builder(a)
                                    .setTitle(label)
                                    .setItems(
                                            new String[] {"改为" + role(changed), "撤销成员访问权"},
                                            (menu, k) -> {
                                                if (k == 0)
                                                    confirm(
                                                            a,
                                                            d,
                                                            "更改角色？",
                                                            "更新后该成员权限为“" + role(changed) + "”。",
                                                            path,
                                                            "PATCH",
                                                            obj(
                                                                    "version",
                                                                    m.optInt("version"),
                                                                    "role",
                                                                    changed),
                                                            () -> journey(a, j));
                                                else
                                                    confirm(
                                                            a,
                                                            d,
                                                            "撤销访问权？",
                                                            "该成员将不能继续读取共同内容，自己的原始记录保留。",
                                                            path,
                                                            "DELETE",
                                                            obj("version", m.optInt("version")),
                                                            () -> journey(a, j));
                                            })
                                    .show());
        }
        String next = val(res, "next_cursor");
        if (!next.isEmpty()) {
            Gateway g = a.api;
            a.link(
                    box,
                    "更多成员",
                    () -> {
                        d.dismiss();
                        a.task(
                                () ->
                                        g.get(
                                                "/journeys/"
                                                        + segment(id)
                                                        + "/members?limit=30"
                                                        + query(next)),
                                r -> {
                                    LinearLayout rest = a.dialogBox();
                                    AlertDialog dialog = panel(a, "更多成员", rest);
                                    members(a, j, r, rest, dialog);
                                });
                    });
        }
    }

    private static void confirm(
            MainActivity a,
            AlertDialog origin,
            String title,
            String note,
            String path,
            String method,
            JSONObject data,
            Runnable after) {
        Gateway g = a.api;
        String scope = a.owner,
                stamp = "journey-operation:" + method + ":" + path + ":" + data.toString();
        new AlertDialog.Builder(a)
                .setTitle(title)
                .setMessage(note)
                .setNegativeButton("取消", null)
                .setPositiveButton(
                        "确认",
                        (d, w) -> {
                            if (g != a.api || !scope.equals(a.owner)) {
                                a.toast("账号已变化，请重新打开");
                                return;
                            }
                            String previous = a.db.get(scope, stamp, ""),
                                    op = previous.isEmpty() ? uuid() : previous;
                            a.db.set(scope, stamp, op);
                            a.task(
                                    () -> g.call(path, method, data, op),
                                    r -> {
                                        a.db.set(scope, stamp, "");
                                        origin.dismiss();
                                        after.run();
                                    });
                        })
                .show();
    }

    private static void invite(MainActivity a, String id) {
        LinearLayout box = a.dialogBox();
        EditText account = a.field(box, "对方的同行编号", "请亲友在“分享我的同行编号”中复制", "", false);
        AlertDialog dialog = panel(a, "定向邀请", box);
        for (String key : new String[] {"viewer", "editor"})
            a.link(
                    box,
                    "邀请为" + role(key),
                    () -> {
                        String target = a.str(account);
                        if (target.isEmpty()) {
                            account.setError("请填写已知亲友的账号编号");
                            return;
                        }
                        confirm(
                                a,
                                dialog,
                                "发送定向邀请？",
                                "仅目标账号可接受，邀请 48 小时后过期。",
                                "/journeys/" + segment(id) + "/invitations",
                                "POST",
                                obj(
                                        "target_customer_id",
                                        target,
                                        "role",
                                        key,
                                        "expires_in_hours",
                                        48),
                                () -> invitations(a, true, ""));
                    });
    }

    private static String inviteState(String code) {
        switch (code) {
            case "pending":
                return "待回应";
            case "accepted":
                return "已接受";
            case "declined":
                return "已谢绝";
            case "revoked":
                return "已撤回";
            case "expired":
                return "已过期";
            default:
                return code;
        }
    }

    private static void invitations(MainActivity a, boolean sent, String cursor) {
        Gateway g = a.api;
        a.task(
                () ->
                        g.get(
                                "/journey-invitations?direction="
                                        + (sent ? "sent" : "received")
                                        + "&limit=30"
                                        + query(cursor)),
                res -> {
                    LinearLayout box = a.dialogBox();
                    AlertDialog d = panel(a, sent ? "发出的邀请" : "收到的邀请", box);
                    JSONArray rows = arr(res, "items");
                    if (rows.length() == 0) box.addView(a.text("暂无邀请", 15, a.muted));
                    for (int i = 0; i < rows.length(); i++) {
                        JSONObject item = rows.optJSONObject(i);
                        if (item == null) continue;
                        String state = val(item, "status"), title = val(item, "journey_title");
                        box.addView(
                                a.text(
                                        (title.isEmpty() ? "同行邀请" : title)
                                                + " · "
                                                + inviteState(state),
                                        17,
                                        a.ink));
                        if (!"pending".equals(state)) continue;
                        box.addView(
                                a.text(
                                        role(val(item, "role"))
                                                + " · 到期 "
                                                + val(item, "expires_at"),
                                        14,
                                        a.muted));
                        for (String action :
                                (sent
                                        ? new String[] {"revoke"}
                                        : new String[] {"accept", "decline"})) {
                            String label =
                                    "accept".equals(action)
                                            ? "接受邀请"
                                            : "revoke".equals(action) ? "撤回邀请" : "谢绝邀请";
                            a.link(
                                    box,
                                    label,
                                    () ->
                                            confirm(
                                                    a,
                                                    d,
                                                    label + "？",
                                                    "这项操作只作用于当前定向邀请。",
                                                    "/journey-invitations/"
                                                            + segment(val(item, "id"))
                                                            + "/"
                                                            + action,
                                                    "POST",
                                                    obj("version", item.optInt("version")),
                                                    () -> invitations(a, sent, "")));
                        }
                    }
                    String next = val(res, "next_cursor");
                    if (!next.isEmpty())
                        a.link(
                                box,
                                "下一页",
                                () -> {
                                    d.dismiss();
                                    invitations(a, sent, next);
                                });
                });
    }

    private static void linkForm(MainActivity a) {
        LinearLayout box = a.dialogBox();
        EditText url = a.field(box, "在线分享链接", "https://…/s/…", "", false);
        AlertDialog d = panel(a, "借鉴旅行路线", box);
        a.link(
                box,
                "查看作者允许复制的内容",
                () -> {
                    String link = a.str(url);
                    if (link.isEmpty()) {
                        url.setError("请粘贴分享页链接");
                        return;
                    }
                    d.dismiss();
                    openSharedLink(a, link);
                });
    }

    static void openSharedLink(MainActivity a, String input) {
        if (a.api == null) {
            a.toast("请先连接分享页所属服务器并登录");
            return;
        }
        Gateway g = a.api;
        String token;
        try {
            URI base = URI.create(g.base), source = URI.create(input.trim());
            if (!base.getScheme().equalsIgnoreCase(source.getScheme())
                    || !base.getRawAuthority().equalsIgnoreCase(source.getRawAuthority())
                    || source.getRawUserInfo() != null) throw new IllegalArgumentException();
            String path = source.getRawPath();
            if (!path.matches("/s/[A-Za-z0-9_-]{8,200}/?")) throw new IllegalArgumentException();
            token = path.split("/")[2];
        } catch (Exception e) {
            a.toast("请使用当前已连接服务器的 /s/ 在线回忆链接");
            return;
        }
        a.task(
                () ->
                        g.get("/published-journeys/" + segment(token) + "/copy-template")
                                .getJSONObject("view"),
                view -> {
                    LinearLayout box =
                            planBody(a, view.optJSONObject("plan"), view.optJSONArray("services"));
                    box.addView(a.text("仅使用作者授权的路线结构和服务引用。不会预订或生成已到访记录。", 14, a.muted));
                    JSONObject initial = view.optJSONObject("plan");
                    if (initial == null) {
                        a.toast("授权路线当前不可用");
                        return;
                    }
                    EditText title =
                            a.field(box, "我的计划名称", "可在创建前调整", val(initial, "title"), false);
                    EditText start =
                            a.field(
                                    box,
                                    "我的出发日期",
                                    "可留空或填 YYYY-MM-DD",
                                    val(initial, "start_date"),
                                    false);
                    AlertDialog d = panel(a, "授权内容预览", box);
                    a.link(
                            box,
                            "查看创建前预览",
                            () -> {
                                JSONObject plan = read(initial.toString());
                                String newTitle = a.str(title);
                                if (newTitle.isEmpty()) {
                                    title.setError("请填写计划名称");
                                    return;
                                }
                                put(plan, "title", newTitle);
                                String date = a.str(start);
                                try {
                                    if (date.isEmpty()) {
                                        put(plan, "start_date", JSONObject.NULL);
                                        put(plan, "end_date", JSONObject.NULL);
                                    } else {
                                        java.time.LocalDate day = java.time.LocalDate.parse(date);
                                        put(plan, "start_date", date);
                                        put(
                                                plan,
                                                "end_date",
                                                day.plusDays(plan.optInt("duration_days", 1) - 1)
                                                        .toString());
                                    }
                                } catch (java.time.DateTimeException e) {
                                    start.setError("日期格式为 YYYY-MM-DD");
                                    return;
                                }
                                d.dismiss();
                                a.task(
                                        () ->
                                                g.call(
                                                        "/journey-copies/preview",
                                                        "POST",
                                                        obj(
                                                                "token",
                                                                token,
                                                                "template_version",
                                                                view.optInt("template_version"),
                                                                "plan",
                                                                plan),
                                                        uuid()),
                                        r -> copyPreview(a, r));
                            });
                });
    }

    private static void copyPreview(MainActivity a, JSONObject preview) {
        JSONObject v = preview.optJSONObject("view");
        if (v == null) {
            a.toast("预览不可用，请重新打开分享");
            return;
        }
        LinearLayout box = planBody(a, v.optJSONObject("plan"), v.optJSONArray("services"));
        AlertDialog d = panel(a, "创建我的私密计划", box);
        String previewId = val(preview, "preview_id"), stamp = "copy-client:" + previewId;
        String old = a.db.get(a.owner, stamp, ""), client = old.isEmpty() ? uuid() : old;
        a.db.set(a.owner, stamp, client);
        a.link(
                box,
                "确认创建私密计划",
                () ->
                        confirm(
                                a,
                                d,
                                "创建私密计划？",
                                "将保存上方授权内容。不会产生订单或真实旅行片刻。",
                                "/journey-copies/confirm",
                                "POST",
                                obj(
                                        "preview_id",
                                        previewId,
                                        "preview_hash",
                                        val(preview, "preview_hash"),
                                        "client_id",
                                        client),
                                () -> {
                                    a.db.set(a.owner, stamp, "");
                                    a.toast("已创建私密计划");
                                    journeys(a, "");
                                }));
    }

    private static void readPlan(
            MainActivity a, JSONObject plan, JSONArray services, String title) {
        panel(a, title, planBody(a, plan, services));
    }

    private static LinearLayout planBody(MainActivity a, JSONObject plan, JSONArray services) {
        LinearLayout box = a.dialogBox();
        if (plan == null) return box;
        box.addView(a.text(name(plan), 21, a.ink));
        if (!val(plan, "destination").isEmpty())
            box.addView(a.text(val(plan, "destination"), 16, a.ink));
        String dates =
                val(plan, "start_date").isEmpty()
                        ? "日期待定"
                        : val(plan, "start_date") + " 至 " + val(plan, "end_date");
        box.addView(
                a.text(
                        dates
                                + " · "
                                + plan.optInt("duration_days", 1)
                                + " 天 · "
                                + val(plan, "timezone"),
                        14,
                        a.muted));
        if (!plan.isNull("budget_cents"))
            box.addView(
                    a.text(
                            "计划预算 ¥"
                                    + java.math.BigDecimal.valueOf(plan.optLong("budget_cents"), 2)
                                            .toPlainString(),
                            15,
                            a.ink));
        JSONObject party = plan.optJSONObject("party");
        if (party != null)
            box.addView(
                    a.text(
                            "成人 "
                                    + party.optInt("adults")
                                    + " · 儿童 "
                                    + party.optInt("children")
                                    + " · 长者 "
                                    + party.optInt("seniors"),
                            14,
                            a.muted));
        JSONArray interests = arr(plan, "interests");
        StringBuilder tags = new StringBuilder();
        for (int i = 0; i < interests.length(); i++) {
            if (tags.length() > 0) tags.append("、");
            tags.append(interests.optString(i));
        }
        if (tags.length() > 0) box.addView(a.text("兴趣 · " + tags, 14, a.muted));
        String pace = val(plan, "pace");
        if (!pace.isEmpty()) box.addView(a.text("节奏 · " + pace, 14, a.muted));
        JSONArray stops = arr(plan, "stops");
        for (int i = 0; i < stops.length(); i++) {
            JSONObject stop = stops.optJSONObject(i);
            if (stop == null) continue;
            a.rule(box);
            box.addView(
                    a.text("第 " + stop.optInt("day", 1) + " 天 · " + val(stop, "title"), 16, a.ink));
            if (!val(stop, "note").isEmpty()) box.addView(a.text(val(stop, "note"), 15, a.muted));
            JSONObject place = stop.optJSONObject("place");
            if (place != null && !val(place, "name").isEmpty())
                box.addView(a.text(val(place, "name"), 14, a.muted));
        }
        if (services != null)
            for (int i = 0; i < services.length(); i++) {
                JSONObject svc = services.optJSONObject(i);
                if (svc != null) box.addView(a.text("服务参考 · " + val(svc, "title"), 14, a.muted));
            }
        return box;
    }
}
