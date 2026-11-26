package cn.roamind.journal;

import static cn.roamind.journal.Json.*;

import android.app.AlertDialog;
import android.widget.*;

import org.json.*;

import java.util.*;

final class MultiMomentShare {
    private final MainActivity a;
    private final Gateway g;
    private final String journey, customer;
    private final LinkedHashMap<String, Entry> chosen = new LinkedHashMap<>();
    private String title = "", hours = "168", location = "hidden";
    private boolean people, time, hotels, prices, reviewed;

    private static final class Entry {
        final JSONObject moment;
        final LinkedHashSet<String> media = new LinkedHashSet<>();
        String caption = "";
        boolean excludePeople, excludePlace, hotel, original;

        Entry(JSONObject moment) {
            this.moment = moment;
        }
    }

    private MultiMomentShare(MainActivity a, String journey, String customer) {
        this.a = a;
        this.g = a.api;
        this.journey = journey;
        this.customer = customer;
    }

    static void fromMoment(MainActivity a, String id) {
        Gateway g = a.api;
        a.task(
                () -> g.get("/moments/" + Gateway.enc(id)).getJSONObject("item"),
                item -> start(a, val(item, "journey_id")));
    }

    static void chooseJourney(MainActivity a, String cursor) {
        Gateway g = a.api;
        a.task(
                () -> g.get("/journeys?limit=30" + cursorParam(cursor)),
                page -> {
                    LinearLayout box = a.dialogBox();
                    AlertDialog dlg =
                            panel(a, "选择分享旅程", box).setNegativeButton("关闭", null).create();
                    JSONArray items = arr(page, "items");
                    for (int i = 0; i < items.length(); i++) {
                        JSONObject item = items.optJSONObject(i);
                        if (item == null) continue;
                        a.link(
                                box,
                                val(item, "title"),
                                () -> {
                                    dlg.dismiss();
                                    start(a, val(item, "id"));
                                });
                    }
                    String next = val(page, "next_cursor");
                    if (!next.isEmpty())
                        a.link(
                                box,
                                "下一页",
                                () -> {
                                    dlg.dismiss();
                                    chooseJourney(a, next);
                                });
                    if (items.length() == 0) box.addView(a.text("暂无已同步旅程", 15, a.muted));
                    dlg.show();
                });
    }

    private static void start(MainActivity a, String journey) {
        if (journey.isEmpty()) {
            a.toast("片刻缺少可分享的旅程");
            return;
        }
        Gateway g = a.api;
        a.task(
                () -> g.get("/me").getJSONObject("customer").getString("id"),
                id -> new MultiMomentShare(a, journey, id).pick(""));
    }

    private static String cursorParam(String cursor) {
        return cursor.isEmpty() ? "" : "&cursor=" + Gateway.enc(cursor);
    }

    private static AlertDialog.Builder panel(MainActivity a, String label, LinearLayout box) {
        ScrollView scroll = new ScrollView(a);
        scroll.addView(box);
        return new AlertDialog.Builder(a).setTitle(label).setView(scroll);
    }

    private static String label(JSONObject item) {
        String date = val(item, "local_date"),
                text = val(item, "text").replaceAll("\\s+", " ").trim();
        if (text.length() > 40) text = text.substring(0, 40) + "…";
        if (text.isEmpty()) text = arr(item, "media_ids").length() > 0 ? "含原件的片刻" : "空白片刻";
        return date.isEmpty() ? text : date + " · " + text;
    }

    private CheckBox toggle(LinearLayout box, String label, boolean checked) {
        CheckBox v = new CheckBox(a);
        v.setText(label);
        v.setTextColor(a.ink);
        v.setChecked(checked);
        box.addView(v);
        return v;
    }

