package cn.roamind.journal;

import static cn.roamind.journal.Json.*;

import org.json.*;

import java.io.*;
import java.util.*;

final class Sync {
    final Store db;
    final Gateway api;
    final String owner;
    final File files;

    Sync(Store db, Gateway api, String owner, File files) {
        this.db = db;
        this.api = api;
        this.owner = owner;
        this.files = files;
    }

    String notebook(String id) throws Exception {
        JSONObject book=db.books.find(owner,id);
        if(book==null)throw new IOException("原手账不可访问，片刻已保存在本机");
        String cloud=val(book,"cloud");
        if(!cloud.isEmpty())return cloud;
        JSONObject data=obj("title",val(book,"title"),"client_id",id,"color",val(book,"color"));
        if(!val(book,"timezone").isEmpty())put(data,"timezone",val(book,"timezone"));
        JSONObject row=api.call("/journeys","POST",data,id).getJSONObject("item");
        cloud=row.getString("id");db.books.link(owner,id,cloud);
        return cloud;
    }

    void push(JSONObject job) throws Exception {
        String mid = val(job, "id"), kind = val(job, "kind"), op = val(job, "op");
        JSONObject d = job.getJSONObject("doc"), remote = db.remote(owner, mid);
        if (kind.equals("delete")) {
            if (!val(remote, "id").isEmpty())
                api.call(
                        "/moments/" + Gateway.enc(val(remote, "id")),
                        "DELETE",
                        obj("version", remote.getInt("version")),
                        op);
            db.ack(owner, job, null);
            return;
        }
        boolean create = kind.equals("create");
        JSONObject payload = obj();
        for (String field :
                new String[] {
                    "text",
                    "emotion",
                    "companions",
                    "place",
                    "local_date",
                    "occurred_at",
                    "timezone",
                    "time_precision"
                }) if (d.has(field)) put(payload, field, d.get(field));
        if (!val(payload, "occurred_at").isEmpty()) {
            java.time.Instant instant = java.time.Instant.parse(payload.getString("occurred_at"));
            put(
                    payload,
                    "occurred_at",
                    java.time.Instant.ofEpochMilli(instant.toEpochMilli()).toString());
        }
        String file = val(d, "file");
        if (!file.isEmpty() && (!create || !Store.hasWords(d))) {
            String media = api.upload(db, owner, d, new File(files, file));
            JSONArray mediaIds = new JSONArray(arr(d, "media_ids").toString());
            boolean found = false;
            for (int i = 0; i < mediaIds.length(); i++)
                if (media.equals(mediaIds.optString(i))) found = true;
            if (!found) mediaIds.put(media);
            put(payload, "media_ids", mediaIds);
        }
        if (create && file.isEmpty() && arr(d, "media_ids").length() > 0)
            put(payload, "media_ids", arr(d, "media_ids"));
        if (create) put(payload, "client_id", mid);
        else put(payload, "version", remote.getInt("version"));
        String url =
                create
                        ? "/journeys/" + Gateway.enc(notebook(db.books.forMoment(owner,mid))) + "/moments"
                        : "/moments/" + Gateway.enc(remote.getString("id"));
        JSONObject result = api.call(url, create ? "POST" : "PATCH", payload, op);
        db.ack(owner, job, result.getJSONObject("item"));
    }

    List<JSONObject> pages(String url) throws Exception {
        List<JSONObject> result = new ArrayList<>();
        String cursor = "";
        Set<String> seen = new HashSet<>();
        do {
            JSONObject res =
                    api.get(
                            url
                                    + "?limit=100"
                                    + (cursor.isEmpty() ? "" : "&cursor=" + Gateway.enc(cursor)));
            JSONArray a = res.getJSONArray("items");
            for (int i = 0; i < a.length(); i++) result.add(a.getJSONObject(i));
            cursor = val(res, "next_cursor");
            if (!cursor.isEmpty() && !seen.add(cursor)) throw new IOException("重复的翻页游标");
        } while (!cursor.isEmpty());
        return result;
    }

    String run() throws Exception {
        Set<String> blocked = new HashSet<>();
        String error = "";
        for (JSONObject book:db.books.list(owner)) {
            if(!val(book,"cloud").isEmpty())continue;
            try { notebook(val(book,"id")); } catch(Exception e) { blocked.add(val(book,"id"));error=e.getMessage(); }
        }
        for (JSONObject job : db.jobs(owner)) {
            String id = val(job, "id");
            if (blocked.contains(id)) continue;
            try {
                push(job);
            } catch (Exception e) {
                blocked.add(id);
                error = e.getMessage();
                db.error(job.getLong("seq"), error);
            }
        }
        List<JSONObject> journeys=pages("/journeys");
        db.reconcile(owner, pages("/moments"), journeys);
        return blocked.isEmpty() ? "已同步" : blocked.size() + " 条保留本机，待处理 · " + error;
    }
}
