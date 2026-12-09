package cn.roamind.journal;

import java.io.InterruptedIOException;
import java.net.HttpURLConnection;
import java.net.SocketTimeoutException;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;

/** Bounded model work, independent of ordinary account/storage requests. */
final class ModelJobs implements AutoCloseable {
    enum Lane { GENERATION, SUMMARY, BACKGROUND, CONNECTION_TEST }
    interface Work { Object run(Job job) throws Exception; }
    interface Result { void success(Job job,Object value); void failure(Job job,Exception error); }
    private final ThreadPoolExecutor generation=pool(2,"roamind-model");
    private final ThreadPoolExecutor summary=pool(2,"roamind-model-summary");
    private final ThreadPoolExecutor background=pool(2,"roamind-model-background");
    private final ThreadPoolExecutor tests=pool(1,"roamind-model-test");
    private final ScheduledThreadPoolExecutor deadlines=deadlinePool();
    private final Set<Job> live=ConcurrentHashMap.newKeySet();
    private final EnumMap<Lane,Job> latest=new EnumMap<>(Lane.class);
    private volatile boolean closed;
    private static final class Stop {
        final String message;final boolean timeout;
        Stop(String message,boolean timeout){this.message=message;this.timeout=timeout;}
    }
    private static void disconnect(HttpURLConnection value){if(value!=null)try{value.disconnect();}catch(RuntimeException ignored){}}

    private static ThreadFactory factory(String name){AtomicInteger n=new AtomicInteger();return work->{Thread thread=new Thread(work,name+"-"+n.incrementAndGet());thread.setDaemon(true);return thread;};}
    private static ThreadPoolExecutor pool(int threads,String name){return new ThreadPoolExecutor(threads,threads,0,TimeUnit.MILLISECONDS,new ArrayBlockingQueue<>(1),factory(name),new ThreadPoolExecutor.AbortPolicy());}
    private static ScheduledThreadPoolExecutor deadlinePool(){ScheduledThreadPoolExecutor pool=new ScheduledThreadPoolExecutor(1,factory("roamind-model-deadline"));pool.setRemoveOnCancelPolicy(true);return pool;}
    Job submit(Lane lane,String scope,long timeoutMs,Work work,Result result){
        return submit(lane,scope,"",timeoutMs,work,result);
    }
    Job submit(Lane lane,String scope,String taskName,long timeoutMs,Work work,Result result){
        if(timeoutMs<1||timeoutMs>300000)throw new IllegalArgumentException("Invalid model deadline");
        final Job job=new Job(lane,scope,taskName,timeoutMs,result);final Job previous;
        synchronized(latest){previous=latest.put(lane,job);live.add(job);}
        if(previous!=null)previous.cancel("已开始新请求，上一轮已停止",false);
        if(closed){job.cancel("界面已关闭，本次请求已停止",false);return job;}
        try{
            job.timer=deadlines.schedule(()->job.cancel("模型响应超时，已停止等待。可以稍后重试",true),timeoutMs,TimeUnit.MILLISECONDS);
            FutureTask<Void> task=new FutureTask<>(()->{
                try{job.check();Object value=work.run(job);job.check();job.success(value);}
                catch(Exception error){job.failure(error);}
                finally{job.finished();}
                return null;
            });
            job.future=task;
            if(job.reason.get()!=null){task.cancel(true);job.finished();return job;}
            job.executor().execute(task);
            if(job.reason.get()!=null){task.cancel(true);job.executor().remove(task);job.finished();}
        }catch(RejectedExecutionException error){job.cancel("模型请求仍在结束，请稍后再试",false);}
        return job;
    }
    void cancelAll(String message){
        Set<Job> snapshot=new HashSet<>(live);
        synchronized(latest){snapshot.addAll(latest.values());latest.clear();}
        for(Job job:snapshot)job.cancel(message,false);
    }
    void cancel(Lane lane,String task,String message){
        Set<Job> snapshot=new HashSet<>(live);
        synchronized(latest){Job current=latest.get(lane);if(current!=null&&(task==null||task.equals(current.task))){snapshot.add(current);latest.remove(lane);}}
        for(Job job:snapshot)if(job.lane==lane&&(task==null||task.equals(job.task)))job.cancel(message,false);
    }
    @Override public void close(){closed=true;cancelAll("界面已关闭，本次请求已停止");generation.shutdownNow();summary.shutdownNow();background.shutdownNow();tests.shutdownNow();deadlines.shutdownNow();}

    final class Job {
        final Lane lane;final String scope,task;final long deadline;
        private final Result result;
        private final AtomicReference<Stop> reason=new AtomicReference<>();
        private final AtomicReference<HttpURLConnection> connection=new AtomicReference<>();
        private final AtomicBoolean responded=new AtomicBoolean();
        private volatile FutureTask<Void> future;
        private volatile ScheduledFuture<?> timer;
        private Job(Lane lane,String scope,String task,long timeoutMs,Result result){this.lane=lane;this.scope=scope;this.task=task;this.result=result;deadline=System.nanoTime()+TimeUnit.MILLISECONDS.toNanos(timeoutMs);}
        private ThreadPoolExecutor executor(){return lane==Lane.CONNECTION_TEST?tests:lane==Lane.BACKGROUND?background:lane==Lane.SUMMARY?summary:generation;}
        boolean canDeliver(){synchronized(latest){return !closed&&reason.get()==null&&latest.get(lane)==this&&System.nanoTime()<deadline;}}
        void check() throws InterruptedIOException {
            if(reason.get()==null&&System.nanoTime()>=deadline)cancel("模型响应超时，已停止等待。可以稍后重试",true);
            if(!canDeliver()||Thread.currentThread().isInterrupted())throw interrupted();
        }
        private InterruptedIOException interrupted(){Stop stop=reason.get();return stop!=null&&stop.timeout?new SocketTimeoutException(stop.message):new InterruptedIOException(stop==null?"本次请求已停止":stop.message);}
        void attach(HttpURLConnection value) throws InterruptedIOException {
            check();connection.set(value);
            try{check();}catch(InterruptedIOException error){if(connection.compareAndSet(value,null))disconnect(value);throw error;}
        }
        void release(HttpURLConnection value){connection.compareAndSet(value,null);disconnect(value);}
        void cancel(String message,boolean timeout){
            if(!reason.compareAndSet(null,new Stop(message,timeout)))return;
            try{failure(interrupted());}finally{
                FutureTask<Void> task=future;if(task!=null){task.cancel(true);executor().remove(task);}
                disconnect(connection.getAndSet(null));finished();
            }
        }
        private void success(Object value){if(responded.compareAndSet(false,true))result.success(this,value);}
        private void failure(Exception error){if(responded.compareAndSet(false,true))result.failure(this,reason.get()==null?error:interrupted());}
        private void finished(){ScheduledFuture<?> alarm=timer;if(alarm!=null)alarm.cancel(false);live.remove(this);}
    }
}
