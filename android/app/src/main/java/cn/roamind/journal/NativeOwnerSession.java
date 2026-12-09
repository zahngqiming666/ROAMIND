package cn.roamind.journal;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.IOException;

/** Reads committed native identity; a widget snapshot is never an authentication source. */
final class NativeOwnerSession {
    static final Object LOCK=new Object();
    static String current(Context context){synchronized(LOCK){
        try{
            SharedPreferences p=context.getSharedPreferences("device",Context.MODE_PRIVATE);
            int resource=context.getResources().getIdentifier("market_service_origin","string",context.getPackageName());
            String fixed=resource==0?"":context.getString(resource).trim(),base=fixed.isEmpty()?p.getString("base",""):fixed;
            String owner="guest",token="",sealed=p.getString("session","");
            if(!sealed.isEmpty()&&base.equals(p.getString("base",""))){token=Session.open(sealed);owner=p.getString("owner","guest");}
            boolean demo=context.getResources().getBoolean(R.bool.show_demo_content)&&owner.equals("guest"),demoSigned=demo&&p.getBoolean("demo_signed",false),preview=token.isEmpty()&&!demoSigned;
            return WidgetSnapshotPayload.owner(base,owner,!preview&&!token.isEmpty(),demo,demoSigned,preview);
        }catch(Exception unavailable){return "";}
    }}
    static void require(Context context,String expectedOwner)throws IOException{
        if(expectedOwner==null||expectedOwner.isEmpty()||!expectedOwner.equals(current(context)))throw new IOException("账号已变化，请重新打开游心后再试。");
    }
}
