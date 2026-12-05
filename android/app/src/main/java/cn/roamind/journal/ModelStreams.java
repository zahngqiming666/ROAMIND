package cn.roamind.journal;

import java.io.*;
import java.util.function.Consumer;
import org.json.*;

/** Bounded SSE/NDJSON framing, including multi-line SSE events and UTF-8 reader boundaries. */
final class ModelStreams implements AutoCloseable {
    private final Reader reader;
    private final ModelJobs.Job job;
    private final int lineLimit,eventLimit,totalLimit;
    private final char[] buffer=new char[2048];
    private int offset,available,total,pending=-1;
    private boolean first=true;
    ModelStreams(Reader reader,ModelJobs.Job job){this(reader,job,65536,131072,2*1024*1024);}
    ModelStreams(Reader reader,ModelJobs.Job job,int lineLimit,int eventLimit,int totalLimit){this.reader=reader;this.job=job;this.lineLimit=lineLimit;this.eventLimit=eventLimit;this.totalLimit=totalLimit;}
    private int next() throws IOException {
        if(pending>=0){int value=pending;pending=-1;return value;}
        if(available<0)return -1;
        if(job!=null)job.check();
        while(offset==available){available=reader.read(buffer);offset=0;if(available<0)return -1;if(job!=null)job.check();}
        if(++total>totalLimit)throw new IOException("模型响应超过本轮大小上限，已停止读取");
        return buffer[offset++];
    }
    String line() throws IOException {
        StringBuilder value=new StringBuilder();int c;
        while((c=next())>=0){
            if(first){first=false;if(c==0xfeff)continue;}
            if(c=='\n')return value.toString();
            if(c=='\r'){int after=next();if(after!='\n')pending=after;return value.toString();}
            if(value.length()>=lineLimit)throw new IOException("模型响应单段过长，已停止读取");value.append((char)c);
        }
        return value.length()==0?null:value.toString();
    }
    String event() throws IOException {
        StringBuilder data=new StringBuilder();boolean seen=false;String line;
        while((line=line())!=null){
            if(line.isEmpty()){if(seen)return data.toString();continue;}
            if(line.charAt(0)==':')continue;
            int colon=line.indexOf(':');String field=colon<0?line:line.substring(0,colon);
            if(!field.equals("data"))continue;
            String value=colon<0?"":line.substring(colon+1);if(value.startsWith(" "))value=value.substring(1);
            if(data.length()+value.length()+(seen?1:0)>eventLimit)throw new IOException("模型响应事件过长，已停止读取");
            if(seen)data.append('\n');data.append(value);seen=true;
        }
        return seen?data.toString():null;
    }
    static String readAll(Reader reader,ModelJobs.Job job,int limit) throws IOException {
        try(Reader source=reader){StringBuilder result=new StringBuilder();char[] chunk=new char[1024];int n;while(true){if(job!=null)job.check();n=source.read(chunk);if(n<0)return result.toString();if(result.length()+n>limit)throw new IOException("响应过长");result.append(chunk,0,n);}}
    }
    static void requireCompleteReason(String reason) throws IOException {
        if("stop".equals(reason))return;
        if(reason==null||reason.isEmpty())throw new IOException("供应商未给出完整结束标记，已收到的内容保留，可重试");
        if(reason.equals("length"))throw new IOException("回复达到本轮长度上限，尚未完整生成。已收到的内容保留，可分段继续");
        if(reason.equals("content_filter"))throw new IOException("供应商未完成这轮回复，请调整问题后重试");
        if(reason.equals("tool_calls"))throw new IOException("模型请求了当前未启用的工具，本轮回复尚未完成");
        throw new IOException("供应商提前终止了这轮回复，已收到的内容保留，可重试");
    }
    static String completion(Reader reader,ModelJobs.Job job,Consumer<String> delta)throws Exception{
        try(ModelStreams stream=new ModelStreams(reader,job)){
            String data,finish="";int count=0;
            while((data=stream.event())!=null){
                if(job!=null)job.check();
                if(data.equals("[DONE]")){
                    requireCompleteReason(finish);
                    if(count==0)throw new IOException("模型没有返回可显示的答复，请重试");
                    return finish;
                }
                if(data.trim().isEmpty())continue;
                JSONObject event=new JSONObject(data);if(event.has("error"))throw new IOException("供应商生成失败，已收到的内容保留");
                JSONArray choices=event.optJSONArray("choices");if(choices==null||choices.length()==0)continue;
                JSONObject choice=choices.getJSONObject(0),part=choice.optJSONObject("delta");
                if(part!=null&&part.opt("content") instanceof String){
                    String text=part.getString("content");count+=text.length();
                    if(count>36000)throw new IOException("生成超过本轮大小上限，已收到的内容保留，可分段继续");
                    if(!text.isEmpty())delta.accept(text);
                }
                if(choice.opt("finish_reason") instanceof String){finish=choice.getString("finish_reason");requireCompleteReason(finish);}
            }
        }
        throw new IOException("连接提前结束，回复尚未完成。已收到的内容保留，可重试");
    }
    @Override public void close()throws IOException{reader.close();}
}
