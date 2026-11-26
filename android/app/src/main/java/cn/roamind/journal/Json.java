package cn.roamind.journal;

import org.json.*;

import java.util.UUID;

final class Json {
    static JSONObject obj(Object... kv) {
        JSONObject o = new JSONObject();
        try {
            for (int n = 0; n < kv.length; n += 2) o.put((String) kv[n], kv[n + 1]);
            return o;
        } catch (JSONException e) {
            throw new IllegalArgumentException(e);
        }
    }

    static JSONObject read(String s) {
        try {
            return new JSONObject(s);
        } catch (JSONException e) {
            throw new IllegalArgumentException(e);
        }
    }

    static String val(JSONObject o, String k) {
        return o == null || o.isNull(k) ? "" : o.optString(k, "");
    }

    static JSONArray arr(JSONObject o, String k) {
        JSONArray a = o.optJSONArray(k);
        return a == null ? new JSONArray() : a;
    }

    static JSONObject put(JSONObject o, String k, Object v) {
        try {
            return o.put(k, v);
        } catch (JSONException e) {
            throw new IllegalArgumentException(e);
        }
    }

    static String uuid() {
        return UUID.randomUUID().toString();
    }
}
