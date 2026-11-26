package cn.roamind.journal;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.hardware.Camera;
import android.media.CamcorderProfile;
import android.media.MediaRecorder;
import android.os.Bundle;
import android.view.*;
import android.widget.*;
import java.io.File;
import java.util.ArrayList;
import java.util.List;

/** Record directly into the app-private file. A cancelled take never enters the media gallery. */
@SuppressWarnings("deprecation")
public final class PrivateVideoCapture extends Activity implements SurfaceHolder.Callback {
    private SurfaceView preview;
    private Button shutter;
    private TextView status;
    private Camera camera;
    private MediaRecorder recorder;
    private File output;
    private boolean surfaceReady, foreground, recording, accepted;
    private int cameraId, recordAngle;
    private CamcorderProfile profile;
    private static final int PERMISSIONS=45;

    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        String name=getIntent().getStringExtra("file");
        if(name==null||!name.matches("[0-9a-f-]{36}\\.mp4")){finish();return;}
        output=new File(getFilesDir(),name);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        LinearLayout page=new LinearLayout(this);page.setOrientation(LinearLayout.VERTICAL);page.setBackgroundColor(0xff121412);
        FrameLayout frame=new FrameLayout(this);preview=new SurfaceView(this);frame.addView(preview,new FrameLayout.LayoutParams(-1,-1,Gravity.CENTER));
        page.addView(frame,new LinearLayout.LayoutParams(-1,0,1));
        status=new TextView(this);status.setGravity(Gravity.CENTER);status.setTextColor(Color.WHITE);status.setText("准备相机…");page.addView(status,-1,dp(46));
        LinearLayout bar=new LinearLayout(this);bar.setGravity(Gravity.CENTER);Button cancel=new Button(this);cancel.setText("取消");cancel.setOnClickListener(v->finish());bar.addView(cancel);
        shutter=new Button(this);shutter.setText("开始拍摄");shutter.setEnabled(false);shutter.setOnClickListener(v->{if(recording)keep();else startTake();});bar.addView(shutter);
        page.addView(bar,-1,dp(76));setContentView(page);
        preview.getHolder().addCallback(this);
        if(state==null){List<String> missing=new ArrayList<>();if(!allowed(Manifest.permission.CAMERA))missing.add(Manifest.permission.CAMERA);
            if(!allowed(Manifest.permission.RECORD_AUDIO))missing.add(Manifest.permission.RECORD_AUDIO);
            if(!missing.isEmpty())requestPermissions(missing.toArray(new String[0]),PERMISSIONS);}
    }
    private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
    private boolean allowed(String p){return checkSelfPermission(p)==PackageManager.PERMISSION_GRANTED;}
    @Override public void onRequestPermissionsResult(int request,String[] permissions,int[] results){
        super.onRequestPermissionsResult(request,permissions,results);if(request!=PERMISSIONS)return;
        if(!allowed(Manifest.permission.CAMERA)){Toast.makeText(this,"允许使用相机后可以拍摄视频，也可以从文件导入。",Toast.LENGTH_LONG).show();finish();}else prepare();
    }
    @Override protected void onResume(){super.onResume();foreground=true;prepare();}
    @Override protected void onPause(){foreground=false;release();super.onPause();}
    @Override protected void onDestroy(){release();if(output!=null&&!accepted)output.delete();super.onDestroy();}
    @Override public void surfaceCreated(SurfaceHolder h){surfaceReady=true;prepare();}
    @Override public void surfaceChanged(SurfaceHolder h,int fmt,int w,int hgt){}
    @Override public void surfaceDestroyed(SurfaceHolder h){surfaceReady=false;release();}

    private void prepare(){
        if(isFinishing()||!foreground||!surfaceReady||camera!=null||!allowed(Manifest.permission.CAMERA))return;
        try{
            if(Camera.getNumberOfCameras()==0)throw new IllegalStateException();
            Camera.CameraInfo info=new Camera.CameraInfo();cameraId=0;
            for(int i=0;i<Camera.getNumberOfCameras();i++){Camera.getCameraInfo(i,info);if(info.facing==Camera.CameraInfo.CAMERA_FACING_BACK){cameraId=i;break;}}
            Camera.getCameraInfo(cameraId,info);camera=Camera.open(cameraId);
            int display=getWindowManager().getDefaultDisplay().getRotation()*90;
            boolean front=info.facing==Camera.CameraInfo.CAMERA_FACING_FRONT;
            recordAngle=front?(info.orientation+display)%360:(info.orientation-display+360)%360;
            int previewAngle=front?(360-recordAngle)%360:recordAngle;camera.setDisplayOrientation(previewAngle);
            int quality=CamcorderProfile.hasProfile(cameraId,CamcorderProfile.QUALITY_720P)?CamcorderProfile.QUALITY_720P:
                CamcorderProfile.hasProfile(cameraId,CamcorderProfile.QUALITY_480P)?CamcorderProfile.QUALITY_480P:CamcorderProfile.QUALITY_LOW;
            profile=CamcorderProfile.get(cameraId,quality);
            Camera.Parameters params=camera.getParameters();params.setRecordingHint(true);
            List<Camera.Size> sizes=params.getSupportedPreviewSizes();Camera.Size best=sizes.get(0);
            double ratio=(double)profile.videoFrameWidth/profile.videoFrameHeight,bestScore=Double.MAX_VALUE;
            for(Camera.Size size:sizes){double score=10000*Math.abs((double)size.width/size.height-ratio)+Math.abs(size.width-profile.videoFrameWidth);
                if(score<bestScore){best=size;bestScore=score;}}
            params.setPreviewSize(best.width,best.height);camera.setParameters(params);
            View parent=(View)preview.getParent();int pw=parent.getWidth(),ph=parent.getHeight();
            if(pw>0&&ph>0){double aspect=(previewAngle%180==0)?(double)best.width/best.height:(double)best.height/best.width;
                int w=Math.min(pw,(int)(ph*aspect));preview.setLayoutParams(new FrameLayout.LayoutParams(w,(int)(w/aspect),Gravity.CENTER));}
            camera.setPreviewDisplay(preview.getHolder());camera.startPreview();shutter.setText("开始拍摄");shutter.setEnabled(true);
            status.setText(allowed(Manifest.permission.RECORD_AUDIO)?"拍摄视频":"将录制无声视频");
        }catch(Exception e){release();status.setText("暂时无法打开相机，可以返回后重试。");}
    }
    private void startTake(){
        if(camera==null||recorder!=null)return;
        try{
            boolean sound=allowed(Manifest.permission.RECORD_AUDIO);
            camera.unlock();recorder=new MediaRecorder();recorder.setCamera(camera);
            if(sound)recorder.setAudioSource(MediaRecorder.AudioSource.CAMCORDER);
            recorder.setVideoSource(MediaRecorder.VideoSource.CAMERA);
            recorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
            recorder.setVideoFrameRate(profile.videoFrameRate);recorder.setVideoSize(profile.videoFrameWidth,profile.videoFrameHeight);
            recorder.setVideoEncodingBitRate(profile.videoBitRate);recorder.setVideoEncoder(profile.videoCodec);
            if(sound){recorder.setAudioEncodingBitRate(profile.audioBitRate);recorder.setAudioSamplingRate(profile.audioSampleRate);recorder.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);}
            recorder.setOrientationHint(recordAngle);recorder.setPreviewDisplay(preview.getHolder().getSurface());recorder.setOutputFile(output.getPath());
            recorder.setOnErrorListener((r,w,e)->{release();prepare();status.setText("录像中断，请重新拍摄。");});
            recorder.prepare();recorder.start();recording=true;shutter.setText("完成拍摄");status.setText("正在拍摄");
        }catch(Exception e){release();prepare();status.setText("未能开始录像，请重试。");}
    }
    private void keep(){
        shutter.setEnabled(false);
        try{recorder.stop();recording=false;if(output.length()==0)throw new IllegalStateException();accepted=true;setResult(RESULT_OK);finish();}
        catch(Exception e){release();prepare();status.setText("未能保存这段录像，请再录一段。");}
    }
    private void release(){
        if(recorder!=null){try{recorder.setOnErrorListener(null);if(recording)recorder.stop();}catch(Exception ignored){}
            recording=false;try{recorder.release();}catch(Exception ignored){}recorder=null;}
        if(camera!=null){try{camera.lock();camera.stopPreview();}catch(Exception ignored){}try{camera.release();}catch(Exception ignored){}camera=null;}
        if(shutter!=null)shutter.setEnabled(false);
        if(!accepted&&output!=null&&output.isFile())output.delete();
    }
}
