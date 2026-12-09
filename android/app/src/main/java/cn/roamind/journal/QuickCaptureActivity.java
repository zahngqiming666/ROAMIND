package cn.roamind.journal;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.*;
import android.net.Uri;
import android.os.*;
import android.provider.MediaStore;
import android.text.*;
import android.view.*;
import android.view.inputmethod.InputMethodManager;
import android.widget.*;
import java.io.*;
import java.time.*;
import java.util.UUID;
import java.util.concurrent.*;
import org.json.*;

/** Four native widget actions. This Activity never creates or opens the main WebView. */
public final class QuickCaptureActivity extends Activity {
    private static final int SPEECH=8611,CAMERA_PERMISSION=8612,CAMERA_RESULT=8613,GALLERY_RESULT=8614;
    private Worker worker;
    private FrameLayout root;
    private LinearLayout card;
    private EditText editor;
    private TextView notice,partial;
    private Button send,voice,cancelVoice,camera,gallery;
    private SpeechInput speech;
    private boolean foreground,disposed,rendering,preparing,recording;
    private int speechGeneration=1;
    private String speechId="",partialText="";
    private float previousBrightness=-1f;
    private final Runnable refresh=this::render;

    /** Survives a configuration change without retaining a View, Activity, or microphone. */
    private static final class Worker {
        final Context context;
        final QuickCaptureDraft draft;
        final ExecutorService io=Executors.newSingleThreadExecutor();
        final Handler main=new Handler(Looper.getMainLooper());
        volatile boolean busy,closed,invalidated;
        boolean photoStarted,focusDone;
        volatile String message="";
        JSONObject snapshot;
        Runnable observer;
        Worker(Context context,QuickCaptureDraft draft,JSONObject snapshot){this.context=context.getApplicationContext();this.draft=draft;this.snapshot=snapshot;}
        void notifyChange(){main.post(()->{Runnable current=observer;if(current!=null&&!closed)current.run();});}
        void submit(){
            if(busy||closed||draft.queued())return;
            final JSONObject payload;
            try{NativeOwnerSession.require(context,draft.owner);payload=draft.submit();}catch(Exception error){message=friendly(error);notifyChange();return;}
            busy=true;message="正在帮你收好…";notifyChange();io.execute(()->{
                try{if(closed)return;publish(payload);}catch(Exception error){message=friendly(error);}finally{busy=false;notifyChange();}
            });
        }
        void importPhoto(Uri uri,String cameraFile){
            if(busy||closed||draft.submitted())return;busy=true;message="正在收好这张照片…";notifyChange();
            io.execute(()->{
                JSONObject imported=null;
                try{
                    NativeOwnerSession.require(context,draft.owner);
                    imported=cameraFile==null?QuickCaptureMedia.copy(context,uri,()->closed||invalidated):QuickCaptureMedia.copyCamera(context,cameraFile,()->closed||invalidated);
                    NativeOwnerSession.require(context,draft.owner);
                    if(closed||invalidated){QuickCaptureMedia.delete(context,imported.optString("file"));return;}
                    draft.media(imported);imported=null;draft.external("");publish(draft.submit());
                }catch(Exception error){if(imported!=null)QuickCaptureMedia.delete(context,imported.optString("file"));message=friendly(error);}
                finally{busy=false;notifyChange();}
            });
        }
        private void publish(JSONObject payload)throws Exception{
            if(closed||invalidated)throw new IOException("本次快记已取消。");NativeOwnerSession.require(context,draft.owner);
            JSONObject receipt=new WidgetSnapshotStore(context).enqueueCapture(draft.owner,payload);
            if(!receipt.optBoolean("ok")||!draft.id.equals(receipt.optString("id")))throw new IOException("还没确认保存成功，请重试这条快记。");
            draft.queued(true);message="";
            // This is only the camera's original scratch file, never the copied queued photo.
            QuickCaptureMedia.delete(context,draft.cameraFile());draft.cameraFile("");
        }
        void close(){
            if(closed)return;closed=true;observer=null;
            io.execute(()->{
                // A failed return can follow a successful durable commit. Keep submitted media.
                if(draft.mayDiscardMedia())try{JSONObject media=draft.media();if(media!=null)QuickCaptureMedia.delete(context,media.optString("file"));}catch(Exception ignored){}
                QuickCaptureMedia.delete(context,draft.cameraFile());
            });io.shutdown();
        }
    }

