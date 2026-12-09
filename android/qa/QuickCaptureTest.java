package cn.roamind.journal;

import java.io.*;
import java.nio.file.*;
import java.time.*;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;
import org.json.*;
import static cn.roamind.journal.Json.*;

/** Runs the actual draft and private-copy logic. No Android device or UI simulation claim. */
public final class QuickCaptureTest {
    interface Case {void run()throws Exception;}
    private static final List<String> passed=new ArrayList<>();
    private static final String OWNER="[\"https://example.invalid\",\"owner-a\",true,false,false]";
    private static final long NOW=Instant.parse("2026-12-09T18:30:00Z").toEpochMilli();
    static void check(String name,Case test)throws Exception{test.run();passed.add(name);}
    static void bad(Case test)throws Exception{try{test.run();throw new AssertionError("Expected a rejection");}catch(IOException expected){}}
    static QuickCaptureDraft draft(String mode)throws Exception{return QuickCaptureDraft.create(OWNER,mode,obj("trip_id","trip-a","trip_title","大理慢游","date","2026-12-10","day_index",2,"generated_at",NOW-1000),NOW,"Asia/Shanghai");}
    static JSONObject photo(String file)throws Exception{return obj("file",file,"uri","content://cn.roamind.journal.media/"+file,"mime","image/jpeg","size",1024);}
    static void same(JSONObject a,JSONObject b){assert WidgetQueuePayload.same(a,b):a+" != "+b;}
    static byte[] jpeg(int size){byte[] bytes=new byte[size];bytes[0]=(byte)255;bytes[1]=(byte)216;bytes[2]=(byte)255;for(int i=3;i<size;i++)bytes[i]=(byte)(i%127);return bytes;}
    static void empty(File root){assert root.list()!=null&&root.list().length==0:Arrays.toString(root.list());}
    static File folder()throws IOException{return Files.createTempDirectory("roamind-quick-copy-test-").toFile();}
    static void clean(File root)throws IOException{try(java.util.stream.Stream<Path> paths=Files.walk(root.toPath())){for(Path path:(Iterable<Path>)paths.sorted(Comparator.reverseOrder())::iterator)Files.deleteIfExists(path);}}

