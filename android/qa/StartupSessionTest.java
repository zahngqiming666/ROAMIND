package cn.roamind.journal;

import org.json.*;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;
import static cn.roamind.journal.Json.*;

/** Synthetic lifecycle and authentication events exercise the production state machines. */
public final class StartupSessionTest {
    interface Check {void run()throws Exception;}
    private static final JSONArray results=new JSONArray();
    private static void require(boolean ok,String message){if(!ok)throw new AssertionError(message);}
    private static void run(String name,Check check)throws Exception{check.run();results.put(obj("name",name,"passed",true));}
    private static void rejects(Check check)throws Exception{try{check.run();throw new AssertionError("Unsafe transition was accepted");}catch(IOException expected){}}
    private static JSONObject resume(String action){return obj("v",1,"action",action);}
    private static ClientAuthState.Target demo(){return new ClientAuthState.Target("","","guest","",true,false);}
    private static String demoHost(){return ClientAuthState.origin("","guest",true,false);}
    private static String oldOrigin(String base,String owner,boolean demo)throws Exception{byte[] digest=MessageDigest.getInstance("SHA-256").digest((base+"|"+owner+"|"+demo).getBytes(StandardCharsets.UTF_8));StringBuilder s=new StringBuilder();for(byte n:digest)s.append(String.format(Locale.ROOT,"%02x",n&255));return s.substring(0,32)+".roamind.invalid";}
    public static void main(String[] args)throws Exception{
        run("authenticated origins retain legacy data while preview has a separate origin",()->{
            for(String base:Arrays.asList("","https://fixture.invalid"))for(boolean demo:Arrays.asList(true,false)){
                String owner=demo?"guest":"customer-42",original=oldOrigin(base,owner,demo);
                require(original.equals(ClientAuthState.origin(base,owner,demo,false)),"Existing account origin changed");
                require(!original.equals(ClientAuthState.origin(base,owner,demo,true)),"Preview can read the old origin");
            }
        });
        run("Activity A detects Activity B logout before resuming its old signed-in scope",()->{
            ClientAuthState.Identity activityA=new ClientAuthState.Identity("https://fixture.invalid","sealed-A","owner-A",false),afterBLogout=new ClientAuthState.Identity("https://fixture.invalid","","guest",false);
            require(!activityA.matches(afterBLogout),"A would resume the signed-in WebView after B logged out");
            ClientAuthState.Identity demoA=new ClientAuthState.Identity("","","guest",true),demoOut=new ClientAuthState.Identity("","","guest",false);require(!demoA.matches(demoOut),"Demo logout was not observed");
        });
        run("Activity A detects Activity B account switch without committing A pending login",()->{
            ClientAuthState.Identity activityA=new ClientAuthState.Identity("https://fixture.invalid","sealed-A","owner-A",false),afterBLogin=new ClientAuthState.Identity("https://fixture.invalid","sealed-B","owner-B",false);require(!activityA.matches(afterBLogin),"Different account reused the old WebView");
            ClientAuthState gate=new ClientAuthState();ClientAuthState.Attempt pending=gate.begin(1,"1",resume("ai-chat").put("draft","private draft"),0);gate.stage(pending,demo(),1);AtomicInteger writes=new AtomicInteger();gate.close();require(gate.commit(1,2,t->writes.incrementAndGet())==null&&writes.get()==0,"Resume committed an unconfirmed login");rejects(()->gate.stage(pending,demo(),3));
        });
        run("ordinary same-identity resume preserves the current page and pending user action",()->{
            ClientAuthState.Identity before=new ClientAuthState.Identity("https://fixture.invalid","sealed-A","owner-A",false),after=new ClientAuthState.Identity("https://fixture.invalid","sealed-A","owner-A",false);require(before.matches(after),"Ordinary resume unnecessarily remounted");
            ClientAuthState gate=new ClientAuthState();ClientAuthState.Attempt pending=gate.begin(1,"1",resume("ai-chat").put("draft","keep draft"),10);require(before.matches(after)&&gate.current(pending,11),"Same-identity resume discarded pending input");require(gate.resume(demoHost(),true,12)==null,"Identity comparison executed the pending action");
        });
        run("frontend and native resume action allowlists agree",()->{
            JSONArray supplied=new JSONArray(args[0]);Set<String> front=new HashSet<>();for(int i=0;i<supplied.length();i++){String action=supplied.getString(i);front.add(action);require(ClientAuthState.normalize(resume(action)).getString("action").equals(action),"Missing native action "+action);}
            java.lang.reflect.Field field=ClientAuthState.class.getDeclaredField("ACTIONS");field.setAccessible(true);require(front.equals(field.get(null)),"Native exposes extra resume actions");
        });
        run("resume accepts only bounded page actions and plain drafts",()->{
            JSONObject safe=ClientAuthState.normalize(resume("ai-chat").put("draft","你好\n今天想慢一点").put("url","https://private.invalid").put("password","synthetic"));
            require(!safe.has("url")&&!safe.has("password")&&safe.getString("draft").contains("\n"),"Unapproved fields crossed the handoff");
            require(ClientAuthState.normalize(resume("edit-page").put("id","_book:1").put("index",999)).getInt("index")==999,"Valid page was lost");
            for(JSONObject invalid:Arrays.asList(resume("https://evil.invalid"),obj("v","1","action","account"),resume("account").put("id","https://evil.invalid"),resume("account").put("draft","hidden"),resume("ai-chat").put("draft","x".repeat(1801)),resume("ai-chat").put("draft","a\0b"),resume("edit-page").put("index",.5),resume("edit-page").put("index",1000),resume("account").put("index",1),resume("edit-journey").put("control","submit"),resume("account").put("itemId","x")))rejects(()->ClientAuthState.normalize(invalid));
            JSONObject exact=ClientAuthState.normalize(resume("edit-journey").put("id","journey-1").put("control","edit-entry").put("itemId","entry-4"));require(exact.getString("itemId").equals("entry-4"),"Specific editor intent changed");
            require(ClientAuthState.normalize(resume("edit-journey").put("id","journey-1").put("control","cover")).getString("control").equals("cover"),"Cover picker intent was lost");
        });
        run("authentication validates and stages without committing or exposing a resume",()->{
            ClientAuthState gate=new ClientAuthState();AtomicInteger writes=new AtomicInteger();JSONObject intent=resume("ai-chat").put("draft","keep me");ClientAuthState.Attempt attempt=gate.begin(4,"10",intent,1000);intent.put("draft","mutated");
            gate.stage(attempt,demo(),1200);require(gate.resume(demoHost(),true,1300)==null&&writes.get()==0,"Staging changed the session");
            require(gate.commit(3,1400,target->writes.incrementAndGet())==null,"Old generation committed");
            require(gate.commit(4,1500,target->writes.incrementAndGet())!=null&&writes.get()==1,"Current page could not commit");
            require(gate.commit(4,1600,target->writes.incrementAndGet())==null&&writes.get()==1,"Commit ran twice");
            require(gate.resume(demoHost(),true,1700).getString("draft").equals("keep me"),"Mutable input corrupted the handoff");
        });
        run("cancelled network work and staged late success cannot log the visitor in",()->{
            ClientAuthState gate=new ClientAuthState();AtomicInteger writes=new AtomicInteger();ClientAuthState.Attempt before=gate.begin(1,"1",resume("record"),0);require(gate.cancel(1),"Cancel ignored");rejects(()->gate.stage(before,demo(),20));require(gate.commit(1,30,t->writes.incrementAndGet())==null,"Cancelled network result committed");
            ClientAuthState.Attempt after=gate.begin(1,"2",resume("record"),40);gate.stage(after,demo(),50);gate.cancel(1);require(gate.commit(1,60,t->writes.incrementAndGet())==null&&writes.get()==0,"Cancelled UI success committed");require(gate.resume(demoHost(),true,70)==null,"Cancel retained an executable intent");
        });
        run("replacement attempts reject old completion without cancelling the new attempt",()->{
            ClientAuthState gate=new ClientAuthState();ClientAuthState.Attempt old=gate.begin(1,"1",resume("record"),0),fresh=gate.begin(1,"2",resume("cart"),10);rejects(()->gate.stage(old,demo(),20));gate.fail(old);gate.stage(fresh,demo(),30);gate.commit(1,40,t->{});require(gate.resume(demoHost(),true,50).getString("action").equals("cart"),"Late failure erased the new action");
        });
        run("resume is bound to authenticated origin consumed once and expires at 120 seconds",()->{
            ClientAuthState gate=new ClientAuthState();ClientAuthState.Attempt a=gate.begin(1,"1",resume("record"),100);gate.stage(a,demo(),200);gate.commit(1,300,t->{});
            require(gate.resume("other.roamind.invalid",true,400)==null&&gate.resume(demoHost(),false,400)==null,"Wrong owner consumed resume");require(gate.resume(demoHost(),true,500)!=null&&gate.resume(demoHost(),true,501)==null,"Resume is not one-use");
            a=gate.begin(2,"2",resume("record"),1000);gate.stage(a,demo(),1100);gate.commit(2,1200,t->{});require(gate.resume(demoHost(),true,121000)==null,"Expired resume survived");
            ClientAuthState.Attempt expired=gate.begin(3,"3",resume("record"),0);rejects(()->gate.stage(expired,demo(),120000));gate.expire(120000);require(gate.activeRequest(3)==null&&gate.expiryDelay(120000)==-1,"Expired draft retained a reference");
        });
        run("failed persistence cannot create a resume or consume the next retry",()->{
            ClientAuthState gate=new ClientAuthState();ClientAuthState.Attempt a=gate.begin(1,"1",resume("ai-chat").put("draft","original"),0);gate.stage(a,demo(),10);rejects(()->gate.commit(1,20,t->{throw new IOException("synthetic disk failure");}));require(gate.resume(demoHost(),true,30)==null,"Disk failure created a login handoff");gate.cancel(1);
            ClientAuthState.Attempt retry=gate.begin(1,"2",resume("ai-chat").put("draft","original"),40);gate.stage(retry,demo(),50);gate.commit(1,60,t->{});require(gate.resume(demoHost(),true,70).getString("draft").equals("original"),"Retry lost the draft");
        });
        run("only an actual recent incoming share is replayed after copy authentication",()->{
            ClientAuthState gate=new ClientAuthState();String uri="roamind://share?data=synthetic-public-data",sourceId=ClientAuthState.incomingId(uri);gate.rememberSource(uri,100);ClientAuthState.Attempt a=gate.begin(1,"1",resume("copy-shared-plan").put("id",sourceId),200);gate.cancel(1);
            a=gate.begin(1,"2",resume("copy-shared-plan").put("id",sourceId),300);gate.stage(a,demo(),400);ClientAuthState.Commit committed=gate.commit(1,500,t->{});require(uri.equals(committed.incoming),"Cancel dropped the read-only source");JSONObject once=gate.resume(demoHost(),true,600);require(once.optBoolean("incoming")&&!once.has("url")&&!once.has("data"),"Snapshot leaked into the action intent");
            ClientAuthState.Attempt ordinary=gate.begin(2,"3",resume("record").put("incoming",true),700);gate.stage(ordinary,demo(),800);require(gate.commit(2,900,t->{}).incoming==null,"Unrelated action replayed a share");
            gate.expire(120100);require(gate.expiryDelay(120100)==600,"Source expiry did not clear just the source");
            ClientAuthState.Attempt late=gate.begin(3,"4",resume("copy-shared-plan").put("id",sourceId),120200);gate.stage(late,demo(),120300);require(gate.commit(3,120400,t->{}).incoming==null,"Expired share was replayed");
        });
        run("copying a different plan never replays a stale previously viewed share",()->{
            ClientAuthState gate=new ClientAuthState();gate.rememberSource("roamind://share?data=first",0);ClientAuthState.Attempt a=gate.begin(1,"1",resume("copy-shared-plan").put("id","featured-9"),10);gate.stage(a,demo(),20);require(gate.commit(1,30,t->{}).incoming==null,"Featured plan reopened unrelated snapshot");
            String second="roamind://share?data=second";a=gate.begin(2,"2",resume("copy-shared-plan").put("id",ClientAuthState.incomingId(second)),40);gate.stage(a,demo(),50);require(gate.commit(2,60,t->{}).incoming==null,"Different snapshot hash reopened stale source");
            require(ClientAuthState.incomingId("https://fixture.invalid/s/share123").equals("share123")&&ClientAuthState.incomingId("https://fixture.invalid/r?revision=3").equals("featured-3"),"Published source identity changed");
        });
        run("logout and destroy remove staged credentials resumes and source handles",()->{
            ClientAuthState gate=new ClientAuthState();gate.rememberSource("roamind://share?data=x",0);ClientAuthState.Attempt a=gate.begin(1,"1",resume("record"),1);gate.stage(a,demo(),2);gate.commit(1,3,t->{});ClientAuthState.Attempt exit=gate.begin(2,"2",null,4);gate.stage(exit,new ClientAuthState.Target("","","guest","",false,true),5);gate.commit(2,6,t->{});require(gate.resume(demoHost(),true,7)==null&&gate.expiryDelay(7)==-1,"Logout left a handoff");
            a=gate.begin(3,"3",resume("ai-chat").put("draft","temporary"),8);gate.close();ClientAuthState.Attempt abandoned=a;rejects(()->gate.stage(abandoned,demo(),9));require(gate.expiryDelay(9)==-1,"Destroy retained private state");
        });
        run("cold cover needs both final web handshake and visual state and a short minimum",()->{
            StartupState state=new StartupState();state.begin(1,1000,true);require(!state.visual(1)&&!state.canReveal(1),"Visual before handshake revealed");require(state.handshake(1)&&!state.handshake(1)&&!state.canReveal(1),"Handshake revealed without paint");require(state.visual(1)&&state.delay(1,1400)==200,"Minimum cover timing changed");require(state.delay(1,1600)==0&&state.finish(1)&&!state.finish(1),"Finish was not one-use");
        });
        run("late handshake and paint after advertised retry recover without remounting",()->{
            StartupState state=new StartupState();state.begin(1,0,true);
            require(state.markSlow(1)&&!state.markSlow(1)&&!state.canReveal(1),"Slow notification is pending once");
            require(state.handshake(1)&&state.visual(1)&&state.delay(1,24000)==0&&state.finish(1),"Late page cannot recover");
            state.begin(2,30000,false);state.handshake(2);state.markSlow(2);state.begin(3,47000,false);
            require(!state.visual(2)&&!state.handshake(2)&&!state.markSlow(2),"Retried page accepted a stale callback");
            require(state.handshake(3)&&state.visual(3)&&state.finish(3),"Replacement page did not recover");
        });
        run("confirmed page failure never reveals on a late ready callback",()->{
            StartupState state=new StartupState();state.begin(7,0,true);require(state.fail(7),"Failed state ignored");require(!state.handshake(7)&&!state.visual(7)&&state.delay(7,200000)==-1&&!state.finish(7),"Timeout exposed unfinished content");state.begin(8,200001,false);require(!state.handshake(7)&&!state.visual(7),"Old generation revived after retry");require(state.handshake(8)&&state.visual(8)&&state.finish(8),"Retry did not recover");
        });
        run("warm mounting and reduced motion do not impose an intro delay and destroy blocks paint",()->{
            StartupState state=new StartupState();state.begin(1,500,false);state.handshake(1);state.visual(1);require(state.delay(1,500)==0,"Reduced motion still waits for animation");state.close();require(!state.finish(1)&&!state.handshake(1),"Destroyed Activity accepted a late frame");
        });
        System.out.println(obj("passed",results.length(),"failed",0,"results",results));
    }
}