    @Override public void onCreate(Bundle saved){
        super.onCreate(saved);
        Worker retained=(Worker)getLastNonConfigurationInstance();
        try{
            String owner=NativeOwnerSession.current(this),expected=getIntent().getStringExtra("owner");
            if(owner.isEmpty()||expected!=null&&!expected.equals(owner))throw new IOException("账号已变化，请打开游心更新桌面控件后再试。");
            if(retained!=null)worker=retained;
            else{
                JSONObject state=new WidgetSnapshotStore(this).read(owner),snapshot=state.optJSONObject("snapshot");
                if(!state.optBoolean("active"))throw new IOException("请先打开游心，选择要记录的行程。");
                String mode=getIntent().getStringExtra("mode");if(mode==null)mode="text";
                QuickCaptureDraft draft=saved!=null&&saved.containsKey("quick-draft")?QuickCaptureDraft.restore(saved.getString("quick-draft")):QuickCaptureDraft.create(owner,mode,snapshot,System.currentTimeMillis(),ZoneId.systemDefault().getId());
                worker=new Worker(this,draft,snapshot);if(saved!=null){worker.photoStarted=saved.getBoolean("photo-started");worker.focusDone=saved.getBoolean("focus-done");if(draft.submitted()&&!draft.queued())worker.message="尚未确认保存结果，点重试会保留这条片刻。";}
            }
            NativeOwnerSession.require(this,worker.draft.owner);
            worker.observer=refresh;
            speech=new SpeechInput(this,SPEECH,()->speechGeneration,()->foreground&&!disposed,this::speechEvent);
            installWindow();
            if("wayfinder".equals(worker.draft.mode))wayfinder();else compose();
            if(Build.VERSION.SDK_INT>=33)getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0,this::requestClose);
        }catch(Exception error){if(worker==null&&retained!=null)retained.close();Toast.makeText(this,friendly(error),Toast.LENGTH_LONG).show();finish();}
    }
    private void installWindow(){
        getWindow().setStatusBarColor(Color.TRANSPARENT);getWindow().setNavigationBarColor(Color.TRANSPARENT);
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        previousBrightness=getWindow().getAttributes().screenBrightness;
        root=new FrameLayout(this);root.setBackgroundColor(Color.TRANSPARENT);root.setOnClickListener(v->requestClose());setContentView(root);
        if(Build.VERSION.SDK_INT>=30){getWindow().setDecorFitsSystemWindows(false);root.setOnApplyWindowInsetsListener((view,insets)->{android.graphics.Insets bars=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());view.setPadding(bars.left,bars.top,bars.right,bars.bottom);return WindowInsets.CONSUMED;});}
        else root.setFitsSystemWindows(true);
    }
    private int dp(int value){return Math.round(value*getResources().getDisplayMetrics().density);}
    private int color(int resource){return getColor(resource);}
    private TextView text(String value,int size,int color){TextView view=new TextView(this);view.setText(value);view.setTextSize(size);view.setTextColor(color);view.setIncludeFontPadding(false);return view;}
    private LinearLayout vertical(){LinearLayout layout=new LinearLayout(this);layout.setOrientation(LinearLayout.VERTICAL);return layout;}
    private Button button(String label,boolean primary,Runnable action){
        Button view=new Button(this);view.setText(label);view.setAllCaps(false);view.setTextSize(15);view.setTextColor(color(primary?R.color.quick_capture_paper:R.color.quick_capture_ink));view.setMinHeight(dp(48));view.setMinimumHeight(dp(48));view.setPadding(dp(10),0,dp(10),0);view.setBackgroundResource(primary?R.drawable.quick_capture_primary:R.drawable.quick_capture_secondary);view.setOnClickListener(v->action.run());return view;
    }
    private void header(LinearLayout parent,String title){
        LinearLayout row=new LinearLayout(this);row.setGravity(Gravity.CENTER_VERTICAL);row.setPadding(0,0,0,dp(12));
        ImageView avatar=new ImageView(this);Bitmap image=QuickCaptureMedia.avatar(this,Math.min(dp(44),160));if(image!=null)avatar.setImageBitmap(image);avatar.setScaleType(ImageView.ScaleType.CENTER_CROP);avatar.setContentDescription("游游");avatar.setClipToOutline(true);avatar.setOutlineProvider(new ViewOutlineProvider(){@Override public void getOutline(View view,Outline outline){outline.setOval(0,0,view.getWidth(),view.getHeight());}});row.addView(avatar,new LinearLayout.LayoutParams(dp(44),dp(44)));
        TextView heading=text(title,20,color(R.color.quick_capture_ink));LinearLayout.LayoutParams label=new LinearLayout.LayoutParams(0,-2,1);label.leftMargin=dp(10);row.addView(heading,label);
        Button close=button("关闭",false,this::requestClose);close.setContentDescription("关闭快记");row.addView(close,new LinearLayout.LayoutParams(dp(60),dp(48)));parent.addView(row);
    }
    private void compose(){
        QuickCaptureDraft draft=worker.draft;card=vertical();card.setPadding(dp(16),dp(16),dp(16),dp(12));card.setBackgroundResource(R.drawable.quick_capture_card);card.setOnClickListener(v->{});
        FrameLayout.LayoutParams box=new FrameLayout.LayoutParams(Math.min(getResources().getDisplayMetrics().widthPixels-dp(24),dp(540)),dp("photo".equals(draft.mode)?350:430),Gravity.BOTTOM|Gravity.CENTER_HORIZONTAL);box.bottomMargin=dp(10);root.addView(card,box);
        root.addOnLayoutChangeListener((v,l,t,r,b,ol,ot,or,ob)->{int available=root.getHeight()-root.getPaddingTop()-root.getPaddingBottom()-dp(20);int desired=Math.max(dp(120),Math.min(dp("photo".equals(draft.mode)?350:430),available));FrameLayout.LayoutParams current=(FrameLayout.LayoutParams)card.getLayoutParams();int width=Math.max(dp(240),Math.min(root.getWidth()-root.getPaddingLeft()-root.getPaddingRight()-dp(24),dp(540)));if(current.height!=desired||current.width!=width){current.height=desired;current.width=width;card.setLayoutParams(current);}});
        header(card,"voice".equals(draft.mode)?"语音记个片刻":"photo".equals(draft.mode)?"收下一张照片":"随手记个片刻");
        ScrollView scroll=new ScrollView(this);scroll.setFillViewport(false);LinearLayout content=vertical();scroll.addView(content);card.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));
        String target=draft.tripTitle.isEmpty()?"先收进你的私人片刻":draft.tripTitle+(draft.dayIndex>0?" · Day "+draft.dayIndex:"");TextView destination=text(target,13,color(R.color.quick_capture_muted));destination.setPadding(0,0,0,dp(8));content.addView(destination);
        editor=new EditText(this);editor.setTextColor(color(R.color.quick_capture_ink));editor.setHintTextColor(color(R.color.quick_capture_muted));editor.setTextSize(17);editor.setGravity(Gravity.TOP);editor.setMinLines(3);editor.setMaxLines(6);editor.setPadding(dp(12),dp(10),dp(12),dp(10));editor.setHint("这一刻，想留下什么？");editor.setBackgroundResource(R.drawable.quick_capture_input);editor.setInputType(android.text.InputType.TYPE_CLASS_TEXT|android.text.InputType.TYPE_TEXT_FLAG_MULTI_LINE|android.text.InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);editor.setFilters(new InputFilter[]{new InputFilter.LengthFilter(QuickCaptureDraft.MAX_TEXT)});editor.setText(draft.text());editor.setSelection(editor.length());editor.setContentDescription("片刻文字");content.addView(editor,new LinearLayout.LayoutParams(-1,-2));
        editor.addTextChangedListener(new TextWatcher(){public void beforeTextChanged(CharSequence value,int start,int count,int after){}public void onTextChanged(CharSequence value,int start,int before,int count){if(rendering||worker.draft.submitted())return;try{worker.draft.text(value.toString());}catch(Exception error){worker.message=friendly(error);}renderButtons();}public void afterTextChanged(Editable value){}});
        partial=text("",16,color(R.color.quick_capture_ink));partial.setPadding(dp(4),dp(10),dp(4),dp(10));partial.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);content.addView(partial);partial.setVisibility(View.GONE);
        if("voice".equals(draft.mode)){LinearLayout row=new LinearLayout(this);voice=button("开始说话",false,this::voiceTap);cancelVoice=button("取消语音",false,this::cancelSpeech);addPair(row,voice,cancelVoice);content.addView(row);}
        if("photo".equals(draft.mode)){editor.setVisibility(View.GONE);LinearLayout row=new LinearLayout(this);camera=button("拍一张",false,this::camera);gallery=button("选照片",false,this::gallery);addPair(row,camera,gallery);content.addView(row);}
        notice=text(worker.message,13,color(R.color.quick_capture_muted));notice.setPadding(dp(2),dp(10),dp(2),dp(8));notice.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);content.addView(notice);
        send=button("收进小兜",true,this::submit);LinearLayout.LayoutParams footer=new LinearLayout.LayoutParams(-1,dp(48));footer.topMargin=dp(10);card.addView(send,footer);render();
    }
    private void addPair(LinearLayout row,View first,View second){LinearLayout.LayoutParams left=new LinearLayout.LayoutParams(0,dp(48),1);left.rightMargin=dp(8);row.addView(first,left);row.addView(second,new LinearLayout.LayoutParams(0,dp(48),1));}
    private boolean validOwner(){
        if(worker==null||disposed)return false;
        try{NativeOwnerSession.require(this,worker.draft.owner);return true;}catch(Exception error){worker.invalidated=true;if(root!=null)root.removeAllViews();Toast.makeText(this,"账号已变化，这次快记已停止。",Toast.LENGTH_LONG).show();finish();return false;}
    }
    private void render(){
        if(disposed||worker==null||!validOwner())return;
        if(worker.draft.queued()){Toast.makeText(this,"游游帮你收进小兜里了",Toast.LENGTH_SHORT).show();finish();return;}
        if(editor==null)return;rendering=true;
        String value=worker.draft.text();if(!value.equals(editor.getText().toString())){editor.setText(value);editor.setSelection(editor.length());}
        notice.setText(worker.message);partial.setText(partialText);partial.setVisibility(partialText.isEmpty()?View.GONE:View.VISIBLE);renderButtons();rendering=false;
    }
    private void renderButtons(){
        if(send==null||worker==null)return;boolean frozen=worker.draft.submitted(),busy=worker.busy;editor.setEnabled(!busy&&!frozen&&!recording&&!preparing);
        boolean content=worker.draft.hasContent();send.setText(busy?"正在收好…":frozen?"重试保存":"收进小兜");send.setEnabled(!busy&&!recording&&!preparing&&content);send.setAlpha(send.isEnabled()?1f:.55f);
        if(voice!=null){voice.setText(preparing?"等待麦克风授权":recording?"结束说话":"开始说话");voice.setEnabled(!busy&&!frozen&&!preparing);cancelVoice.setEnabled(recording||preparing);}
        if(camera!=null){camera.setEnabled(!busy&&!frozen);gallery.setEnabled(!busy&&!frozen);}
    }
    private void submit(){
        if(!validOwner()||worker.busy||recording||preparing)return;
        try{if("photo".equals(worker.draft.mode)&&worker.draft.media()==null&&!worker.draft.cameraFile().isEmpty()){worker.importPhoto(null,worker.draft.cameraFile());return;}}catch(Exception error){worker.message=friendly(error);render();return;}
        hideKeyboard();worker.submit();
    }
    private void focusText(){if(editor==null||disposed||worker.draft.submitted())return;editor.requestFocus();editor.post(()->{if(foreground&&!disposed&&editor.isEnabled()){InputMethodManager keyboard=(InputMethodManager)getSystemService(INPUT_METHOD_SERVICE);if(keyboard!=null)keyboard.showSoftInput(editor,InputMethodManager.SHOW_IMPLICIT);}});}
    private void hideKeyboard(){InputMethodManager keyboard=(InputMethodManager)getSystemService(INPUT_METHOD_SERVICE);if(keyboard!=null&&root!=null)keyboard.hideSoftInputFromWindow(root.getWindowToken(),0);}

    private void voiceTap(){
        if(!validOwner()||speech==null||worker.busy||worker.draft.submitted()||preparing)return;
        if(recording){speech.request(speechGeneration,"stop",session(speechId),reply->{if(!reply.optBoolean("ok"))fallback(reply.optString("message"));});return;}
        speech.request(speechGeneration,"status",null,status->{
            if(!available(status)){fallback(status.optString("message"));return;}
            boolean alreadyGranted="granted".equals(status.optString("permission"));preparing=true;partialText="";speechId=UUID.randomUUID().toString();render();
            speech.request(speechGeneration,"prepare",session(speechId),prepared->{
                if(disposed||!validOwner())return;preparing=false;
                if(!prepared.optBoolean("ok")||!available(prepared)){fallback(prepared.optString("message"));return;}
                if(!alreadyGranted){worker.message="麦克风已就绪，点“开始说话”就好。";render();return;}
                speechId=UUID.randomUUID().toString();recording=true;worker.message="说完点“结束说话”，文字确认后才会收好。";hideKeyboard();render();
                speech.request(speechGeneration,"start",session(speechId),started->{if(!started.optBoolean("ok")||!available(started))fallback(started.optString("message"));});
            });
        });
    }
    private static boolean available(JSONObject value){return value.optBoolean("available")&&value.optBoolean("onDevice");}
    private JSONObject session(String id){try{return new JSONObject().put("sessionId",id).put("language","zh-CN");}catch(JSONException impossible){throw new IllegalStateException(impossible);}}
    private void speechEvent(int generation,JSONObject event){
        if(disposed||generation!=speechGeneration||!speechId.equals(event.optString("sessionId"))||!validOwner())return;
        String status=event.optString("status");
        if("partial".equals(status)){partialText=event.optString("text");render();}
        else if("processing".equals(status)){worker.message=event.optBoolean("waitingForRelease")?"说好了就点“结束说话”。":"正在整理这段文字…";render();}
        else if("final".equals(status)){
            recording=false;preparing=false;String result=event.optString("text").trim(),before=worker.draft.text(),joined=before.trim().isEmpty()?result:before+"\n"+result;
            try{worker.draft.text(joined);partialText="";worker.message="文字可以再改一改，确认后收进小兜。";}catch(Exception error){partialText=result;worker.message="这段文字较长，原输入已保留；请缩短后再保存。";}
            render();focusText();
        }else if("error".equals(status))fallback(event.optString("message"));
        else if("cancelled".equals(status)){recording=false;preparing=false;partialText="";worker.message="语音已取消，原来的文字还在。";render();}
    }
    private void fallback(String message){recording=false;preparing=false;partialText="";worker.message=message==null||message.isEmpty()?"端侧语音暂时不可用，可以继续打字。":message;render();focusText();}
    private void cancelSpeech(){if(speech!=null&&!speechId.isEmpty())speech.request(speechGeneration,"cancel",session(speechId),reply->{});recording=false;preparing=false;partialText="";render();}

    private void camera(){
        if(!validOwner()||worker.busy||worker.draft.submitted())return;worker.photoStarted=true;cancelSpeech();hideKeyboard();
        try{
            if(checkSelfPermission(Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED){worker.draft.external("camera-permission");requestPermissions(new String[]{Manifest.permission.CAMERA},CAMERA_PERMISSION);return;}
            QuickCaptureMedia.delete(this,worker.draft.cameraFile());String name=QuickCaptureMedia.reserveCamera(this);worker.draft.cameraFile(name);worker.draft.external("camera");
            Uri uri=PrivateFileProvider.uri(this,name);Intent intent=new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT,uri);intent.setClipData(ClipData.newRawUri("游心照片",uri));intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            startActivityForResult(intent,CAMERA_RESULT);
        }catch(Exception error){try{worker.draft.external("");}catch(Exception ignored){}worker.message="相机暂时不可用，可以从相册选一张。";gallery();}
    }
    private void gallery(){
        if(!validOwner()||worker.busy||worker.draft.submitted())return;worker.photoStarted=true;cancelSpeech();hideKeyboard();
        try{worker.draft.external("gallery");Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*").putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"image/jpeg","image/png","image/webp"});startActivityForResult(intent,GALLERY_RESULT);}
        catch(Exception error){try{worker.draft.external("");}catch(Exception ignored){}worker.message="这台设备暂未提供照片选择器，可以稍后再试。";render();}
    }
    @Override public void onRequestPermissionsResult(int request,String[] permissions,int[] results){
        super.onRequestPermissionsResult(request,permissions,results);if(!validOwner())return;
        if(request==SPEECH&&speech!=null)speech.permissionResult();
        if(request==CAMERA_PERMISSION){try{worker.draft.external("");}catch(Exception ignored){}if(checkSelfPermission(Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED)camera();else{worker.message="没有相机权限，也可以从相册选照片。";gallery();}}
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);if(worker==null)return;
        if(request!=CAMERA_RESULT&&request!=GALLERY_RESULT)return;
        try{worker.draft.external("");}catch(Exception ignored){}
        if(request==CAMERA_RESULT&&!worker.draft.cameraFile().isEmpty())try{revokeUriPermission(PrivateFileProvider.uri(this,worker.draft.cameraFile()),Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);}catch(RuntimeException ignored){}
        if(!validOwner())return;
        if(result!=RESULT_OK){if(request==CAMERA_RESULT){QuickCaptureMedia.delete(this,worker.draft.cameraFile());try{worker.draft.cameraFile("");}catch(Exception ignored){}}worker.message="这次没有保存照片，随时可以再拍。";render();return;}
        if(request==CAMERA_RESULT)worker.importPhoto(null,worker.draft.cameraFile());
        else if(data!=null&&data.getData()!=null)worker.importPhoto(data.getData(),null);
        else{worker.message="没有选到照片，可以再试一次。";render();}
    }

    private void wayfinder(){
        root.setBackgroundColor(color(R.color.quick_capture_paper));LinearLayout page=vertical();page.setPadding(dp(24),dp(24),dp(24),dp(24));header(page,"问路卡");
        JSONObject snapshot=worker.snapshot,next=null;String today=LocalDate.now().toString();if(snapshot!=null&&today.equals(snapshot.optString("date")))next=snapshot.optJSONObject("wayfinder_next");
        ScrollView scroll=new ScrollView(this);LinearLayout body=vertical();body.setGravity(Gravity.CENTER_VERTICAL);body.setPadding(0,dp(16),0,dp(16));scroll.setFillViewport(true);scroll.addView(body,new ScrollView.LayoutParams(-1,-1));page.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));
        if(next==null){body.addView(text("这一刻，还没有下一站",30,color(R.color.quick_capture_ink)));TextView empty=text("在游心选择今天的行程后，这里就能亮出地名和地址。",18,color(R.color.quick_capture_muted));empty.setPadding(0,dp(20),0,0);body.addView(empty);}
        else{String place=next.optString("location_name","");if(place.isEmpty())place=next.optString("title","");TextView name=text(place,38,color(R.color.quick_capture_ink));name.setTextIsSelectable(true);body.addView(name);String address=next.optString("address","");TextView where=text(address.isEmpty()?"还没有填写详细地址":address,24,color(R.color.quick_capture_ink));where.setPadding(0,dp(24),0,0);where.setTextIsSelectable(true);body.addView(where);}
        TextView hint=text("轻点空白处关闭",14,color(R.color.quick_capture_muted));hint.setGravity(Gravity.CENTER);hint.setPadding(0,dp(16),0,dp(8));page.addView(hint);page.setOnClickListener(v->requestClose());body.setOnClickListener(v->requestClose());root.addView(page,new FrameLayout.LayoutParams(-1,-1));
    }
    private void requestClose(){
        if(worker==null){finish();return;}
        if(worker.busy){Toast.makeText(this,"正在帮你收好，请稍等一下。",Toast.LENGTH_SHORT).show();return;}
        if(recording||preparing){cancelSpeech();return;}
        if(!worker.draft.queued()&&worker.draft.hasContent()&&!"wayfinder".equals(worker.draft.mode))new AlertDialog.Builder(this).setMessage(worker.draft.submitted()?"尚未确认保存成功，离开后可以在游心查看已收下的片刻。要关闭吗？":"这条片刻还没有保存，要关闭吗？").setNegativeButton("继续记录",null).setPositiveButton("关闭",(dialog,which)->finish()).show();else finish();
    }
    @Override public void onBackPressed(){requestClose();}
    @Override protected void onResume(){
        super.onResume();foreground=true;if(worker==null||!validOwner())return;
        if("wayfinder".equals(worker.draft.mode)){WindowManager.LayoutParams attributes=getWindow().getAttributes();attributes.screenBrightness=1f;getWindow().setAttributes(attributes);getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);return;}
        render();if(worker.draft.queued())return;
        if("text".equals(worker.draft.mode)&&!worker.focusDone){worker.focusDone=true;focusText();}
        if("voice".equals(worker.draft.mode)&&!worker.focusDone){worker.focusDone=true;voiceTap();}
        if("photo".equals(worker.draft.mode)&&!worker.photoStarted&&!worker.draft.submitted()&&worker.draft.external().isEmpty())root.post(()->{if(foreground&&!disposed)camera();});
    }
    @Override protected void onPause(){foreground=false;if(speech!=null)speech.pause();if(worker!=null&&"wayfinder".equals(worker.draft.mode)){WindowManager.LayoutParams attributes=getWindow().getAttributes();attributes.screenBrightness=previousBrightness;getWindow().setAttributes(attributes);getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);}super.onPause();}
    @Override protected void onStop(){if(speech!=null)speech.cancelAll("background","已离开快记，本次语音已取消。");super.onStop();}
    @Override public Object onRetainNonConfigurationInstance(){return worker;}
    @Override protected void onSaveInstanceState(Bundle saved){if(worker!=null)try{saved.putString("quick-draft",worker.draft.save().toString());saved.putBoolean("photo-started",worker.photoStarted);saved.putBoolean("focus-done",worker.focusDone);}catch(Exception error){worker.message="这条快记尚未完整保存，请先确认收进小兜再离开。";render();}super.onSaveInstanceState(saved);}
    @Override protected void onDestroy(){disposed=true;foreground=false;speechGeneration++;if(speech!=null)speech.close();if(worker!=null){if(worker.observer==refresh)worker.observer=null;if(!isChangingConfigurations())worker.close();}super.onDestroy();}
    private static String friendly(Exception error){String message=error.getMessage();return message==null||message.isEmpty()||message.length()>240?"这次快记暂时没有保存，请重试。":message;}
}
