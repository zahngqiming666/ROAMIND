package cn.roamind.journal;

/** Small lifecycle gate shared by native cover code and host JVM tests. */
final class StartupState {
    private int generation;private long started,minimum;private boolean handshake,visual,slow,failed,finished,closed;
    void begin(int next,long now,boolean animate){generation=next;started=now;minimum=animate?600:0;handshake=false;visual=false;slow=false;failed=false;finished=false;closed=false;}
    boolean handshake(int n){if(!valid(n)||handshake)return false;handshake=true;return true;}
    boolean visual(int n){if(!valid(n)||!handshake)return false;visual=true;return true;}
    boolean markSlow(int n){if(!valid(n)||slow)return false;slow=true;return true;}
    boolean fail(int n){if(!valid(n))return false;failed=true;return true;}
    boolean valid(int n){return n==generation&&!closed&&!failed&&!finished;}
    boolean canReveal(int n){return valid(n)&&handshake&&visual;}
    long delay(int n,long now){return canReveal(n)?Math.max(0,started+minimum-now):-1;}
    boolean finish(int n){if(!canReveal(n))return false;finished=true;return true;}
    boolean failed(){return failed;}
    boolean finished(){return finished;}
    void close(){closed=true;}
}
