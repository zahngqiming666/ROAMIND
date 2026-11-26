package cn.roamind.journal;

import static cn.roamind.journal.Json.*;

import android.app.*;
import android.view.*;
import android.widget.*;

import org.json.*;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicBoolean;

final class ModelPanel {
    static void settings(MainActivity a) {
        Gateway api = a.api;
        if (api == null) {
            a.login();
            return;
        }
        a.task(
                () -> api.get("/companion/settings"),
                r -> {
                    LinearLayout box = a.dialogBox();
                    ScrollView scroll = new ScrollView(a);
                    scroll.addView(box);
                    box.addView(
                            a.text(
                                    r.optBoolean("has_key") ? "账号凭据已在服务器加密保存" : "账号尚未保存专属凭据",
                                    14,
                                    a.muted));
                    Spinner provider = new Spinner(a);
                    String[] names = {"DeepSeek", "通义千问 Qwen"};
                    provider.setAdapter(
                            new ArrayAdapter<>(
                                    a, android.R.layout.simple_spinner_dropdown_item, names));
                    provider.setSelection("deepseek".equals(val(r, "provider")) ? 0 : 1);
                    box.addView(provider);
                    EditText model = a.field(box, "模型名称", "使用供应商提供的模型编号", val(r, "model"), false),
                            secret = a.field(box, "API Key", "留空保留已存密钥", "", false);
                    secret.setInputType(129);
                    secret.setSaveEnabled(false);
                    secret.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
                    secret.setLongClickable(false);
                    CheckBox consent = new CheckBox(a);
                    consent.setText("允许游心检索我的记忆以辅助对话");
                    consent.setTextColor(a.ink);
                    consent.setChecked(r.optBoolean("memory_consent"));
                    box.addView(consent);
                    AlertDialog dlg =
                            new AlertDialog.Builder(a)
                                    .setTitle("模型与记忆授权")
                                    .setView(scroll)
                                    .setNegativeButton("关闭", null)
                                    .create();
                    a.link(
                            box,
                            "测试已保存的模型连接",
                            () ->
                                    a.task(
                                            () ->
                                                    api.call(
                                                            "/companion/connection",
                                                            "POST",
                                                            obj(),
                                                            null),
                                            check ->
                                                    a.toast(
                                                            "连接成功 · "
                                                                    + val(check, "provider")
                                                                    + " / "
                                                                    + val(check, "model"))));
                    a.action(
                            box,
                            "保存设置",
                            true,
                            () -> {
                                String credential = secret.getText().toString().trim();
                                if (!credential.isEmpty() && !api.base.startsWith("https://")) {
                                    secret.setText("");
                                    a.toast("请通过 HTTPS 服务器配置模型密钥。局域网 HTTP 无法安全传送密钥。");
                                    return;
                                }
                                JSONObject patch =
                                        obj(
                                                "provider",
                                                provider.getSelectedItemPosition() == 0
                                                        ? "deepseek"
                                                        : "qwen",
                                                "memory_consent",
                                                consent.isChecked());
                                if (!a.str(model).isEmpty()) put(patch, "model", a.str(model));
                                if (!credential.isEmpty()) put(patch, "api_key", credential);
                                secret.setText("");
                                a.task(
                                        () -> api.call("/companion/settings", "PUT", patch, null),
                                        res -> {
                                            dlg.dismiss();
                                            a.toast("设置已保存");
                                        });
                            });
                    if (r.optBoolean("has_key"))
                        a.link(
                                box,
                                "移除账号凭据",
                                () ->
                                        new AlertDialog.Builder(a)
                                                .setMessage("确认移除服务器保存的模型密钥？")
                                                .setNegativeButton("取消", null)
                                                .setPositiveButton(
                                                        "移除",
                                                        (d, w) ->
                                                                a.task(
                                                                        () ->
                                                                                api.call(
                                                                                        "/companion/settings",
                                                                                        "PUT",
                                                                                        obj(
                                                                                                "remove_key",
                                                                                                true),
                                                                                        null),
                                                                        res -> {
                                                                            dlg.dismiss();
                                                                            a.toast("已移除");
                                                                        }))
                                                .show());
                    dlg.show();
                    dlg.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
                });
    }

    static final class Stream {
        private final AtomicBoolean cancelled = new AtomicBoolean();
        volatile HttpURLConnection connection;

        void cancel() {
            cancelled.set(true);
            HttpURLConnection c = connection;
            if (c != null) new Thread(c::disconnect, "roamind-cancel-stream").start();
        }

        String run(Gateway api, JSONObject body, MainActivity.Done<String> onText)
                throws Exception {
            HttpURLConnection c = api.connect("/companion/stream", "POST");
            connection = c;
            try {
                if (cancelled.get()) throw new InterruptedIOException("已停止");
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", "application/json");
                c.setRequestProperty("Accept", "application/x-ndjson");
                c.setRequestProperty("Idempotency-Key", uuid());
                c.setReadTimeout(60000);
                try (OutputStream out = c.getOutputStream()) {
                    out.write(body.toString().getBytes(StandardCharsets.UTF_8));
                }
                int status = c.getResponseCode();
                if (status != 200) {
                    String msg = "模型服务 HTTP " + status;
                    InputStream err = c.getErrorStream();
                    if (err != null)
                        try (BufferedReader r =
                                new BufferedReader(
                                        new InputStreamReader(err, StandardCharsets.UTF_8))) {
                            JSONObject error = read(r.readLine());
                            String reason = val(error.optJSONObject("error"), "message");
                            if (!reason.isEmpty()) msg = reason;
                        }
                    throw new IOException(msg);
                }
                StringBuilder text = new StringBuilder();
                boolean done = false;
                try (BufferedReader input =
                        new BufferedReader(
                                new InputStreamReader(
                                        c.getInputStream(), StandardCharsets.UTF_8))) {
                    String line;
                    while (!cancelled.get() && (line = input.readLine()) != null) {
                        JSONObject event = read(line);
                        if (event.has("error")) throw new IOException(val(event, "error"));
                        if (event.optBoolean("done")) {
                            done = true;
                            break;
                        }
                        text.append(val(event, "delta"));
                        onText.accept(text.toString());
                    }
                }
                if (cancelled.get()) throw new InterruptedIOException("已停止");
                if (!done) throw new IOException("连接中断，本轮尚未确认");
                return text.toString();
            } finally {
                connection = null;
                c.disconnect();
            }
        }
    }
}
