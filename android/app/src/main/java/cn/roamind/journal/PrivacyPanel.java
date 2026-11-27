package cn.roamind.journal;

import static cn.roamind.journal.Json.*;
import android.app.AlertDialog;
import android.widget.EditText;
import android.widget.LinearLayout;
import org.json.JSONObject;

final class PrivacyPanel {
    static void show(MainActivity a) {
        LinearLayout body = a.dialogBox();
        InteriorDialog.group(a,body,"谁能看到我的记录");
        body.addView(a.text("记录默认仅自己可见。你可以在分享预览里逐项决定公开的片刻、地点和媒体。已导出的文件由持有人保存。", 16, a.ink));
        a.space(body, 14);
        InteriorDialog.group(a,body,"相机、声音与地点");
        body.addView(a.text("拍摄和选片通过系统相机和文件选择器完成。游心在你开始录音、使用当前位置时请求相应权限。", 15, a.muted));
        a.space(body, 14);
        InteriorDialog.group(a,body,"本机与云端");
        body.addView(a.text("访客记录保存在本机。登录后的同步目标属于当前账号。可在「模型与记忆授权」中管理允许模型读取的内容。", 15, a.muted));
        AlertDialog dialog = new InteriorDialog(a).setTitle("隐私与数据").setView(body).setNegativeButton("返回",null).create();
        if (a.api != null) a.link(body,"管理账号注销",()->{dialog.dismiss(); load(a);});
        dialog.show();
    }
    private static void load(MainActivity a) {
        Gateway api = a.api;
        if (api != null) a.task(()->api.call("/me/deletion","GET",null,null), r->state(a,api,r));
    }
    private static void state(MainActivity a, Gateway api, JSONObject response) {
        if (api != a.api) return;
        JSONObject request = response.optJSONObject("request");
        boolean pending = request != null && ("pending".equals(request.optString("status")) || "processing".equals(request.optString("status")));
        LinearLayout body = a.dialogBox();
        body.addView(a.text(response.optString("retention_notice"),16,a.ink));
        String phone = response.optString("support_phone");
        if (!phone.isEmpty()) body.addView(a.text("服务支持　"+phone,14,a.muted));
        AlertDialog dialog = new InteriorDialog(a).setTitle("账号注销").setView(body).setNegativeButton("返回",null).create();
        if (pending) {
            body.addView(a.text("已登记的清理时间　"+request.optString("delete_after"),15,a.ink));
            if (response.optBoolean("can_cancel")) a.link(body,"撤回注销申请",()->{
                dialog.dismiss();
                a.task(()->api.call("/me/deletion/cancel","POST",obj("version",request.optInt("version")),null), r->state(a,api,r));
            });
        } else {
            EditText confirm = a.field(body,"文字确认","输入“注销账号”", "",false);
            a.link(body,"提交注销申请",()->{
                if (!"注销账号".equals(confirm.getText().toString().trim())) { a.toast("请输入“注销账号”确认"); return; }
                dialog.dismiss();
                a.task(()->api.call("/me/deletion","POST",obj("confirm","注销账号","reason","skip"),null), r->state(a,api,r));
            });
        }
        dialog.show();
    }
}
