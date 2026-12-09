package cn.roamind.journal;

import static cn.roamind.journal.Json.*;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.content.res.*;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.media.MediaRecorder;
import android.net.*;
import android.os.*;
import android.provider.MediaStore;
import android.text.*;
import android.view.*;
import android.widget.*;

import org.json.*;

import java.io.*;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;

public final class MainActivity extends Activity {
    boolean showDemoContent() {
        return getResources().getBoolean(R.bool.show_demo_content);
    }
    final ExecutorService io = Executors.newSingleThreadExecutor();
    final Handler main = new Handler(Looper.getMainLooper());
    Store db;
    SharedPreferences prefs;
    Gateway api;
    String owner = "guest",
            userName = "",
            tab = "回忆",
            screen = "",
            needle = "",
            lastSync = "",
            requestKey = "";
    int paper, ink, muted, accent, card, line;
    LinearLayout frame, body, nav;
    TextView account;
    EditText note, place, mood, companions, date, book;
    JSONObject draft;
    boolean drawing, busy, details, syncAgain;
    String pendingHtml = "", exportScope = "";
    String selectedFile = "", mime = "", captureFile = "";
    int captureMode;
    MediaRecorder recorder;
    ConnectivityManager network;
    ConnectivityManager.NetworkCallback callback;
    int wallLimit = 24;
    int generation = 0;
    Dialog sheet;
    final WindowBack windowBack = new WindowBack();
    boolean darkTheme;
    NativeWall visual;
    FeaturedJournal featured;
    Typeface journalFace;
    NativeTravel travelSurface;
    ScrollView moduleScroll;
    final Map<String,Integer> positions=new HashMap<>();
    final Map<String,String[]> travelFilters=new HashMap<>();
    int previousDock=-1,returnPage=-1,returnPageScroll;
    String composerFrom="回忆",navigationOwner="";

    public void onCreate(Bundle b) {
        super.onCreate(b);
        db = new Store(this);
        visual = new NativeWall(this);
        prefs = getSharedPreferences("device", MODE_PRIVATE);
        try {
            if (!prefs.getString("session", "").isEmpty() && (allowLocalConnection() || (!marketOrigin().isEmpty() && marketOrigin().equals(prefs.getString("base", ""))))) {
                api =
                        new Gateway(
                                prefs.getString("base", ""),
                                Session.open(prefs.getString("session", "")));
                owner = prefs.getString("owner", "guest");
                userName = prefs.getString("name", "");
            }
        } catch (Exception e) {
            clearLogin();
        }
        if (b != null) {
            tab = b.getString("tab", "回忆");composerFrom=b.getString("composerFrom","回忆");
            if(owner.equals(b.getString("bookOwner"))){visual.activeBook=b.getString("bookId","");visual.section=b.getString("bookSection","瞬间");}
            captureFile = b.getString("capture", "");
            captureMode = b.getInt("mode", 0);
            details = b.getBoolean("details");
        }
        featured=new FeaturedJournal(this);
        featured.refresh(false);
        render();
        if(b!=null&&owner.equals(b.getString("bookOwner"))){returnPage=b.getInt("readPage",-1);returnPageScroll=b.getInt("readScroll",0);restorePosition();}
        network = (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
        callback =
                new ConnectivityManager.NetworkCallback() {
                    public void onAvailable(Network n) {
                        main.post(
                                () -> {
                                    if (!isFinishing() && !isDestroyed()) sync(false);
                                });
                    }
                };
        network.registerDefaultNetworkCallback(callback);
        handleIncoming(getIntent());
    }

    public void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        handleIncoming(i);
    }

    void handleIncoming(Intent i) {
        if (i != null
                && Intent.ACTION_SEND.equals(i.getAction())
                && "text/plain".equals(i.getType())) {
            String link = i.getStringExtra(Intent.EXTRA_TEXT);
            i.setAction(null);
            if (link != null) main.post(() -> JourneyDesk.openSharedLink(this, link));
        }
    }

    public void onSaveInstanceState(Bundle b) {
        super.onSaveInstanceState(b);
        b.putString("tab", tab);b.putString("composerFrom",composerFrom);
        b.putInt("readPage",featured!=null&&featured.reader!=null?featured.reader.page:returnPage);
        b.putInt("readScroll",featured!=null&&featured.reader!=null?featured.reader.scroll.getScrollY():returnPageScroll);
        b.putString("bookOwner",owner);b.putString("bookId",visual.activeBook);b.putString("bookSection",visual.section);
        b.putString("capture", captureFile);
        b.putInt("mode", captureMode);
        b.putBoolean("details", details);
    }

    public void onDestroy() {
        if(featured!=null)featured.close();
        windowBack.clear();
        network.unregisterNetworkCallback(callback);
        stopRecording(true);
        main.removeCallbacksAndMessages(null);
        io.shutdown();
        super.onDestroy();
    }

    @Override protected void onPause(){if(featured!=null)featured.pause();super.onPause();}
    @Override protected void onResume(){super.onResume();if(featured!=null)featured.refresh(true);}
    void palette() {
        String theme = prefs.getString("theme", "深色");
        boolean dark =
                theme.equals("深色")
                        || (theme.equals("系统")
                                && (getResources().getConfiguration().uiMode & 48) == 32);
        darkTheme = dark;
        paper = col(dark ? "#11231d" : "#FFFFFF");
        ink = col(dark ? "#f7eedb" : "#161616");
        muted = col(dark ? "#c2cabe" : "#6D6C69");
        card = col(dark ? "#24392e" : "#FFFFFF");
        line = col(dark ? "#506554" : "#E5E4E1");
        accent = col(dark ? "#e4c594" : "#A33630");
        getWindow().setStatusBarColor(paper);
        getWindow().setNavigationBarColor(card);
        getWindow()
                .getDecorView()
                .setSystemUiVisibility(
                        dark
                                ? 0
                                : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
                                        | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
    }

    int col(String s) {
        return Color.parseColor(s);
    }

    int dp(float n) {
        return Math.round(n * getResources().getDisplayMetrics().density);
    }

    LinearLayout box(int orientation) {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(orientation);
        return l;
    }

    TextView text(String s, float size, int color) {
        TextView t = new TextView(this);
        if(journalFace==null)try{journalFace=Typeface.createFromAsset(getAssets(),"fonts/SourceHanSansCN-Regular.ttf");}catch(RuntimeException ignored){journalFace=Typeface.DEFAULT;}
        t.setTypeface(journalFace);
        t.setIncludeFontPadding(false);
        t.setTextColor(color);
        t.setTextSize(size);
        t.setText(s);
        t.setGravity(Gravity.CENTER_VERTICAL);
        return t;
    }

    GradientDrawable bg(int color, int radius) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(color);
        d.setCornerRadius(dp(radius));
        return d;
    }

