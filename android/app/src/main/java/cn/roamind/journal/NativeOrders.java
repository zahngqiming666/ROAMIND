package cn.roamind.journal;

import android.app.AlertDialog;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import org.json.JSONArray;
import org.json.JSONObject;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.Locale;
import java.util.UUID;
import static cn.roamind.journal.Json.*;

final class NativeOrders {
    final MainActivity a;
    final Gateway api;
    private AlertDialog dialog;
    private LinearLayout page;
    private int screen;

    private NativeOrders(MainActivity activity) {
        a = activity;
        api = activity.api;
    }

    static void open(MainActivity a) {
        if (a.api != null) new NativeOrders(a).home();
    }

    LinearLayout show(String title, Runnable back) {
        if (dialog != null) dialog.dismiss();
        screen++;
        page = a.dialogBox();
        page.setFocusableInTouchMode(true);
        ScrollView scroll = new ScrollView(a);
        scroll.addView(page);
        AlertDialog.Builder builder = new InteriorDialog(a).setTitle(title).setView(scroll);
        builder.setNegativeButton(back == null ? "关闭" : "返回", null);
        dialog = builder.show();
        AlertDialog current = dialog;
        current.getButton(AlertDialog.BUTTON_NEGATIVE).setOnClickListener(v -> {
            screen++;
            if (back != null) back.run();
            else current.dismiss();
        });
        current.setOnCancelListener(d -> {
            screen++;
            if (back != null) back.run();
        });
        return page;
    }

    void home() {
        show("我的旅行事务", null);
        InteriorDialog.group(a,page,"行程与计划");
        link("编辑私人行程", () -> new NativePlan(this).journeys(""));
        InteriorDialog.group(a,page,"需求与预订");
        for (Section section : Section.values()) {if(section==Section.TICKETS)InteriorDialog.group(a,page,"服务跟进");link(section.label, () -> list(section));}
    }

    void link(String text, Runnable run) { a.link(page, text, run); }
    void line(String value) { if (!value.isEmpty()) page.addView(a.text(value, 15, a.ink)); }
    void readPath(String path, MainActivity.Done<JSONObject> done) {
        int current = ++screen;
        a.task(() -> api.get(path), data -> {
            if (screen == current) done.accept(data);
        });
    }

    void write(String path, String method, JSONObject body, MainActivity.Done<JSONObject> done) {
        String fingerprint = method + path + body;
        String key = "travel-operation:" + UUID.nameUUIDFromBytes(fingerprint.getBytes(StandardCharsets.UTF_8));
        String saved = a.db.get(a.owner, key, "");
        String op = saved.isEmpty() ? uuid() : saved;
        a.db.set(a.owner, key, op);
        int current = screen;
        a.task(() -> api.call(path, method, body, op), data -> {
            a.db.set(a.owner, key, "");
            if (screen == current && dialog != null && dialog.isShowing()) done.accept(data);
        });
    }

    enum Section {
        QUOTES("我的报价", "quotes"), ORDERS("定制订单", "orders"), TOURS("跟团订单", "tour-orders"),
        SERVICES("在地服务预约", "service-bookings"), TICKETS("定制售后工单", "tickets");
        final String label, path;
        Section(String label, String path) { this.label = label; this.path = path; }
    }

    static String amount(JSONObject row, String key) {
        return row == null || row.isNull(key) ? "" :
                String.format(Locale.CHINA, "¥%.2f", row.optLong(key) / 100.0);
    }

    static String state(String value) {
        switch (value) {
            case "sent": return "待确认";
            case "superseded": return "已被新版替代";
            case "accepted": return "已接受";
            case "awaiting_contract": return "待签合同";
            case "awaiting_payment": return "待付款核验";
            case "confirmed": return "已确认";
            case "preparing": return "准备中";
            case "scheduled": return "已安排";
            case "exception": return "有异常待处理";
            case "pending": return "待处理";
            case "fulfilling": case "in_progress": case "travelling": return "履约中";
            case "cancelling": return "取消办理中";
            case "cancelled": return "已取消";
            case "completed": return "已完成";
            case "after_sales": return "售后处理中";
            case "new": case "reported": return "已提交";
            case "reviewing": case "processing": return "处理中";
            case "awaiting_confirmation": return "待确认结果";
            case "closed": case "resolved": return "已结束";
            case "pay_on_arrival": return "到店付";
            case "bank_transfer": return "银行转账核验";
            case "refund": return "退款申请";
            case "complaint": return "投诉";
            case "disputed": return "争议";
            case "special_cancellation": return "特殊取消申请";
            default: return value;
        }
    }

