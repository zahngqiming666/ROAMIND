package cn.roamind.journal;

import static cn.roamind.journal.Json.*;

import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.webkit.WebView;
import android.widget.*;

import org.json.*;

import java.util.*;

/**
 * Creates a projection using the server share contract; raw private metadata never enters the
 * preview.
 */
final class MomentShare {
    static void choose(MainActivity a, JSONObject d) {
        String cloud = val(d, "_cloud");
        if (a.api == null || cloud.isEmpty() || d.optInt("_pending") != 0) {
            a.toast("请先同步此片刻，再生成分享预览");
            return;
        }
        LinearLayout p = a.dialogBox();
        ScrollView scroll = new ScrollView(a);
        scroll.addView(p);
        EditText title = a.field(p, "相册名称", "一段旅程", "", false),
                caption = a.field(p, "公开文字", "另写一段希望公开的文字", "", true);
        CheckBox date = new CheckBox(a);
        date.setText("展示时间");
        date.setTextColor(a.ink);
        p.addView(date);
        CheckBox location = new CheckBox(a);
        location.setText("展示大致地区");
        location.setTextColor(a.ink);
        p.addView(location);
        p.addView(a.text("此预览只含所选日期、地点和公开文案。在线链接可撤销，已下载的 HTML 无法远程收回。", 14, a.muted));
        EditText hours = a.field(p, "有效时间（小时）", "168", "168", false);
        new AlertDialog.Builder(a)
                .setTitle("分享这个片刻")
                .setView(scroll)
                .setNegativeButton("取消", null)
                .setPositiveButton(
                        "生成预览",
                        (di, w) -> {
                            int h;
                            try {
                                h = Integer.parseInt(a.str(hours));
                                if (h < 1 || h > 8760) throw new Exception();
                            } catch (Exception e) {
                                a.toast("有效时间为 1–8760 小时");
                                return;
                            }
                            String publicTitle = a.str(title), publicText = a.str(caption);
                            Gateway g = a.api;
                            JSONObject privacy =
                                    obj(
                                            "location",
                                            location.isChecked() ? "region" : "hidden",
                                            "hide_people",
                                            true,
                                            "hide_time",
                                            !date.isChecked(),
                                            "hide_prices",
                                            true,
                                            "hide_hotels",
                                            true,
                                            "include_original_text",
                                            false,
                                            "include_media",
                                            false,
                                            "confirm_public_caption",
                                            true);
                            a.task(
                                    () -> {
                                        JSONObject m =
                                                g.get("/moments/" + Gateway.enc(cloud))
                                                        .getJSONObject("item");
                                        JSONArray selected =
                                                new JSONArray()
                                                        .put(
                                                                obj(
                                                                        "moment_id",
                                                                        cloud,
                                                                        "version",
                                                                        m.getInt("version"),
                                                                        "public_caption",
                                                                        publicText));
                                        JSONObject draft =
                                                g.call(
                                                                "/moments/"
                                                                        + Gateway.enc(cloud)
                                                                        + "/shares",
                                                                "POST",
                                                                obj(
                                                                        "scope",
                                                                        "link",
                                                                        "title",
                                                                        publicTitle.isEmpty()
                                                                                ? "一段旅程"
                                                                                : publicTitle,
                                                                        "expires_in_hours",
                                                                        h,
                                                                        "selection",
                                                                        selected,
                                                                        "settings",
                                                                        privacy),
                                                                null)
                                                        .getJSONObject("item");
                                        String path =
                                                "/journey-shares/"
                                                        + Gateway.enc(draft.getString("id"));
                                        JSONObject preview =
                                                g.call(
                                                        path + "/preview",
                                                        "POST",
                                                        obj("version", draft.getInt("version")),
                                                        null);
                                        JSONObject it = preview.getJSONObject("item");
                                        JSONObject doc =
                                                g.get(
                                                        path
                                                                + "/html?version="
                                                                + it.getInt("version")
                                                                + "&preview_hash="
                                                                + Gateway.enc(
                                                                        preview.getString(
                                                                                "preview_hash")));
                                        return obj("preview", preview, "doc", doc);
                                    },
                                    r -> preview(a, r));
                        })
                .show();
    }

