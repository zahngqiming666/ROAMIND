package cn.roamind.journal;

import static cn.roamind.journal.Json.*;

import android.content.*;
import android.database.*;
import android.database.sqlite.*;

import org.json.*;

import java.util.*;

/**
 * Device-private notebooks and an immutable operation journal. A failed network request never
 * discards an entry.
 */
final class Store extends SQLiteOpenHelper {
    final BookStore books=new BookStore(this);
    Store(Context c) {
        super(c, "private-archive.db", null, 2);
    }

    public void onCreate(SQLiteDatabase db) {
        db.execSQL(
                "CREATE TABLE moments(owner TEXT, id TEXT, cloud TEXT, version INTEGER DEFAULT 0,"
                        + " hidden INTEGER DEFAULT 0, data TEXT NOT NULL, PRIMARY KEY(owner,id))");
        db.execSQL("CREATE UNIQUE INDEX cloud_id ON moments(owner,cloud) WHERE cloud IS NOT NULL");
        db.execSQL(
                "CREATE TABLE jobs(seq INTEGER PRIMARY KEY,owner TEXT,mid TEXT,op TEXT UNIQUE,kind"
                        + " TEXT,data TEXT,error TEXT DEFAULT '')");
        db.execSQL("CREATE INDEX owner_jobs ON jobs(owner,mid,seq)");
        db.execSQL("CREATE TABLE prefs(owner TEXT,k TEXT,v TEXT NOT NULL,PRIMARY KEY(owner,k))");
        BookStore.install(db);
    }

    public void onUpgrade(SQLiteDatabase db, int from, int to) {
        if(from==1 && to==2){ BookStore.install(db); new BookStore(this,db).migrate(db); return; }
        throw new IllegalStateException("数据结构版本不支持");
    }

    String get(String owner, String key, String fallback) {
        try (Cursor c =
                getReadableDatabase()
                        .rawQuery(
                                "SELECT v FROM prefs WHERE owner=? AND k=?",
                                new String[] {owner, key})) {
            return c.moveToFirst() ? c.getString(0) : fallback;
        }
    }

    void set(String owner, String key, String v) {
        getWritableDatabase()
                .execSQL(
                        "INSERT OR REPLACE INTO prefs(owner,k,v) VALUES(?,?,?)",
                        new Object[] {owner, key, v});
    }

    List<JSONObject> list(String owner, String query) {
        return list(owner,query,null);
    }

    List<JSONObject> list(String owner,String query,String bookId) {
        List<JSONObject> rows = new ArrayList<>();
        String needle = query.trim().toLowerCase(Locale.ROOT);
        try (Cursor c =
                getReadableDatabase()
                        .rawQuery(
                                "SELECT m.id,m.data,m.cloud,m.version,(SELECT count(*) FROM jobs"
                                    + " WHERE owner=m.owner AND mid=m.id),(SELECT error FROM jobs"
                                    + " WHERE owner=m.owner AND mid=m.id ORDER BY seq LIMIT 1),m.book_id FROM"
                                    + " moments m WHERE m.owner=? AND hidden=0" + (bookId==null?"":" AND m.book_id=?") + " ORDER BY"
                                    + " json_extract(m.data,'$.local_date') DESC,m.rowid DESC",
                                bookId==null?new String[]{owner}:new String[]{owner,bookId})) {
            while (c.moveToNext()) {
                JSONObject d = read(c.getString(1));
                if (!needle.isEmpty()
                        && !(val(d, "text")
                                        + " "
                                        + val(d, "emotion")
                                        + " "
                                        + val(d.optJSONObject("place"), "name")
                                        + " "
                                        + arr(d, "companions")
                                        + " "
                                        + val(d, "local_date")
                                        + " "
                                        + val(d, "notebook"))
                                .toLowerCase(Locale.ROOT)
                                .contains(needle)) continue;
                put(d, "_id", c.getString(0));
                put(d,"book_id",c.getString(6));
                put(d, "_cloud", c.getString(2));
                put(d, "_pending", c.getInt(4));
                put(d, "_error", c.getString(5));
                rows.add(d);
            }
        }
        return rows;
    }

