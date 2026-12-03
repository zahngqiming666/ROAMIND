package cn.roamind.journal;

import static cn.roamind.journal.Json.*;
import android.app.Dialog;
import android.graphics.*;
import android.media.MediaPlayer;
import android.view.*;
import android.widget.*;
import java.io.File;
import org.json.*;

/** The native reader keeps artwork and motion on one 384 x 480 page canvas. */
final class JournalReader {
    final FeaturedJournal catalog;
    final MainActivity a;
    final JSONObject edition,plan;
    final JSONArray pages;
    final String origin,revision;
    final Dialog dialog;
    static final int BG=0xff10231d, PAPER=0xfff5e8cc, MUTED=0xffbacbbe, GOLD=0xffe6cb97, TILE=0xff243b31;
    int page,generation;
    LinearLayout root,content,footer;
    FrameLayout viewport,slot;
    ImageView overlay;
    TextureView texture;
    MediaPlayer player;
    Surface surface;
    TextView play;
    SeekBar seek;
    boolean loading,prepared,playing;
    ScrollView scroll;
    JournalReader(FeaturedJournal catalog,JSONObject edition,String origin,String revision){
        this.catalog=catalog;this.a=catalog.a;this.edition=edition;this.plan=edition.optJSONObject("plan");
        this.pages=arr(edition,"pages");this.origin=origin;this.revision=revision;this.dialog=new Dialog(a);
        dialog.requestWindowFeature(Window.FEATURE_NO_TITLE);
        dialog.setOnDismissListener(d->{stop();if(catalog.reader==this)catalog.reader=null;});
    }
    TextView label(String text,int size,int color){return a.text(text,size,color);}
    TextView button(String text,boolean primary,Runnable go) {
        TextView t=label(text,14,primary?BG:PAPER);t.setGravity(Gravity.CENTER);
        t.setBackground(a.bg(primary?GOLD:TILE,22));a.pad(t,13,3,3);t.setMinHeight(a.dp(44));t.setSingleLine();
        a.visual.clickable(t,text,go);return t;
    }
    void open(int index){
        page=Math.max(0,Math.min(index,pages.length()-1));render();dialog.show();
        Window win=dialog.getWindow();
        if(win!=null){win.setBackgroundDrawableResource(android.R.color.transparent);win.setStatusBarColor(BG);win.setNavigationBarColor(BG);win.setLayout(-1,-1);}
    }
    void close(){dialog.dismiss();}
    void render(){
        stop();play=null;seek=null;int token=generation;
        root=a.box(1);root.setBackgroundColor(BG);dialog.setContentView(root);a.visual.insets(root);
        LinearLayout header=a.box(0);header.setGravity(Gravity.CENTER_VERTICAL);a.pad(header,14,8,7);root.addView(header);
        header.addView(button("‹  返回",false,this::close));
        TextView name=label(val(plan,"title"),17,PAPER);name.setGravity(Gravity.CENTER);name.setMaxLines(1);
        header.addView(name,new LinearLayout.LayoutParams(0,-2,1));
        TextView count=label(pages.length()==0?"行程":(page+1)+" / "+pages.length(),13,GOLD);a.pad(count,8,0,0);header.addView(count);
        scroll=new ScrollView(a);scroll.setFillViewport(false);root.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));
        content=a.box(1);a.pad(content,12,6,12);scroll.addView(content);
        JSONObject leaf=pages.optJSONObject(page);
        if(leaf!=null){
            TextView title=label(val(leaf,"title"),20,PAPER);a.pad(title,0,2,8);content.addView(title);
            viewport=new FrameLayout(a){
                @Override protected void onMeasure(int width,int height){
                    int w=View.MeasureSpec.getSize(width);
                    super.onMeasure(View.MeasureSpec.makeMeasureSpec(w,View.MeasureSpec.EXACTLY),View.MeasureSpec.makeMeasureSpec(Math.round(w*480f/384),View.MeasureSpec.EXACTLY));
                }
            };
            viewport.setBackground(a.bg(TILE,7));viewport.setClipToOutline(true);content.addView(viewport,-1,-2);
            ImageView art=new ImageView(a);art.setScaleType(ImageView.ScaleType.FIT_XY);art.setContentDescription(val(leaf,"title")+" · 手账书页");viewport.addView(art,-1,-1);
            catalog.media.image(a,val(leaf,"image"),origin,revision,b->{if(token==generation&&b!=null)art.setImageBitmap(b);});
            bindSwipe(art);
            JSONObject motion=leaf.optJSONObject("motion");
            if(motion!=null||!val(leaf,"audio").isEmpty())mediaBar(leaf);
            String credit=val(leaf,"credit");
            if(!credit.isEmpty()){TextView source=label("影像与声音来源",12,MUTED);source.setMinHeight(a.dp(44));a.visual.clickable(source,"影像与声音来源",()->credits(credit));content.addView(source);}
        } else {TextView headline=label(val(plan,"title"),26,PAPER);content.addView(headline);content.addView(label(FeaturedJournal.join(arr(plan,"destinations")),15,MUTED));}
        footer=a.box(0);a.pad(footer,12,6,8);footer.setGravity(Gravity.CENTER_VERTICAL);root.addView(footer);
        if(pages.length()>1){
            TextView prev=button("上一页",false,()->move(-1)),next=button("下一页",false,()->move(1));footer.addView(prev);prev.setEnabled(page>0);prev.setAlpha(page>0?1:.38f);
            footer.addView(new View(a),a.dp(5),1);footer.addView(next);next.setEnabled(page+1<pages.length());next.setAlpha(page+1<pages.length()?1:.38f);
            footer.addView(new View(a),a.dp(8),1);
        }
        if(LocalItinerary.hasPlan(plan)){
            boolean copied=!LocalItinerary.existing(a,plan).isEmpty();
            footer.addView(button(copied?"查看我的行程":"复制行程安排",true,this::copyPlan),new LinearLayout.LayoutParams(0,-2,1));
        }
        root.addView(JournalDock.make(a,-1));
    }
    void move(int step){int next=page+step;if(next<0||next>=pages.length())return;page=next;render();viewport.setAlpha(.72f);viewport.animate().alpha(1).setDuration(180).start();}
    void bindSwipe(View view){
        view.setOnTouchListener(new View.OnTouchListener(){
            float x,y;
            public boolean onTouch(View v,android.view.MotionEvent e){
                if(e.getActionMasked()==MotionEvent.ACTION_DOWN){x=e.getX();y=e.getY();return true;}
                if(e.getActionMasked()==MotionEvent.ACTION_UP){
                    float dx=e.getX()-x,dy=e.getY()-y;
                    if(Math.abs(dx)>a.dp(50)&&Math.abs(dx)>Math.abs(dy)*1.4)move(dx<0?1:-1);
                    else if(Math.abs(dx)<a.dp(12)&&Math.abs(dy)<a.dp(12)&&play!=null)play.performClick();
                    return true;
                }return true;
            }
        });
    }
    void copyPlan(){
        try {
            if(catalog.item!=edition&&(!catalog.revision.equals(revision)||!catalog.origin.equals(origin)||catalog.item==null)){close();a.toast("手账内容已更新，请重新打开");return;}
            String id=LocalItinerary.copy(a,plan);close();a.tab="回忆";a.visual.section="手账";a.visual.activeBook=id;a.needle="";a.render();
        }catch(Exception e){a.toast("保存行程失败，请检查本机可用空间后重试");}
    }
    void credits(String id){
        String line="demo-xizhou".equals(id)?"Zhijian Wu · 喜洲桥景。由实景照片制作三秒缓动，Unsplash License。":
          "demo-yunnan-birds".equals(id)?"Kevin Luce (kevp888) · BR_002_China-birds，云南村边实地录音，节选、调音并淡入淡出。CC BY 4.0 · freesound.org/s/440443":
          "demo-erhai".equals(id)?"洱海实拍 Liuxingy，维基共享资源《大理才村的洱海》，节选、去声并转换格式，CC BY-SA 4.0。洱海摄影 Cuvii、Hoang Nguyen，Unsplash License。":"来源："+id;
        new InteriorDialog(a).setTitle("影像与声音").setMessage(line).setPositiveButton("返回书页",null).show();
    }
    String playLabel(){
        JSONObject p=pages.optJSONObject(page),motion=p==null?null:p.optJSONObject("motion");
        return motion==null?"播放录音":"live".equals(val(motion,"kind"))?"播放 LIVE":"播放视频";
    }
    void mediaBar(JSONObject leaf) {
        LinearLayout bar=a.box(0);bar.setGravity(Gravity.CENTER_VERTICAL);a.pad(bar,0,8,2);content.addView(bar);
        play=button(playLabel(),false,()->toggle(leaf));bar.addView(play);
        seek=new SeekBar(a);seek.setMax(1000);seek.setEnabled(false);seek.setContentDescription("播放进度");
        seek.setProgressTintList(android.content.res.ColorStateList.valueOf(GOLD));seek.setThumbTintList(android.content.res.ColorStateList.valueOf(GOLD));
        bar.addView(seek,new LinearLayout.LayoutParams(0,a.dp(44),1));
        seek.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener(){
            public void onStartTrackingTouch(SeekBar s){}
            public void onStopTrackingTouch(SeekBar s){}
            public void onProgressChanged(SeekBar s,int progress,boolean user){if(user&&prepared&&player!=null)player.seekTo((int)(player.getDuration()*(progress/1000f)));}
        });
    }
    void toggle(JSONObject leaf){
        if(loading)return;
        if(prepared&&player!=null){
            if(playing){player.pause();playing=false;setLabel("继续播放");}
            else{player.start();playing=true;setLabel("暂停播放");tick.run();}
            return;
        }
        final int token=generation;final JSONObject motion=leaf.optJSONObject("motion");
        loading=true;setLabel("正在载入…");
        String src=motion==null?val(leaf,"audio"):val(motion,"src");
        catalog.media.workers.execute(()->{
            try{File file=catalog.media.material(src,origin,revision,motion==null?"audio":"video");
                a.main.post(()->{if(token!=generation)return;if(motion==null)prepare(file,null);else addMotion(motion,file);});
            }catch(Exception e){a.main.post(()->{if(token==generation)fail();});}
        });
    }
    void addMotion(JSONObject motion,File file){
        JSONObject f=motion.optJSONObject("frame");if(f==null){fail();return;}
        int w=viewport.getWidth(),h=viewport.getHeight();
        int width=Math.max(1,(int)Math.round(w*f.optDouble("width",330)/384)),height=Math.max(1,(int)Math.round(h*f.optDouble("height",164)/480));
        slot=new FrameLayout(a);slot.setClipChildren(true);slot.setRotation((float)f.optDouble("angle",0));slot.setAlpha(.01f);
        FrameLayout.LayoutParams bounds=new FrameLayout.LayoutParams(width,height);
        bounds.leftMargin=(int)Math.round(w*f.optDouble("cx",192)/384-width*.5);
        bounds.topMargin=(int)Math.round(h*f.optDouble("cy",240)/480-height*.5);viewport.addView(slot,bounds);
        texture=new TextureView(a);slot.addView(texture,new FrameLayout.LayoutParams(-1,-1,Gravity.CENTER));bindSwipe(texture);
        overlay=new ImageView(a);overlay.setScaleType(ImageView.ScaleType.FIT_XY);overlay.setVisibility(View.INVISIBLE);viewport.addView(overlay,-1,-1);bindSwipe(overlay);
        int token=generation;catalog.media.image(a,val(motion,"overlay"),origin,revision,b->{if(token==generation&&overlay!=null&&b!=null)overlay.setImageBitmap(b);});
        texture.setSurfaceTextureListener(new TextureView.SurfaceTextureListener(){
            public void onSurfaceTextureAvailable(SurfaceTexture s,int tw,int th){if(token==generation){surface=new Surface(s);prepare(file,surface);}}
            public void onSurfaceTextureSizeChanged(SurfaceTexture s,int x,int y){}
            public boolean onSurfaceTextureDestroyed(SurfaceTexture s){return true;}
            public void onSurfaceTextureUpdated(SurfaceTexture s){if(token==generation&&prepared)reveal();}
        });
    }
    void reveal(){if(slot!=null&&slot.getAlpha()<1){slot.setAlpha(1);overlay.setVisibility(View.VISIBLE);texture.setContentDescription("已显示动态首帧");}}
    void prepare(File file,Surface target){
        try{
            player=new MediaPlayer();MediaPlayer active=player;
            if(target!=null)active.setSurface(target);
            active.setDataSource(file.getAbsolutePath());
            active.setOnVideoSizeChangedListener((mp,w,h)->{
                if(mp!=player||slot==null||w<=0||h<=0)return;
                int sw=slot.getLayoutParams().width,sh=slot.getLayoutParams().height;
                double scale=Math.max((double)sw/w,(double)sh/h);
                texture.setLayoutParams(new FrameLayout.LayoutParams((int)Math.ceil(w*scale),(int)Math.ceil(h*scale),Gravity.CENTER));
            });
            active.setOnInfoListener((mp,what,extra)->{if(player==mp&&what==MediaPlayer.MEDIA_INFO_VIDEO_RENDERING_START)reveal();return false;});
            active.setOnPreparedListener(mp->{if(mp!=player)return;prepared=true;loading=false;playing=true;seek.setEnabled(true);mp.start();setLabel("暂停播放");tick.run();});
            active.setOnCompletionListener(mp->{if(mp==player){releasePlayback();setLabel(playLabel());}});
            active.setOnErrorListener((mp,what,extra)->{if(mp==player)fail();return true;});active.prepareAsync();
        }catch(Exception e){fail();}
    }
    final Runnable tick=new Runnable(){public void run(){if(!prepared||!playing||player==null)return;int duration=player.getDuration();if(duration>0)seek.setProgress(Math.min(1000,(int)(player.getCurrentPosition()*1000L/duration)));a.main.removeCallbacks(this);a.main.postDelayed(this,140);}};
    void setLabel(String s){if(play!=null){play.setText(s);play.setContentDescription(s);}}
    void fail(){releasePlayback();setLabel(playLabel());a.toast("素材暂时无法播放，点按可重试");}
    void releasePlayback(){
        a.main.removeCallbacks(tick);prepared=false;loading=false;playing=false;
        MediaPlayer old=player;player=null;if(old!=null)old.release();if(surface!=null){surface.release();surface=null;}
        if(slot!=null){viewport.removeView(slot);slot=null;}texture=null;
        if(overlay!=null){viewport.removeView(overlay);overlay=null;}
        if(seek!=null){seek.setProgress(0);seek.setEnabled(false);}
    }
    void stop(){generation++;releasePlayback();setLabel(playLabel());}
}