    private void pick(String cursor) {
        a.task(
                () ->
                        g.get(
                                "/journeys/"
                                        + Gateway.enc(journey)
                                        + "/moments?limit=40"
                                        + cursorParam(cursor)),
                page -> {
                    LinearLayout box = a.dialogBox();
                    box.addView(a.text("可选择此旅程中自己写的 1–50 条片刻。", 14, a.muted));
                    AlertDialog dlg =
                            panel(a, "选择要分享的片刻", box)
                                    .setNegativeButton("取消", null)
                                    .setPositiveButton("继续", null)
                                    .create();
                    JSONArray items = arr(page, "items");
                    int own = 0;
                    for (int i = 0; i < items.length(); i++) {
                        JSONObject m = items.optJSONObject(i);
                        if (m == null
                                || !customer.equals(val(m, "author_id"))
                                || !journey.equals(val(m, "journey_id"))) continue;
                        own++;
                        String id = val(m, "id");
                        CheckBox v = toggle(box, label(m), chosen.containsKey(id));
                        v.setOnCheckedChangeListener(
                                (b, on) -> {
                                    if (!on) {
                                        chosen.remove(id);
                                        return;
                                    }
                                    if (chosen.size() >= 50) {
                                        b.setChecked(false);
                                        a.toast("一次最多选择 50 条");
                                        return;
                                    }
                                    chosen.put(id, new Entry(m));
                                });
                    }
                    if (own == 0) box.addView(a.text("本页没有自己写的片刻", 15, a.muted));
                    String next = val(page, "next_cursor");
                    if (!next.isEmpty())
                        a.link(
                                box,
                                "下一页（保留已选）",
                                () -> {
                                    dlg.dismiss();
                                    pick(next);
                                });
                    if (!cursor.isEmpty())
                        a.link(
                                box,
                                "回到第一页",
                                () -> {
                                    dlg.dismiss();
                                    pick("");
                                });
                    dlg.show();
                    dlg.getButton(AlertDialog.BUTTON_POSITIVE)
                            .setOnClickListener(
                                    v -> {
                                        if (chosen.isEmpty()) {
                                            a.toast("请先选择片刻");
                                            return;
                                        }
                                        dlg.dismiss();
                                        settings();
                                    });
                });
    }

    private void settings() {
        LinearLayout box = a.dialogBox();
        AlertDialog dlg =
                panel(a, "组合分享设置", box)
                        .setNegativeButton("返回选择", (d, w) -> pick(""))
                        .setPositiveButton("生成预览", null)
                        .create();
        EditText name = a.field(box, "相册名称", "一段旅程", title, false);
        EditText expiry = a.field(box, "有效时间（小时）", "168", hours, false);
        box.addView(a.text("逐条核对公开内容（" + chosen.size() + " 条）", 16, a.ink));
        Runnable saveInputs =
                () -> {
                    title = a.str(name);
                    hours = a.str(expiry);
                };
        for (Entry e : chosen.values())
            a.link(
                    box,
                    "编辑 · " + label(e.moment),
                    () -> {
                        saveInputs.run();
                        dlg.dismiss();
                        edit(e);
                    });
        toggle(box, "展示同行者", people).setOnCheckedChangeListener((v, on) -> people = on);
        toggle(box, "展示时间", time).setOnCheckedChangeListener((v, on) -> time = on);
        box.addView(a.text("公开地点精度", 15, a.ink));
        RadioGroup places = new RadioGroup(a);
        String[] keys = {"hidden", "region", "full"}, names = {"隐藏地点", "仅国家或地区", "详细地点（含已记录的坐标）"};
        for (int i = 0; i < keys.length; i++) {
            String key = keys[i];
            RadioButton v = new RadioButton(a);
            v.setText(names[i]);
            v.setTextColor(a.ink);
            v.setId(android.view.View.generateViewId());
            places.addView(v);
            if (location.equals(key)) places.check(v.getId());
            v.setOnCheckedChangeListener(
                    (b, on) -> {
                        if (on) location = key;
                    });
        }
        box.addView(places);
        toggle(box, "允许显示标记为住宿的片刻", hotels).setOnCheckedChangeListener((v, on) -> hotels = on);
        toggle(box, "允许原文或原件出现价格", prices).setOnCheckedChangeListener((v, on) -> prices = on);
        toggle(box, "已确认所选原文和原件未经脱敏，可能含身份、住宿或坐标", reviewed)
                .setOnCheckedChangeListener((v, on) -> reviewed = on);
        box.addView(a.text("公开文案与原件中的个人资料需自行核对。已下载的 HTML 无法远程收回。", 14, a.muted));
        dlg.show();
        dlg.getButton(AlertDialog.BUTTON_POSITIVE)
                .setOnClickListener(
                        v -> {
                            saveInputs.run();
                            int expire;
                            try {
                                expire = Integer.parseInt(hours);
                                if (expire < 1 || expire > 8760) throw new NumberFormatException();
                            } catch (NumberFormatException bad) {
                                a.toast("有效时间为 1–8760 小时");
                                return;
                            }
                            boolean hasText = false,
                                    hasMedia = false,
                                    hasCaption = false,
                                    visible = false;
                            JSONArray selection = new JSONArray();
                            for (Entry e : chosen.values()) {
                                hasText |= e.original;
                                hasMedia |= !e.media.isEmpty();
                                hasCaption |= !e.caption.isEmpty();
                                visible |= (!e.hotel || hotels);
                                selection.put(
                                        obj(
                                                "moment_id",
                                                val(e.moment, "id"),
                                                "version",
                                                e.moment.optInt("version"),
                                                "public_caption",
                                                e.caption,
                                                "sensitive_hotel",
                                                e.hotel,
                                                "exclude_text",
                                                !e.original,
                                                "exclude_people",
                                                e.excludePeople,
                                                "exclude_location",
                                                e.excludePlace,
                                                "media_ids",
                                                new JSONArray(e.media)));
                            }
                            if (!visible) {
                                a.toast("所选片刻均标记为住宿且已隐藏");
                                return;
                            }
                            if ((hasText || hasMedia)
                                    && !(reviewed
                                            && people
                                            && time
                                            && hotels
                                            && prices
                                            && location.equals("full"))) {
                                a.toast("公开原文或原件须允许全部敏感字段并确认未经脱敏，或取消所选原文和原件");
                                return;
                            }
                            JSONObject privacy =
                                    obj(
                                            "location",
                                            location,
                                            "hide_people",
                                            !people,
                                            "hide_time",
                                            !time,
                                            "hide_hotels",
                                            !hotels,
                                            "hide_prices",
                                            !prices,
                                            "include_original_text",
                                            hasText,
                                            "include_media",
                                            hasMedia,
                                            "confirm_original_unredacted",
                                            reviewed && (hasText || hasMedia),
                                            "confirm_public_caption",
                                            hasCaption);
                            JSONObject body =
                                    obj(
                                            "title",
                                            title.isEmpty() ? "一段旅程" : title,
                                            "scope",
                                            "link",
                                            "expires_in_hours",
                                            expire,
                                            "settings",
                                            privacy,
                                            "selection",
                                            selection);
                            dlg.dismiss();
                            a.task(
                                    () -> {
                                        JSONObject draft =
                                                g.call(
                                                                "/journeys/"
                                                                        + Gateway.enc(journey)
                                                                        + "/shares",
                                                                "POST",
                                                                body,
                                                                null)
                                                        .getJSONObject("item");
                                        return MomentShare.loadPreview(g, draft);
                                    },
                                    r -> MomentShare.preview(a, r));
                        });
    }

