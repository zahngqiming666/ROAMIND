package cn.roamind.journal;

import org.json.*;
import java.io.IOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;

/** Memory-only authentication handoff. A cancelled network response cannot commit a session. */
final class ClientAuthState {
    static final long TTL=120000L;
    private static final Set<String> ACTIONS=new HashSet<>(Arrays.asList(
        "account","settings","partner-desk","record","create-book","create-journey","ai-chat","ai-diy","ai-journal","ai-example","model-settings","backup",
        "edit-book","edit-page","add-book-page","design-book","book-summary","book-recorder","edit-journey","manage-moment",
        "share-book","share-journey","share-moment","service-inquire","tour-book","service-plan","tour-plan","service-favorite",
        "share-service","share-tour","reminders","copy-shared-plan","cart","cart-add-service","cart-add-tour"));
    /** Committed device identity only. It never includes an in-flight login or local journal data. */
    static final class Identity {
        private final String base,sealedToken,owner;private final boolean demoSigned;
        Identity(String base,String sealedToken,String owner,boolean demoSigned){this.base=base;this.sealedToken=sealedToken;this.owner=owner;this.demoSigned=demoSigned;}
        boolean matches(Identity other){return other!=null&&demoSigned==other.demoSigned&&Objects.equals(base,other.base)&&Objects.equals(sealedToken,other.sealedToken)&&Objects.equals(owner,other.owner);}
    }
    static final class Target {
        final String base,sealedToken,owner,name;final boolean demoSigned,logout;
        Target(String base,String sealedToken,String owner,String name,boolean demoSigned,boolean logout){
            this.base=base;this.sealedToken=sealedToken;this.owner=owner;this.name=name;this.demoSigned=demoSigned;this.logout=logout;
        }
    }
    static final class Attempt {
        final int generation;final String request;final long started;final JSONObject resume;Target target;
        Attempt(int generation,String request,JSONObject resume,long now){this.generation=generation;this.request=request;this.resume=resume;started=now;}
    }
    static final class Commit {
        final Target target;final String incoming;
        Commit(Target target,String incoming){this.target=target;this.incoming=incoming;}
    }
    interface Writer {void write(Target target)throws Exception;}
    private Attempt active;
    private JSONObject pendingResume;
    private String resumeHost,source,sourceId;
    private long resumeUntil,sourceAt;

