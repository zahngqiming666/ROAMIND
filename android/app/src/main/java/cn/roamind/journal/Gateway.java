package cn.roamind.journal;

import static cn.roamind.journal.Json.*;

import android.util.Base64;

import org.json.*;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

final class Gateway {
    final String base, token;

    Gateway(String base, String token) {
        this.base = normalize(base);
        this.token = token;
    }

    static String normalize(String raw) {
        try {
            URI u = new URI(raw.trim());
            String h = u.getHost();
            if (h == null
                    || u.getUserInfo() != null
                    || u.getQuery() != null
                    || u.getFragment() != null
                    || !(u.getPath().isEmpty() || u.getPath().equals("/"))) throw new Exception();
            if (!"https".equals(u.getScheme())
                    && !("http".equals(u.getScheme())
                            && (h.matches(
                                            "10\\.[0-9.]+|192\\.168\\.[0-9.]+|172\\.(1[6-9]|2[0-9]|3[01])\\.[0-9.]+|127\\.[0-9.]+")
                                    || h.equals("localhost")))) throw new Exception();
            return u.getScheme() + "://" + u.getRawAuthority();
        } catch (Exception e) {
            throw new IllegalArgumentException(
                    "请输入 HTTPS 地址或局域网 HTTP 地址，如 http://192.168.1.20:8787");
        }
    }

    static String enc(String s) {
        try {
            return URLEncoder.encode(s, "UTF-8").replace("+", "%20");
        } catch (Exception e) {
            throw new IllegalArgumentException();
        }
    }

    HttpURLConnection connect(String path, String method) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(base + "/api/v1" + path).openConnection();
        c.setInstanceFollowRedirects(false);
        c.setConnectTimeout(8000);
        c.setReadTimeout(45000);
        c.setRequestMethod(method);
        c.setUseCaches(false);
        if (!token.isEmpty()) c.setRequestProperty("Authorization", "Bearer " + token);
        return c;
    }

    JSONObject call(String path, String method, JSONObject data, String op) throws Exception {
        HttpURLConnection c = connect(path, method);
        try {
            if (data != null) {
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                c.setRequestProperty("Idempotency-Key", op == null ? uuid() : op);
                try (OutputStream out = c.getOutputStream()) {
                    out.write(data.toString().getBytes(StandardCharsets.UTF_8));
                }
            }
            int status = c.getResponseCode();
            InputStream input =
                    status >= 200 && status < 300 ? c.getInputStream() : c.getErrorStream();
            StringBuilder b = new StringBuilder();
            if (input != null)
                try (BufferedReader r =
                        new BufferedReader(new InputStreamReader(input, StandardCharsets.UTF_8))) {
                    String line;
                    while ((line = r.readLine()) != null) b.append(line);
                }
            JSONObject d;
            try {
                d = new JSONObject(b.toString());
            } catch (JSONException e) {
                d = obj();
            }
            if (status < 200 || status >= 300)
                throw new IOException(
                        "HTTP " + status + " · " + val(d.optJSONObject("error"), "message"));
            return d;
        } finally {
            c.disconnect();
        }
    }

    JSONObject get(String path) throws Exception {
        return call(path, "GET", null, null);
    }

    static String digest(File f) throws Exception {
        MessageDigest d = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(f)) {
            byte[] buf = new byte[65536];
            int n;
            while ((n = in.read(buf)) != -1) d.update(buf, 0, n);
        }
        StringBuilder out = new StringBuilder();
        for (byte v : d.digest()) out.append(String.format(java.util.Locale.ROOT, "%02x", v));
        return out.toString();
    }

    String upload(Store db, String owner, JSONObject doc, File f) throws Exception {
        // A caller-owned durable ID survives temporary-file recreation after restart.
        String stableId = val(doc, "client_id");
        if (!stableId.isEmpty() && !stableId.matches("[a-zA-Z0-9_-]{1,140}"))
            throw new IOException("媒体标识无效");
        String uploadName = stableId.isEmpty() ? f.getName() : "capture-" + stableId;
        String contentHash = digest(f);
        String k = stableId.isEmpty() ? "media:" + f.getName() : "media-ref:" + stableId + ":" + contentHash + ":" + val(doc, "mime");
        String done = db.get(owner, k, "");
        if (!done.isEmpty()) return done;
        String op = db.get(owner, k + "-op", "");
        if (op.isEmpty()) {
            op = uuid();
            db.set(owner, k + "-op", op);
        }
        JSONObject session =
                call(
                        "/journey-media/uploads",
                        "POST",
                        obj(
                                "name",
                                uploadName,
                                "mime",
                                val(doc, "mime"),
                                "size",
                                f.length(),
                                "sha256",
                                contentHash,
                                "client_id",
                                op),
                        op);
        JSONObject item = session.getJSONObject("item");
        String id = item.getString("id");
        if (!"ready".equals(val(item, "status"))) {
            String path = "/journey-media/uploads/" + enc(id);
            JSONObject state = get(path);
            String stage = val(state.optJSONObject("upload"), "status");
            if (stage.equals("cancelled") || stage.equals("expired") || stage.equals("failed")) {
                db.set(owner, k + "-op", uuid());
                throw new IOException("上传会话已过期，可重新同步");
            }
            if (!"ready".equals(val(state.optJSONObject("item"), "status"))) {
                int size = session.optInt("chunk_size", 0);
                if (size == 0)
                    size = get("/journey-media/quota").getJSONObject("limits").getInt("chunk_size");
                if (size < 1 || size > 8 * 1024 * 1024) throw new IOException("分片大小无效");
                java.util.Set<Integer> sent = new java.util.HashSet<>();
                JSONObject u = state.optJSONObject("upload");
                if (u != null) {
                    JSONArray list = arr(u, "received_indices");
                    for (int i = 0; i < list.length(); i++) sent.add(list.getInt(i));
                }
                try (RandomAccessFile file = new RandomAccessFile(f, "r")) {
                    for (int i = 0; ((long) i) * size < f.length(); i++) {
                        if (sent.contains(i)) continue;
                        file.seek(((long) i) * size);
                        byte[] part =
                                new byte[(int) Math.min(size, f.length() - file.getFilePointer())];
                        file.readFully(part);
                        call(
                                path + "/chunks/" + i,
                                "PUT",
                                obj("base64", Base64.encodeToString(part, Base64.NO_WRAP)),
                                op + "-" + i);
                    }
                }
                if (!"ready"
                        .equals(
                                call(path + "/complete", "POST", obj(), op + "-complete")
                                        .getJSONObject("item")
                                        .getString("status"))) throw new IOException("原件尚未确认");
            }
        }
        db.set(owner, k, id);
        return id;
    }
}
