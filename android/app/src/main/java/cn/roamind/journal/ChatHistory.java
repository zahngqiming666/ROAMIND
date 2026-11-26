package cn.roamind.journal;

import static cn.roamind.journal.Json.*;

import android.app.*;
import android.widget.*;

import org.json.*;

import java.util.*;

final class ChatHistory {
    static void open(MainActivity a, AlertDialog chat) {
        Gateway api = a.api;
        a.task(
                () -> api.get("/ai/conversations"),
                r -> {
                    LinearLayout p = a.dialogBox(), list = a.box(1);
                    ScrollView sc = new ScrollView(a);
                    sc.addView(p);
                    EditText query = a.field(p, "查找历史对话", "按对话内容搜索", "", false);
                    JSONArray rows = arr(r, "items");
                    AlertDialog dlg =
                            new AlertDialog.Builder(a)
                                    .setTitle("历史对话")
                                    .setView(sc)
                                    .setNegativeButton("返回", null)
                                    .create();
                    a.link(
                            p,
                            "搜索",
                            () -> {
                                String q = a.str(query);
                                if (q.isEmpty()) return;
                                a.task(
                                        () -> {
                                            JSONArray found = new JSONArray();
                                            for (int i = 0; i < rows.length(); i++) {
                                                JSONObject item = rows.getJSONObject(i),
                                                        conversation =
                                                                api.get(
                                                                        "/ai/conversations/"
                                                                                + Gateway.enc(
                                                                                        val(
                                                                                                item,
                                                                                                "id")));
                                                JSONArray msgs = arr(conversation, "messages");
                                                for (int k = 0; k < msgs.length(); k++)
                                                    if (val(msgs.optJSONObject(k), "content")
                                                            .toLowerCase(Locale.ROOT)
                                                            .contains(q.toLowerCase(Locale.ROOT))) {
                                                        found.put(item);
                                                        break;
                                                    }
                                            }
                                            return found;
                                        },
                                        matches -> display(a, chat, dlg, list, matches));
                            });
                    p.addView(list);
                    display(a, chat, dlg, list, rows);
                    dlg.show();
                });
    }

    static void display(
            MainActivity a, AlertDialog chat, AlertDialog dlg, LinearLayout list, JSONArray rows) {
        list.removeAllViews();
        if (rows.length() == 0) list.addView(a.text("没有找到对话", 15, a.muted));
        for (int i = 0; i < rows.length(); i++) {
            JSONObject item = rows.optJSONObject(i);
            String id = val(item, "id"),
                    date = val(item, "updated_at"),
                    title = val(item, "journey_title");
            String label =
                    (title.isEmpty() ? "与游心的对话" : title)
                            + "   "
                            + date.substring(0, Math.min(10, date.length()));
            a.link(
                    list,
                    label,
                    () -> {
                        Gateway api = a.api;
                        a.task(
                                () -> api.get("/ai/conversations/" + Gateway.enc(id)),
                                conversation -> {
                                    JSONArray turns = new JSONArray(),
                                            messages = arr(conversation, "messages");
                                    for (int k = 0; k < messages.length(); k++) {
                                        JSONObject m = messages.optJSONObject(k);
                                        turns.put(
                                                ("user".equals(val(m, "role")) ? "我 · " : "游心 · ")
                                                        + val(m, "content"));
                                    }
                                    JSONObject thread =
                                            obj(
                                                    "id",
                                                    id,
                                                    "welcome",
                                                    a.db.get(a.owner, "welcome:" + id, "回到这段对话。"),
                                                    "turns",
                                                    turns,
                                                    "consent",
                                                    item.optBoolean("model_consent"));
                                    a.db.set(a.owner, "thread", thread.toString());
                                    dlg.dismiss();
                                    chat.dismiss();
                                    NativeServices.companion(a);
                                });
                    });
        }
    }
}
