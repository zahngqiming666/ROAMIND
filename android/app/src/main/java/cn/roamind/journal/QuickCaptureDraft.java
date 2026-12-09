package cn.roamind.journal;

import java.io.IOException;
import java.time.*;
import java.util.*;
import org.json.*;
import static cn.roamind.journal.Json.*;

/** Small native draft, independent of an Activity. A submission is frozen for safe retries. */
final class QuickCaptureDraft {
    static final int MAX_TEXT=8192;
    static final long MAX_IMAGE=20L*1024*1024;
    final String owner,id,mode,localDate,timezone,tripId,tripTitle;
    final long capturedAt,snapshotGeneratedAt;
    final int dayIndex;
    private String text="",cameraFile="",external="";
    private JSONObject media,submission;
    private boolean queued;

    private QuickCaptureDraft(String owner,String id,String mode,long capturedAt,String localDate,String timezone,String tripId,int dayIndex,long snapshotGeneratedAt,String tripTitle)throws Exception{
        if(owner==null||owner.isEmpty()||owner.length()>4096||!uuid(id)||!Arrays.asList("text","voice","photo","wayfinder").contains(mode))throw new IOException("这次快记已失效，请重新打开。");
        if(capturedAt<0||capturedAt>9007199254740991L||snapshotGeneratedAt<0||snapshotGeneratedAt>9007199254740991L||dayIndex<0||dayIndex>3660)throw new IOException("快记时间无效。");
        if(localDate==null||!localDate.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}")||!LocalDate.parse(localDate).toString().equals(localDate)||timezone==null||timezone.length()>64)throw new IOException("快记日期无效。");
        ZoneId.of(timezone);
        if(tripId==null||!tripId.isEmpty()&&!tripId.matches("[A-Za-z0-9_-]{1,160}")||tripId.isEmpty()&&dayIndex!=0||tripTitle==null||tripTitle.length()>160)throw new IOException("快记关联的行程无效。");
        this.owner=owner;this.id=id;this.mode=mode;this.capturedAt=capturedAt;this.localDate=localDate;this.timezone=timezone;this.tripId=tripId;this.dayIndex=dayIndex;this.snapshotGeneratedAt=snapshotGeneratedAt;this.tripTitle=tripTitle;
    }
    static boolean uuid(String value){return value!=null&&value.matches("[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}");}
    static boolean filename(String value){return value!=null&&value.matches("[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.(jpg|png|webp)");}
    static QuickCaptureDraft create(String owner,String mode,JSONObject snapshot,long now,String zone)throws Exception{
        String date=Instant.ofEpochMilli(now).atZone(ZoneId.of(zone)).toLocalDate().toString(),trip="",title="";int day=0;long generated=0;
        if(snapshot!=null){trip=snapshot.optString("trip_id","");title=snapshot.optString("trip_title","");generated=snapshot.optLong("generated_at",0);if(date.equals(snapshot.optString("date")))day=snapshot.optInt("day_index",0);}
        return new QuickCaptureDraft(owner,UUID.randomUUID().toString(),mode,now,date,zone,trip,day,generated,title);
    }
    synchronized void text(String value)throws IOException{
        if(submission!=null)throw new IOException("这条快记正在确认保存，重试会保留同一份内容。");
        if(value==null||value.length()>MAX_TEXT)throw new IOException("这段文字太长，请控制在 8192 字以内。");
        for(int i=0;i<value.length();i++){char c=value.charAt(i);if(c<32&&c!='\n'&&c!='\r'&&c!='\t'||c==127)throw new IOException("文字里有无法保存的字符，请删掉后再试。");if(Character.isHighSurrogate(c)){if(++i>=value.length()||!Character.isLowSurrogate(value.charAt(i)))throw new IOException("文字里有不完整的表情，请重新输入。");}else if(Character.isLowSurrogate(c))throw new IOException("文字里有不完整的表情，请重新输入。");}text=value;
    }
    synchronized String text(){return text;}
    synchronized void media(JSONObject value)throws Exception{
        if(submission!=null||!"photo".equals(mode))throw new IOException("这条快记不能更换照片。");media=validateMedia(value);
    }
    private static JSONObject validateMedia(JSONObject value)throws Exception{
        if(value==null)return null;
        Set<String> fields=new HashSet<>(Arrays.asList("file","uri","mime","size"));if(value.length()!=fields.size())throw new IOException("照片信息无效。");for(Iterator<String> it=value.keys();it.hasNext();)if(!fields.contains(it.next()))throw new IOException("照片信息无效。");
        String file=value.getString("file"),mime=value.getString("mime"),uri=value.getString("uri");Object length=value.opt("size");
        if(!filename(file)||!Arrays.asList("image/jpeg","image/png","image/webp").contains(mime)||!file.endsWith(mime.equals("image/jpeg")?".jpg":mime.equals("image/png")?".png":".webp")||uri.length()>512||!uri.startsWith("content://")||!uri.endsWith("/"+file)||!(length instanceof Number))throw new IOException("照片信息无效。");
        double size=((Number)length).doubleValue();if(!Double.isFinite(size)||size!=Math.rint(size)||size<=0||size>MAX_IMAGE)throw new IOException("照片过大或尚未保存完成。");
        return obj("file",file,"uri",uri,"mime",mime,"size",((Number)length).longValue());
    }
    synchronized JSONObject media()throws JSONException{return media==null?null:new JSONObject(media.toString());}
    synchronized String cameraFile(){return cameraFile;}
    synchronized void cameraFile(String value)throws IOException{if(value==null||!value.isEmpty()&&!filename(value))throw new IOException("相机文件无效。");cameraFile=value;}
    synchronized String external(){return external;}
    synchronized void external(String value)throws IOException{if(!Arrays.asList("","camera","gallery","camera-permission").contains(value))throw new IOException("照片操作无效。");external=value;}
    synchronized boolean submitted(){return submission!=null;}
    synchronized boolean queued(){return queued;}
    synchronized void queued(boolean value){queued=value;}
    synchronized boolean mayDiscardMedia(){return submission==null&&!queued;}
    synchronized boolean hasContent(){return !text.trim().isEmpty()||media!=null||!cameraFile.isEmpty();}
    synchronized JSONObject submit()throws Exception{
        if(submission!=null)return new JSONObject(submission.toString());
        if("wayfinder".equals(mode)||"photo".equals(mode)&&media==null||!"photo".equals(mode)&&text.trim().isEmpty())throw new IOException("先留下一点文字或一张照片吧。");
        submission=obj("version",1,"id",id,"kind",mode,"text",text.trim(),"captured_at",capturedAt,"local_date",localDate,"timezone",timezone,"trip_id",tripId,"day_index",dayIndex,"snapshot_generated_at",snapshotGeneratedAt,"visibility","private","media",media==null?JSONObject.NULL:new JSONObject(media.toString()));
        return new JSONObject(submission.toString());
    }
    synchronized JSONObject save()throws Exception{
        return obj("version",1,"owner",owner,"id",id,"mode",mode,"captured_at",capturedAt,"local_date",localDate,"timezone",timezone,"trip_id",tripId,"day_index",dayIndex,"snapshot_generated_at",snapshotGeneratedAt,"trip_title",tripTitle,"text",text,"media",media==null?JSONObject.NULL:new JSONObject(media.toString()),"camera_file",cameraFile,"external",external,"submitted",submission!=null,"queued",queued);
    }
    static QuickCaptureDraft restore(String raw)throws Exception{
        if(raw==null||raw.length()>65536)throw new IOException("这条快记暂时无法恢复。");JSONObject value=new JSONObject(raw);
        if(value.getInt("version")!=1)throw new IOException("这条快记暂时无法恢复。");
        QuickCaptureDraft result=new QuickCaptureDraft(value.getString("owner"),value.getString("id"),value.getString("mode"),value.getLong("captured_at"),value.getString("local_date"),value.getString("timezone"),value.getString("trip_id"),value.getInt("day_index"),value.getLong("snapshot_generated_at"),value.getString("trip_title"));
        result.text(value.getString("text"));result.media=value.isNull("media")?null:validateMedia(value.getJSONObject("media"));if(!"photo".equals(result.mode)&&result.media!=null)throw new IOException("快记媒体类型无效。");
        result.cameraFile(value.getString("camera_file"));result.external(value.getString("external"));if(value.getBoolean("submitted"))result.submit();result.queued=value.getBoolean("queued");if(result.queued&&!result.submitted())throw new IOException("快记保存状态无效。");return result;
    }
}
