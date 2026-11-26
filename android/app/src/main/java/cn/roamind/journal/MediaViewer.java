package cn.roamind.journal;

import android.app.AlertDialog;
import android.graphics.*;
import android.media.MediaPlayer;
import android.os.Handler;
import android.os.Looper;
import android.view.*;
import android.widget.*;

import java.io.File;
import java.util.Locale;

final class MediaViewer {
    static void open(MainActivity a, File f, String mime) {
        if (!f.isFile()) {
            a.toast("此设备没有找到原件");
            return;
        }
        if (mime.startsWith("image/")) {
            BitmapFactory.Options opt = new BitmapFactory.Options();
            opt.inJustDecodeBounds = true;
            BitmapFactory.decodeFile(f.getPath(), opt);
            int sample = 1;
            while (Math.max(opt.outHeight, opt.outWidth) / sample > 2560) sample *= 2;
            opt.inSampleSize = sample;
            opt.inJustDecodeBounds = false;
            Bitmap b = BitmapFactory.decodeFile(f.getPath(), opt);
            if (b == null) {
                a.toast("设备无法解码此图片");
                return;
            }
            ImageView image = new ImageView(a);
            image.setImageBitmap(b);
            image.setScaleType(ImageView.ScaleType.FIT_CENTER);
            image.setAdjustViewBounds(true);
            new AlertDialog.Builder(a)
                    .setTitle("照片")
                    .setView(image)
                    .setPositiveButton("关闭", null)
                    .show();
            return;
        }
        if (mime.startsWith("video/")) {
            VideoView video = new VideoView(a);
            MediaController controls = new MediaController(a);
            video.setMediaController(controls);
            controls.setAnchorView(video);
            AlertDialog dlg =
                    new AlertDialog.Builder(a)
                            .setTitle("旅行影像")
                            .setView(video)
                            .setPositiveButton("关闭", null)
                            .create();
            dlg.setOnDismissListener(x -> video.stopPlayback());
            dlg.show();
            video.setOnErrorListener(
                    (v, w, x) -> {
                        a.toast("无法播放这段视频");
                        return true;
                    });
            video.setVideoPath(f.getPath());
            video.start();
            return;
        }
        MediaPlayer player = new MediaPlayer();
        try {
            player.setDataSource(f.getPath());
            player.prepare();
        } catch (Exception e) {
            player.release();
            a.toast("无法解码此段声音");
            return;
        }
        LinearLayout p = a.dialogBox();
        TextView clock = a.text("", 14, a.muted);
        p.addView(clock);
        SeekBar seek = new SeekBar(a);
        seek.setMax(Math.max(1, player.getDuration()));
        p.addView(seek);
        TextView toggle = a.action(p, "播放", true, () -> {});
        toggle.setOnClickListener(
                v -> {
                    if (player.isPlaying()) {
                        player.pause();
                        toggle.setText("继续播放");
                    } else {
                        player.start();
                        toggle.setText("暂停");
                    }
                });
        player.setOnCompletionListener(m -> toggle.setText("重新播放"));
        seek.setOnSeekBarChangeListener(
                new SeekBar.OnSeekBarChangeListener() {
                    public void onProgressChanged(SeekBar s, int n, boolean user) {
                        if (user) player.seekTo(n);
                    }

                    public void onStartTrackingTouch(SeekBar s) {}

                    public void onStopTrackingTouch(SeekBar s) {}
                });
        Handler handler = new Handler(Looper.getMainLooper());
        Runnable tick =
                new Runnable() {
                    public void run() {
                        int pos = player.getCurrentPosition();
                        seek.setProgress(pos);
                        clock.setText(time(pos) + "   /   " + time(player.getDuration()));
                        handler.postDelayed(this, 250);
                    }
                };
        handler.post(tick);
        AlertDialog dlg =
                new AlertDialog.Builder(a)
                        .setTitle("那时的声音")
                        .setView(p)
                        .setPositiveButton("关闭", null)
                        .create();
        dlg.setOnDismissListener(
                v -> {
                    handler.removeCallbacks(tick);
                    player.release();
                });
        dlg.show();
    }

    static String time(int ms) {
        return String.format(Locale.ROOT, "%d:%02d", ms / 60000, (ms / 1000) % 60);
    }
}
