package cn.roamind.journal;

import android.content.*;
import android.database.*;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.*;

public final class PrivateFileProvider extends ContentProvider {
    public boolean onCreate() {
        return true;
    }

    static Uri uri(Context context, String name) {
        return new Uri.Builder().scheme("content").authority(context.getPackageName() + ".media")
                .appendPath(name).build();
    }

    static Uri shared(Context context, String key, String name) {
        return new Uri.Builder().scheme("content").authority(context.getPackageName() + ".media")
                .appendPath("share").appendPath(key).appendPath(name).build();
    }

    File file(Uri u) {
        java.util.List<String> parts = u.getPathSegments();
        if (parts.size() == 3 && "share".equals(parts.get(0))) {
            String key = parts.get(1), name = parts.get(2);
            if (!key.matches("[0-9a-f-]{36}") || name.isEmpty() || name.length() > 120 || name.contains("/") || name.contains("\\") || name.equals(".") || name.equals("..")) throw new SecurityException();
            File folder = new File(new File(getContext().getCacheDir(), "moment-shares"), key);
            File shared = new File(folder, name);
            try { if (!shared.getCanonicalFile().getParentFile().equals(folder.getCanonicalFile())) throw new SecurityException(); }
            catch (IOException error) { throw new SecurityException(error); }
            return shared;
        }
        if (parts.size() != 1) throw new SecurityException();
        String n = u.getLastPathSegment();
        if (n == null || !n.matches("[0-9a-f-]{36}\\.[a-z0-9]{1,6}")) throw new SecurityException();
        return new File(getContext().getFilesDir(), n);
    }

    public String getType(Uri u) {
        File target = file(u);
        if (u.getPathSegments().size() == 3) {
            try (BufferedReader reader = new BufferedReader(new InputStreamReader(new FileInputStream(new File(target.getParentFile(), ".type")), java.nio.charset.StandardCharsets.UTF_8))) {
                String mime = reader.readLine();
                if (mime != null && mime.matches("(?:(?:image|video|audio)/[a-z0-9.+-]+|text/(?:calendar|html|plain)|application/json)")) return mime;
            } catch (IOException ignored) { }
        }
        String n = target.getName();
        String type =
                android.webkit.MimeTypeMap.getSingleton()
                        .getMimeTypeFromExtension(n.substring(n.lastIndexOf('.') + 1));
        return type == null ? "application/octet-stream" : type;
    }

    public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException {
        if (u.getPathSegments().size() == 3 && !"r".equals(mode)) throw new SecurityException("Shared exports are read-only");
        return ParcelFileDescriptor.open(file(u), ParcelFileDescriptor.parseMode(mode));
    }

    public Cursor query(Uri uri, String[] proj, String sel, String[] args, String sort) {
        File f = file(uri);
        if (proj == null) proj = new String[] {OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
        MatrixCursor m = new MatrixCursor(proj);
        MatrixCursor.RowBuilder r = m.newRow();
        for (String p : proj)
            r.add(
                    p.equals(OpenableColumns.SIZE)
                            ? f.length()
                            : p.equals(OpenableColumns.DISPLAY_NAME) ? f.getName() : null);
        return m;
    }

    public Uri insert(Uri u, ContentValues v) {
        throw new UnsupportedOperationException();
    }

    public int update(Uri u, ContentValues v, String a, String[] b) {
        throw new UnsupportedOperationException();
    }

    public int delete(Uri u, String a, String[] b) {
        throw new UnsupportedOperationException();
    }
}