    private void edit(Entry e) {
        LinearLayout box = a.dialogBox();
        box.addView(a.text(label(e.moment), 15, a.ink));
        EditText caption = a.field(box, "公开文案", "另写或核对这条片刻的公开文字", e.caption, true);
        CheckBox noPeople = toggle(box, "此条单独隐藏同行者", e.excludePeople),
                noPlace = toggle(box, "此条单独隐藏地点", e.excludePlace),
                hotel = toggle(box, "标记为住宿片刻", e.hotel),
                original = toggle(box, "选入此条私人原文及情绪", e.original);
        JSONArray attachments = arr(e.moment, "media_ids");
        LinkedHashMap<String, CheckBox> files = new LinkedHashMap<>();
        for (int i = 0; i < attachments.length(); i++) {
            String id = attachments.optString(i);
            files.put(id, toggle(box, "选入原件 " + (i + 1), e.media.contains(id)));
        }
        if (attachments.length() > 0) box.addView(a.text("原件顺序与此片刻中的附件顺序一致。", 14, a.muted));
        panel(a, "编辑这条片刻", box)
                .setNegativeButton("返回", (d, w) -> settings())
                .setPositiveButton(
                        "核对并保存",
                        (d, w) -> {
                            e.caption = a.str(caption);
                            e.excludePeople = noPeople.isChecked();
                            e.excludePlace = noPlace.isChecked();
                            e.hotel = hotel.isChecked();
                            e.original = original.isChecked();
                            e.media.clear();
                            for (Map.Entry<String, CheckBox> x : files.entrySet())
                                if (x.getValue().isChecked()) e.media.add(x.getKey());
                            settings();
                        })
                .show();
    }
}