    void field(JSONObject row, String key, String label) {
        String value = key.endsWith("_cents") ? amount(row, key) : val(row, key);
        if (key.endsWith("_at") && value.contains("T")) {
            try {
                value = OffsetDateTime.parse(value).atZoneSameInstant(ZoneId.systemDefault())
                        .format(DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm", Locale.CHINA));
            } catch (DateTimeParseException ignored) {
                // Keep unrecognized historical values visible for reconciliation.
            }
        }
        InteriorDialog.fact(a,page,label,state(value));
    }

    void list(Section section) {
        readPath("/me/" + section.path, data -> {
            show(section.label, this::home);
            JSONArray rows = arr(data, "items");
            if (rows.length() == 0) line("暂无" + section.label);
            for (int i = 0; i < rows.length(); i++) {
                JSONObject item = rows.optJSONObject(i);
                String id = val(item, "id");
                if (id.isEmpty()) continue;
                String title = section == Section.QUOTES ? "报价 V" + item.optInt("revision", 1)
                        : section == Section.TICKETS ? state(val(item, "category")) : section.label;
                link(title + " · " + state(val(item, "status")) + "  " + amount(item, "total_cents") + "\n" + id,
                        () -> detail(section, id));
            }
        });
    }

    void detail(Section section, String id) {
        String path = "/" + section.path + "/" + Gateway.enc(id);
        readPath(path, data -> {
            JSONObject item = data.optJSONObject("item");
            if (item == null) return;
            show(section.label + "详情", () -> list(section));
            LinearLayout summary=a.box(1);a.pad(summary,16,15,17);
            summary.setBackground(a.bg(InteriorDialog.surface(a),16));page.addView(summary);
            String current=state(val(item,"status"));
            android.widget.TextView statusText=a.text(current,17,a.ink);statusText.setTypeface(android.graphics.Typeface.DEFAULT,android.graphics.Typeface.BOLD);summary.addView(statusText);
            statusText.setContentDescription("当前状态 · "+current);
            String total=amount(item,"total_cents");
            if(!total.isEmpty()){
                a.space(summary,5);android.widget.TextView fee=a.text(total,27,a.ink);
                fee.setTypeface(android.graphics.Typeface.DEFAULT,android.graphics.Typeface.BOLD);fee.setContentDescription("总价 · "+total);summary.addView(fee);
            }
            InteriorDialog.group(a,page,"事务资料");
            field(item, "id", "编号");
            field(item, "payment_mode", "付款安排");
            field(item, "expires_at", "有效至");
            field(item, "terms", "服务、付款与退改条款");
            field(item, "contract_text", "合同");
            field(item, "starts_at", "开始时间");
            field(item, "ends_at", "结束时间");
            field(item, "verification_code", "核销码");
            field(item, "description", "说明");
            field(item, "result", "处理结果");
            entries(data, "items", "服务明细与履约");
            entries(data, "changes", "履约动态");
            entries(data, "payments", "付款记录");
            entries(data, "finance", "资金记录");
            entries(data, "refunds", "退款记录");
            entries(data, "actions", "工单处理进度");
            entries(data, "cases", "预约售后");
            String status = val(item, "status");
            switch (section) {
                case QUOTES:
                    if ("sent".equals(status)) link("阅读并确认报价", () -> accept(id, item));
                    break;
                case ORDERS:
                    if ("awaiting_payment".equals(status) || "confirmed".equals(status) || "fulfilling".equals(status))
                        link("申请取消", () -> issue(section, id, "取消"));
                    link("申请退款", () -> issue(section, id, "退款"));
                    link("提交售后问题", () -> issue(section, id, "投诉"));
                    break;
                case TOURS:
                    if (!"cancelled".equals(status) && !"cancelling".equals(status) && !"completed".equals(status))
                        link("申请取消", () -> issue(section, id, "取消"));
                    link("申请退款", () -> issue(section, id, "退款"));
                    link("查看跟团售后", () -> readPath(path + "/aftercare", after -> {
                        show("跟团售后", () -> detail(section, id));
                        if (arr(after, "tickets").length() == 0) line("暂无售后工单");
                        entries(after, "tickets", "售后工单");
                        entries(after, "quotes", "退改报价");
                    }));
                    break;
                case SERVICES:
                    JSONObject policy = item.optJSONObject("policy_snapshot");
                    field(policy, "public_text", "取消政策");
                    link("申请人工取消", () -> issue(section, id, "取消"));
                    link("申请退款核查", () -> issue(section, id, "退款"));
                    break;
                default: break;
            }
            link("刷新进度", () -> detail(section, id));
        });
    }

    void entries(JSONObject data, String key, String title) {
        JSONArray rows = arr(data, key);
        if (rows.length() == 0) return;
        a.rule(page);
        InteriorDialog.group(a,page,title);
        for (int i = 0; i < rows.length(); i++) {
            JSONObject item = rows.optJSONObject(i);
            if (item == null) continue;
            field(item, "title", "项目"); field(item, "date", "日期");
            field(item, "starts_at", "开始"); field(item, "ends_at", "结束");
            field(item, "status", "状态"); field(item, "to_status", "进度");
            field(item, "category", "类别"); field(item, "kind", "类型");
            field(item, "amount_cents", "金额"); field(item, "note", "说明");
            field(item, "description", "说明"); field(item, "result", "结果");
            field(item, "reason", "原因"); field(item, "created_at", "登记时间");
            JSONObject info = item.optJSONObject("details");
            field(info, "date", "服务日期"); field(info, "people", "人数");
            field(info, "meeting_point", "集合地点"); field(info, "contact", "联系人");
            field(info, "notes", "注意事项");
            field(info, "supplier_price_cents", "供应商报价"); field(info, "service_fee_cents", "服务费");
            field(info, "cancellation_policy", "退改政策");
        }
    }

    void accept(String id, JSONObject quote) {
        new InteriorDialog(a).setTitle("确认报价并生成订单")
                .setMessage("确认已阅读费用、付款与退改条款，接受本版报价 " + amount(quote, "total_cents") + "？")
                .setNegativeButton("再看看", null)
                .setPositiveButton("确认生成订单", (d,w) ->
                    write("/quotes/" + Gateway.enc(id) + "/accept", "POST",
                            obj("version", quote.optInt("version"), "accept_terms", true),
                            res -> detail(Section.ORDERS, val(res.optJSONObject("item"), "id"))))
                .show();
    }

    void issue(Section section, String id, String kind) {
        show("申请" + kind, () -> detail(section, id));
        boolean cancel = "取消".equals(kind), service = section == Section.SERVICES;
        line(cancel ? "请说明取消原因。工作人员会按订单条款核对后续办理进度。" :
                "请说明事实及希望的处理结果。退款金额与到账以实际处理记录为准。");
        EditText note = a.field(page, "情况说明", "填写原因或需要协助的情况", "", true);
        link("提交申请", () -> {
            String reason = a.str(note);
            if (reason.isEmpty()) { note.setError("请填写情况说明"); return; }
            String path = "/" + section.path + "/" + Gateway.enc(id);
            JSONObject body;
            if (cancel) {
                path += "/cancel";
                body = obj("reason", reason);
                if (service) put(body, "assistance", true);
            } else if (service) {
                path += "/cases";
                body = obj("kind", "disputed", "description", "退款核查：" + reason);
            } else {
                path += "/tickets";
                body = obj("category", "退款".equals(kind) ? "refund" : "complaint", "description", reason);
            }
            write(path, "POST", body, data -> {
                a.toast("申请已提交");
                if (section == Section.ORDERS && !cancel)
                    detail(Section.TICKETS, val(data.optJSONObject("item"), "id"));
                else detail(section, id);
            });
        });
    }
}