    void space(LinearLayout l, int n) {
        View v = new View(this);
        l.addView(v, 1, dp(n));
    }

    void rule(LinearLayout l) {
        View v = new View(this);
        v.setBackgroundColor(line);
        l.addView(v, -1, dp(1));
    }

    void pad(View v, int h, int top, int bottom) {
        v.setPadding(dp(h), dp(top), dp(h), dp(bottom));
    }

    TextView action(LinearLayout l, String label, boolean primary, Runnable fn) {
        TextView t = text(label, 15, primary ? Color.WHITE : accent);
        pad(t, 12, 2, 2);
        t.setMinHeight(dp(48));
        t.setGravity(Gravity.CENTER);
        t.setBackground(bg(primary ? col("#A33630") : card, 6));
        t.setFocusable(true);
        t.setOnClickListener(v -> fn.run());
        l.addView(
                t,
                new LinearLayout.LayoutParams(
                        l.getOrientation() == 1 ? -1 : 0, -2, l.getOrientation() == 1 ? 0 : 1));
        return t;
    }

    TextView link(LinearLayout l, String label, Runnable fn) {
        TextView t = text(label, 15, ink);
        t.setCompoundDrawablesRelativeWithIntrinsicBounds(null,null,new InteriorChevron(this),null);
        t.setMinHeight(dp(52));
        t.setFocusable(true);
        t.setOnClickListener(v -> fn.run());
        l.addView(t);
        return t;
    }

    void header(String label, String title) {
        body.addView(text(label, 12, muted));
        TextView h = text(title, 35, ink);
        h.setTypeface(Typeface.SERIF);
        pad(h, 0, 4, 14);
        body.addView(h);
    }

