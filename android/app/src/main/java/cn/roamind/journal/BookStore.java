package cn.roamind.journal;

import static cn.roamind.journal.Json.*;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import java.util.*;
import org.json.JSONObject;

/** Offline identity survives title collisions. Server IDs are scoped to the signed-in owner. */
final class BookStore {
    final Store store;
    final SQLiteDatabase opening;
    BookStore(Store store) { this(store,null); }
    BookStore(Store store,SQLiteDatabase opening) { this.store=store;this.opening=opening; }
    private SQLiteDatabase sql() {return opening==null?store.getWritableDatabase():opening;}
    private String pref(String owner,String key) {
        try(Cursor c=sql().rawQuery("SELECT v FROM prefs WHERE owner=? AND k=?",new String[]{owner,key})){return c.moveToFirst()?c.getString(0):"";}
    }

    static void install(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE books(owner TEXT NOT NULL,id TEXT NOT NULL,title TEXT NOT NULL,color TEXT DEFAULT 'paper',timezone TEXT,cloud TEXT,role TEXT NOT NULL DEFAULT 'owner',visible INTEGER NOT NULL DEFAULT 1,PRIMARY KEY(owner,id),UNIQUE(owner,cloud))");
        db.execSQL("ALTER TABLE moments ADD COLUMN book_id TEXT");
        db.execSQL("CREATE INDEX moment_book ON moments(owner,book_id,hidden)");
    }

    void migrate(SQLiteDatabase db) {
        try (Cursor c=db.rawQuery("SELECT owner,id,data FROM moments",null)) {
            while(c.moveToNext()) {
                String owner=c.getString(0);
                JSONObject data=read(c.getString(2));
                String title=val(data,"notebook"), cloud=val(data,"journey_id");
                if(title.isEmpty() && cloud.isEmpty())continue;
                String id=legacy(owner,title,cloud);
                db.execSQL("UPDATE moments SET book_id=? WHERE owner=? AND id=?",new Object[]{id,owner,c.getString(1)});
            }
        }
    }

    String create(String owner,String title,String color) {
        String id=uuid();
        sql().execSQL("INSERT INTO books(owner,id,title,color,timezone) VALUES(?,?,?,?,?)",new Object[]{owner,id,title,color,java.time.ZoneId.systemDefault().getId()});
        return id;
    }

    private void insert(String owner,String id,String title,String cloud) {
        sql().execSQL("INSERT INTO books(owner,id,title,cloud) VALUES(?,?,?,?)",new Object[]{owner,id,title,cloud});
    }

    String legacy(String owner,String title,String cloud) {
        if(title.isEmpty())title="日常手账";
        if(cloud.isEmpty())cloud=pref(owner,"journey:"+title);
        if(!cloud.isEmpty())return remote(owner,cloud,title,null);
        String key="legacy-book:"+title;
        String id=pref(owner,key);
        if(!id.isEmpty())return id;
        id=pref(owner,"journey:"+title+":op");
        if(id.isEmpty())id=uuid();
        insert(owner,id,title,null); sql().execSQL("INSERT OR REPLACE INTO prefs(owner,k,v) VALUES(?,?,?)",new Object[]{owner,key,id});
        return id;
    }

    void link(String owner,String id,String cloud) {
        sql().execSQL("UPDATE books SET cloud=? WHERE owner=? AND id=?",new Object[]{cloud,owner,id});
    }

    private String remote(String owner,String cloud,String title,String role) {
        SQLiteDatabase db=sql();
        try(Cursor c=db.rawQuery("SELECT id FROM books WHERE owner=? AND cloud=?",new String[]{owner,cloud})) {
            if(c.moveToFirst()) {
                String id=c.getString(0);
                if(role!=null)db.execSQL("UPDATE books SET title=?,role=?,visible=1 WHERE owner=? AND id=?",new Object[]{title,role,owner,id});
                return id;
            }
        }
        String id="cloud-"+cloud;
        insert(owner,id,title,cloud);
        if(role!=null)db.execSQL("UPDATE books SET role=? WHERE owner=? AND id=?",new Object[]{role,owner,id});
        return id;
    }

    Map<String,String> refresh(String owner,List<JSONObject> journeys) {
        SQLiteDatabase db=sql(); Map<String,String> ids=new HashMap<>();
        db.execSQL("UPDATE books SET visible=0 WHERE owner=? AND cloud IS NOT NULL",new Object[]{owner});
        for(JSONObject row:journeys) {
            String cloud=val(row,"id");String id=remote(owner,cloud,val(row,"title"),val(row,"role"));ids.put(cloud,id);
            db.execSQL("UPDATE books SET color=?,timezone=? WHERE owner=? AND id=?",new Object[]{row.optString("color","paper"),val(row,"timezone"),owner,id});
        }
        return ids;
    }

    List<JSONObject> list(String owner) { return query(owner,null); }
    JSONObject find(String owner,String id) {
        if(id==null || id.isEmpty())return null;
        List<JSONObject> rows=query(owner,id);
        return rows.isEmpty()?null:rows.get(0);
    }
    private List<JSONObject> query(String owner,String id) {
        List<JSONObject> out=new ArrayList<>();
        String sql="SELECT b.id,b.title,b.cloud,b.role,(SELECT COUNT(*) FROM moments m WHERE m.owner=b.owner AND m.book_id=b.id AND m.hidden=0),b.color,b.timezone,(SELECT json_extract(m.data,'$.file') FROM moments m WHERE m.owner=b.owner AND m.book_id=b.id AND m.hidden=0 AND json_extract(m.data,'$.mime') LIKE 'image/%' AND length(json_extract(m.data,'$.file'))>0 ORDER BY m.rowid DESC LIMIT 1) FROM books b WHERE owner=? AND visible=1";
        try(Cursor c=store.getReadableDatabase().rawQuery(sql+(id==null?"":" AND id=?")+" ORDER BY b.rowid DESC",id==null?new String[]{owner}:new String[]{owner,id})) {
            while(c.moveToNext())out.add(obj("id",c.getString(0),"title",c.getString(1),"cloud",c.getString(2),"role",c.getString(3),"count",c.getInt(4),"color",c.getString(5),"timezone",c.getString(6),"cover_file",c.getString(7)));
        }
        return out;
    }
    String forMoment(String owner,String id) {
        try(Cursor c=store.getReadableDatabase().rawQuery("SELECT book_id FROM moments WHERE owner=? AND id=?",new String[]{owner,id})){
            return c.moveToFirst()&&!c.isNull(0)?c.getString(0):"";
        }
    }
}