    static String origin(String base,String owner,boolean demo,boolean preview){
        // Keep the authenticated origin byte-for-byte compatible with every earlier APK.
        String scope=(preview?"preview-v1|":"")+base+"|"+owner+"|"+demo;
        return sha256(scope).substring(0,32)+".roamind.invalid";
    }
    private static String sha256(String value){
        try{byte[] digest=MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));StringBuilder hex=new StringBuilder();for(byte n:digest)hex.append(String.format(Locale.ROOT,"%02x",n&255));return hex.toString();}
        catch(Exception error){throw new IllegalStateException(error);}
    }
    static String incomingId(String value){
        if(value==null||value.length()>64000)return null;
        try{URI uri=new URI(value);if("roamind".equals(uri.getScheme())&&"share".equals(uri.getHost()))return "snapshot:"+sha256(value);
            String path=uri.getPath();if(path!=null&&path.matches("/s/[a-zA-Z0-9_-]{6,200}/?"))return path.split("/")[2];
            String query=uri.getRawQuery();if(query!=null){java.util.regex.Matcher found=java.util.regex.Pattern.compile("(?:^|&)revision=([0-9]{1,10})(?:&|$)").matcher(query);if(found.find())return "featured-"+found.group(1);}
        }catch(Exception ignored){}return null;
    }
    static JSONObject normalize(JSONObject input)throws JSONException,IOException{
        if(input==null)return null;
        Object version=input.opt("v");if(!(version instanceof Number)||((Number)version).doubleValue()!=1||!ACTIONS.contains(input.optString("action")))throw new IOException("登录后的操作已失效，请重新选择");
        String action=input.getString("action");JSONObject safe=new JSONObject().put("v",1).put("action",action);
        if(input.has("id")){Object raw=input.get("id");if(!(raw instanceof String)||!((String)raw).matches("[A-Za-z0-9_.:-]{1,120}"))throw new IOException("操作编号无效");safe.put("id",raw);}
        if(input.has("draft")){Object raw=input.get("draft");if(!action.equals("ai-chat")||!(raw instanceof String)||((String)raw).length()>1800||((String)raw).indexOf('\0')>=0)throw new IOException("这段话暂时无法继续，请缩短后重试");safe.put("draft",raw);}
        if(input.has("index")){Object raw=input.get("index");if(!action.equals("edit-page")||!(raw instanceof Number))throw new IOException("书页编号无效");double value=((Number)raw).doubleValue();if(!Double.isFinite(value)||value!=Math.floor(value)||value<0||value>999)throw new IOException("书页编号无效");safe.put("index",(int)value);}
        if(input.has("control")){String value=input.optString("control");if(!action.equals("edit-journey")||!Arrays.asList("meta","add-day","edit-day","add-entry","edit-entry","cover").contains(value))throw new IOException("行程操作无效");safe.put("control",value);}
        if(input.has("itemId")){Object raw=input.get("itemId");if(!action.equals("edit-journey")||!(raw instanceof String)||!((String)raw).matches("[A-Za-z0-9_.:-]{1,120}"))throw new IOException("行程条目编号无效");safe.put("itemId",raw);}
        return safe;
    }
    synchronized Attempt begin(int generation,String request,JSONObject resume,long now)throws Exception{
        JSONObject safe=normalize(resume);pendingResume=null;resumeHost=null;active=new Attempt(generation,request,safe,now);return active;
    }
    synchronized void stage(Attempt attempt,Target target,long now)throws IOException{
        require(attempt,now);attempt.target=target;
    }
    synchronized boolean current(Attempt attempt,long now){return attempt!=null&&active==attempt&&now>=attempt.started&&now-attempt.started<TTL;}
    private void require(Attempt attempt,long now)throws IOException{if(!current(attempt,now))throw new IOException("登录已取消或已过期，请重新打开");}
    synchronized Commit commit(int generation,long now,Writer writer)throws Exception{
        Attempt attempt=active;if(attempt==null||attempt.generation!=generation||attempt.target==null)return null;
        require(attempt,now);writer.write(attempt.target);
        String again=null;
        if(!attempt.target.logout&&attempt.resume!=null){
            pendingResume=new JSONObject(attempt.resume.toString());
            resumeHost=origin(attempt.target.base,attempt.target.owner,attempt.target.demoSigned,false);resumeUntil=attempt.started+TTL;
            if("copy-shared-plan".equals(pendingResume.optString("action"))&&source!=null&&now>=sourceAt&&now-sourceAt<TTL
                &&Objects.equals(pendingResume.optString("id"),sourceId)
                &&(source.startsWith("roamind://share?")||!attempt.target.base.isEmpty()&&source.startsWith(attempt.target.base+"/"))){again=source;pendingResume.put("incoming",true);}
        }else{pendingResume=null;resumeHost=null;}
        if(attempt.target.logout){source=null;sourceId=null;sourceAt=0;}
        active=null;return new Commit(attempt.target,again);
    }
    synchronized boolean cancel(int generation){
        if(active==null||active.generation!=generation)return false;
        active=null;pendingResume=null;resumeHost=null;return true;
    }
    synchronized void fail(Attempt attempt){if(active==attempt){active=null;pendingResume=null;resumeHost=null;}}
    synchronized void mount(){active=null;}
    synchronized void rememberSource(String value,long now){sourceId=incomingId(value);source=sourceId==null?null:value;sourceAt=now;}
    synchronized JSONObject resume(String currentHost,boolean authenticated,long now)throws JSONException{
        expire(now);
        if(pendingResume==null)return null;
        if(now>=resumeUntil){pendingResume=null;resumeHost=null;return null;}
        if(!authenticated||!Objects.equals(currentHost,resumeHost))return null;
        JSONObject result=new JSONObject(pendingResume.toString());pendingResume=null;resumeHost=null;return result;
    }
    synchronized void expire(long now){
        if(active!=null&&now-active.started>=TTL)active=null;
        if(pendingResume!=null&&now>=resumeUntil){pendingResume=null;resumeHost=null;}
        if(source!=null&&now-sourceAt>=TTL){source=null;sourceId=null;sourceAt=0;}
    }
    synchronized String activeRequest(int generation){return active!=null&&active.generation==generation?active.request:null;}
    synchronized long expiryDelay(long now){
        long deadline=Long.MAX_VALUE;if(active!=null)deadline=Math.min(deadline,active.started+TTL);if(pendingResume!=null)deadline=Math.min(deadline,resumeUntil);if(source!=null)deadline=Math.min(deadline,sourceAt+TTL);
        return deadline==Long.MAX_VALUE?-1:Math.max(0,deadline-now);
    }
    synchronized void close(){active=null;pendingResume=null;resumeHost=null;source=null;sourceId=null;}
}
