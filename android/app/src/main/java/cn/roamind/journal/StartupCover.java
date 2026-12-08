package cn.roamind.journal;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.view.*;
import android.widget.*;
import java.io.IOException;
import java.io.InputStream;

/** Opaque, accessible launch surface. It never decides when the WebView is ready. */
final class StartupCover extends FrameLayout {
    static final int FOREST=Color.rgb(16,33,27),PAPER=Color.rgb(255,244,221);
    private static final String QUOTE="游不必有方，此心安处是吾乡";
    private final LinearLayout column;private final TextView status;private final Button retry;
    private final ImageView scene;
    private final LinearLayout imprint;
    private final TextView brandName;
    private final TextView slogan;
    private final ScrollView recovery;
    private boolean disposed,recoveryShown;
    StartupCover(Context context,Runnable retryAction){
        super(context);
        setBackgroundColor(0xffeed2b7);setClickable(true);setFocusable(true);
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_YES);
        scene=new ImageView(context);scene.setScaleType(ImageView.ScaleType.MATRIX);
        scene.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        try(InputStream input=context.getAssets().open("client/art/launch-dawn.webp")){
            scene.setImageBitmap(BitmapFactory.decodeStream(input));
        }catch(IOException ignored){/* The web launch and recovery screen can still load. */}
        GradientDrawable shade=new GradientDrawable();shade.setOrientation(GradientDrawable.Orientation.TOP_BOTTOM);
        shade.setColors(new int[]{0x29f2c59f,0x14f2c59f,0x00f2c59f,0x0010211b,0x4010211b},new float[]{0,.23f,.4f,.70f,1});
        scene.setForeground(shade);
        addView(scene,new LayoutParams(LayoutParams.MATCH_PARENT,LayoutParams.MATCH_PARENT));
        imprint=new LinearLayout(context);
        imprint.setOrientation(LinearLayout.VERTICAL);
        imprint.setGravity(Gravity.CENTER_HORIZONTAL);
        LinearLayout brand=new LinearLayout(context);
        brand.setGravity(Gravity.TOP|Gravity.CENTER_HORIZONTAL);
        Typeface serif=launchSerif(context);
        brandName=text("游心",44,FOREST);
        brandName.setTypeface(serif);
        brandName.setLetterSpacing(.08f);
        TextView latin=text("ROAMIND",12,FOREST);
        latin.setTypeface(Typeface.create(Typeface.SERIF,500,false));
        latin.setLetterSpacing(.18f);
        brand.addView(brandName);
        LinearLayout.LayoutParams latinParams=new LinearLayout.LayoutParams(LayoutParams.WRAP_CONTENT,LayoutParams.WRAP_CONTENT);
        latinParams.setMarginStart(dp(12));brand.addView(latin,latinParams);
        imprint.addView(brand);
        int copyInk=Color.rgb(24,46,38);
        slogan=text(QUOTE,24,copyInk);
        slogan.setTypeface(serif);
        slogan.setTextLocale(java.util.Locale.SIMPLIFIED_CHINESE);
        slogan.setLetterSpacing(.02f);
        slogan.setAccessibilityHeading(true);
        LinearLayout.LayoutParams sloganParams=new LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT,LayoutParams.WRAP_CONTENT);
        sloganParams.topMargin=dp(8);imprint.addView(slogan,sloganParams);
        TextView service=text("旅行手账与在地精选服务",14,copyInk);
        service.setLetterSpacing(.055f);
        LinearLayout.LayoutParams serviceParams=new LinearLayout.LayoutParams(LayoutParams.WRAP_CONTENT,LayoutParams.WRAP_CONTENT);
        serviceParams.topMargin=dp(9);imprint.addView(service,serviceParams);
        addView(imprint,new LayoutParams(LayoutParams.MATCH_PARENT,LayoutParams.WRAP_CONTENT,Gravity.TOP));
        column=new LinearLayout(context);column.setOrientation(LinearLayout.VERTICAL);column.setGravity(Gravity.CENTER);column.setPadding(dp(28),dp(20),dp(28),dp(28));
        column.setVisibility(GONE);
        recovery=new ScrollView(context);recovery.setVisibility(GONE);recovery.setFillViewport(true);recovery.setVerticalScrollBarEnabled(false);recovery.addView(column,new ScrollView.LayoutParams(LayoutParams.MATCH_PARENT,LayoutParams.WRAP_CONTENT));addView(recovery,new LayoutParams(LayoutParams.MATCH_PARENT,LayoutParams.MATCH_PARENT));
        TextView name=text("游心",28,PAPER);name.setTypeface(android.graphics.Typeface.create("sans-serif-medium",android.graphics.Typeface.NORMAL));name.setLetterSpacing(.14f);name.setPadding(dp(5),0,0,0);column.addView(name);
        status=text("正在打开游心…",13,Color.rgb(184,201,186));status.setGravity(Gravity.CENTER);status.setMinHeight(dp(52));status.setMaxWidth(dp(280));status.setAccessibilityLiveRegion(ACCESSIBILITY_LIVE_REGION_POLITE);column.addView(status,new LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT,LayoutParams.WRAP_CONTENT));
        retry=new Button(context);retry.setText("重新打开");retry.setAllCaps(false);retry.setTextSize(15);retry.setTextColor(FOREST);retry.setMinHeight(dp(48));retry.setMinimumWidth(dp(160));
        GradientDrawable button=new GradientDrawable();button.setColor(PAPER);button.setCornerRadius(dp(24));retry.setBackground(button);retry.setVisibility(INVISIBLE);retry.setOnClickListener(v->{if(!disposed)retryAction.run();});
        LinearLayout.LayoutParams params=new LinearLayout.LayoutParams(dp(160),dp(48));params.topMargin=dp(8);column.addView(retry,params);
    }
    @Override protected void onMeasure(int widthSpec,int heightSpec){
        int width=MeasureSpec.getSize(widthSpec),height=MeasureSpec.getSize(heightSpec);
        float widthDp=width/getResources().getDisplayMetrics().density;
        int side=dp(18),top=Math.round(height*(width>=height?.06f:widthDp<=350?.085f:.115f));
        imprint.setPadding(side,top,side,0);
        applySp(brandName,Math.max(34f,Math.min(46f,widthDp*.113f)));
        float px=applySp(slogan,widthDp<=350?20f:Math.max(22f,Math.min(28f,widthDp*.0615f)));
        String quote=slogan.getPaint().measureText(QUOTE)>width-2*side?"游不必有方，\n此心安处是吾乡":QUOTE;
        if(!quote.contentEquals(slogan.getText()))slogan.setText(quote);
        int line=Math.round(px*1.38f);
        if(slogan.getLineHeight()!=line)slogan.setLineHeight(line);
        super.onMeasure(widthSpec,heightSpec);
    }
    private float applySp(TextView view,float sp){
        float px=android.util.TypedValue.applyDimension(android.util.TypedValue.COMPLEX_UNIT_SP,sp,getResources().getDisplayMetrics());
        if(Math.abs(view.getTextSize()-px)>.1f)view.setTextSize(android.util.TypedValue.COMPLEX_UNIT_PX,px);
        return px;
    }
    private static Typeface launchSerif(Context context){
        try{return Typeface.createFromAsset(context.getAssets(),"client/fonts/LaunchSerifSC.ttf");}
        catch(RuntimeException unavailable){return Typeface.create(Typeface.SERIF,600,false);}
    }
    @Override protected void onSizeChanged(int w,int h,int oldW,int oldH){
        super.onSizeChanged(w,h,oldW,oldH);
        if(scene.getDrawable()==null)return;
        int imageWidth=scene.getDrawable().getIntrinsicWidth(),imageHeight=scene.getDrawable().getIntrinsicHeight();
        if(imageWidth<=0||imageHeight<=0)return;
        float scale=Math.max((float)w/imageWidth,(float)h/imageHeight)*(animationsEnabled()?1.025f:1f);
        Matrix matrix=new Matrix();
        matrix.setScale(scale,scale);
        matrix.postTranslate((w-imageWidth*scale)/2,(h-imageHeight*scale)*(w>=h?.08f:.5f));
        scene.setImageMatrix(matrix);
    }
    private int dp(float value){return Math.round(value*getResources().getDisplayMetrics().density);}
    private TextView text(String value,float size,int color){TextView t=new TextView(getContext());t.setText(value);t.setTextSize(size);t.setTextColor(color);t.setGravity(Gravity.CENTER);t.setIncludeFontPadding(false);return t;}
    static boolean animationsEnabled(){return ValueAnimator.areAnimatorsEnabled();}
    boolean showWebScene(){if(disposed||recoveryShown)return false;setVisibility(INVISIBLE);return true;}
    void showRecovery(boolean failed){
        if(disposed)return;
        recoveryShown=true;setVisibility(VISIBLE);scene.setVisibility(GONE);imprint.setVisibility(GONE);setBackgroundColor(FOREST);
        recovery.setVisibility(VISIBLE);column.setVisibility(VISIBLE);column.setAlpha(1);column.setTranslationY(0);
        status.setText(failed?"打开失败，请重试。":"正在打开，可继续等待。");retry.setVisibility(VISIBLE);
    }
    void fadeOut(Runnable done){retry.setEnabled(false);if(isShown()&&animationsEnabled())animate().alpha(0).setDuration(180).withEndAction(done).start();else done.run();}
    void dispose(){disposed=true;animate().withEndAction(null).cancel();retry.setOnClickListener(null);}
    @Override protected void onDetachedFromWindow(){dispose();super.onDetachedFromWindow();}
}
