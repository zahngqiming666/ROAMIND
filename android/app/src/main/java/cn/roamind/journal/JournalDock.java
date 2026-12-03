package cn.roamind.journal;

import android.graphics.drawable.GradientDrawable;
import android.view.*;
import android.widget.*;

final class JournalDock {
    static final String[] IDS={"回忆","游心服务","跟团"};
    static final String[] NAMES={"回忆","在地行家","旅行社线路"};
    static final String[] ICONS={"nav-journal","nav-bell","nav-case"};
    static LinearLayout make(MainActivity a,int from){
        LinearLayout nav=a.box(0);nav.setGravity(Gravity.CENTER_VERTICAL);nav.setClipChildren(false);nav.setClipToPadding(false);a.pad(nav,12,5,9);
        FrameLayout tray=new FrameLayout(a);tray.setBackground(a.dockBackground(32));tray.setElevation(a.dp(5));tray.setClipToOutline(true);tray.setPadding(a.dp(5),a.dp(4),a.dp(5),a.dp(4));
        nav.addView(tray,new LinearLayout.LayoutParams(0,a.dp(64),1));
        int chosen=0;for(int i=0;i<3;i++)if(IDS[i].equals(a.tab))chosen=i;
        View bubble=new View(a);GradientDrawable selected=new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,a.darkTheme?new int[]{0xff425d4f,0xff30483d}:new int[]{0xffdce9df,0xffcbdccf});
        selected.setCornerRadius(a.dp(29));selected.setStroke(a.dp(1),a.darkTheme?0xff758b72:0xff9cbcaa);bubble.setBackground(selected);
        tray.addView(bubble,new FrameLayout.LayoutParams(1,-1)); final int active=chosen;
        LinearLayout tabs=a.box(0);tray.addView(tabs,-1,-1);
        for(int i=0;i<3;i++){
            final String id=IDS[i];LinearLayout cell=a.box(1);cell.setGravity(Gravity.CENTER);cell.setPadding(a.dp(4),a.dp(4),a.dp(4),a.dp(4));
            cell.setSelected(i==chosen);a.visual.clickable(cell,NAMES[i],()->a.selectDock(id));
            ImageView icon=a.visual.photo("brand/"+ICONS[i]+".webp");icon.setScaleType(ImageView.ScaleType.FIT_CENTER);cell.addView(icon,a.dp(28),a.dp(24));
            TextView name=a.text(NAMES[i],11,i==chosen?a.ink:a.muted);name.setSingleLine();name.setGravity(Gravity.CENTER);name.setIncludeFontPadding(false);
            name.setAutoSizeTextTypeUniformWithConfiguration(8,13,1,android.util.TypedValue.COMPLEX_UNIT_DIP);
            cell.addView(name,-1,a.dp(18));tabs.addView(cell,new LinearLayout.LayoutParams(0,-1,1));
        }
        tabs.addOnLayoutChangeListener(new View.OnLayoutChangeListener(){boolean moved;
            public void onLayoutChange(View v,int l,int t,int r,int b,int oldL,int oldT,int oldR,int oldB){
                View target=tabs.getChildAt(active);int width=target.getWidth();if(width<1)return;
                if(bubble.getLayoutParams().width!=width){bubble.getLayoutParams().width=width;bubble.requestLayout();}
                if(!moved&&from>=0&&from!=active){bubble.setTranslationX(tabs.getChildAt(from).getLeft());bubble.animate().translationX(target.getLeft()).setDuration(235).setInterpolator(new android.view.animation.DecelerateInterpolator(1.6f)).start();}
                else if(!moved||oldR-oldL!=r-l){bubble.animate().cancel();bubble.setTranslationX(target.getLeft());}
                moved=true;
            }
        });
        nav.addView(new View(a),a.dp(8),1);
        FrameLayout plus=new FrameLayout(a);plus.setElevation(a.dp(5));
        GradientDrawable caseBg=new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,new int[]{0xff697567,0xff354d41,0xff192c25});
        caseBg.setShape(GradientDrawable.OVAL);caseBg.setStroke(a.dp(1),0xff819382);plus.setBackground(caseBg);
        ImageView cross=a.visual.photo("brand/nav-plus.webp");cross.setScaleType(ImageView.ScaleType.FIT_CENTER);
        plus.addView(cross,new FrameLayout.LayoutParams(a.dp(41),a.dp(41),Gravity.CENTER));
        a.visual.clickable(plus,"记录片刻",()->a.selectDock("记录"));plus.setOnTouchListener((v,e)->{
            boolean down=e.getActionMasked()==MotionEvent.ACTION_DOWN;
            if(down||e.getActionMasked()==MotionEvent.ACTION_UP||e.getActionMasked()==MotionEvent.ACTION_CANCEL){
                v.animate().scaleX(down?.94f:1).scaleY(down?.94f:1).translationY(down?a.dp(2):0).setDuration(100).start();
            }return false;
        });
        nav.addView(plus,a.dp(56),a.dp(56));return nav;
    }
}