    void render() {
        if (sheet != null) {
            sheet.setOnDismissListener(null);
            sheet.dismiss();
            sheet = null;
        }
        if(featured!=null)featured.refresh(false);
        if(!navigationOwner.equals(owner)){navigationOwner=owner;positions.clear();travelFilters.clear();returnPage=-1;}
        drawing = true;
        generation++;
        palette();
        screen = "";
        FrameLayout surface = new FrameLayout(this);
        surface.setBackgroundColor(paper);
        frame = box(1);
        surface.addView(frame, new FrameLayout.LayoutParams(-1,-1));
        setContentView(surface);
        visual.insets(surface);
        boolean journal = tab.equals("记录") || tab.equals("回忆");
        if (journal) visual.header(frame);
        ScrollView scroll = new ScrollView(this);
        moduleScroll=scroll;
        scroll.setFillViewport(false);
        body = box(1);
        pad(body, journal ? 14 : 0, journal ? 14 : 0, 90);
        scroll.addView(body);
        frame.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));
        nav=JournalDock.make(this,previousDock);
        previousDock=-1;
        surface.addView(nav,new FrameLayout.LayoutParams(-1,-2,Gravity.BOTTOM));
        if (tab.equals("记录") || tab.equals("回忆")) {
            archive();
            if (tab.equals("记录")) showComposer();
        } else travel();
        drawing = false;
        windowBack.update(getWindow(), hasInternalBack(), this::goBackWithinApp);
    }

    GradientDrawable dockBackground(int radius) {
        GradientDrawable bg = bg(card, radius);
        bg.setStroke(dp(1), line);
        return bg;
    }

    void selectDock(String target){
        if(moduleScroll!=null)positions.put(tab,moduleScroll.getScrollY());
        if(travelSurface!=null&&!tab.equals("回忆")&&!tab.equals("记录"))travelFilters.put(tab,travelSurface.snapshot());
        if(featured.reader!=null){
            returnPage=featured.reader.page;
            returnPageScroll=featured.reader.scroll.getScrollY();
            featured.reader.close();
        }
        if(target.equals("记录")){composerFrom=tab;tab="记录";showComposer();return;}
        if(target.equals(tab)){
            positions.remove(tab);travelFilters.remove(tab);
            if(tab.equals("回忆")){visual.activeBook="";visual.section="瞬间";needle="";wallLimit=24;returnPage=-1;}
        }
        previousDock=java.util.Arrays.asList(JournalDock.IDS).indexOf(tab);tab=target;render();restorePosition();
    }
    void restorePosition(){
        ScrollView captured=moduleScroll;int y=positions.containsKey(tab)?positions.get(tab):0;
        captured.post(()->captured.scrollTo(0,y));
        if(tab.equals("回忆")&&returnPage>=0&&featured.item!=null){
            int at=returnPage,offset=returnPageScroll;returnPage=-1;featured.open(at);
            JournalReader shown=featured.reader;if(shown!=null)shown.scroll.post(()->shown.scroll.scrollTo(0,offset));
        }
    }
    void endComposer(){tab=composerFrom;render();restorePosition();}

    String draftBook(){return composerFrom.equals("回忆")?visual.activeBook:"";}
    String draftKey(){return draftBook().isEmpty()?"draft":"draft:"+draftBook();}

    void showComposer() {
        LinearLayout shell = box(1);
        shell.setBackgroundColor(paper);
        shell.setFocusableInTouchMode(true);
        LinearLayout bar = box(0);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        pad(bar, 18, 10, 4);
        iconButton(
                bar,
                "历史",
                false,
                () -> {
                    tab = "回忆";
                    render();
                });
        TextView privacy = text("仅自己可见", 13, muted);
        privacy.setGravity(Gravity.END | Gravity.CENTER_VERTICAL);
        bar.addView(privacy, new LinearLayout.LayoutParams(0, dp(44), 1));

        shell.addView(bar);
        ScrollView scroll = new ScrollView(this);
        LinearLayout inside = box(1);
        pad(inside, 20, 4, 12);
        scroll.addView(inside);
        shell.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));
        draft = read(db.get(owner, draftKey(), "{}"));
        JSONObject active=db.books.find(owner,draftBook());
        if(active!=null) { put(draft,"book",val(active,"title"));put(draft,"book_id",draftBook()); }
        selectedFile = val(draft, "file");
        mime = val(draft, "mime");
        place = mood = companions = date = book = null;
        space(inside, getResources().getConfiguration().screenHeightDp >= 710 ? 48 : 24);
        TextView title = text("留下你的\n这一刻", 35, ink);
        title.setTypeface(Typeface.create("sans-serif", Typeface.NORMAL));
        title.setIncludeFontPadding(false);
        inside.addView(title);
        space(inside, 18);
        if(active!=null){TextView label=text("写入手账　"+val(active,"title"),15,accent);inside.addView(label);space(inside,8);}
        String dateLabel = val(draft,"date");
        if(dateLabel.isEmpty()) dateLabel = LocalDate.now().toString() + " · " + java.time.format.DateTimeFormatter.ofPattern("HH:mm").format(LocalTime.now());
        TextView context = text(dateLabel + "    " + (val(draft,"place").isEmpty() ? (draft.has("lat") ? "已保留地点" : "地点待补") : val(draft,"place")), 13, muted);
        inside.addView(context);
        space(inside, 22);
        addMediaTools(inside);
        space(inside, 12);
        link(inside, "▸ 补充时间、地点与旅程", this::extras).setTextColor(muted);
        inside.addView(text("草稿仅保留在当前设备、当前账号",12,muted));
        NativeVideoPoster.add(this, inside, selectedFile, mime);
        if (!selectedFile.isEmpty())
            link(
                    inside,
                    "已附" + kind(mime) + "  ·  查看或移除",
                    () ->
                            new InteriorDialog(this)
                                    .setItems(
                                            new String[] {"查看原件", "从草稿移除"},
                                            (dd, w) -> {
                                                if (w == 0) viewFile(selectedFile, mime);
                                                else {
                                                    selectedFile = "";
                                                    mime = "";
                                                    saveDraft();
                                                    render();
                                                }
                                            })
                                    .show());
        LinearLayout bottom = box(0);
        bottom.setGravity(Gravity.CENTER_VERTICAL);
        pad(bottom, 12, 6, 12);
        LinearLayout editor = box(0);
        editor.setGravity(Gravity.CENTER_VERTICAL);
        editor.setBackground(dockBackground(28));
        iconButton(editor, "补充信息", false, this::extras);
        note = new EditText(this);
        note.setTextSize(15);
        note.setTextColor(ink);
        note.setHintTextColor(muted);
        note.setHint("写几句旅行笔记…");
        note.setText(val(draft, "text"));
        note.setMaxLines(3);
        note.setBackgroundColor(Color.TRANSPARENT);
        editor.addView(note, new LinearLayout.LayoutParams(0, -2, 1));
        watch(note, this::saveDraft);
        iconButton(editor, "保存片刻", true, this::saveMoment);
        bottom.addView(editor, new LinearLayout.LayoutParams(0, -2, 1));
        View gap = new View(this);
        bottom.addView(gap, dp(6), 1);
        iconButton(
                bottom,
                "关闭",
                false,
                () -> {
                    stopRecording(true);
                    endComposer();
                });
        shell.addView(bottom);
        Dialog d = new Dialog(this);
        sheet = d;
        d.setContentView(shell);
        Window window = d.getWindow();
        window.setGravity(Gravity.BOTTOM);
        window.setBackgroundDrawable(bg(paper, 0));
        window.setSoftInputMode(
                WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE
                        | WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_HIDDEN);
        d.setOnDismissListener(
                x -> {
                    sheet = null;
                    if (!isFinishing() && !isDestroyed()) {
                        stopRecording(true);
                        endComposer();
                    }
                });
        d.show();
        window.setLayout(-1, -1);
        window.clearFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);
        window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        window.setStatusBarColor(paper); window.setNavigationBarColor(paper);
        window.getDecorView().setSystemUiVisibility(darkTheme ? 0 : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        visual.insets(shell);
    }

    private void addMediaTools(LinearLayout inside) {
        LinearLayout panel = box(1);
        int divider = col(darkTheme ? "#494C45" : "#E2E1DB");
        android.graphics.drawable.GradientDrawable surface =
                bg(col(darkTheme ? "#272A26" : "#FAFAF6"), 8);
        surface.setStroke(dp(1), divider);
        panel.setBackground(surface);
        panel.setClipToOutline(true);
        panel.setPadding(dp(1), dp(1), dp(1), dp(1));
        inside.addView(panel, -1, -2);
        LinearLayout upper = box(0), lower = box(0);
        panel.addView(upper, -1, -2);
        View rule = new View(this);
        rule.setBackgroundColor(divider);
        panel.addView(rule, -1, dp(1));
        panel.addView(lower, -1, -2);
        String[] icons = {"拍照", "上传影像", "拍视频", "录音"};
        for (int i = 0; i < icons.length; i++) {
            final int index = i;
            LinearLayout row = i < 2 ? upper : lower;
            if (i % 2 == 1) {
                View middle = new View(this);
                middle.setBackgroundColor(divider);
                row.addView(middle, dp(1), -1);
            }
            boolean recording = i == 3 && recorder != null;
            String label = recording ? "结束录音" : i == 2 ? "拍摄视频" : icons[i];
            LinearLayout tile = box(1);
            tile.setGravity(Gravity.CENTER_VERTICAL | Gravity.START);
            pad(tile, 18, 12, 12);
            tile.setMinimumHeight(dp(82));
            tile.setFocusable(true);
            tile.setContentDescription(recording ? label : icons[i]);
            tile.setBackground(new android.graphics.drawable.RippleDrawable(
                    android.content.res.ColorStateList.valueOf(darkTheme ? 0x22FFFFFF : 0x16000000),
                    null, null));
            tile.addView(new ToolIcon(this, icons[i], recording ? col("#B84B40") : ink), dp(21), dp(21));
            space(tile, 6);
            TextView text = text(label, 16, ink);
            text.setIncludeFontPadding(false);
            tile.addView(text);
            tile.setOnClickListener(v -> {
                if (index == 3) {
                    if (recorder == null) startRecording();
                    else stopRecording(false);
                } else mediaPick(index == 0 ? 1 : index == 1 ? 0 : 2);
            });
            row.addView(tile, new LinearLayout.LayoutParams(0, -2, 1));
        }
    }

    void iconButton(LinearLayout dest, String label, boolean filled, Runnable fn) {
        FrameLayout b = new FrameLayout(this);
        b.setContentDescription(label);
        b.setFocusable(true);
        b.setOnClickListener(v -> fn.run());
        b.setBackground(filled ? bg(ink, 32) : label.equals("补充信息") ? null : label.equals("历史") ? bg(darkTheme ? card : col("#F6F6F5"), 32) : dockBackground(32));
        if (label.equals("关闭")) b.setElevation(dp(2));
        ToolIcon icon = new ToolIcon(this, label, filled ? paper : ink);
        b.addView(icon, new FrameLayout.LayoutParams(dp(20), dp(20), Gravity.CENTER));
        int size = label.equals("关闭") ? 56 : 44;
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(size), dp(size));
        lp.setMargins(dp(2), dp(2), dp(2), dp(2));
        dest.addView(b, lp);
    }

    void extras() {
        saveDraft();
        LinearLayout p = dialogBox();
        ScrollView wrap = new ScrollView(this);
        wrap.addView(p);
        EditText where = field(p, "地点", "地点名称", val(draft, "place"), false),
                emotion = field(p, "心情", "此刻的感受", val(draft, "mood"), false),
                with = field(p, "同行者", "多人以逗号分隔", val(draft, "people"), false),
                when =
                        field(
                                p,
                                "发生日期",
                                "今天 / 2024-06-12 / 2024-06 / 2024 / 未知",
                                val(draft, "date"),
                                false),
                journal = field(p, "手账", "日常手账", val(draft, "book"), false);
        if(!draftBook().isEmpty())journal.setEnabled(false);
        link(p, "使用设备定位", () -> requestLocation());
        if (mime.equals("image/jpeg") && !selectedFile.isEmpty())
            link(p, "查看照片拍摄信息", () -> exifCandidate(when));
        new InteriorDialog(this)
                .setTitle("整理片刻")
                .setView(wrap)
                .setNegativeButton("取消", null)
                .setPositiveButton(
                        "完成",
                        (d, w) -> {
                            put(draft, "place", str(where));
                            put(draft, "mood", str(emotion));
                            put(draft, "people", str(with));
                            put(draft, "date", str(when));
                            put(draft, "book", str(journal));
                            saveDraft();
                        })
                .show();
    }

    void toast(String msg) {
        Toast.makeText(this, msg, Toast.LENGTH_LONG).show();
    }

    EditText field(LinearLayout dest, String name, String hint, String value, boolean multi) {
        TextView l = text(name, 14, ink);
        l.setTypeface(Typeface.DEFAULT,Typeface.BOLD);
        pad(l, 0, 12, 2);
        dest.addView(l);
        EditText e = new EditText(this);
        e.setSingleLine(!multi);
        e.setInputType(
                multi
                        ? android.text.InputType.TYPE_CLASS_TEXT
                                | android.text.InputType.TYPE_TEXT_FLAG_MULTI_LINE
                        : 1);
        e.setTextSize(16);
        e.setTextColor(ink);
        e.setHintTextColor(muted);
        e.setHint(hint);
        e.setText(value);
        GradientDrawable active=bg(InteriorDialog.surface(this),12);active.setStroke(dp(2),accent);
        GradientDrawable idle=bg(InteriorDialog.surface(this),12);idle.setStroke(dp(1),line);
        android.graphics.drawable.StateListDrawable states=new android.graphics.drawable.StateListDrawable();
        states.addState(new int[]{android.R.attr.state_focused},active);states.addState(new int[]{},idle);e.setBackground(states);
        pad(e, 12, 10, 10);
        e.setMinHeight(dp(multi ? 108 : 48));
        e.setGravity((multi?Gravity.TOP:Gravity.CENTER_VERTICAL) | Gravity.START);
        e.setId(View.generateViewId());l.setLabelFor(e.getId());
        dest.addView(e);
        return e;
    }

    String str(EditText e) {
        return e == null ? "" : e.getText().toString().trim();
    }

    void watch(EditText e, Runnable fn) {
        e.addTextChangedListener(
                new TextWatcher() {
                    public void beforeTextChanged(
                            CharSequence s, int start, int count, int after) {}

                    public void onTextChanged(CharSequence s, int start, int before, int count) {
                        if (!drawing) fn.run();
                    }

                    public void afterTextChanged(Editable s) {}
                });
    }

    void saveDraft() {
        if (draft == null || !tab.equals("记录")) return;
        put(draft, "text", note.getText().toString());
        put(draft, "file", selectedFile);
        put(draft, "mime", mime);
        if (place != null) {
            put(draft, "place", str(place));
            put(draft, "mood", str(mood));
            put(draft, "people", str(companions));
            put(draft, "date", str(date));
            put(draft, "book", str(book));
        }
        db.set(owner, draftKey(), draft.toString());
    }

    void saveMoment() {
        if (recorder != null) {
            toast("请先结束录音");
            return;
        }
        saveDraft();
        String day = val(draft, "date"), tz = ZoneId.systemDefault().getId();
        JSONObject d =
                obj(
                        "text",
                        val(draft, "text").trim(),
                        "timezone",
                        tz,
                        "notebook",
                        val(draft, "book").isEmpty() ? "日常手账" : val(draft, "book"),
                        "file",
                        selectedFile,
                        "mime",
                        mime);
        if (!val(draft, "place").isEmpty()) put(d, "place", obj("name", val(draft, "place")));
        if (draft.has("lat") && draft.has("lon")) {
            JSONObject loc = d.optJSONObject("place");
            if (loc == null) loc = obj();
            put(loc, "latitude", draft.optDouble("lat"));
            put(loc, "longitude", draft.optDouble("lon"));
            put(loc, "source", "user_confirmed");
            put(d, "place", loc);
        }
        if (!val(draft, "mood").isEmpty()) put(d, "emotion", val(draft, "mood"));
        JSONArray people = new JSONArray();
        for (String s : val(draft, "people").split("[，,]"))
            if (!s.trim().isEmpty()) people.put(s.trim());
        put(d, "companions", people);
        if (!Store.hasWords(d) && selectedFile.isEmpty()) {
            toast("请留下一句话、地点、心情或媒体");
            return;
        }
        try {
            if (day.isEmpty() || day.equals("今天")) {
                put(d, "occurred_at", Instant.now().toString());
                put(d, "local_date", LocalDate.now().toString());
                put(d, "time_precision", "exact");
            } else if (day.equals("未知")) put(d, "time_precision", "unknown");
            else {
                if (day.length() == 4) Year.parse(day);
                else if (day.length() == 7) YearMonth.parse(day);
                else LocalDate.parse(day);
                put(d, "local_date", day);
                put(
                        d,
                        "time_precision",
                        day.length() == 4 ? "year" : day.length() == 7 ? "month" : "day");
            }
        } catch (Exception e) {
            toast("请核对日期格式，也可填写「未知」");
            return;
        }
        if(!draftBook().isEmpty()) {
            JSONObject selected=db.books.find(owner,draftBook());
            if(selected==null || "viewer".equals(val(selected,"role"))){toast("当前手账不可写，草稿已保留");return;}
            put(d,"book_id",draftBook());
        }
        db.save(owner, uuid(), d, true);
        db.set(owner, draftKey(), "{}");
        details = false;
        endComposer();
        toast("片刻已私密保存在本机");
        sync(false);
    }

    void archive() {
        visual.archive();
    }

    String kind(String m) {
        return m.startsWith("image") ? "照片" : m.startsWith("video") ? "视频" : "声音";
    }

    String summary(JSONObject d) {
        for (String s :
                new String[] {
                    val(d, "text"),
                    val(d, "emotion"),
                    val(d.optJSONObject("place"), "name"),
                    val(d, "file").isEmpty() ? "" : kind(val(d, "mime"))
                }) if (!s.isEmpty()) return s;
        return arr(d, "media_ids").length() > 0 ? "媒体片刻" : "同行片刻";
    }

    void gallery(LinearLayout parent, List<JSONObject> rows) {
        visual.gallery(parent, rows);
    }

    void momentRow(JSONObject d) {
        momentRow(body, d);
    }

    void momentRow(LinearLayout wrap, JSONObject d) {
        LinearLayout row = box(1);
        pad(row, 0, 13, 11);
        row.addView(
                text(
                        (val(d, "local_date").isEmpty() ? "日期未定" : val(d, "local_date"))
                                + "   /   "
                                + val(d, "notebook"),
                        12,
                        muted));
        TextView h = text(summary(d), 20, ink);
        h.setMaxLines(3);
        h.setEllipsize(TextUtils.TruncateAt.END);
        row.addView(h);
        row.setOnClickListener(v -> detail(d));
        wrap.addView(row);
        rule(wrap);
    }

    void detail(JSONObject d) {
        LinearLayout panel = dialogBox();
        String file=val(d,"file"), mime=val(d,"mime");
        if(mime.startsWith("image/") && !file.isEmpty()){
            Bitmap image=NativeBooks.coverPhoto(this,file);
            if(image!=null){
                ImageView hero=new ImageView(this);hero.setImageBitmap(image);
                hero.setScaleType(ImageView.ScaleType.CENTER_CROP);hero.setBackground(bg(card,18));hero.setClipToOutline(true);
                NativeTravel.activate(hero,"查看照片原图",()->viewFile(file,mime));panel.addView(hero,-1,dp(242));
            }
        }
        NativeVideoPoster.add(this,panel,file,mime);
        space(panel,16);
        String bodyText=val(d,"text");
        if(!bodyText.isEmpty()){
            TextView note=text(bodyText,22,ink);note.setLineSpacing(dp(4),1f);note.setTextIsSelectable(true);panel.addView(note);
        }
        InteriorDialog.group(this,panel,"记录信息");
        InteriorDialog.fact(this,panel,"发生日期",val(d,"local_date"));
        InteriorDialog.fact(this,panel,"时区",val(d,"timezone"));
        InteriorDialog.fact(this,panel,"地点",val(d.optJSONObject("place"),"name"));
        InteriorDialog.fact(this,panel,"心情",val(d,"emotion"));
        List<String> names=new ArrayList<>();JSONArray people=arr(d,"companions");
        for(int i=0;i<people.length();i++)names.add(people.optString(i));
        InteriorDialog.fact(this,panel,"同行",String.join("、",names));
        InteriorDialog.fact(this,panel,"保存状态",d.optInt("_pending")>0?(owner.equals("guest")?"仅保存在此设备":"待同步 "+val(d,"_error")):"已同步");
        if (!val(d, "file").isEmpty())
            link(
                    panel,
                    "查看" + kind(val(d, "mime")),
                    () -> viewFile(val(d, "file"), val(d, "mime")));
        else
            for (int i = 0; i < arr(d, "media_ids").length(); i++) {
                String id = arr(d, "media_ids").optString(i);
                link(panel, "查看媒体 " + (i + 1), () -> remoteFile(id));
            }
        if (val(d, "_error").startsWith("HTTP 409") || val(d, "_error").startsWith("HTTP 404"))
            link(
                    panel,
                    "处理版本冲突",
                    () ->
                            new InteriorDialog(this)
                                    .setTitle("云端记录已变化")
                                    .setItems(
                                            new String[] {"保留云端，撤销本机改动", "将本机内容保存为新片刻"},
                                            (dlg, i) -> {
                                                db.resolve(owner, d, i == 1);
                                                render();
                                                sync(true);
                                            })
                                    .setNegativeButton("取消", null)
                                    .show());
        if (api != null) link(panel, "制作分享页 / 导出 HTML", () -> MomentShare.choose(this, d));
        AlertDialog dialog =
                new InteriorDialog(this)
                        .setTitle(val(d,"notebook").isEmpty()?"片刻详情":val(d,"notebook"))
                        .setView(panel)
                        .setNeutralButton("关闭", null)
                        .setPositiveButton("编辑", (x, w) -> edit(d))
                        .setNegativeButton(
                                "删除",
                                (x, w) ->
                                        new InteriorDialog(this)
                                                .setMessage("删除这个片刻？联网后将同步至其他设备。")
                                                .setNegativeButton("保留", null)
                                                .setPositiveButton(
                                                        "删除",
                                                        (z, i) -> {
                                                            db.delete(owner, val(d, "_id"));
                                                            render();
                                                            sync(false);
                                                        })
                                                .show())
                        .create();
        dialog.show();
    }

    void edit(JSONObject d) {
        LinearLayout p = dialogBox();
        JSONObject originalPlace=d.optJSONObject("place");
        String previousPlace=val(originalPlace,"name");
        InteriorDialog.group(this,p,"这一刻");
        EditText e = field(p, "片刻文字", "写下片刻", val(d, "text"), true);
        e.setMinHeight(dp(138));
        InteriorDialog.group(this,p,"补充细节");
        EditText placeName=field(p,"地点名称","记录发生的地方",previousPlace,false);
        EditText feeling=field(p,"心情","当时的感受",val(d,"emotion"),false);
        p.setFocusableInTouchMode(true);p.requestFocus();
        AlertDialog editDialog=new InteriorDialog(this).setTitle("编辑片刻").setView(p)
                .setPositiveButton("保存",null).setNegativeButton("取消",(dlg,w)->detail(d)).create();
        editDialog.setOnCancelListener(dlg->detail(d));
        editDialog.show();
        editDialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v->{
            JSONObject updated=read(d.toString());
            put(updated,"text",str(e));
            if(!previousPlace.equals(str(placeName))){
                JSONObject updatedPlace=updated.optJSONObject("place");
                if(updatedPlace==null)updatedPlace=new JSONObject();
                if(str(placeName).isEmpty())updatedPlace.remove("name");else put(updatedPlace,"name",str(placeName));
                if(updatedPlace.length()==0)updated.remove("place");else put(updated,"place",updatedPlace);
            }
            if(str(feeling).isEmpty())updated.remove("emotion");else put(updated,"emotion",str(feeling));
            if(!Store.hasWords(updated)&&val(updated,"file").isEmpty()&&arr(updated,"media_ids").length()==0){
                e.setError("片刻至少需要一项内容");return;
            }
            db.save(owner,val(d,"_id"),updated,false);editDialog.dismiss();render();detail(updated);sync(false);
        });
    }

    LinearLayout dialogBox() {
        LinearLayout p = box(1);
        p.setBackgroundColor(paper);
        pad(p, 20, 8, 12);
        return p;
    }

    void viewFile(String name, String type) {
        MediaViewer.open(this, new File(getFilesDir(), name), type);
    }

    void mediaPick(int w) {
        try {
            if (w == 0) {
                Intent i =
                        new Intent(Intent.ACTION_OPEN_DOCUMENT)
                                .setType("*/*")
                                .putExtra(
                                        Intent.EXTRA_MIME_TYPES,
                                        new String[] {"image/*", "video/*", "audio/*"})
                                .addCategory(Intent.CATEGORY_OPENABLE);
                startActivityForResult(i, 12);
            } else {
                if(w==1&&checkSelfPermission(Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED){
                    requestPermissions(new String[]{Manifest.permission.CAMERA},19);return;
                }
                captureMode = w;
                captureFile = uuid() + (w == 1 ? ".jpg" : ".mp4");
                if(w!=1){
                    startActivityForResult(new Intent(this,PrivateVideoCapture.class).putExtra("file",captureFile),13);return;
                }
                Uri u = PrivateFileProvider.uri(this,captureFile);
                Intent i =
                        new Intent(
                                        w == 1
                                                ? MediaStore.ACTION_IMAGE_CAPTURE
                                                : MediaStore.ACTION_VIDEO_CAPTURE)
                                .putExtra(MediaStore.EXTRA_OUTPUT, u)
                                .addFlags(3);
                i.setClipData(ClipData.newRawUri("媒体", u));
                startActivityForResult(i, 13);
            }
        } catch (Exception e) {
            toast("当前设备没有可用的拍摄或选取应用");
        }
    }

    public void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (res != RESULT_OK) return;
        if (req == 70) {
            if (data == null
                    || data.getData() == null
                    || pendingHtml.isEmpty()
                    || !owner.equals(exportScope)) {
                toast("请重新生成预览并导出");
                return;
            }
            Uri dest = data.getData();
            String html = pendingHtml;
            pendingHtml = "";
            task(
                    () -> {
                        try (OutputStream out = getContentResolver().openOutputStream(dest, "wt")) {
                            out.write(html.getBytes(java.nio.charset.StandardCharsets.UTF_8));
                        }
                        return "HTML 已保存，可离线打开";
                    },
                    this::toast);
            return;
        }
        if (req == 13) {
            if (new File(getFilesDir(), captureFile).length() == 0) {
                toast("未读取到原件");
                return;
            }
            selectedFile = captureFile;
            mime = captureMode == 1 ? "image/jpeg" : "video/mp4";
            saveDraft();
            render();
        }
        if (req == 12 && data != null && data.getData() != null) {
            Uri u = data.getData();
            String type = getContentResolver().getType(u);
            if (type == null || !type.matches("(image|audio|video)/[a-zA-Z0-9.+-]+")) {
                toast("请选择照片、音频或视频");
                return;
            }
            String ext = android.webkit.MimeTypeMap.getSingleton().getExtensionFromMimeType(type);
            String f = uuid() + "." + (ext == null ? "bin" : ext);
            File file = new File(getFilesDir(), f);
            task(
                    () -> {
                        try (InputStream input = getContentResolver().openInputStream(u);
                                OutputStream out = new FileOutputStream(file)) {
                            copy(input, out);
                        } catch (Exception e) {
                            file.delete();
                            throw e;
                        }
                        return f;
                    },
                    name -> {
                        selectedFile = name;
                        mime = type;
                        saveDraft();
                        render();
                    });
        }
    }

    static void copy(InputStream i, OutputStream o) throws IOException {
        byte[] b = new byte[65536];
        int n;
        while ((n = i.read(b)) != -1) o.write(b, 0, n);
    }

    void startRecording() {
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[] {Manifest.permission.RECORD_AUDIO}, 17);
            return;
        }
        try {
            captureFile = uuid() + ".m4a";
            recorder = new MediaRecorder();
            recorder.setAudioSource(MediaRecorder.AudioSource.MIC);
            recorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
            recorder.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);
            recorder.setOutputFile(new File(getFilesDir(), captureFile).getAbsolutePath());
            recorder.prepare();
            recorder.start();
            render();
        } catch (Exception e) {
            stopRecording(true);
            toast("录音未开始，请检查麦克风");
        }
    }

    public void onRequestPermissionsResult(int code, String[] p, int[] result) {
        super.onRequestPermissionsResult(code, p, result);
        if(code==19){if(result.length>0&&result[0]==PackageManager.PERMISSION_GRANTED)mediaPick(1);else toast("允许相机权限后可以拍照，也可以从文件导入。");return;}
        if (code == 17 && result.length > 0 && result[0] == 0) startRecording();
        else if (code == 17) toast("仍可从文件导入声音");
        if (code == 18) {
            if (result.length > 0 && result[0] == 0) requestLocation();
            else toast("可手动填写地点");
        }
    }

    void exifCandidate(EditText when) {
        try {
            android.media.ExifInterface exif =
                    new android.media.ExifInterface(
                            new File(getFilesDir(), selectedFile).getPath());
            String capture = exif.getAttribute(android.media.ExifInterface.TAG_DATETIME_ORIGINAL);
            float[] pos = new float[2];
            boolean gps = exif.getLatLong(pos);
            String day =
                    capture != null && capture.length() >= 10
                            ? capture.substring(0, 10).replace(':', '-')
                            : "";
            if (day.isEmpty() && !gps) {
                toast("照片没有可读取的日期或坐标");
                return;
            }
            new InteriorDialog(this)
                    .setTitle("确认照片中的候选信息")
                    .setMessage(
                            (day.isEmpty() ? "" : "日期 " + day)
                                    + (gps ? "\n坐标 " + pos[0] + ", " + pos[1] : ""))
                    .setNegativeButton("忽略", null)
                    .setPositiveButton(
                            "采用",
                            (d, w) -> {
                                if (!day.isEmpty()) when.setText(day);
                                if (gps) {
                                    put(draft, "lat", (double) pos[0]);
                                    put(draft, "lon", (double) pos[1]);
                                    saveDraft();
                                }
                            })
                    .show();
        } catch (Exception e) {
            toast("设备无法读取此照片的 EXIF");
        }
    }

    void requestLocation() {
        if (checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)
                != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(
                    new String[] {
                        Manifest.permission.ACCESS_COARSE_LOCATION,
                        Manifest.permission.ACCESS_FINE_LOCATION
                    },
                    18);
            return;
        }
        android.location.LocationManager manager =
                (android.location.LocationManager) getSystemService(LOCATION_SERVICE);
        try {
            String provider =
                    manager.isProviderEnabled(android.location.LocationManager.NETWORK_PROVIDER)
                            ? android.location.LocationManager.NETWORK_PROVIDER
                            : android.location.LocationManager.GPS_PROVIDER;
            if (!manager.isProviderEnabled(provider)) {
                toast("系统定位未开启，可手动记录地点");
                return;
            }
            if (android.os.Build.VERSION.SDK_INT < 30) {
                android.location.Location l = manager.getLastKnownLocation(provider);
                if (l == null || System.currentTimeMillis() - l.getTime() > 300000) {
                    toast("暂时没有近期定位，可手动记录地点");
                    return;
                }
                confirmLocation(l);
            } else {
                android.os.CancellationSignal cancel = new android.os.CancellationSignal();
                String scope = owner;
                main.postDelayed(cancel::cancel, 15000);
                manager.getCurrentLocation(
                        provider,
                        cancel,
                        getMainExecutor(),
                        l -> {
                            if (!scope.equals(owner) || !tab.equals("记录") || isDestroyed()) return;
                            if (l == null) {
                                toast("暂未能获取位置，可手动填写");
                                return;
                            }
                            confirmLocation(l);
                        });
            }
        } catch (SecurityException | IllegalArgumentException e) {
            toast("无法取得当前位置，可手动填写");
        }
    }

    void confirmLocation(android.location.Location location) {
        double lat = location.getLatitude(), lon = location.getLongitude();
        new InteriorDialog(this)
                .setTitle("记录这个位置？")
                .setMessage(String.format(Locale.ROOT, "%.5f, %.5f", lat, lon))
                .setNegativeButton("忽略", null)
                .setPositiveButton(
                        "记录",
                        (d, w) -> {
                            put(draft, "lat", lat);
                            put(draft, "lon", lon);
                            saveDraft();
                        })
                .show();
    }

    void stopRecording(boolean silent) {
        if (recorder == null) return;
        boolean ok = true;
        try {
            recorder.stop();
        } catch (Exception e) {
            ok = false;
        }
        recorder.release();
        recorder = null;
        if (ok) {
            selectedFile = captureFile;
            mime = "audio/mp4";
            saveDraft();
        } else new File(getFilesDir(), captureFile).delete();
        if (!silent) {
            render();
            if (!ok) toast("录音太短，请重新录制");
        }
    }

    interface Work<T> {
        T call() throws Exception;
    }

    interface Done<T> {
        void accept(T t);
    }

    <T> void task(Work<T> work, Done<T> done) {
        String initialOwner = owner;
        int g = generation;
        io.execute(
                () -> {
                    try {
                        T res = work.call();
                        main.post(
                                () -> {
                                    if (!isDestroyed()
                                            && g == generation
                                            && initialOwner.equals(owner)) done.accept(res);
                                });
                    } catch (Exception e) {
                        String m = e.getMessage();
                        main.post(
                                () -> {
                                    if (!isDestroyed()
                                            && g == generation
                                            && initialOwner.equals(owner))
                                        toast(m == null ? "操作失败，可稍后重试" : m);
                                });
                    }
                });
    }

    void sync(boolean manual) {
        if (api == null) return;
        if (busy) {syncAgain=true;return;}
        busy = true;
        String scope = owner;
        Gateway conn = api;
        io.execute(
                () -> {
                    String status;
                    try {
                        status = new Sync(db, conn, scope, getFilesDir()).run();
                    } catch (Exception e) {
                        status = "同步待重试 · " + e.getMessage();
                    }
                    final String s = status;
                    main.post(
                            () -> {
                                busy = false;
                                if (!isDestroyed() && scope.equals(owner)) {
                                    lastSync = s;
                                    if (manual) toast(s);
                                    if (tab.equals("回忆") && screen.isEmpty()) render();
                                }
                                if(syncAgain&&!isDestroyed()){syncAgain=false;sync(false);}
                            });
                });
    }

    void remoteFile(String id) {
        if (api == null) return;
        Gateway conn = api;
        task(
                () -> {
                    JSONObject item =
                            conn.get("/journey-media/" + Gateway.enc(id)).getJSONObject("item");
                    String m = val(item, "mime"),
                            ext =
                                    android.webkit.MimeTypeMap.getSingleton()
                                            .getExtensionFromMimeType(m),
                            f = uuid() + "." + (ext == null ? "bin" : ext);
                    java.net.HttpURLConnection c =
                            conn.connect("/journey-media/" + Gateway.enc(id) + "/content", "GET");
                    File file = new File(getCacheDir(), f);
                    try {
                        if (c.getResponseCode() != 200) throw new IOException("原件不可访问");
                        try (InputStream in = c.getInputStream();
                                OutputStream out = new FileOutputStream(file)) {
                            copy(in, out);
                        }
                    } finally {
                        c.disconnect();
                    }
                    return obj("file", f, "mime", m);
                },
                r ->
                        MediaViewer.open(
                                this, new File(getCacheDir(), val(r, "file")), val(r, "mime")));
    }

    void settings() {
        if (recorder != null) {
            toast("请先结束录音");
            return;
        }
        LinearLayout p = dialogBox();
        LinearLayout identity=box(0);pad(identity,16,18,18);identity.setGravity(Gravity.CENTER_VERTICAL);
        identity.setBackground(bg(InteriorDialog.surface(this),18));p.addView(identity);
        ImageView bookIcon=visual.photo("travel-icons/book.png");identity.addView(bookIcon,dp(58),dp(58));
        LinearLayout identityCopy=box(1);pad(identityCopy,12,0,0);identity.addView(identityCopy,new LinearLayout.LayoutParams(0,-2,1));
        TextView accountName=text(owner.equals("guest")?"本机私人手账":userName,22,ink);
        accountName.setTypeface(Typeface.DEFAULT,Typeface.BOLD);identityCopy.addView(accountName);
        identityCopy.addView(text(lastSync.isEmpty()?(owner.equals("guest")?"保存在此设备":"已登录"):lastSync,13,muted));
        InteriorDialog.group(this,p,"手账与偏好");
        AlertDialog dialog =
                new InteriorDialog(this)
                        .setTitle("我的游心")
                        .setView(p)
                        .setNegativeButton("返回", null)
                        .create();
        link(
                p,
                "日历、年度与地点",
                () -> {
                    dialog.dismiss();
                    ArchiveViews.show(this);
                });
        link(
                p,
                "外观  ·  " + prefs.getString("theme", "深色"),
                () -> {
                    dialog.dismiss();
                    new InteriorDialog(this)
                            .setTitle("外观")
                            .setItems(
                                    new String[] {"系统", "浅色", "深色"},
                                    (d, i) -> {
                                        prefs.edit()
                                                .putString(
                                                        "theme", new String[] {"系统", "浅色", "深色"}[i])
                                                .apply();
                                        render();
                                    })
                            .show();
                });
        if(showDemoContent())link(p, "翻阅示例手账", () -> { dialog.dismiss(); NativeExample.open(this); });
        link(p, "隐私与数据", () -> { PrivacyPanel.show(this); });
        InteriorDialog.group(this,p,"账号服务");
        if (api == null)
            link(
                    p,
                    allowLocalConnection() ? "连接测试服务器 / 登录" : "账号与同步",
                    () -> {
                        dialog.dismiss();
                        login();
                    });
        else {
            link(
                    p,
                    "模型与记忆授权",
                    () -> {
                        dialog.dismiss();
                        ModelPanel.settings(this);
                    });
            link(
                    p,
                    "旅程与同行",
                    () -> {
                        dialog.dismiss();
                        JourneyDesk.open(this);
                    });
            link(
                    p,
                    "管理在线分享",
                    () -> {
                        dialog.dismiss();
                        MomentShare.manage(this);
                    });
            link(
                    p,
                    "立即同步",
                    () -> {
                        dialog.dismiss();
                        sync(true);
                    });
            link(
                    p,
                    "导入本机访客片刻",
                    () -> {
                        dialog.dismiss();
                        importGuest();
                    });
            link(
                    p,
                    "退出当前账号",
                    () -> {
                        dialog.dismiss();
                        Gateway old = api;
                        io.execute(
                                () -> {
                                    try {
                                        old.call("/auth/logout", "POST", obj(), null);
                                    } catch (Exception ignored) {
                                    }
                                });
                        clearLogin();
                        render();
                    });
        }
        dialog.show();
    }

    void clearLogin() {
        pendingHtml = "";
        api = null;
        owner = "guest";
        if(visual!=null){visual.activeBook="";visual.section="瞬间";}
        userName = "";
        lastSync = "";
        needle = "";
        selectedFile = "";
        draft = null;
        prefs.edit().remove("session").remove("owner").remove("name").apply();
    }

    void importGuest() {
        List<JSONObject> items = db.list("guest", "");
        List<JSONObject> guestBooks=db.books.list("guest");
        new InteriorDialog(this)
                .setMessage("将访客的 " + guestBooks.size() + " 本手账和 " + items.size() + " 个片刻复制到当前账号，并在联网时同步？")
                .setNegativeButton("取消", null)
                .setPositiveButton(
                        "确认复制",
                        (x, w) -> {
                            android.database.sqlite.SQLiteDatabase sql = db.getWritableDatabase();
                            sql.beginTransaction();
                            try {
                                for(JSONObject b:guestBooks) {
                                    String map="import-book:"+val(b,"id");
                                    if(db.get(owner,map,"").isEmpty())db.set(owner,map,db.books.create(owner,val(b,"title"),val(b,"color")));
                                }
                                for (JSONObject d : items) {
                                    String k = "import:" + val(d, "_id");
                                    if (db.get(owner, k, "").isEmpty()) {
                                        put(d,"book_id",db.get(owner,"import-book:"+val(d,"book_id"),""));
                                        db.save(owner, uuid(), d, true);
                                        db.set(owner, k, "1");
                                    }
                                }
                                sql.setTransactionSuccessful();
                            } finally {
                                sql.endTransaction();
                            }
                            render();
                            sync(true);
                        })
                .show();
    }

    boolean allowLocalConnection() { return getResources().getBoolean(R.bool.allow_local_connection); }
    String marketOrigin() {
        int id = getResources().getIdentifier("market_service_origin", "string", getPackageName());
        return id == 0 ? "" : getString(id).replaceAll("/+$", "");
    }

    void login() {
        boolean local = allowLocalConnection();
        if (!local && marketOrigin().isEmpty()) {
            new InteriorDialog(this).setTitle("账号与同步").setMessage("你可以继续在本机记录、回看和导出。本发行版本尚未配置在线同步服务。").setPositiveButton("知道了", null).show();
            return;
        }
        LinearLayout p = dialogBox();
        EditText
                base = !local ? null :
                        field(
                                p,
                                "测试服务器",
                                "http://192.168.1.20:8787",
                                prefs.getString("base", ""),
                                false),
                name = field(p, "用户名", "输入账号名称", "", false),
                pw = field(p, "密码", "输入密码", "", false);
        pw.setInputType(129);
        AlertDialog dialog =
                new InteriorDialog(this)
                        .setTitle("连接私人手账")
                        .setView(p)
                        .setNegativeButton("取消", null)
                        .create();
        LinearLayout row = box(0);
        p.addView(row);
        for (String mode : new String[] {"登录", "注册"})
            action(
                    row,
                    mode,
                    mode.equals("登录"),
                    () -> {
                        String b = local ? str(base) : marketOrigin(), n = str(name), password = pw.getText().toString();
                        task(
                                () -> {
                                    Gateway g = new Gateway(b, "");
                                    JSONObject r =
                                            g.call(
                                                    mode.equals("登录")
                                                            ? "/auth/login"
                                                            : "/auth/register",
                                                    "POST",
                                                    obj("username", n, "password", password),
                                                    null);
                                    String token = r.getString("token"),
                                            id = r.getJSONObject("customer").getString("id");
                                    return obj(
                                            "base",
                                            g.base,
                                            "id",
                                            id,
                                            "token",
                                            token,
                                            "sealed",
                                            Session.seal(token));
                                },
                                r -> {
                                    api = new Gateway(val(r, "base"), val(r, "token"));
                                    visual.activeBook="";visual.section="瞬间";
                                    owner = api.base + "|" + val(r, "id");
                                    userName = n;
                                    prefs.edit()
                                            .putString("base", api.base)
                                            .putString("owner", owner)
                                            .putString("name", n)
                                            .putString("session", val(r, "sealed"))
                                            .apply();
                                    dialog.dismiss();
                                    needle = "";
                                    render();
                                    sync(true);
                                });
                    });
        dialog.show();
    }

    // Travel and companion screens use the same versioned backend as the WeChat client.
    void travel() {
        travelSurface=new NativeTravel(this);travelSurface.restore(travelFilters.get(tab));travelSurface.draw();
    }

    void assistant() {
        NativeServices.companion(this);
    }

    boolean hasInternalBack() {
        return !tab.equals("回忆") || !screen.isEmpty() || !needle.isEmpty()
                || (visual != null && !visual.section.equals("瞬间"));
    }

    void goBackWithinApp() {
        if (!tab.equals("回忆") || !screen.isEmpty()) {
            tab = "回忆";
        } else if(!visual.activeBook.isEmpty()){visual.activeBook=""; visual.section="手账";
        } else if (!needle.isEmpty()) {
            needle = "";
        } else {
            visual.section = "瞬间";
        }
        render();
    }

    @Override public void onBackPressed() {
        if (hasInternalBack()) goBackWithinApp();
        else super.onBackPressed();
    }
}
