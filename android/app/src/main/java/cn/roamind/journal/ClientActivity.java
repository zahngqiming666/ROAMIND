package cn.roamind.journal;

import android.Manifest;
import android.app.Activity;
import android.content.*;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.*;
import android.webkit.*;
import android.view.*;
import android.widget.FrameLayout;
import org.json.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import static cn.roamind.journal.Json.*;

/** Local-first client. Only packaged application code ever runs in the bridged origin. */
public final class ClientActivity extends Activity {
    private final ExecutorService io=Executors.newSingleThreadExecutor();
    private final ExecutorService mediaIo=Executors.newSingleThreadExecutor();
    private final ModelJobs modelJobs=new ModelJobs();
    private final ClientAuthState authState=new ClientAuthState();
    private final StartupState startup=new StartupState();
    private final Handler startupHandler=new Handler(Looper.getMainLooper());
    private final Handler authExpiryHandler=new Handler(Looper.getMainLooper());
    private SpeechInput speechInput;
    private WidgetSnapshotStore widgetSnapshots;
    private boolean nativeResumePending;
    private Intent pendingWidgetTrip;
    private static boolean nativeLaunchSeen;
    private StartupCover cover;
    private ClientAuthState.Identity mountedIdentity;
    private boolean firstIntro,foreground,preview,demoSigned,incomingListening,newIncomingSource;
    private Uri startupIncoming;
    private Runnable startupTimeout;
    private volatile String profileChangeRequest;
    private WebView web;
    private FrameLayout frame;
    private String host,base="",name="",owner="guest",token="";
    private boolean demo,fixed,ready;
    private volatile int epoch;
    private volatile int speechEpoch;
    private ValueCallback<Uri[]> picker;
    private PermissionRequest media;
    private GeolocationPermissions.Callback geo;
    private String geoOrigin;
    private final Map<String,File> backups=new HashMap<>();
    private final Map<String,File> momentExports=new HashMap<>();
    private final Map<String,String> momentMimes=new HashMap<>();
    private volatile File pendingMomentExport;
    private volatile String pendingMomentId,pendingMomentKey,pendingMomentMime;
    private volatile int pendingMomentGeneration;
    private File exportFile;
    private String exportId,exportScope;
    private boolean rememberExport;
    private Uri incoming;
    private SharedPreferences prefs;
    private static final int FILES=7301, PERMS=7302, LOCATION=7303, EXPORT=7304,CAPTURE_PERMS=7305,CAPTURE=7306,MOMENT_EXPORT=7307,SPEECH_PERMS=7308;
    private String captureKind,captureName;
    private Store archive;
    @Override public void onCreate(Bundle b){
        super.onCreate(b);
        StartupPlatform.install(this);
        firstIntro=!nativeLaunchSeen&&b==null;nativeLaunchSeen=true;
        prefs=getSharedPreferences("device",MODE_PRIVATE);
        archive=new Store(this);
        deviceCompanion=new DeviceCompanion(this);
        widgetSnapshots=new WidgetSnapshotStore(this);
        speechInput=new SpeechInput(this,SPEECH_PERMS,()->speechEpoch,()->foreground&&ready,(generation,detail)->{
            if(generation==speechEpoch&&!isDestroyed()&&web!=null)web.evaluateJavascript("dispatchEvent(new CustomEvent('roamind:speech',{detail:"+detail.toString()+"}))",null);
        });
        clearOldMomentShares();
        restoreMomentExport(b);
        int green=Color.rgb(15,31,24);
        getWindow().setStatusBarColor(green);getWindow().setNavigationBarColor(green);
        frame=new FrameLayout(this);frame.setBackgroundColor(green);setContentView(frame);
        frame.setOnApplyWindowInsetsListener((v,in)->{
            if(Build.VERSION.SDK_INT>=30){android.graphics.Insets bars=in.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());v.setPadding(bars.left,bars.top,bars.right,bars.bottom);return WindowInsets.CONSUMED;}
            return in;
        });
        if(Build.VERSION.SDK_INT>=30)getWindow().setDecorFitsSystemWindows(false);
        if(Build.VERSION.SDK_INT>=33)getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0,this::back);
        incoming=readIntent(getIntent());rememberWidgetTrip(getIntent());newIncomingSource=true;mount();
    }
    private String provisioned(){int id=getResources().getIdentifier("market_service_origin","string",getPackageName());return id==0?"":getString(id);}
    private ClientAuthState.Identity committedIdentity(){String configured=provisioned();return new ClientAuthState.Identity(configured.isEmpty()?prefs.getString("base",""):configured,prefs.getString("session",""),prefs.getString("owner","guest"),prefs.getBoolean("demo_signed",false));}
    private void setReaderSpread(boolean open){
        int orientation=open?ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE:ActivityInfo.SCREEN_ORIENTATION_PORTRAIT;
        if(getRequestedOrientation()!=orientation)setRequestedOrientation(orientation);
    }
    private void mount(){
        setReaderSpread(false);
        speechEpoch++;if(speechInput!=null)speechInput.reset();
        ready=false;nativeResumePending=true;incomingListening=false;epoch++;authState.mount();modelJobs.cancelAll("账号界面已更新，本次请求已停止");profileChangeRequest=null;String target=provisioned();fixed=!target.isEmpty();
        startupHandler.removeCallbacksAndMessages(null);boolean intro=false;firstIntro=false;
        startup.begin(epoch,SystemClock.elapsedRealtime(),intro);showStartupCover();
        android.view.inputmethod.InputMethodManager keyboard=(android.view.inputmethod.InputMethodManager)getSystemService(INPUT_METHOD_SERVICE);if(keyboard!=null)keyboard.hideSoftInputFromWindow(frame.getWindowToken(),0);
        mediaIo.execute(()->{for(String key:new ArrayList<>(momentExports.keySet()))if(!key.equals(pendingMomentKey))discardMomentExport(key);});
        base=target.isEmpty()?prefs.getString("base",""):target;
        name="";owner="guest";token="";
        try{if(!prefs.getString("session","").isEmpty()&&base.equals(prefs.getString("base",""))){
            token=Session.open(prefs.getString("session",""));owner=prefs.getString("owner","guest");name=prefs.getString("name","");
        }}catch(Exception ignored){}
        demo=getResources().getBoolean(R.bool.show_demo_content)&&"guest".equals(owner);
        demoSigned=demo&&prefs.getBoolean("demo_signed",false);preview=token.isEmpty()&&!demoSigned;
        mountedIdentity=committedIdentity();
        host=ClientAuthState.origin(base,owner,demo,preview);
        try{widgetSnapshots.activateOwner(WidgetSnapshotPayload.owner(base,owner,!preview&&!token.isEmpty(),demo,demoSigned,preview));}
        catch(Exception ignored){/* The store stays closed to the new owner until a successful activation. */}
        if(incoming!=null&&!supportedIncoming(incoming))incoming=null;startupIncoming=incoming;
        if(incoming!=null&&newIncomingSource)authState.rememberSource(incoming.toString(),SystemClock.elapsedRealtime());newIncomingSource=false;scheduleAuthExpiry();
        if(web!=null){web.removeJavascriptInterface("AndroidClient");frame.removeView(web);web.destroy();}
        // The landscape stays underneath the transparent WebView while Chromium starts.
        // Its first animation frame must be able to paint before the app-ready handshake.
        web=new WebView(this);web.setBackgroundColor(Color.TRANSPARENT);frame.addView(web,new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT,FrameLayout.LayoutParams.MATCH_PARENT));
        web.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        final int mountedGeneration=epoch;final String mountedHost=host,mountedBase=base,mountedToken=token;final boolean mountedDemo=demo;
        WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);s.setAllowContentAccess(true);s.setAllowFileAccessFromFileURLs(false);s.setAllowUniversalAccessFromFileURLs(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setMediaPlaybackRequiresUserGesture(true);s.setGeolocationEnabled(true);
        if(getApplicationInfo()!=null&&(getApplicationInfo().flags&android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE)!=0)WebView.setWebContentsDebuggingEnabled(true);
        web.setWebViewClient(new WebViewClient(){
            @Override public void onPageStarted(WebView v,String url,android.graphics.Bitmap icon){if(v==web){setReaderSpread(false);speechEpoch++;if(speechInput!=null)speechInput.reset();}}
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){return mountedGeneration!=epoch||!local(req.getUrl(),mountedHost);}
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest req){
                if(mountedGeneration!=epoch||!local(req.getUrl(),mountedHost))return error(403,"Forbidden");try{return asset(req,mountedBase,mountedToken,mountedDemo);}catch(Exception e){return error(404,"Not Found");}
            }
            @Override public void onReceivedError(WebView v,WebResourceRequest request,WebResourceError error){if(request.isForMainFrame()&&v==web)failStartup(mountedGeneration);}
            @Override public void onReceivedHttpError(WebView v,WebResourceRequest request,WebResourceResponse response){if(request.isForMainFrame()&&response.getStatusCode()>=400&&v==web)failStartup(mountedGeneration);}
            @Override public boolean onRenderProcessGone(WebView v,RenderProcessGoneDetail detail){if(v==web){if(speechInput!=null)speechInput.reset();failStartup(mountedGeneration);v.removeJavascriptInterface("AndroidClient");frame.removeView(v);v.destroy();web=null;}return true;}
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> callback,FileChooserParams p){
                if(picker!=null)picker.onReceiveValue(null);picker=callback;
                try{if(p.isCaptureEnabled()&&p.getAcceptTypes().length>0){captureKind=p.getAcceptTypes()[0];if(!allowed(Manifest.permission.CAMERA)){requestPermissions(new String[]{Manifest.permission.CAMERA},CAPTURE_PERMS);return true;}capture();return true;}Intent i=p.createIntent();i.addCategory(Intent.CATEGORY_OPENABLE);if(p.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE)i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true);startActivityForResult(i,FILES);}
                catch(Exception ex){picker.onReceiveValue(null);picker=null;}return true;
            }
            @Override public void onPermissionRequest(PermissionRequest r){runOnUiThread(()->askMedia(r));}
            @Override public void onPermissionRequestCanceled(PermissionRequest r){if(media==r)media=null;}
            @Override public void onGeolocationPermissionsShowPrompt(String o,GeolocationPermissions.Callback cb){
                if(!local(Uri.parse(o))){cb.invoke(o,false,false);return;}
                if(allowed(Manifest.permission.ACCESS_COARSE_LOCATION)){cb.invoke(o,true,false);return;}
                geo=cb;geoOrigin=o;requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION,Manifest.permission.ACCESS_COARSE_LOCATION},LOCATION);
            }
        });
        web.addJavascriptInterface(new Bridge(epoch),"AndroidClient");web.loadUrl("https://"+host+"/");
        armStartupTimeout();
    }
    private void showStartupCover(){
        StartupCover previous=cover;cover=new StartupCover(this,()->{if(startupIncoming!=null)incoming=startupIncoming;mount();});
        frame.addView(cover,new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT,FrameLayout.LayoutParams.MATCH_PARENT));
        if(previous!=null){previous.dispose();frame.removeView(previous);}
    }
    private void armStartupTimeout(){
        if(startupTimeout!=null)startupHandler.removeCallbacks(startupTimeout);
        if(!foreground||ready||startup.failed()||startup.finished())return;final int gen=epoch;
        startupTimeout=()->{
            if(!foreground||isDestroyed()||!startup.markSlow(gen)||cover==null)return;
            if(web!=null)web.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
            cover.bringToFront();cover.showRecovery(false);
        };
        startupHandler.postDelayed(startupTimeout,15000);
    }
    private void scheduleAuthExpiry(){runOnUiThread(()->{
        if(isDestroyed())return;authExpiryHandler.removeCallbacksAndMessages(null);long wait=authState.expiryDelay(SystemClock.elapsedRealtime());
        if(wait>=0)authExpiryHandler.postDelayed(()->{authState.expire(SystemClock.elapsedRealtime());if(authState.activeRequest(epoch)==null)profileChangeRequest=null;scheduleAuthExpiry();},wait);
    });}
    private void failStartup(int gen){
        if(gen!=epoch||isDestroyed())return;
        if(startup.finished()){ready=false;startup.begin(gen,SystemClock.elapsedRealtime(),false);showStartupCover();}
        if(!startup.fail(gen))return;setReaderSpread(false);startupHandler.removeCallbacksAndMessages(null);
        if(web!=null)web.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        if(cover!=null){cover.bringToFront();cover.showRecovery(true);}
    }
    private void paintReady(int gen){
        if(gen!=epoch||web==null||isDestroyed()||!startup.handshake(gen))return;final WebView page=web;
        page.postVisualStateCallback(gen,new WebView.VisualStateCallback(){@Override public void onComplete(long id){
            if(gen!=epoch||page!=web||isDestroyed()||!startup.visual(gen))return;revealStartup(gen,page);
        }});
    }
    private void revealStartup(int gen,WebView page){
        long delay=startup.delay(gen,SystemClock.elapsedRealtime());if(delay<0||!foreground||page!=web||isDestroyed())return;
        startupHandler.postDelayed(()->{
            if(gen!=epoch||page!=web||!foreground||!startup.finish(gen)||isDestroyed())return;
            if(startupTimeout!=null)startupHandler.removeCallbacks(startupTimeout);final StartupCover shown=cover;
            Runnable done=()->{if(gen!=epoch||page!=web||isDestroyed())return;if(shown!=null){shown.dispose();frame.removeView(shown);}if(cover==shown)cover=null;page.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_AUTO);ready=true;startupIncoming=null;dispatchIncoming();dispatchNativeResume(gen,page);dispatchWidgetTrip();};
            if(shown==null)done.run();else shown.fadeOut(done);
        },delay);
    }
    private void dispatchNativeResume(int generation,WebView page){
        if(!nativeResumePending||!ready||!foreground||generation!=epoch||page==null||page!=web||isDestroyed())return;
        nativeResumePending=false;page.evaluateJavascript("dispatchEvent(new CustomEvent('roamind:native-resume'))",null);
    }
    private boolean local(Uri u){return local(u,host);}
    private boolean local(Uri u,String expected){return "https".equals(u.getScheme())&&expected.equals(u.getHost())&&u.getPort()==-1;}
    private WebResourceResponse error(int code,String label){return new WebResourceResponse("text/plain","utf-8",code,label,Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));}
    private WebResourceResponse asset(WebResourceRequest req,String base,String token,boolean demo)throws Exception{
        String p=req.getUrl().getPath();if(p==null||p.contains("..")||p.contains("\\")||!req.getMethod().equals("GET"))return error(403,"Forbidden");
        if(p.startsWith("/remote-media/")){
            String target=Uri.decode(req.getUrl().getEncodedPath().substring("/remote-media/".length()));
            boolean privateMoment=target.matches("/api/v1/journey-media/[a-zA-Z0-9_-]+/content");
            if(base.isEmpty()||(!privateMoment&&!target.matches("/(?:(?:images|media|example/featured)/[a-zA-Z0-9_./%-]+|api/v1/published-journeys/[a-zA-Z0-9_-]+/media/[a-zA-Z0-9_-]+)"))||target.contains("..")||(privateMoment&&token.isEmpty()))return error(403,"Forbidden");
            HttpURLConnection c=(HttpURLConnection)new URL(base+target).openConnection();c.setInstanceFollowRedirects(false);c.setConnectTimeout(6500);c.setReadTimeout(30000);
            if(privateMoment)c.setRequestProperty("Authorization","Bearer "+token);
            String range=req.getRequestHeaders().get("Range");if(range!=null)c.setRequestProperty("Range",range);
            int status=c.getResponseCode();if(status!=200&&status!=206){c.disconnect();return error(404,"Not Found");}
            Map<String,String> headers=new HashMap<>();for(String h:new String[]{"Accept-Ranges","Content-Length","Content-Range"})if(c.getHeaderField(h)!=null)headers.put(h,c.getHeaderField(h));
            return new WebResourceResponse(c.getContentType(),null,status,status==206?"Partial Content":"OK",headers,new FilterInputStream(c.getInputStream()){@Override public void close()throws IOException{try{super.close();}finally{c.disconnect();}}});
        }
        String entry=p.equals("/")?"client/index.html":p.startsWith("/journal/")&&demo?p.substring(1):"client"+p;
        InputStream file=getAssets().open(entry);long size=file.available(),from=0,end=size-1;int status=200;
        Map<String,String> headers=new HashMap<>();headers.put("Accept-Ranges","bytes");headers.put("X-Content-Type-Options","nosniff");
        headers.put("Content-Security-Policy","default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob: data:; font-src 'self'; connect-src 'self' blob: data:; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'");
        String range=req.getRequestHeaders().get("Range");if(range==null)range=req.getRequestHeaders().get("range");
        if(range!=null&&range.matches("bytes=[0-9]+-[0-9]*")){
            String[] pair=range.substring(6).split("-",-1);from=Long.parseLong(pair[0]);if(!pair[1].isEmpty())end=Math.min(end,Long.parseLong(pair[1]));
            if(from>end){file.close();return error(416,"Range Not Satisfiable");}
            for(long left=from;left>0;){long n=file.skip(left);if(n==0){file.close();return error(416,"Range Not Satisfiable");}left-=n;}
            status=206;headers.put("Content-Range","bytes "+from+"-"+end+"/"+size);
        }
        long length=end-from+1;headers.put("Content-Length",String.valueOf(length));
        String ext=p.substring(p.lastIndexOf('.')+1);String mime=p.equals("/")?"text/html":ext.equals("js")?"application/javascript":ext.equals("css")?"text/css":ext.equals("json")?"application/json":ext.equals("woff2")?"font/woff2":ext.equals("ttf")?"font/ttf":ext.equals("wav")?"audio/wav":ext.equals("m4a")?"audio/mp4":ext.equals("webp")?"image/webp":android.webkit.MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
        return new WebResourceResponse(mime==null?"application/octet-stream":mime,(p.equals("/")||Arrays.asList("js","css","json").contains(ext))?"utf-8":null,status,status==206?"Partial Content":"OK",headers,new FilterInputStream(file){long remaining=length;@Override public int read(byte[] b,int off,int len)throws IOException{if(remaining==0)return -1;int count=super.read(b,off,(int)Math.min(len,remaining));if(count>0)remaining-=count;return count;}@Override public int read()throws IOException{if(remaining==0)return -1;int value=super.read();if(value>=0)remaining--;return value;}});
    }
    private boolean allowed(String permission){return checkSelfPermission(permission)==PackageManager.PERMISSION_GRANTED;}
    private void askMedia(PermissionRequest r){
        if(!local(r.getOrigin())){r.deny();return;}if(media!=null)media.deny();media=r;List<String> ask=new ArrayList<>();
        if(speechInput!=null&&Arrays.asList(r.getResources()).contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE))speechInput.cancelAll("other_recording","已切换到其他录音，本次语音输入已取消。");
        for(String item:r.getResources()){String perm=permission(item);if(perm!=null&&!allowed(perm))ask.add(perm);}
        if(ask.isEmpty())grant();else requestPermissions(ask.toArray(new String[0]),PERMS);
    }
    private String permission(String item){return item.equals(PermissionRequest.RESOURCE_AUDIO_CAPTURE)?Manifest.permission.RECORD_AUDIO:item.equals(PermissionRequest.RESOURCE_VIDEO_CAPTURE)?Manifest.permission.CAMERA:null;}
    private void capture(){
        boolean movie=captureKind!=null&&captureKind.startsWith("video/");
        captureName=UUID.randomUUID().toString()+(movie?".mp4":".jpg");Uri output=PrivateFileProvider.uri(ClientActivity.this,captureName);
        Intent intent=new Intent(movie?android.provider.MediaStore.ACTION_VIDEO_CAPTURE:android.provider.MediaStore.ACTION_IMAGE_CAPTURE);
        intent.putExtra(android.provider.MediaStore.EXTRA_OUTPUT,output).setClipData(ClipData.newRawUri("游心",output));
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        try{startActivityForResult(intent,CAPTURE);}catch(Exception e){if(picker!=null)picker.onReceiveValue(null);picker=null;captureName=null;}
    }
    private void grant(){if(media==null)return;List<String> values=new ArrayList<>();for(String r:media.getResources()){String p=permission(r);if(p!=null&&allowed(p))values.add(r);}if(values.isEmpty())media.deny();else media.grant(values.toArray(new String[0]));media=null;}
    @Override public void onRequestPermissionsResult(int request,String[] p,int[] result){super.onRequestPermissionsResult(request,p,result);if(request==SPEECH_PERMS&&speechInput!=null)speechInput.permissionResult();if(request==PERMS)grant();if(request==CAPTURE_PERMS&&picker!=null){if(allowed(Manifest.permission.CAMERA))capture();else{picker.onReceiveValue(null);picker=null;}}if(request==LOCATION&&geo!=null){geo.invoke(geoOrigin,allowed(Manifest.permission.ACCESS_COARSE_LOCATION),false);geo=null;}}
    private final CompanionTransport companion=new CompanionTransport();
    private DeviceCompanion deviceCompanion;
    private final class Bridge {
        @JavascriptInterface public void readerSpread(boolean open){
            runOnUiThread(()->{if(generation==epoch&&!isDestroyed())setReaderSpread(open);});
        }
        @JavascriptInterface public void stopAdvice(){if(generation==epoch)modelJobs.cancel(ModelJobs.Lane.GENERATION,null,"已停止本次请求");}
        @JavascriptInterface public void stopModel(String task){if(generation!=epoch)return;try{ModelRouter.Task.valueOf(task);modelJobs.cancel(ModelJobs.Lane.SUMMARY,task,"已停止这项后台整理");}catch(RuntimeException ignored){}}
        final int generation;final String profileHost,profileBase,profileToken,profileOwner,profileJSON;final boolean profileDemo,profileDemoSigned,profilePreview,profileFixed;
        Bridge(int n){generation=n;profileHost=host;profileBase=base;profileToken=token;profileOwner=owner;profileDemo=demo;profileDemoSigned=demoSigned;profilePreview=preview;profileFixed=fixed;
            profileJSON=obj("base",preview?"":base,"owner",!preview&&!token.isEmpty()?owner:"","name",preview?"":name,"signed",!preview&&!token.isEmpty(),"demo",demo,"demoSigned",!preview&&demoSigned,"preview",preview,"fixed",fixed,"hasIncoming",incoming!=null).toString();}
        @JavascriptInterface public String profile(){return profileJSON;}
        @JavascriptInterface public void launchScenePainted(){runOnUiThread(()->{
            final WebView page=web;final StartupCover shown=cover;
            if(page==null||shown==null||!startup.valid(generation)||isDestroyed())return;
            page.postVisualStateCallback(generation,new WebView.VisualStateCallback(){
                @Override public void onComplete(long id){
                    if(page!=web||shown!=cover||!startup.valid(generation)||isDestroyed())return;
                    if(shown.showWebScene())page.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_AUTO);
                }
            });
        });}
        @JavascriptInterface public void incomingReady(){runOnUiThread(()->{if(generation==epoch&&!isDestroyed()&&startup.valid(generation)){incomingListening=true;dispatchIncoming();}});}
        @JavascriptInterface public void ready(){runOnUiThread(()->paintReady(generation));}
        @JavascriptInterface public void startupFailed(){runOnUiThread(()->failStartup(generation));}
        @JavascriptInterface public void reloadProfile(){runOnUiThread(()->{
            if(generation!=epoch||isDestroyed())return;
            try{ClientAuthState.Commit change=authState.commit(generation,SystemClock.elapsedRealtime(),target->{synchronized(NativeOwnerSession.LOCK){
                Map<String,?> previous=prefs.getAll();
                SharedPreferences.Editor edit=prefs.edit();
                if(target.logout)edit.remove("session").remove("owner").remove("name").remove("demo_signed");
                else if(target.demoSigned)edit.remove("session").remove("owner").remove("name").putBoolean("demo_signed",true);
                else edit.putString("base",target.base).putString("session",target.sealedToken).putString("owner",target.owner).putString("name",target.name).remove("demo_signed");
                if(!edit.commit()){
                    // SharedPreferences changes its memory map even if the disk write fails.
                    SharedPreferences.Editor restore=prefs.edit();for(String key:Arrays.asList("base","session","owner","name","demo_signed")){Object old=previous.get(key);if(old instanceof String)restore.putString(key,(String)old);else if(old instanceof Boolean)restore.putBoolean(key,(Boolean)old);else restore.remove(key);}restore.apply();
                    throw new IOException("登录状态未能保存，请重试");
                }
            }});
                if(change==null)return;
                if(change.target.logout&&!profileToken.isEmpty())io.execute(()->{try{new Gateway(profileBase,profileToken).call("/auth/logout","POST",obj(),null);}catch(Exception ignored){}});
                if(change.incoming!=null)incoming=Uri.parse(change.incoming);else incoming=null;mount();
            }catch(Exception error){authState.cancel(generation);profileChangeRequest=null;String message="登录状态未能保存，请重试";
                android.widget.Toast.makeText(ClientActivity.this,message,android.widget.Toast.LENGTH_LONG).show();
                if(web!=null)web.evaluateJavascript("dispatchEvent(new CustomEvent('roamind:auth-commit-error',{detail:{message:"+JSONObject.quote(message)+"}}))",null);
            }
        });}
        private ModelJobs.Lane modelLane(String action,JSONArray a)throws Exception{
            if(action.equals("companion-stream"))return background(a.optJSONObject(0));
            if(action.equals("device-model")){
                String kind=a.optString(0);if(kind.equals("test"))return ModelJobs.Lane.CONNECTION_TEST;
                if(kind.equals("journal-layout"))return a.optJSONObject(1)!=null&&a.optJSONObject(1).optBoolean("background")?ModelJobs.Lane.BACKGROUND:ModelJobs.Lane.SUMMARY;
                if(kind.equals("generate"))return background(a.optJSONObject(1));
            }
            if(action.equals("companion-api")&&a.optString(0).equals("POST")){
                String path=new URI(a.getString(1)).getPath();
                if("/companion/connection".equals(path))return ModelJobs.Lane.CONNECTION_TEST;
                if("/companion/journal-layout".equals(path)||"/companion/journal-digest".equals(path))return a.optJSONObject(2)!=null&&a.optJSONObject(2).optBoolean("background")?ModelJobs.Lane.BACKGROUND:ModelJobs.Lane.SUMMARY;
                if("/ai/dialogue".equals(path))return background(a.optJSONObject(2));
            }
            if(action.equals("api")&&a.optString(0).equals("/ai/dialogue")&&a.optJSONObject(1)!=null)return background(a.optJSONObject(1));
            return null;
        }
        private ModelJobs.Lane background(JSONObject input){return input!=null&&input.optBoolean("background")?ModelJobs.Lane.BACKGROUND:ModelJobs.Lane.GENERATION;}
        private String modelTask(String action,JSONArray a)throws Exception{
            JSONObject input=action.equals("companion-stream")?a.optJSONObject(0):action.equals("companion-api")?a.optJSONObject(2):a.optJSONObject(1);
            if(input==null)input=new JSONObject();
            boolean layout=action.equals("device-model")&&a.optString(0).equals("journal-layout")||action.equals("companion-api")&&a.optString(1).matches("/companion/journal-(?:layout|digest)");
            return ModelRouter.task(input,layout).name();
        }
        private void emitModelDelta(ModelJobs.Job job,String turn,String chunk){runOnUiThread(()->{
            if(generation==epoch&&!isDestroyed()&&job.canDeliver())web.evaluateJavascript("window.youXinDelta("+JSONObject.quote(turn)+","+JSONObject.quote(chunk)+")",null);
        });}
        private Object runModel(String action,JSONArray a,ModelJobs.Job job)throws Exception{
            job.check();if(generation!=epoch||profileChangeRequest!=null)throw new IOException("账号界面已更新，请重新打开游心");
            if(profilePreview||profileToken.isEmpty()&&!profileDemoSigned)throw new IOException("请先登录游心，已有资料仍保存在本机");
            if(action.equals("device-model")){
                String kind=a.getString(0);JSONObject data=a.optJSONObject(1);if(data==null)data=new JSONObject();
                if(kind.equals("test"))return deviceCompanion.generate(profileHost,data,true,false,job,chunk->{});
                if(kind.equals("journal-layout")){StringBuilder reply=new StringBuilder();JSONObject result=deviceCompanion.generate(profileHost,data,false,true,job,reply::append);result.put("text",reply.toString());return result;}
                String turn=a.getString(2);if(!turn.matches("[a-zA-Z0-9_-]{8,128}"))throw new IOException("发言标识无效");
                return deviceCompanion.generate(profileHost,data,false,false,job,chunk->emitModelDelta(job,turn,chunk));
            }
            Gateway gateway=new Gateway(profileBase,profileToken);
            if(action.equals("companion-stream")){String turn=a.getString(1);return companion.stream(gateway,a.getJSONObject(0),turn,job,chunk->emitModelDelta(job,turn,chunk));}
            if(action.equals("api"))return companion.request(gateway,"POST",a.getString(0),a.optJSONObject(1),job,a.optString(2));
            return companion.request(gateway,a.getString(0),a.getString(1),a.optJSONObject(2),job,null);
        }
        @JavascriptInterface public void request(String id,String action,String args){
            if(!id.matches("[0-9]{1,12}")||generation!=epoch)return;
            final JSONArray a;final ClientAuthState.Attempt authAttempt;final boolean changing=action.equals("login")||action.equals("register")||action.equals("demo-login")||action.equals("logout");
            try{
                if(args.length()>ModelRouter.MAX_VISION_REQUEST_CHARS)throw new IOException("本次图片与文字过大，请减少图片后重试");
                if(action.equals("widgets")&&args.length()>WidgetSnapshotPayload.MAX_JSON_LENGTH+4096)throw new IOException("桌面行程快照过大，请减少本日条目后重试。");
                if(action.equals("banleme")&&args.length()>BanlemePayload.MAX_REQUEST_CHARS)throw new IOException("这次提醒内容较多，请减少条目或缩短备注后再试。");
                a=new JSONArray(args);
                if(action.equals("widgets")&&a.optString(0).equals("pin")){
                    if(args.length()>4096||a.length()!=2||a.optJSONObject(1)==null)throw new IOException("添加请求无效，请重新点击添加。");
                    final String kind=WidgetQueuePayload.text(a.getJSONObject(1),"kind",8);
                    runOnUiThread(()->{try{
                        if(generation!=epoch||isDestroyed())return;if(!foreground||!ready||profilePreview||profileChangeRequest!=null)throw new IOException("请回到游心，再点击添加桌面控件。");
                        String widgetOwner=WidgetSnapshotPayload.owner(profileBase,profileOwner,!profilePreview&&!profileToken.isEmpty(),profileDemo,profileDemoSigned,profilePreview);
                        respond(generation,id,true,WidgetPinController.request(ClientActivity.this,widgetOwner,kind));
                    }catch(Exception error){respond(generation,id,false,error.getMessage());}});return;
                }
                if(action.equals("speech-input")){
                    if(args.length()>4096||a.length()>2){respond(generation,id,true,obj("ok",false,"code","invalid_request","message","语音请求无效，请重新按住说话。"));return;}
                    final String operation=a.optString(0);final JSONObject payload=a.optJSONObject(1);final int page=speechEpoch;
                    runOnUiThread(()->{
                        if(generation!=epoch||page!=speechEpoch||isDestroyed()||speechInput==null)return;
                        if((operation.equals("prepare")||operation.equals("start"))&&(profilePreview||profileChangeRequest!=null)){
                            respond(generation,id,true,obj("ok",false,"code","inactive","message","请先进入已登录的聊天页面，再按住说话。"));return;
                        }
                        speechInput.request(page,operation,payload,result->{if(page==speechEpoch)respond(generation,id,true,result);});
                    });return;
                }
                if(action.equals("auth-cancel")){if(authState.cancel(generation))profileChangeRequest=null;scheduleAuthExpiry();respond(generation,id,true,true);return;}
                if(action.equals("auth-resume")){respond(generation,id,true,authState.resume(profileHost,!profilePreview,SystemClock.elapsedRealtime()));return;}
                if(changing&&args.length()>32000)throw new IOException("登录资料过长，请重新填写");
                ModelJobs.Lane lane=modelLane(action,a);
                if(lane!=null){
                    String task=modelTask(action,a);
                    boolean vision=action.equals("device-model")&&a.optString(0).equals("generate")&&task.equals("vision");
                    if(args.length()>(vision?ModelRouter.MAX_VISION_REQUEST_CHARS:131072))throw new IOException("这轮对话内容过多，请分段提问");
                    if(profileChangeRequest!=null)throw new IOException("账号正在切换，请稍后重新打开游心");
                    modelJobs.submit(lane,profileHost,task,lane==ModelJobs.Lane.CONNECTION_TEST?20000:180000,job->runModel(action,a,job),new ModelJobs.Result(){
                        public void success(ModelJobs.Job job,Object value){runOnUiThread(()->{boolean deliver=job.canDeliver();respond(generation,id,deliver,deliver?value:"本次请求已停止");});}
                        public void failure(ModelJobs.Job job,Exception error){respond(generation,id,false,error.getMessage());}
                    });return;
                }
                authAttempt=changing?authState.begin(generation,id,action.equals("demo-login")?a.optJSONObject(0):action.equals("logout")?null:a.optJSONObject(3),SystemClock.elapsedRealtime()):null;
                if(changing){profileChangeRequest=id;modelJobs.cancelAll("账号正在切换，本次请求已停止");runOnUiThread(()->{if(generation==epoch&&speechInput!=null)speechInput.cancelAll("account_changed","账号正在切换，本次语音已取消。");});scheduleAuthExpiry();}
                if(action.equals("device-model")&&a.optString(0).equals("save")||action.equals("companion-api")&&a.optString(0).equals("PUT")&&a.optString(1).equals("/companion/settings"))modelJobs.cancelAll("模型设置正在更新，本次请求已停止");
            }catch(Exception error){respond(generation,id,false,error.getMessage());return;}
            (action.startsWith("moment-")?mediaIo:io).execute(()->{try{
                if(generation!=epoch)return;Object result;
                if(changing&&!authState.current(authAttempt,SystemClock.elapsedRealtime()))throw new IOException("登录已取消，请重新打开");
                if(!changing&&profileChangeRequest!=null)throw new IOException("账号正在切换，请稍后重试");
                boolean signedIn=!profilePreview;
                boolean bootstrap=action.equals("login")||action.equals("register")||action.equals("demo-login")||action.equals("logout")||action.equals("credit-link")||action.equals("api")&&a.optJSONObject(1)==null;
                if(!signedIn&&!bootstrap)throw new IOException("请先登录游心，已有资料仍保存在本机");
                if(action.equals("widgets")){
                    if(a.length()<1||a.length()>2)throw new IOException("桌面快照请求无效。");
                    String widgetOwner=WidgetSnapshotPayload.owner(profileBase,profileOwner,!profilePreview&&!profileToken.isEmpty(),profileDemo,profileDemoSigned,profilePreview);
                    if(widgetOwner.isEmpty())throw new IOException("请先进入当前账号后更新桌面行程。");
                    if(a.getString(0).equals("sync"))result=widgetSnapshots.sync(widgetOwner,a.optJSONObject(1));
                    else if(a.getString(0).equals("read"))result=widgetSnapshots.read(widgetOwner);
                    else if(a.getString(0).equals("read-deltas"))result=widgetSnapshots.readDeltas(widgetOwner);
                    else if(a.getString(0).equals("read-inbox"))result=widgetSnapshots.readInbox(widgetOwner);
                    else if(a.getString(0).equals("ack-deltas"))result=widgetSnapshots.ackDeltas(widgetOwner,a.getJSONObject(1).optJSONArray("ids"));
                    else if(a.getString(0).equals("ack-inbox"))result=widgetSnapshots.ackInbox(widgetOwner,a.getJSONObject(1).optJSONArray("ids"));
                    else if(a.getString(0).equals("read-media")){JSONObject payload=a.getJSONObject(1);result=widgetSnapshots.readMedia(widgetOwner,WidgetQueuePayload.uuid(payload,"id"),WidgetQueuePayload.number(payload,"offset",0,WidgetQueuePayload.MAX_PHOTO_BYTES));}
                    else if(a.getString(0).equals("pin-status"))result=WidgetPinController.status(ClientActivity.this,widgetOwner,a.optJSONObject(1)==null?"":a.getJSONObject(1).optString("request_id"));
                    else throw new IOException("未知的桌面快照操作。");
                }else if(action.equals("banleme")){
                    if(a.length()<1||a.length()>2)throw new IOException("提醒转交请求无效。");
                    final String operation=a.getString(0),handoffOwner=WidgetSnapshotPayload.owner(profileBase,profileOwner,!profilePreview&&!profileToken.isEmpty(),profileDemo,profileDemoSigned,profilePreview);
                    NativeOwnerSession.require(ClientActivity.this,handoffOwner);
                    final BanlemeDispatch.Request transfer;
                    if(operation.equals("status")){if(a.length()==2&&(a.optJSONObject(1)==null||a.getJSONObject(1).length()!=0))throw new IOException("状态查询不需要提醒资料。");transfer=null;}
                    else if(operation.equals("send"))transfer=BanlemeDispatch.send(a.getJSONObject(1));
                    else if(operation.equals("calendar"))transfer=BanlemeDispatch.calendar(a.getJSONObject(1));
                    else throw new IOException("未知的提醒转交操作。");
                    runOnUiThread(()->{try{synchronized(NativeOwnerSession.LOCK){
                        BanlemeDispatch.Guard guard=()->{if(generation!=epoch||isDestroyed()||!foreground||!ready||profileChangeRequest!=null)throw new IOException("页面或账号已变化，请重新点击发送提醒。");NativeOwnerSession.require(ClientActivity.this,handoffOwner);};
                        Object outcome=transfer==null?BanlemeIntent.status(ClientActivity.this,guard):BanlemeIntent.open(ClientActivity.this,transfer,guard);respond(generation,id,true,outcome);
                    }}catch(Exception error){respond(generation,id,false,error.getMessage());}});return;
                }else if(action.equals("device-model")){
                    String kind=a.getString(0);JSONObject data=a.optJSONObject(1);if(data==null)data=new JSONObject();
                    if(kind.equals("settings"))result=deviceCompanion.status(profileHost);
                    else if(kind.equals("save"))result=deviceCompanion.save(profileHost,data);
                    else throw new IOException("未知的模型操作");
                }else if(action.equals("companion-api")){
                    result=companion.request(new Gateway(profileBase,profileToken),a.getString(0),a.getString(1),a.optJSONObject(2));
                }else if(action.equals("api")){
                    String path=a.getString(0);JSONObject data=a.optJSONObject(1);
                    boolean permit=data==null?path.matches("/(?:travel/featured-journal(?:\\?revision=[0-9]+)?|tours|catalog/search|journey-media/quota|me/(?:tour-bookings|tour-orders|service-demands|service-bookings|trip-requests)|journey-shares/[a-zA-Z0-9_-]+|published-journeys/[a-zA-Z0-9_-]+(?:/copy-template)?)"):
                        path.matches("/(?:service-demands|tour-bookings|trip-requests|ai/(?:conversations|dialogue)|journeys|journeys/[a-zA-Z0-9_-]+/(?:moments|plan|shares|plan/shares)|journey-shares/[a-zA-Z0-9_-]+/(?:preview|publish|revoke|copy-template/(?:preview|allow)))");
                    String idPattern="[a-zA-Z0-9_-]+";
                    boolean folioRead=data==null && (path.equals("/me")||path.equals("/journeys")||path.matches("/journeys\\?limit=100(?:&cursor=[a-zA-Z0-9%._~-]+)?")||path.matches("/journey-invitations\\?direction=(?:received|sent)&limit=100(?:&cursor=[a-zA-Z0-9%._~-]+)?")||path.matches("/journeys/"+idPattern+"/(?:folios/"+idPattern+"|folio-grants|members\\?limit=100|moments\\?limit=100(?:&cursor=[a-zA-Z0-9%._~-]+)?)"));
                    boolean folioWrite=data!=null && (path.matches("/journeys/"+idPattern+"/(?:invitations|folio-grants|folios/"+idPattern+"/(?:accept|edit))")||path.matches("/journey-invitations/"+idPattern+"/accept"));
                    boolean offlineRead=data==null && path.matches("/(?:journeys|moments)/"+idPattern);
                    boolean offlineWrite=data!=null && path.equals("/journeys/sync");
                    if((!permit&&!folioRead&&!folioWrite&&!offlineRead&&!offlineWrite)||profileBase.isEmpty())throw new IOException("尚未连接这项服务");
                    String method=data==null?"GET":path.matches("/journeys/[a-zA-Z0-9_-]+/plan")?"PUT":"POST";
                    result=new Gateway(profileBase,profileToken).call(path,method,data,a.optString(2).isEmpty()?null:a.optString(2));
                }else if(action.equals("legacy")){
                    JSONArray books=new JSONArray();for(JSONObject b:archive.books.list(profileOwner)){String doc=archive.get(profileOwner,"itinerary:"+b.optString("id"),"");if(!doc.isEmpty())b.put("plan",new JSONObject(doc));books.put(b);}
                    result=obj("books",books,"moments",new JSONArray(archive.list(profileOwner,"")));
                }else if(action.equals("legacy-media")){
                    String mid=a.getString(0);JSONObject match=null;for(JSONObject row:archive.list(profileOwner,""))if(mid.equals(row.optString("_id"))){match=row;break;}
                    if(match==null||!match.optString("file").matches("[0-9a-f-]{36}\\.[a-z0-9]{1,6}"))throw new IOException("未找到本机原件");
                    File f=new File(getFilesDir(),match.getString("file"));int offset=a.getInt(1);if(offset<0||offset>f.length())throw new IOException("超出原件长度");
                    byte[] buf=new byte[(int)Math.min(65536,f.length()-offset)];try(RandomAccessFile in=new RandomAccessFile(f,"r")){in.seek(offset);in.readFully(buf);}
                    result=obj("data",android.util.Base64.encodeToString(buf,android.util.Base64.NO_WRAP),"length",f.length());
                }else if(action.equals("credit-link")){
                    String url=a.getString(0);
                    try(BufferedReader reader=new BufferedReader(new InputStreamReader(getAssets().open("client/credit-links.json"),StandardCharsets.UTF_8))){
                        JSONArray sources=new JSONArray(reader.readLine());boolean found=false;for(int n=0;n<sources.length();n++)if(url.equals(sources.getString(n)))found=true;
                        if(!found)throw new IOException("素材来源地址无效");
                    }
                    runOnUiThread(()->{try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(url)));}catch(ActivityNotFoundException ignored){android.widget.Toast.makeText(ClientActivity.this,"当前设备未安装浏览器",android.widget.Toast.LENGTH_SHORT).show();}});result=true;
                }else if(action.equals("share-invite")){
                    String invitation=a.getString(0);
                    if(profileBase.isEmpty()||profileToken.isEmpty()||!invitation.matches("[a-zA-Z0-9_-]{6,200}"))throw new IOException("邀请信息无效");
                    Intent send=new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,profileBase+"/#journey-invite/"+invitation);
                    runOnUiThread(()->startActivity(Intent.createChooser(send,"转发同行邀请")));result=true;
                }else if(action.equals("share")){
                    String link=a.getString(0);if(profileBase.isEmpty()||!link.startsWith(profileBase+"/s/")||!link.substring((profileBase+"/s/").length()).matches("[a-zA-Z0-9_-]{6,200}"))throw new IOException("分享地址无效");
                    Intent send=new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,link);runOnUiThread(()->startActivity(Intent.createChooser(send,"分享旅行手账")));result=true;
                }else if(action.equals("demo-login")){
                    if(!profileDemo)throw new IOException("当前不是演示模式");
                    authState.stage(authAttempt,new ClientAuthState.Target(profileBase,"","guest","",true,false),SystemClock.elapsedRealtime());result=true;
                }else if(action.equals("copy-text")){
                    String text=a.getString(0);if(text.isEmpty()||text.length()>64000)throw new IOException("复制内容过长");
                    runOnUiThread(()->{try{((ClipboardManager)getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("游心分享",text));respond(generation,id,true,true);}catch(Exception e){respond(generation,id,false,"当前无法复制，请使用分享文件");}});return;
                }else if(action.equals("share-text")){
                    String text=a.getString(0);if(text.isEmpty()||text.length()>64000)throw new IOException("分享内容过长");
                    Intent send=new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,text);
                    runOnUiThread(()->{try{startActivity(Intent.createChooser(send,"分享游心"));respond(generation,id,true,true);}catch(Exception e){respond(generation,id,false,"没有可接收分享的应用");}});return;
                }else if(action.equals("open-external")){
                    Uri u=Uri.parse(a.getString(0));if(!"https".equals(u.getScheme())||u.getHost()==null||u.getUserInfo()!=null)throw new IOException("链接格式无效");
                    runOnUiThread(()->{try{startActivity(new Intent(Intent.ACTION_VIEW,u));respond(generation,id,true,true);}catch(Exception e){respond(generation,id,false,"当前设备无法打开链接");}});return;
                }else if(action.equals("reminder-apps")){
                    JSONArray apps=new JSONArray();for(String pkg:reminderPackages()){try{android.content.pm.ApplicationInfo info=getPackageManager().getApplicationInfo(pkg,PackageManager.GET_META_DATA);int batch=info.metaData==null?1:info.metaData.getInt("com.banleme.TASK_SHARE_VERSION",1);apps.put(obj("package",pkg,"name",pkg.equals("com.banleme.app")?"办了么":pkg.endsWith("preview")?"办了么预览版":"办了么个人版","batchVersion",batch));}catch(PackageManager.NameNotFoundException ignored){}}result=apps;
                }else if(action.equals("reminder-send")){
                    String text=a.getString(0),pkg=a.optString(1);if(!Arrays.asList(reminderPackages()).contains(pkg))throw new IOException("提醒应用无效");
                    int transferVersion=ReminderTransfer.version(text);
                    if(transferVersion>=2){android.content.pm.ApplicationInfo target=getPackageManager().getApplicationInfo(pkg,PackageManager.GET_META_DATA);int capability=target.metaData==null?1:target.metaData.getInt("com.banleme.TASK_SHARE_VERSION",1);if(capability<2)throw new IOException("这个办了么版本尚未接入批量行程，请更新后再发送，或逐项添加。");}
                    Intent send=new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,text).setPackage(pkg);
                    runOnUiThread(()->{try{startActivity(send);respond(generation,id,true,obj("opened",true));}catch(Exception e){respond(generation,id,false,"未能打开办了么，请检查是否安装或导出日历文件");}});return;
                }else if(action.equals("login")||action.equals("register")){
                    String endpoint=Gateway.normalize(a.getString(0));if(profileFixed&&!endpoint.equals(provisioned()))throw new IOException("请选择配置的服务地址");
                    JSONObject login=new Gateway(endpoint,"").call(action.equals("register")?"/auth/register":"/auth/login","POST",obj("username",a.getString(1),"password",a.getString(2)),null),user=login.getJSONObject("customer");
                    String granted=login.getString("token"),customer=user.getString("id");if(granted.isEmpty()||granted.length()>16384||customer.isEmpty()||customer.length()>200)throw new IOException("服务未返回有效登录信息，请重试");
                    authState.stage(authAttempt,new ClientAuthState.Target(endpoint,Session.seal(granted),customer,a.getString(1),false,false),SystemClock.elapsedRealtime());result=true;
                }else if(action.equals("logout")){
                    authState.stage(authAttempt,new ClientAuthState.Target(profileBase,"","guest","",false,true),SystemClock.elapsedRealtime());result=true;
                }else if(action.equals("moment-start")){
                    String filename=a.getString(0),mime=a.getString(1);
                    if(momentExports.size()>=32||filename.isEmpty()||filename.length()>120||filename.contains("/")||filename.contains("\\")||java.util.regex.Pattern.compile("[\\p{Cntrl}]").matcher(filename).find()||!filename.matches(".+\\.[a-zA-Z0-9]{1,12}"))throw new IOException("导出文件名无效");
                    if(!mime.matches("(?:(?:image|audio|video)/[a-z0-9][a-z0-9.+-]{0,79}|text/(?:calendar|html|plain)|application/json)"))throw new IOException("暂不支持这份原文件的格式");
                    String key=UUID.randomUUID().toString();File dir=new File(new File(getCacheDir(),"moment-shares"),key);
                    if(!dir.mkdirs())throw new IOException("没有足够空间整理原文件");File f=new File(dir,filename);
                    if(!f.createNewFile())throw new IOException("未能准备原文件");try(FileOutputStream type=new FileOutputStream(new File(dir,".type"))){type.write(mime.getBytes(StandardCharsets.UTF_8));}momentExports.put(key,f);momentMimes.put(key,mime);result=key;
                }else if(action.equals("moment-write")){
                    File f=momentExports.get(a.getString(0));String encoded=a.getString(1);
                    if(f==null||encoded.length()>180000)throw new IOException("原文件导出已失效");
                    byte[] bytes=android.util.Base64.decode(encoded,android.util.Base64.NO_WRAP);
                    if(f.length()+bytes.length>256L*1024*1024)throw new IOException("本次原文件超过 256 MB，请拆分后再保存");
                    try(FileOutputStream out=new FileOutputStream(f,true)){out.write(bytes);}result=true;
                }else if(action.equals("moment-cancel")){
                    discardMomentExport(a.getString(0));result=true;
                }else if(action.equals("moment-share")){
                    JSONArray keys=a.getJSONArray(0);if(keys.length()<1||keys.length()>32)throw new IOException("分享文件数量无效");
                    ArrayList<Uri> uris=new ArrayList<>();String mime=null;
                    for(int i=0;i<keys.length();i++){String key=keys.getString(i);File f=momentExports.get(key);String type=momentMimes.get(key);if(f==null||f.length()==0||type==null)throw new IOException("原文件尚未准备完成");uris.add(PrivateFileProvider.shared(ClientActivity.this,key,f.getName()));mime=mime==null?type:mime.equals(type)?mime:mime.split("/")[0].equals(type.split("/")[0])?type.split("/")[0]+"/*":"*/*";}
                    Intent send=new Intent(uris.size()==1?Intent.ACTION_SEND:Intent.ACTION_SEND_MULTIPLE).setType(mime).putExtra(Intent.EXTRA_SUBJECT,a.optString(1)).putExtra(Intent.EXTRA_TEXT,a.optString(2));
                    if(uris.size()==1)send.putExtra(Intent.EXTRA_STREAM,uris.get(0));else send.putParcelableArrayListExtra(Intent.EXTRA_STREAM,uris);
                    ClipData clips=ClipData.newRawUri("游心片刻",uris.get(0));for(int i=1;i<uris.size();i++)clips.addItem(new ClipData.Item(uris.get(i)));send.setClipData(clips);send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    for(int i=0;i<keys.length();i++){momentExports.remove(keys.getString(i));momentMimes.remove(keys.getString(i));}
                    runOnUiThread(()->{if(generation!=epoch||isDestroyed())return;try{startActivity(Intent.createChooser(send,"分享这条片刻"));respond(generation,id,true,obj("destination","share"));}catch(Exception error){respond(generation,id,false,"当前设备未找到可接收文件的应用");}});return;
                }else if(action.equals("moment-save")){
                    String key=a.getString(0);File f=momentExports.get(key);String mime=momentMimes.get(key);
                    if(f==null||f.length()==0||mime==null)throw new IOException("原文件尚未准备完成");
                    if(Build.VERSION.SDK_INT>=29&&(mime.startsWith("image/")||mime.startsWith("video/"))){
                        saveToGallery(f,mime);discardMomentExport(key);result=obj("destination","gallery");
                    }else{
                        if(pendingMomentExport!=null)throw new IOException("已有文件正在等待保存");
                        pendingMomentKey=key;pendingMomentId=id;pendingMomentMime=mime;pendingMomentGeneration=generation;pendingMomentExport=f;
                        runOnUiThread(()->{if(generation!=epoch||isDestroyed())return;try{Intent save=new Intent(Intent.ACTION_CREATE_DOCUMENT).setType(mime).putExtra(Intent.EXTRA_TITLE,f.getName()).addCategory(Intent.CATEGORY_OPENABLE);save.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION);startActivityForResult(save,MOMENT_EXPORT);}catch(Exception error){pendingMomentExport=null;mediaIo.execute(()->discardMomentExport(key));respond(generation,id,false,"当前设备未提供文件保存选择器");}});return;
                    }
                }else if(action.equals("backup-start")){
                    String key=UUID.randomUUID().toString();backups.put(key,File.createTempFile("folio-",".roamind",getCacheDir()));result=key;
                }else if(action.startsWith("backup-")){
                    File f=backups.get(a.getString(0));if(f==null)throw new IOException("备份未开始");
                    if(action.equals("backup-write")){try(FileOutputStream out=new FileOutputStream(f,true)){out.write(android.util.Base64.decode(a.getString(1),0));}}
                    else if(action.equals("backup-save")||action.equals("backup-choose")){if(exportFile!=null)throw new IOException("已有备份等待保存");exportFile=f;exportId=id;exportScope=profileHost;rememberExport=action.equals("backup-choose");runOnUiThread(()->{Intent save=new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE,"游心旅行手账.roamind").addCategory(Intent.CATEGORY_OPENABLE);save.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);startActivityForResult(save,EXPORT);});return;}
                    else if(action.equals("backup-update")){String target=prefs.getString("backup-uri:"+profileHost,"");if(target.isEmpty())throw new IOException("请重新选择备份文件");copyBackup(f,Uri.parse(target));backups.remove(a.getString(0));f.delete();}
                    else if(action.equals("backup-upload")){if(profileToken.isEmpty())throw new IOException("请先登录");String mime=a.getString(1);if(!mime.matches("(image/(jpeg|png|webp)|audio/(wav|mpeg|mp4|webm|ogg|aac)|video/(mp4|webm))"))throw new IOException("暂不支持这份媒体");String clientId=a.optString(2,"");if(!clientId.isEmpty()&&!clientId.matches("[a-zA-Z0-9_-]{1,140}"))throw new IOException("媒体标识无效");String mediaId=new Gateway(profileBase,profileToken).upload(archive,profileOwner,obj("mime",mime,"client_id",clientId),f);backups.remove(a.getString(0));f.delete();respond(generation,id,true,mediaId);return;}
                    else if(action.equals("backup-cancel")){backups.remove(a.getString(0));f.delete();}else throw new IOException("未知操作");result=true;
                }else throw new IOException("未知操作");
                respond(generation,id,true,result);
            }catch(Exception e){if(changing){authState.fail(authAttempt);if(generation==epoch&&id.equals(profileChangeRequest))profileChangeRequest=null;}respond(generation,id,false,e.getMessage());}});
        }
    }
    private void respond(int gen,String id,boolean ok,Object v){runOnUiThread(()->{if(gen==epoch&&!isDestroyed()&&web!=null)web.evaluateJavascript("window.roamindResult("+JSONObject.quote(id)+","+ok+","+(v==null||v==JSONObject.NULL?"null":v instanceof JSONObject||v instanceof JSONArray?v.toString():v instanceof Boolean?v.toString():JSONObject.quote(String.valueOf(v)))+")",null);});}
    @Override public void onActivityResult(int req,int code,Intent data){
        super.onActivityResult(req,code,data);
        if(req==MOMENT_EXPORT&&pendingMomentExport!=null){
            final File f=pendingMomentExport;final String key=pendingMomentKey,id=pendingMomentId;final int gen=pendingMomentGeneration;pendingMomentExport=null;
            mediaIo.execute(()->{try{if(code!=RESULT_OK||data==null||data.getData()==null)throw new IOException("已取消保存");copyBackup(f,data.getData());momentExportResult(gen,id,true,"文件已保存");}catch(Exception error){momentExportResult(gen,id,false,error.getMessage());}finally{discardMomentExport(key);}});return;
        }
        if(req==CAPTURE&&picker!=null){File file=captureName==null?null:new File(getFilesDir(),captureName);Uri u=file!=null&&file.length()>0?PrivateFileProvider.uri(ClientActivity.this,captureName):data==null?null:data.getData();picker.onReceiveValue(code==RESULT_OK&&u!=null&&"content".equals(u.getScheme())?new Uri[]{u}:null);if(file!=null&&(code!=RESULT_OK||file.length()==0))file.delete();picker=null;captureName=null;return;}
        if(req==FILES&&picker!=null){List<Uri> all=new ArrayList<>();if(code==RESULT_OK&&data!=null){if(data.getClipData()!=null){ClipData clip=data.getClipData();for(int i=0;i<clip.getItemCount();i++)all.add(clip.getItemAt(i).getUri());}else if(data.getData()!=null)all.add(data.getData());}
            all.removeIf(u->u==null||!"content".equals(u.getScheme()));picker.onReceiveValue(all.isEmpty()?null:all.toArray(new Uri[0]));picker=null;}
        if(req==EXPORT&&exportFile!=null){final File f=exportFile;final String id=exportId,scope=exportScope;final boolean persist=rememberExport;final int gen=epoch;exportFile=null;io.execute(()->{try{if(code!=RESULT_OK||data==null||data.getData()==null)throw new IOException("已取消保存");Uri uri=data.getData();if(persist)getContentResolver().takePersistableUriPermission(uri,Intent.FLAG_GRANT_WRITE_URI_PERMISSION);copyBackup(f,uri);if(persist)prefs.edit().putString("backup-uri:"+scope,uri.toString()).commit();respond(gen,id,true,true);}catch(Exception e){respond(gen,id,false,e.getMessage());}finally{backups.values().remove(f);f.delete();}});}
    }
    private void copyBackup(File source,Uri target)throws IOException{try(InputStream in=new FileInputStream(source);OutputStream out=getContentResolver().openOutputStream(target,"wt")){if(out==null)throw new IOException("文件位置不可写");byte[] b=new byte[32768];int n;while((n=in.read(b))!=-1)out.write(b,0,n);}}
    private void discardMomentExport(String key){File f=momentExports.remove(key);momentMimes.remove(key);if(f!=null){f.delete();new File(f.getParentFile(),".type").delete();f.getParentFile().delete();}}
    private void momentExportResult(int gen,String id,boolean success,String message){
        if(gen>=0){respond(gen,id,success,success?obj("destination","document"):message);return;}
        runOnUiThread(()->{if(!isDestroyed())android.widget.Toast.makeText(this,message,android.widget.Toast.LENGTH_LONG).show();});
    }
    @Override protected void onSaveInstanceState(Bundle state){
        File pending=pendingMomentExport;
        if(pending!=null){state.putString("moment-export-key",pendingMomentKey);state.putString("moment-export-name",pending.getName());state.putString("moment-export-mime",pendingMomentMime);}
        super.onSaveInstanceState(state);
    }
    private void restoreMomentExport(Bundle state){
        if(state==null)return;String key=state.getString("moment-export-key",""),filename=state.getString("moment-export-name",""),mime=state.getString("moment-export-mime","");
        if(!key.matches("[0-9a-f-]{36}")||filename.isEmpty()||filename.contains("/")||filename.contains("\\")||filename.equals(".")||filename.equals("..")||!mime.matches("(?:image|audio|video)/[a-z0-9.+-]+"))return;
        File file=new File(new File(new File(getCacheDir(),"moment-shares"),key),filename);if(!file.isFile()||file.length()==0)return;
        momentExports.put(key,file);momentMimes.put(key,mime);pendingMomentKey=key;pendingMomentMime=mime;pendingMomentId="";pendingMomentGeneration=-1;pendingMomentExport=file;
    }
    private void clearOldMomentShares(){
        File root=new File(getCacheDir(),"moment-shares");File[] dirs=root.listFiles();if(dirs==null)return;long cutoff=System.currentTimeMillis()-24L*60*60*1000;
        for(File dir:dirs){if(!dir.isDirectory()||!dir.getName().matches("[0-9a-f-]{36}"))continue;File[] files=dir.listFiles();if(files==null)continue;for(File f:files)if(f.isFile()&&f.lastModified()<cutoff)f.delete();dir.delete();}
    }
    private void saveToGallery(File source,String mime)throws IOException{
        boolean video=mime.startsWith("video/");Uri collection=video?android.provider.MediaStore.Video.Media.EXTERNAL_CONTENT_URI:android.provider.MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
        ContentValues values=new ContentValues();values.put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME,source.getName());values.put(android.provider.MediaStore.MediaColumns.MIME_TYPE,mime);
        values.put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH,(video?Environment.DIRECTORY_MOVIES:Environment.DIRECTORY_PICTURES)+"/游心");values.put(android.provider.MediaStore.MediaColumns.IS_PENDING,1);
        Uri item=getContentResolver().insert(collection,values);if(item==null)throw new IOException("相册暂时无法保存");
        try{copyBackup(source,item);ContentValues ready=new ContentValues();ready.put(android.provider.MediaStore.MediaColumns.IS_PENDING,0);if(getContentResolver().update(item,ready,null,null)<1)throw new IOException("相册保存尚未完成");}
        catch(Exception error){try{getContentResolver().delete(item,null,null);}catch(Exception ignored){}throw new IOException("未能保存到相册，请检查可用空间",error);}
    }
    private String[] reminderPackages(){return new String[]{"com.banleme.app","com.banleme.personal.circles","com.banleme.app.preview"};}
    private Uri readIntent(Intent i){if(i==null)return null;String text=Intent.ACTION_SEND.equals(i.getAction())?i.getStringExtra(Intent.EXTRA_TEXT):null;if(text!=null){if(text.length()>65000)return null;java.util.regex.Matcher match=java.util.regex.Pattern.compile("roamind://(?:share|open)\\?[^\\s]+|https://[^\\s]+").matcher(text);return match.find()?Uri.parse(match.group()):null;}return i.getData();}
    private boolean supportedIncoming(Uri u){
        if(u==null||!u.isHierarchical()||u.toString().length()>64000||u.getUserInfo()!=null)return false;
        if("roamind".equals(u.getScheme())&&u.getPort()==-1&&("share".equals(u.getHost())||"open".equals(u.getHost())))return true;
        if(base.isEmpty()||!u.toString().startsWith(base+"/"))return false;
        String rev=u.getQueryParameter("revision");return rev!=null&&rev.matches("[0-9]{1,10}")||u.getPath()!=null&&u.getPath().matches("/s/[a-zA-Z0-9_-]{6,200}/?");
    }
    private void rememberWidgetTrip(Intent intent){
        if(intent==null||!WidgetViews.action(this,"OPEN").equals(intent.getAction()))return;
        String trip=intent.getStringExtra("trip_id");if(trip==null||!trip.matches("[A-Za-z0-9_-]{1,160}"))return;
        try{String owner=intent.getStringExtra("owner");widgetSnapshots.authorize(owner,intent.getIntExtra("widget_id",-1),intent.getStringExtra("nonce"),"board");JSONObject snapshot=widgetSnapshots.read(owner).optJSONObject("snapshot");if(snapshot!=null&&trip.equals(snapshot.optString("trip_id")))pendingWidgetTrip=new Intent(intent);}catch(Exception ignored){}
    }
    private void dispatchWidgetTrip(){
        if(!ready||!foreground||pendingWidgetTrip==null||web==null||isDestroyed())return;Intent intent=pendingWidgetTrip;pendingWidgetTrip=null;
        try{String owner=intent.getStringExtra("owner"),trip=intent.getStringExtra("trip_id");widgetSnapshots.authorize(owner,intent.getIntExtra("widget_id",-1),intent.getStringExtra("nonce"),"board");JSONObject snapshot=widgetSnapshots.read(owner).optJSONObject("snapshot");if(snapshot==null||!trip.equals(snapshot.optString("trip_id")))return;
            web.evaluateJavascript("dispatchEvent(new CustomEvent('roamind:widget-open-trip',{detail:{trip_id:"+JSONObject.quote(trip)+"}}))",null);
        }catch(Exception ignored){}
    }
    @Override protected void onNewIntent(Intent i){super.onNewIntent(i);setIntent(i);rememberWidgetTrip(i);incoming=readIntent(i);if(!supportedIncoming(incoming))incoming=null;if(incoming!=null)authState.rememberSource(incoming.toString(),SystemClock.elapsedRealtime());scheduleAuthExpiry();dispatchIncoming();dispatchWidgetTrip();}
    private void dispatchIncoming(){if((!ready&&!incomingListening)||incoming==null||web==null)return;Uri u=incoming;incoming=null;
        if(speechInput!=null)speechInput.cancelAll("page_changed","已打开其他内容，本次语音已取消。");
        if("roamind".equals(u.getScheme())&&("share".equals(u.getHost())||"open".equals(u.getHost()))&&u.toString().length()<=64000){web.evaluateJavascript("dispatchEvent(new CustomEvent('roamind:incoming',{detail:{url:"+JSONObject.quote(u.toString())+"}}))",null);return;}
        String rev=u.isHierarchical()?u.getQueryParameter("revision"):null;if(!base.isEmpty()&&u.toString().startsWith(base+"/")){
        if(rev!=null&&rev.matches("[0-9]{1,10}"))web.evaluateJavascript("dispatchEvent(new CustomEvent('roamind:shared',{detail:{revision:"+JSONObject.quote(rev)+"}}))",null);
        else if(u.getPath()!=null&&u.getPath().matches("/s/[a-zA-Z0-9_-]{6,200}/?"))web.evaluateJavascript("Client.openLink("+JSONObject.quote(u.getPath().split("/")[2])+")",null);
    }}
    private void back(){if(speechInput!=null&&speechInput.active()){speechInput.cancelAll("cancelled","已取消本次语音。");return;}if(web==null||!ready){finish();return;}web.evaluateJavascript("!!(window.clientBack&&clientBack())",v->{if(!"true".equals(v))finish();});}
    @Override public void onBackPressed(){back();}
    @Override protected void onPause(){foreground=false;if(speechInput!=null)speechInput.pause();if(startupTimeout!=null)startupHandler.removeCallbacks(startupTimeout);if(web!=null){web.evaluateJavascript("document.querySelectorAll('video,audio').forEach(m=>m.pause())",null);web.onPause();}super.onPause();}
    @Override protected void onStop(){if(speechInput!=null)speechInput.cancelAll("background","已离开前台，本次语音已取消。");super.onStop();}
    @Override protected void onResume(){
        super.onResume();foreground=true;nativeResumePending=true;
        if(mountedIdentity!=null&&!mountedIdentity.matches(committedIdentity())){
            // A second Activity (for example an incoming share) may have signed out or
            // changed account. Hide the stale owner before resuming any WebView frame.
            if(web!=null){web.setVisibility(View.INVISIBLE);web.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);web.stopLoading();}
            authState.close();mount();
        }
        if(web!=null)web.onResume();armStartupTimeout();if(web!=null){revealStartup(epoch,web);dispatchNativeResume(epoch,web);dispatchWidgetTrip();}
    }
    @Override protected void onDestroy(){if(speechInput!=null)speechInput.close();epoch++;authState.close();startup.close();startupHandler.removeCallbacksAndMessages(null);authExpiryHandler.removeCallbacksAndMessages(null);if(cover!=null){cover.dispose();frame.removeView(cover);cover=null;}modelJobs.close();io.shutdownNow();final String keep=isChangingConfigurations()&&pendingMomentExport!=null?pendingMomentKey:null;mediaIo.execute(()->{for(String key:new ArrayList<>(momentExports.keySet()))if(!key.equals(keep))discardMomentExport(key);});mediaIo.shutdown();if(web!=null){frame.removeView(web);web.removeJavascriptInterface("AndroidClient");web.destroy();web=null;}super.onDestroy();}
}
