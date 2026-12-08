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
    static final int FOREST=Color.rgb(14,29,23),PAPER=Color.rgb(246,241,230);
    private final LinearLayout column;private final TextView status;private final Button retry;
    private final ImageView scene;
    private boolean disposed,recoveryShown;
    StartupCover(Context context,Runnable retryAction){
        super(context);
        setBackgroundColor(FOREST);setClickable(true);setFocusable(true);
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_YES);
        scene=new ImageView(context);scene.setScaleType(ImageView.ScaleType.CENTER_CROP);
        scene.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        try(InputStream input=context.getAssets().open("client/art/launch-poster.webp")){
            scene.setImageBitmap(BitmapFactory.decodeStream(input));
        }catch(IOException ignored){/* The web launch and recovery screen can still load. */}
        GradientDrawable shade=new GradientDrawable();shade.setOrientation(GradientDrawable.Orientation.TOP_BOTTOM);
        shade.setColors(new int[]{FOREST,FOREST,0xb310211b,0x2b10211b,0x0b10211b,0x2710211b,0xae10211b,FOREST,FOREST},
            new float[]{0f,.28f,.35f,.41f,.60f,.71f,.77f,.83f,1f});
        scene.setForeground(shade);
        addView(scene,new LayoutParams(LayoutParams.MATCH_PARENT,LayoutParams.MATCH_PARENT));
        column=new LinearLayout(context);column.setOrientation(LinearLayout.VERTICAL);column.setGravity(Gravity.CENTER);column.setPadding(dp(28),dp(20),dp(28),dp(28));
        column.setVisibility(GONE);
        ScrollView scroll=new ScrollView(context);scroll.setFillViewport(true);scroll.setVerticalScrollBarEnabled(false);scroll.addView(column,new ScrollView.LayoutParams(LayoutParams.MATCH_PARENT,LayoutParams.WRAP_CONTENT));addView(scroll,new LayoutParams(LayoutParams.MATCH_PARENT,LayoutParams.MATCH_PARENT));
        TextView name=text("游心",28,PAPER);name.setTypeface(android.graphics.Typeface.create("sans-serif-medium",android.graphics.Typeface.NORMAL));name.setLetterSpacing(.14f);name.setPadding(dp(5),0,0,0);column.addView(name);
        status=text("正在打开这一程",13,Color.rgb(184,201,186));status.setGravity(Gravity.CENTER);status.setMinHeight(dp(52));status.setMaxWidth(dp(280));status.setAccessibilityLiveRegion(ACCESSIBILITY_LIVE_REGION_POLITE);column.addView(status,new LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT,LayoutParams.WRAP_CONTENT));
        retry=new Button(context);retry.setText("重新打开");retry.setAllCaps(false);retry.setTextSize(15);retry.setTextColor(FOREST);retry.setMinHeight(dp(48));retry.setMinimumWidth(dp(160));
        GradientDrawable button=new GradientDrawable();button.setColor(PAPER);button.setCornerRadius(dp(24));retry.setBackground(button);retry.setVisibility(INVISIBLE);retry.setOnClickListener(v->{if(!disposed)retryAction.run();});
        LinearLayout.LayoutParams params=new LinearLayout.LayoutParams(dp(160),dp(48));params.topMargin=dp(8);column.addView(retry,params);
    }
    private int dp(float value){return Math.round(value*getResources().getDisplayMetrics().density);}
    private TextView text(String value,float size,int color){TextView t=new TextView(getContext());t.setText(value);t.setTextSize(size);t.setTextColor(color);t.setGravity(Gravity.CENTER);t.setIncludeFontPadding(false);return t;}
    static boolean animationsEnabled(){return ValueAnimator.areAnimatorsEnabled();}
    boolean showWebScene(){if(disposed||recoveryShown)return false;setVisibility(INVISIBLE);return true;}
    void showRecovery(boolean failed){
        if(disposed)return;
        recoveryShown=true;setVisibility(VISIBLE);scene.setVisibility(GONE);setBackgroundColor(FOREST);
        column.setVisibility(VISIBLE);column.setAlpha(1);column.setTranslationY(0);
        status.setText(failed?"打开失败，请重试。":"正在打开，可继续等待。");retry.setVisibility(VISIBLE);
    }
    void fadeOut(Runnable done){retry.setEnabled(false);if(isShown()&&animationsEnabled())animate().alpha(0).setDuration(180).withEndAction(done).start();else done.run();}
    void dispose(){disposed=true;animate().withEndAction(null).cancel();retry.setOnClickListener(null);}
    @Override protected void onDetachedFromWindow(){dispose();super.onDetachedFromWindow();}
}