    public static void main(String[] args)throws Exception{
        check("capture date and timezone belong to the capture, not a later import zone",()->{
            QuickCaptureDraft d=draft("text");assert d.localDate.equals("2026-12-10");assert d.timezone.equals("Asia/Shanghai");assert d.dayIndex==2;assert d.capturedAt==NOW;assert d.owner.equals(OWNER);assert d.tripId.equals("trip-a");
            QuickCaptureDraft west=QuickCaptureDraft.create(OWNER,"text",null,NOW,"America/Los_Angeles");assert west.localDate.equals("2026-12-09");assert west.dayIndex==0;assert west.tripId.isEmpty();
        });
        check("stale snapshot keeps the actual trip but does not pretend yesterday is today",()->{
            QuickCaptureDraft d=QuickCaptureDraft.create(OWNER,"text",obj("trip_id","trip-a","trip_title","大理慢游","date","2026-12-08","day_index",1,"generated_at",NOW-86400000),NOW,"Asia/Shanghai");assert d.dayIndex==0;assert d.tripId.equals("trip-a");assert d.snapshotGeneratedAt==NOW-86400000;
        });
        check("preview identity and unsupported modes are refused",()->{bad(()->QuickCaptureDraft.create("","text",null,NOW,"UTC"));bad(()->QuickCaptureDraft.create(OWNER,"audio",null,NOW,"UTC"));});
        check("blank text, blank voice and empty photos cannot create inbox records",()->{
            for(String mode:new String[]{"text","voice","photo","wayfinder"}){QuickCaptureDraft d=draft(mode);if(!mode.equals("photo"))d.text(" \n\t ");bad(d::submit);assert !d.submitted();}
        });
        check("text submission matches the real queue schema and excludes owner and audio",()->{
            QuickCaptureDraft d=draft("text");d.text("  今天看到一只🦦。\n慢慢走。  ");JSONObject value=d.submit();same(value,WidgetQueuePayload.capture(value));assert value.getString("text").equals("今天看到一只🦦。\n慢慢走。");assert value.getString("visibility").equals("private");assert value.isNull("media");assert !value.has("owner")&&!value.has("audio")&&!value.has("raw");
        });
        check("voice has only confirmed editable text and no audio metadata",()->{
            QuickCaptureDraft d=draft("voice");d.text("识别后的文字，手动改过了");JSONObject value=d.submit();same(value,WidgetQueuePayload.capture(value));assert value.getString("kind").equals("voice");assert value.isNull("media");
        });
        check("rotation restores owner, id, text, pending camera and original date",()->{
            QuickCaptureDraft d=draft("photo");d.text("照片说明");String camera=UUID.randomUUID()+".jpg";d.cameraFile(camera);d.external("camera");QuickCaptureDraft again=QuickCaptureDraft.restore(d.save().toString());assert again.id.equals(d.id)&&again.owner.equals(d.owner);assert again.text().equals("照片说明");assert again.cameraFile().equals(camera);assert again.external().equals("camera");assert again.localDate.equals(d.localDate);assert !again.submitted();
        });
        check("retry and process-state restore keep identical payload and capture id",()->{
            QuickCaptureDraft d=draft("text");d.text("保留这条输入");JSONObject first=d.submit();first.put("text","调用方不能改 frozen payload");JSONObject retry=d.submit();assert retry.getString("text").equals("保留这条输入");bad(()->d.text("不能误改已提交内容"));QuickCaptureDraft restored=QuickCaptureDraft.restore(d.save().toString());same(retry,restored.submit());assert restored.id.equals(d.id);assert restored.submitted();
        });
        check("a submitted photo is never classified as safe to discard after a lost receipt",()->{
            QuickCaptureDraft d=draft("photo");d.media(photo(UUID.randomUUID()+".jpg"));assert d.mayDiscardMedia();JSONObject sent=d.submit();same(sent,WidgetQueuePayload.capture(sent));assert !d.mayDiscardMedia();QuickCaptureDraft again=QuickCaptureDraft.restore(d.save().toString());assert !again.mayDiscardMedia();same(sent,again.submit());again.queued(true);assert !again.mayDiscardMedia();assert QuickCaptureDraft.restore(again.save().toString()).queued();
        });
        check("media paths, unsupported types, oversize and malformed save state fail closed",()->{
            QuickCaptureDraft d=draft("photo");bad(()->d.media(photo("../elsewhere.jpg")));JSONObject tooBig=photo(UUID.randomUUID()+".jpg");tooBig.put("size",QuickCaptureDraft.MAX_IMAGE+1);bad(()->d.media(tooBig));JSONObject badMime=photo(UUID.randomUUID()+".jpg");badMime.put("mime","audio/wav");bad(()->d.media(badMime));JSONObject invalid=d.save();invalid.put("queued",true);bad(()->QuickCaptureDraft.restore(invalid.toString()));bad(()->d.cameraFile("../../victim"));
        });
        check("text bounds reject malformed characters while preserving the prior input",()->{
            QuickCaptureDraft d=draft("text");d.text("原输入🦦");for(String value:new String[]{"x".repeat(8193),"\u0000", "\ud83e", "\udd00"})bad(()->d.text(value));assert d.text().equals("原输入🦦");d.text("\n".repeat(8192));assert QuickCaptureDraft.restore(d.save().toString()).text().length()==8192;
        });
        check("production private copy preserves bytes and publishes only a completed UUID file",()->{
            File root=folder();try{byte[] bytes=jpeg(200000);File result=QuickCaptureMedia.copyBounded(new ByteArrayInputStream(bytes),root,()->false);assert QuickCaptureDraft.filename(result.getName());assert Arrays.equals(bytes,Files.readAllBytes(result.toPath()));assert root.list().length==1;assert QuickCaptureMedia.mime(result.getName()).equals("image/jpeg");}finally{clean(root);}
        });
        check("PNG and WebP are identified from bytes instead of an untrusted MIME declaration",()->{
            byte[][] inputs={new byte[]{(byte)137,80,78,71,13,10,26,10,0,0,0,0},new byte[]{82,73,70,70,0,0,0,0,87,69,66,80}};String[] types={"image/png","image/webp"};
            for(int i=0;i<inputs.length;i++){File root=folder();try{File result=QuickCaptureMedia.copyBounded(new ByteArrayInputStream(inputs[i]),root,()->false);assert QuickCaptureMedia.mime(result.getName()).equals(types[i]);}finally{clean(root);}}
        });
        check("unsupported or empty source produces neither final nor partial private file",()->{
            File root=folder();try{bad(()->QuickCaptureMedia.copyBounded(new ByteArrayInputStream(new byte[0]),root,()->false));bad(()->QuickCaptureMedia.copyBounded(new ByteArrayInputStream("<html>not an image</html>".getBytes("UTF-8")),root,()->false));empty(root);}finally{clean(root);}
        });
        check("copy read failure and cancellation clean only this unfinished photo",()->{
            File root=folder();try{
                byte[] bytes=jpeg(300000);InputStream fault=new FilterInputStream(new ByteArrayInputStream(bytes)){int read;@Override public int read(byte[] target,int start,int length)throws IOException{if(read>16384)throw new IOException("synthetic interrupted source");int n=super.read(target,start,Math.min(length,4096));if(n>0)read+=n;return n;}};
                bad(()->QuickCaptureMedia.copyBounded(fault,root,()->false));empty(root);AtomicInteger turns=new AtomicInteger();bad(()->QuickCaptureMedia.copyBounded(new ByteArrayInputStream(bytes),root,()->turns.incrementAndGet()>1));empty(root);
            }finally{clean(root);}
        });
        check("20 MiB maximum is enforced before final publication without deleting other photos",()->{
            File root=folder();try{File other=new File(root,UUID.randomUUID()+".jpg");Files.write(other.toPath(),jpeg(10));bad(()->QuickCaptureMedia.copyBounded(new ByteArrayInputStream(jpeg((int)QuickCaptureDraft.MAX_IMAGE+1)),root,()->false));assert root.list().length==1;assert other.length()==10;}finally{clean(root);}
        });
        check("file resolution is rooted and cannot target caller-provided paths",()->{
            File root=folder();try{for(String value:new String[]{"../a.jpg","/tmp/a.jpg",UUID.randomUUID()+".mp4","wrong.jpg"})bad(()->QuickCaptureMedia.privateFile(root,value));empty(root);}finally{clean(root);}
        });
        System.out.println(obj("passed",passed.size(),"failed",0,"tests",new JSONArray(passed)).toString());
    }
}
