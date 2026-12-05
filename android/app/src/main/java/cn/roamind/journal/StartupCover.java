package cn.roamind.journal;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.view.*;
import android.view.animation.DecelerateInterpolator;
import android.widget.*;
import java.io.InputStream;

/** Opaque, accessible launch surface. It never decides when the WebView is ready. */
final class StartupCover extends FrameLayout {
    static final int FOREST=Color.rgb(15,31,24),PAPER=Color.rgb(246,237,217);
    private final LinearLayout column;private final TextView status;private final Button retry;
    private final Glow glow;private final boolean intro;private boolean started,disposed,error;
    private ValueAnimator breathing;
    StartupCover(Context context,boolean intro,Runnable retryAction){
        super(context);this.intro=intro;setBackgroundColor(FOREST);setClickable(true);setFocusable(true);
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_YES);
        column=new LinearLayout(context);column.setOrientation(LinearLayout.VERTICAL);column.setGravity(Gravity.CENTER);column.setPadding(dp(28),dp(20),dp(28),dp(28));
        ScrollView scroll=new ScrollView(context);scroll.setFillViewport(true);scroll.setVerticalScrollBarEnabled(false);scroll.addView(column,new ScrollView.LayoutParams(LayoutParams.MATCH_PARENT,LayoutParams.WRAP_CONTENT));addView(scroll,new LayoutParams(LayoutParams.MATCH_PARENT,LayoutParams.MATCH_PARENT));
        FrameLayout symbol=new FrameLayout(context);glow=new Glow(context);symbol.addView(glow,new LayoutParams(LayoutParams.MATCH_PARENT,LayoutParams.MATCH_PARENT));
        ImageView mark=new ImageView(context);mark.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);mark.setScaleType(ImageView.ScaleType.FIT_CENTER);mark.setColorFilter(PAPER,PorterDuff.Mode.SRC_IN);
        try(InputStream source=context.getAssets().open("brand/roamind-mark.png")){mark.setImageBitmap(BitmapFactory.decodeStream(source));}
        catch(Exception ignored){mark.setImageResource(R.drawable.launcher_mark);}
        symbol.addView(mark,new LayoutParams(dp(60),dp(72),Gravity.CENTER));column.addView(symbol,new LinearLayout.LayoutParams(dp(124),dp(124)));
        TextView name=text("游心",28,PAPER);name.setTypeface(android.graphics.Typeface.create("sans-serif-medium",android.graphics.Typeface.NORMAL));name.setLetterSpacing(.14f);name.setPadding(dp(5),0,0,0);column.addView(name);
        TextView promise=text("愿每一程，都值得被记得",14,PAPER);promise.setAlpha(.86f);promise.setPadding(0,dp(15),0,dp(25));column.addView(promise);
        status=text("正在打开这一程",13,Color.rgb(184,201,186));status.setGravity(Gravity.CENTER);status.setMinHeight(dp(52));status.setMaxWidth(dp(280));status.setAccessibilityLiveRegion(ACCESSIBILITY_LIVE_REGION_POLITE);column.addView(status,new LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT,LayoutParams.WRAP_CONTENT));
        retry=new Button(context);retry.setText("重新打开");retry.setAllCaps(false);retry.setTextSize(15);retry.setTextColor(FOREST);retry.setMinHeight(dp(48));retry.setMinimumWidth(dp(160));
        GradientDrawable button=new GradientDrawable();button.setColor(PAPER);button.setCornerRadius(dp(24));retry.setBackground(button);retry.setVisibility(INVISIBLE);retry.setOnClickListener(v->{if(!disposed)retryAction.run();});
        LinearLayout.LayoutParams params=new LinearLayout.LayoutParams(dp(160),dp(48));params.topMargin=dp(8);column.addView(retry,params);
    }
    private int dp(float value){return Math.round(value*getResources().getDisplayMetrics().density);}
    private TextView text(String value,float size,int color){TextView t=new TextView(getContext());t.setText(value);t.setTextSize(size);t.setTextColor(color);t.setGravity(Gravity.CENTER);t.setIncludeFontPadding(false);return t;}
    static boolean animationsEnabled(){return ValueAnimator.areAnimatorsEnabled();}
    @Override protected void onAttachedToWindow(){super.onAttachedToWindow();if(started||disposed)return;started=true;
        if(intro&&animationsEnabled()){column.setAlpha(0);column.setTranslationY(dp(6));column.animate().alpha(1).translationY(0).setDuration(520).setInterpolator(new DecelerateInterpolator()).start();}
        if(animationsEnabled()){breathing=ValueAnimator.ofFloat(0,1);breathing.setDuration(1500);breathing.setRepeatMode(ValueAnimator.REVERSE);breathing.setRepeatCount(ValueAnimator.INFINITE);breathing.addUpdateListener(a->{glow.phase=(float)a.getAnimatedValue();glow.invalidate();});breathing.start();}
    }
    void showError(){if(disposed||error)return;error=true;stopMotion();column.setAlpha(1);column.setTranslationY(0);status.setText("这一页暂时没打开。\n重新打开后，已有记录仍会保留。");retry.setVisibility(VISIBLE);}
    void pauseMotion(){column.animate().cancel();column.setAlpha(1);column.setTranslationY(0);if(breathing!=null&&breathing.isStarted())breathing.pause();}
    void resumeMotion(){if(disposed||error)return;if(!animationsEnabled()){stopMotion();return;}if(breathing!=null&&breathing.isPaused())breathing.resume();}
    void fadeOut(Runnable done){stopMotion();if(animationsEnabled())animate().alpha(0).setDuration(180).withEndAction(done).start();else done.run();}
    private void stopMotion(){column.animate().cancel();if(breathing!=null){breathing.removeAllUpdateListeners();breathing.cancel();breathing=null;}}
    void dispose(){disposed=true;stopMotion();animate().withEndAction(null).cancel();retry.setOnClickListener(null);}
    @Override protected void onDetachedFromWindow(){dispose();super.onDetachedFromWindow();}
    private final class Glow extends View {
        final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);final Path line=new Path();float phase=.3f;
        Glow(Context context){super(context);setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);}
        @Override protected void onDraw(Canvas canvas){super.onDraw(canvas);float w=getWidth(),h=getHeight(),r=dp(43)+dp(2)*phase;
            paint.setStyle(Paint.Style.FILL);paint.setColor(PAPER);paint.setAlpha((int)(8+5*phase));canvas.drawCircle(w/2,h/2,r,paint);
            paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(dp(1));paint.setAlpha((int)(22+12*phase));line.reset();line.moveTo(w*.13f,h*.78f);line.cubicTo(w*.36f,h*.72f,w*.63f,h*.86f,w*.87f,h*.77f);canvas.drawPath(line,paint);
        }
    }
}
