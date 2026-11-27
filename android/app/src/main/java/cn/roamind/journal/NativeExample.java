package cn.roamind.journal;

import android.app.AlertDialog;
import android.app.Dialog;
import android.content.Intent;
import android.graphics.BitmapFactory;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.text.Editable;
import android.text.TextWatcher;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.widget.*;
import org.json.*;
import java.io.*;
import java.util.*;

final class NativeExample {
    private final MainActivity a;
    private final Dialog dialog;
    private final WindowBack windowBack = new WindowBack();
    private final JSONArray moments;
    private final Set<String> selected = new LinkedHashSet<>();
    private LinearLayout body, results;
    private ScrollView scroll;
    private String screen = "book", query = "";
    private boolean showPlace, showPhotos;
    private JSONObject currentSource, shareSource;

    static void open(MainActivity activity) {
        if(!activity.showDemoContent())return;
        try { new NativeExample(activity).show(); }
        catch (Exception error) { activity.toast("示例手账没有打开，请重新进入"); }
    }
    private NativeExample(MainActivity activity) throws Exception {
        a = activity;
        try (InputStream in = a.getAssets().open("example/book.json")) {
            moments = new JSONObject(new String(bytes(in), "UTF-8")).getJSONArray("moments");
        }
        dialog = new Dialog(a) {
            @Override public void onBackPressed() {
                if ("book".equals(screen)) super.onBackPressed();
                else goBackWithinDialog();
            }
        };
        dialog.setOnDismissListener(ignored->windowBack.clear());
        dialog.requestWindowFeature(Window.FEATURE_NO_TITLE);
    }
    private static byte[] bytes(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] chunk = new byte[8192]; int count;
        while ((count = in.read(chunk)) != -1) out.write(chunk,0,count);
        return out.toByteArray();
    }
    private void show() {
        book(); dialog.show();
        Window win = dialog.getWindow();
        if (win != null) {
            win.setBackgroundDrawableResource(android.R.color.transparent);
            win.setLayout(ViewGroup.LayoutParams.MATCH_PARENT,ViewGroup.LayoutParams.MATCH_PARENT);
        }
    }
    private void page(String mode) {
        screen=mode;
        if (dialog.isShowing()) windowBack.update(dialog.getWindow(), !"book".equals(mode), this::goBackWithinDialog);
        LinearLayout root=a.box(1);
        root.setFitsSystemWindows(true); root.setBackgroundColor(a.paper);
        LinearLayout top=a.box(0); a.pad(top,18,5,5); root.addView(top);
        TextView back=a.text("‹ 返回",17,a.ink);
        back.setMinHeight(a.dp(44)); back.setGravity(Gravity.CENTER_VERTICAL);
        back.setOnClickListener(v->{if ("book".equals(screen)) dialog.dismiss();else goBackWithinDialog();});
        top.addView(back,new LinearLayout.LayoutParams(0,-2,1));
        top.addView(a.text("游心示例手账",13,a.muted));
        scroll=new ScrollView(a); scroll.setFillViewport(true); root.addView(scroll);
        body=a.box(1); a.pad(body,20,8,32); scroll.addView(body); dialog.setContentView(root);
    }
    private TextView heading(String text,int size) {
        TextView view=a.text(text,size,a.ink);
        view.setTypeface(Typeface.SERIF,Typeface.NORMAL);
        return view;
    }
    private ImageView photo(JSONObject item) {
        ImageView image=new ImageView(a);
        JSONObject p=item.optJSONObject("photo");
        try(InputStream in=a.getAssets().open(p.getString("web"))) {
            image.setImageBitmap(BitmapFactory.decodeStream(in));
        } catch(Exception ignored){image.setContentDescription("图片未能打开");}
        image.setContentDescription(item.optString("title"));
        image.setScaleType(ImageView.ScaleType.CENTER_CROP);
        return image;
    }
    private void book() {
        currentSource=null;shareSource=null;page("book"); JSONObject first=moments.optJSONObject(0);
        FrameLayout cover=new FrameLayout(a);
        body.addView(cover,new LinearLayout.LayoutParams(-1,a.dp(194)));
        cover.addView(photo(first),new FrameLayout.LayoutParams(-1,-1));
        View shade=new View(a);shade.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,new int[]{0x00000000,0xc022251d}));cover.addView(shade);
        LinearLayout captions=a.box(1);a.pad(captions,18,0,14);
        TextView title=heading("山与水之间",32);title.setTextColor(-1);
        captions.addView(title);captions.addView(a.text("沙溪 · 丽江　/　3 个片刻",13,-1));
        cover.addView(captions,new FrameLayout.LayoutParams(-1,-2,Gravity.BOTTOM));
        a.space(body,16);
        EditText search=new EditText(a);search.setSingleLine();search.setTextSize(15);
        search.setTextColor(a.ink);search.setHintTextColor(a.muted);search.setHint("找原片，试试「蓝色的湖」");
        search.setText(query);body.addView(search);
        a.link(body,"试着找 · 蓝色的湖",()->{search.setText("蓝色的湖");search.setSelection(search.length());});
        results=a.box(1);body.addView(results);list();
        search.addTextChangedListener(new TextWatcher(){
            public void beforeTextChanged(CharSequence s,int st,int count,int after){}
            public void onTextChanged(CharSequence s,int st,int before,int count){query=s.toString().trim();list();}
            public void afterTextChanged(Editable e){}
        });
        body.setFocusableInTouchMode(true);body.requestFocus();
        a.action(body,"制作分享页",true,this::startShare);
        a.space(body,8);body.addView(a.text("摄影来自公开授权作品，手记是为体验功能创作的示例。",12,a.muted));
    }
    private void list() {
        results.removeAllViews();int matches=0;
        for(int i=0;i<moments.length();i++){
            JSONObject item=moments.optJSONObject(i);
            String hay=item.optString("title")+item.optString("text")+item.optString("place")+item.optString("day");
            boolean match=query.isEmpty()||hay.contains(query);
            JSONArray tags=item.optJSONArray("tags");
            for(int t=0;!match&&t<tags.length();t++)match=query.contains(tags.optString(t))||tags.optString(t).contains(query);
            if(!match)continue;
            matches++; LinearLayout row=a.box(0);row.setGravity(Gravity.CENTER_VERTICAL);a.pad(row,0,12,12);results.addView(row);
            row.addView(photo(item),new LinearLayout.LayoutParams(a.dp(77),a.dp(84)));
            LinearLayout words=a.box(1);a.pad(words,14,0,0);row.addView(words,new LinearLayout.LayoutParams(0,-2,1));
            words.addView(a.text(item.optString("day")+"　"+item.optString("time"),12,a.muted));
            words.addView(heading(item.optString("title"),20));words.addView(a.text(item.optString("place"),12,a.muted));
            row.addView(a.text("›",22,a.muted));row.setContentDescription("打开原片 · "+item.optString("title"));row.setOnClickListener(v->source(item));a.rule(results);
        }
        if(matches==0)results.addView(a.text("这本示例手账里没有相符的片刻。",15,a.muted));
    }
    private void source(JSONObject item) {
        currentSource=item;page("source");body.addView(photo(item),new LinearLayout.LayoutParams(-1,a.dp(240)));a.space(body,16);
        body.addView(a.text(item.optString("day")+"　"+item.optString("time")+"　·　"+item.optString("place"),13,a.muted));
        body.addView(heading(item.optString("title"),29));a.space(body,10);
        body.addView(a.text(item.optString("text"),17,a.ink));a.space(body,14);
        body.addView(a.text(item.optString("privateNote"),14,a.muted));
        JSONObject p=item.optJSONObject("photo");a.space(body,12);body.addView(a.text("摄影　"+p.optString("author")+" · "+p.optString("license")+" · 展示裁切",12,a.muted));
        a.action(body,"制作分享页",true,this::startShare);
    }
    private void goBackWithinDialog() {
        if ("preview".equals(screen)) edit();
        else if ("compose".equals(screen) && shareSource!=null) source(shareSource);
        else book();
    }
    private void startShare(){shareSource=currentSource;selected.clear();showPhotos=false;showPlace=false;edit();}
    private void edit() {
        page("compose");body.addView(heading("选出想分享的片刻",27));a.space(body,10);
        for(int i=0;i<moments.length();i++){
            JSONObject item=moments.optJSONObject(i);String id=item.optString("id");
            CheckBox box=check(item.optString("title"),selected.contains(id));box.setOnCheckedChangeListener((v,on)->{if(on)selected.add(id);else selected.remove(id);});
        }
        a.rule(body);check("显示地点",showPlace).setOnCheckedChangeListener((v,on)->showPlace=on);
        check("附上摄影",showPhotos).setOnCheckedChangeListener((v,on)->showPhotos=on);
        body.addView(a.text("私人备注始终留在手账里。",13,a.muted));a.space(body,10);
        a.action(body,"预览公开内容",true,()->{if(selected.isEmpty()){a.toast("先选择要分享的片刻");return;}preview();});
    }
    private CheckBox check(String text,boolean initial){CheckBox box=new CheckBox(a);box.setText(text);box.setTextColor(a.ink);box.setMinHeight(a.dp(48));box.setChecked(initial);body.addView(box);return box;}
    private void preview() {
        page("preview"); body.addView(a.text("分享预览",13,a.muted));body.addView(heading("山与水之间",30));
        for(int i=0;i<moments.length();i++){JSONObject item=moments.optJSONObject(i);if(!selected.contains(item.optString("id")))continue;
            a.space(body,20);if(showPhotos)body.addView(photo(item),new LinearLayout.LayoutParams(-1,a.dp(168)));
            body.addView(heading(item.optString("title"),21));if(showPlace)body.addView(a.text(item.optString("place"),13,a.muted));
            body.addView(a.text(item.optString("text"),16,a.ink));}
        a.space(body,16);a.action(body,"保存离线 HTML",true,this::export);a.link(body,"调整公开范围",this::edit);
    }
    private static String esc(String s){return android.text.TextUtils.htmlEncode(s);}
    private void export(){
        StringBuilder html=new StringBuilder("<!doctype html><html lang='zh-CN'><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><title>山与水之间 · 游心</title><style>body{max-width:650px;margin:auto;padding:7vw;color:#202721;background:#fcfaf6;font:16px/1.7 sans-serif}h1,h2{font-family:serif}img{width:100%}small{color:#505e51}a{color:inherit}</style><small>游心 · 示例手账</small><h1>山与水之间</h1>");
        try{
            for(int i=0;i<moments.length();i++){
                JSONObject item=moments.optJSONObject(i);if(!selected.contains(item.optString("id")))continue;
                html.append("<h2>").append(esc(item.optString("title"))).append("</h2>");
                if(showPlace)html.append("<small>").append(esc(item.optString("place"))).append("</small>");
                html.append("<p>").append(esc(item.optString("text"))).append("</p>");
                if(showPhotos){JSONObject p=item.getJSONObject("photo");try(InputStream in=a.getAssets().open(p.getString("web"))){
                    html.append("<img alt='").append(esc(item.optString("title"))).append("' src='data:image/jpeg;base64,").append(Base64.encodeToString(bytes(in),Base64.NO_WRAP)).append("'><small><a href='").append(esc(p.getString("source"))).append("'>").append(esc(p.getString("author"))).append("</a> · <a href='").append(esc(p.getString("license_url"))).append("'>").append(esc(p.getString("license"))).append("</a> · 展示裁切</small>");
                }}
            }
            a.exportScope=a.owner;a.pendingHtml=html.append("</html>").toString();
            a.startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("text/html").addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_TITLE,"山与水之间.html"),70);
        }catch(Exception failure){a.pendingHtml="";a.toast("无法导出，请重新选择内容后重试");}
    }
}