    void save(String owner, String id, JSONObject doc, boolean fresh) {
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            String bookId=val(doc,"book_id");
            if(fresh && bookId.isEmpty() && !val(doc,"notebook").isEmpty())
                bookId=books.legacy(owner,val(doc,"notebook"),"");
            if(fresh)put(doc,"book_id",bookId);
            if (fresh)
                db.execSQL(
                        "INSERT INTO moments(owner,id,data,book_id) VALUES(?,?,?,?)",
                        new Object[] {owner, id, doc.toString(),bookId});
            else
                db.execSQL(
                        "UPDATE moments SET data=? WHERE owner=? AND id=?",
                        new Object[] {doc.toString(), owner, id});
            enqueue(owner, id, fresh ? "create" : "edit", doc);
            if (fresh && !val(doc, "file").isEmpty() && hasWords(doc))
                enqueue(owner, id, "attach", doc);
            db.setTransactionSuccessful();
        } finally {
            db.endTransaction();
        }
    }

    static boolean hasWords(JSONObject d) {
        return !val(d, "text").isEmpty()
                || !val(d, "emotion").isEmpty()
                || d.optJSONObject("place") != null
                || arr(d, "companions").length() > 0;
    }

    void delete(String owner, String id) {
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            db.execSQL(
                    "UPDATE moments SET hidden=1 WHERE owner=? AND id=?", new Object[] {owner, id});
            enqueue(owner, id, "delete", obj());
            db.setTransactionSuccessful();
        } finally {
            db.endTransaction();
        }
    }

    void enqueue(String owner, String id, String kind, JSONObject doc) {
        getWritableDatabase()
                .execSQL(
                        "INSERT INTO jobs(owner,mid,op,kind,data) VALUES(?,?,?,?,?)",
                        new Object[] {owner, id, uuid(), kind, doc.toString()});
    }

    List<JSONObject> jobs(String owner) {
        List<JSONObject> j = new ArrayList<>();
        try (Cursor c =
                getReadableDatabase()
                        .rawQuery(
                                "SELECT seq,mid,op,kind,data FROM jobs WHERE owner=? ORDER BY seq",
                                new String[] {owner})) {
            while (c.moveToNext())
                j.add(
                        obj(
                                "seq",
                                c.getLong(0),
                                "id",
                                c.getString(1),
                                "op",
                                c.getString(2),
                                "kind",
                                c.getString(3),
                                "doc",
                                read(c.getString(4))));
        }
        return j;
    }

    JSONObject remote(String owner, String mid) {
        try (Cursor c =
                getReadableDatabase()
                        .rawQuery(
                                "SELECT cloud,version FROM moments WHERE owner=? AND id=?",
                                new String[] {owner, mid})) {
            return c.moveToFirst() ? obj("id", c.getString(0), "version", c.getInt(1)) : obj();
        }
    }

    void ack(String owner, JSONObject j, JSONObject cloud) {
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            if (cloud != null)
                db.execSQL(
                        "UPDATE moments SET cloud=?,version=? WHERE owner=? AND id=?",
                        new Object[] {
                            val(cloud, "id"), cloud.optInt("version"), owner, val(j, "id")
                        });
            db.execSQL(
                    "DELETE FROM jobs WHERE seq=? AND owner=?",
                    new Object[] {j.optLong("seq"), owner});
            db.setTransactionSuccessful();
        } finally {
            db.endTransaction();
        }
    }

    void error(long seq, String message) {
        getWritableDatabase()
                .execSQL("UPDATE jobs SET error=? WHERE seq=?", new Object[] {message, seq});
    }

    void resolve(String owner, JSONObject local, boolean keepCopy) {
        String id = val(local, "_id");
        SQLiteDatabase sql = getWritableDatabase();
        sql.beginTransaction();
        try {
            sql.execSQL("DELETE FROM jobs WHERE owner=? AND mid=?", new Object[] {owner, id});
            sql.execSQL("DELETE FROM moments WHERE owner=? AND id=?", new Object[] {owner, id});
            if (keepCopy) save(owner, uuid(), local, true);
            sql.setTransactionSuccessful();
        } finally {
            sql.endTransaction();
        }
    }

    // Replace only clean rows after *all* archive pages were received, preserving unsent local
    // revisions.
    void reconcile(String owner, List<JSONObject> items, List<JSONObject> journeys) {
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            Map<String,String> ids=books.refresh(owner,journeys),titles=new HashMap<>();
            for(JSONObject j:journeys)titles.put(val(j,"id"),val(j,"title"));
            db.execSQL("CREATE TEMP TABLE IF NOT EXISTS seen(id TEXT PRIMARY KEY)");
            db.execSQL("DELETE FROM seen");
            for (JSONObject r : items) {
                String cloud = val(r, "id");
                db.execSQL("INSERT OR IGNORE INTO seen VALUES(?)", new Object[] {cloud});
                String id = "cloud-" + cloud;
                try (Cursor c =
                        db.rawQuery(
                                "SELECT id,data,(SELECT count(*) FROM jobs WHERE owner=m.owner AND"
                                        + " mid=m.id) FROM moments m WHERE owner=? AND cloud=?",
                                new String[] {owner, cloud})) {
                    if (c.moveToFirst()) {
                        if (c.getInt(2) > 0) continue;
                        id = c.getString(0);
                        JSONObject prior = read(c.getString(1));
                        if (!val(prior, "file").isEmpty()
                                && arr(r, "media_ids").length() > 0
                                && arr(r, "media_ids")
                                        .toString()
                                        .contains(
                                                get(
                                                        owner,
                                                        "media:" + val(prior, "file"),
                                                        "__missing__"))) {
                            put(r, "file", val(prior, "file"));
                            put(r, "mime", val(prior, "mime"));
                        }
                    }
                }
                put(r, "notebook", titles.get(val(r, "journey_id")));
                db.execSQL(
                        "INSERT OR REPLACE INTO moments(owner,id,cloud,version,data,book_id)"
                                + " VALUES(?,?,?,?,?,?)",
                        new Object[] {owner, id, cloud, r.optInt("version"), r.toString(), ids.get(val(r,"journey_id"))});
            }
            db.execSQL(
                    "DELETE FROM moments WHERE owner=? AND cloud IS NOT NULL AND cloud NOT IN"
                            + " (SELECT id FROM seen) AND NOT EXISTS (SELECT 1 FROM jobs WHERE"
                            + " owner=moments.owner AND mid=moments.id)",
                    new Object[] {owner});
            db.setTransactionSuccessful();
        } finally {
            db.endTransaction();
        }
    }
}
