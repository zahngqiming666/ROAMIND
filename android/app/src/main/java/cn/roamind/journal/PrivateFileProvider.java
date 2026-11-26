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

    static Uri uri(String name) {
        return Uri.parse("content://cn.roamind.journal.media/" + name);
    }

    File file(Uri u) {
        String n = u.getLastPathSegment();
        if (n == null || !n.matches("[0-9a-f-]{36}\\.[a-z0-9]{1,6}")) throw new SecurityException();
        return new File(getContext().getFilesDir(), n);
    }

    public String getType(Uri u) {
        String n = file(u).getName();
        String type =
                android.webkit.MimeTypeMap.getSingleton()
                        .getMimeTypeFromExtension(n.substring(n.lastIndexOf('.') + 1));
        return type == null ? "application/octet-stream" : type;
    }

    public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException {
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
