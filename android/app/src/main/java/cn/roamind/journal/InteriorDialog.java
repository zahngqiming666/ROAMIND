package cn.roamind.journal;

import android.app.AlertDialog;
import android.graphics.Color;
import android.graphics.Typeface;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.widget.*;

/** Shared reading and form surfaces. Choice and confirmation dialogs stay compact. */
final class InteriorDialog extends AlertDialog.Builder {
    private final MainActivity a;
    private View content, body, header;
    private CharSequence title;
    private boolean fixed;

    InteriorDialog(MainActivity activity) {
        super(activity, activity.darkTheme ? android.R.style.Theme_Material_Dialog_Alert
                                           : android.R.style.Theme_Material_Light_Dialog_Alert);
        a = activity;
    }

    @Override public InteriorDialog setTitle(CharSequence value) {
        title = value;
        super.setTitle(value);
        return this;
    }

    @Override public InteriorDialog setView(View view) {
        content = view;
        if (view instanceof LinearLayout && !fixed) {
            ScrollView scroll = new ScrollView(a);
            scroll.setFillViewport(false);
            scroll.addView(view);
            body=scroll;super.setView(scroll);
        } else {body=view;super.setView(view);}
        return this;
    }

    InteriorDialog fixed(View view) {
        fixed = true;
        return setView(view);
    }

    @Override public AlertDialog create() {
        final AlertDialog[] ref = new AlertDialog[1];
        boolean page = content != null;
        if (page) {
            LinearLayout top = a.box(0);
            top.setBackgroundColor(a.paper);
            top.setGravity(Gravity.CENTER_VERTICAL);
            a.pad(top,12,6,5);
            TextView back=a.text("‹",29,a.ink);
            back.setGravity(Gravity.CENTER);
            back.setBackground(a.bg(surface(a),23));
            back.setContentDescription("返回上一级");
            back.setFocusable(true);
            back.setOnClickListener(v->{if(ref[0]!=null)ref[0].cancel();});
            top.addView(back,a.dp(44),a.dp(44));
            TextView label=a.text(title==null?"":title.toString(),18,a.ink);
            label.setTypeface(Typeface.DEFAULT,Typeface.BOLD);
            label.setMaxLines(2);
            a.pad(label,12,0,0);
            top.addView(label,new LinearLayout.LayoutParams(0,-2,1));
            header=top;super.setCustomTitle(top);
        }
        AlertDialog dialog=super.create();ref[0]=dialog;
        dialog.setOnShowListener(d->{
            Window win=dialog.getWindow();
            if(win==null)return;
            int width=a.getResources().getDisplayMetrics().widthPixels;
            win.setBackgroundDrawable(a.bg(a.paper,page ? 0 : 22));
            win.setLayout(Math.min(width,a.dp(page?760:540)),page?-1:-2);
            win.setGravity(page?Gravity.CENTER:Gravity.BOTTOM|Gravity.CENTER_HORIZONTAL);
            win.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE | WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_HIDDEN);
            win.setStatusBarColor(a.paper);
            win.setNavigationBarColor(a.paper);
            if(!a.darkTheme)win.getDecorView().setSystemUiVisibility(win.getDecorView().getSystemUiVisibility()|View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
            if(page)installPage(dialog);
            if(!page&&dialog.getListView()!=null)dialog.getListView().setDividerHeight(0);
            for(int id:new int[]{AlertDialog.BUTTON_NEGATIVE,AlertDialog.BUTTON_NEUTRAL,AlertDialog.BUTTON_POSITIVE}){
                Button button=dialog.getButton(id);
                if(button==null||button.getVisibility()!=View.VISIBLE)continue;
                boolean primary=id==AlertDialog.BUTTON_POSITIVE && !("关闭".contentEquals(button.getText())||"返回".contentEquals(button.getText()));
                button.setAllCaps(false);button.setTextSize(15);button.setMinHeight(a.dp(44));
                button.setTextColor(primary?Color.WHITE:a.ink);
                button.setBackground(a.bg(primary?0xFF973D36:surface(a),12));
                button.setPadding(a.dp(14),0,a.dp(14),0);
            }
        });
        return dialog;
    }

    private static void detach(View view) {
        if(view.getParent() instanceof ViewGroup)((ViewGroup)view.getParent()).removeView(view);
    }

    private void installPage(AlertDialog dialog) {
        FrameLayout frame=dialog.findViewById(android.R.id.content);
        if(frame==null)return;
        LinearLayout page=a.box(1);page.setBackgroundColor(a.paper);
        detach(header);page.addView(header,-1,-2);
        detach(body);page.addView(body,new LinearLayout.LayoutParams(-1,0,1));
        LinearLayout actions=a.box(0);actions.setGravity(Gravity.END|Gravity.CENTER_VERTICAL);
        a.pad(actions,16,8,10);
        for(int id:new int[]{AlertDialog.BUTTON_NEGATIVE,AlertDialog.BUTTON_NEUTRAL,AlertDialog.BUTTON_POSITIVE}){
            Button button=dialog.getButton(id);
            if(button==null||button.getVisibility()!=View.VISIBLE)continue;
            detach(button);
            if(actions.getChildCount()>0)actions.addView(new View(a),a.dp(8),1);
            LinearLayout.LayoutParams bounds=id==AlertDialog.BUTTON_POSITIVE?
                new LinearLayout.LayoutParams(0,a.dp(46),1):new LinearLayout.LayoutParams(-2,a.dp(46));
            actions.addView(button,bounds);
        }
        if(actions.getChildCount()>0){a.rule(page);page.addView(actions,-1,-2);}
        frame.removeAllViews();frame.addView(page,-1,-1);
    }

    static int surface(MainActivity a){return a.darkTheme?0xFF272E29:0xFFF5F4F0;}
    static void group(MainActivity a,LinearLayout page,String name){
        TextView heading=a.text(name,18,a.ink);
        heading.setTypeface(Typeface.DEFAULT,Typeface.BOLD);
        a.pad(heading,0,20,7);
        page.addView(heading);
    }
    static void fact(MainActivity a,LinearLayout page,String name,String value){
        if(value==null||value.trim().isEmpty())return;
        LinearLayout row=a.box(0);row.setGravity(Gravity.CENTER_VERTICAL);a.pad(row,0,9,9);
        row.setContentDescription(name+" · "+value);
        TextView key=a.text(name,14,a.muted);row.addView(key,a.dp(88),-2);
        TextView v=a.text(value,15,a.ink);v.setTextIsSelectable(true);row.addView(v,new LinearLayout.LayoutParams(0,-2,1));
        page.addView(row);a.rule(page);
    }
}