    static void preview(MainActivity a, JSONObject r) {
        JSONObject p = r.optJSONObject("preview"),
                it = p.optJSONObject("item"),
                doc = r.optJSONObject("doc");
        String html = val(doc, "html");
        WebView page = new WebView(a);
        page.getSettings().setJavaScriptEnabled(false);
        page.getSettings().setAllowFileAccess(false);
        page.getSettings().setAllowContentAccess(false);
        page.getSettings().setBlockNetworkLoads(true);
        page.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
        AlertDialog dlg =
                new AlertDialog.Builder(a)
                        .setTitle("发布前预览")
                        .setView(page)
                        .setPositiveButton(
                                "发布在线链接",
                                (d, w) -> {
                                    Gateway g = a.api;
                                    a.task(
                                            () ->
                                                    g.call(
                                                            "/journey-shares/"
                                                                    + Gateway.enc(val(it, "id"))
                                                                    + "/publish",
                                                            "POST",
                                                            obj(
                                                                    "version",
                                                                    it.optInt("version"),
                                                                    "preview_hash",
                                                                    val(p, "preview_hash")),
                                                            null),
                                            result -> {
                                                String url = g.base + val(result, "url");
                                                link(a, url);
                                            });
                                })
                        .setNegativeButton("关闭", null)
                        .setNeutralButton(
                                "导出 HTML",
                                (d, w) -> {
                                    a.pendingHtml = html;
                                    a.exportScope = a.owner;
                                    Intent intent =
                                            new Intent(Intent.ACTION_CREATE_DOCUMENT)
                                                    .setType("text/html")
                                                    .addCategory(Intent.CATEGORY_OPENABLE)
                                                    .putExtra(
                                                            Intent.EXTRA_TITLE,
                                                            val(doc, "filename"));
                                    a.startActivityForResult(intent, 70);
                                })
                        .create();
        dlg.setOnDismissListener(d -> page.destroy());
        dlg.show();
    }

    static void link(MainActivity a, String url) {
        new AlertDialog.Builder(a)
                .setTitle("在线回忆页")
                .setMessage(url)
                .setNegativeButton("关闭", null)
                .setPositiveButton(
                        "复制链接",
                        (d, w) ->
                                ((ClipboardManager) a.getSystemService(Context.CLIPBOARD_SERVICE))
                                        .setPrimaryClip(ClipData.newPlainText("游心回忆", url)))
                .show();
    }

    static void manage(MainActivity a) {
        Gateway g = a.api;
        a.task(
                () -> g.get("/journey-shares?limit=100"),
                r -> {
                    LinearLayout p = a.dialogBox();
                    ScrollView scroll = new ScrollView(a);
                    scroll.addView(p);
                    JSONArray all = arr(r, "items");
                    int n = 0;
                    for (int i = 0; i < all.length(); i++) {
                        JSONObject item = all.optJSONObject(i);
                        if (item == null || !val(item, "status").equals("published")) continue;
                        n++;
                        a.link(
                                p,
                                val(item, "title") + "  ·  管理链接",
                                () ->
                                        new AlertDialog.Builder(a)
                                                .setTitle(val(item, "title"))
                                                .setItems(
                                                        new String[] {"查看地址", "撤销在线访问"},
                                                        (d, w) -> {
                                                            if (w == 0)
                                                                link(a, g.base + val(item, "url"));
                                                            else
                                                                new AlertDialog.Builder(a)
                                                                        .setMessage(
                                                                                "确认撤销此链接？已保存到他人设备的文件无法收回。")
                                                                        .setNegativeButton(
                                                                                "取消", null)
                                                                        .setPositiveButton(
                                                                                "撤销",
                                                                                (x, k) ->
                                                                                        a.task(
                                                                                                () ->
                                                                                                        g
                                                                                                                .call(
                                                                                                                        "/journey-shares/"
                                                                                                                                + Gateway
                                                                                                                                        .enc(
                                                                                                                                                val(
                                                                                                                                                        item,
                                                                                                                                                        "id"))
                                                                                                                                + "/revoke",
                                                                                                                        "POST",
                                                                                                                        obj(
                                                                                                                                "version",
                                                                                                                                item
                                                                                                                                        .optInt(
                                                                                                                                                "version")),
                                                                                                                        null),
                                                                                                result ->
                                                                                                        a
                                                                                                                .toast(
                                                                                                                        "在线链接已撤销")))
                                                                        .show();
                                                        })
                                                .show());
                    }
                    if (n == 0) p.addView(a.text("暂无已发布的在线链接", 15, a.muted));
                    new AlertDialog.Builder(a)
                            .setTitle("我的在线分享")
                            .setView(scroll)
                            .setPositiveButton("关闭", null)
                            .show();
                });
    }
}
