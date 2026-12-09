package cn.roamind.journal;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import org.json.*;

final class CompanionTransport {
    interface Delta { void append(String text); }

    Object request(Gateway gateway, String method, String path, JSONObject data) throws Exception {
        return request(gateway,method,path,data,null,null);
    }
    Object request(Gateway gateway,String method,String path,JSONObject data,ModelJobs.Job job,String operation)throws Exception{
        URI uri = new URI(path);
        String entry = uri.getPath();
        boolean allowed = method.equals("GET") && (entry.equals("/companion/settings") || entry.equals("/companion/history") || entry.equals("/ai/conversations") || entry.matches("/(?:ai/conversations|moments)/[a-zA-Z0-9_-]+"))
            || method.equals("PUT") && entry.equals("/companion/settings")
            || method.equals("POST") && entry.matches("/(?:companion/connection|companion/journal-layout|companion/journal-digest|ai/conversations|ai/dialogue)")
            || method.equals("PATCH") && entry.matches("/ai/conversations/[a-zA-Z0-9_-]+/consent")
            || method.equals("DELETE") && entry.matches("/ai/conversations/[a-zA-Z0-9_-]+");
        if (!allowed || uri.isAbsolute() || uri.getRawAuthority()!=null || uri.getFragment()!=null || gateway.token.isEmpty())
            throw new IOException("请先连接个人账号。");
        if(data!=null && data.has("api_key")){
            URI server=new URI(gateway.base);
            if(!"https".equals(server.getScheme()) && !"127.0.0.1".equals(server.getHost()) && !"localhost".equals(server.getHost()))
                throw new IOException("保存密钥需要 HTTPS 或本机回环连接。");
        }
        if(job==null)return gateway.call(path,method,data,null);
        job.check();HttpURLConnection connection=gateway.connect(path,method);
        try{
            job.attach(connection);connection.setReadTimeout(entry.equals("/companion/connection")?15000:45000);
            if(data!=null){
                connection.setDoOutput(true);connection.setRequestProperty("Content-Type","application/json; charset=utf-8");
                connection.setRequestProperty("Idempotency-Key",operation==null||operation.isEmpty()?Json.uuid():operation);
                try(OutputStream out=connection.getOutputStream()){out.write(data.toString().getBytes(StandardCharsets.UTF_8));}
            }
            int status=connection.getResponseCode();InputStream input=status>=200&&status<300?connection.getInputStream():connection.getErrorStream();
            String text=input==null?"":ModelStreams.readAll(new InputStreamReader(input,StandardCharsets.UTF_8),job,262144);
            JSONObject body;try{body=new JSONObject(text);}catch(JSONException error){throw new IOException("服务未返回有效答复（HTTP "+status+"），请重试");}
            if(status<200||status>=300)throw new IOException("HTTP "+status+" · "+Json.val(body.optJSONObject("error"),"message"));
            if(body.has("finish_reason"))ModelStreams.requireCompleteReason(body.optString("finish_reason",""));return body;
        }finally{job.release(connection);}
    }

    JSONObject stream(Gateway gateway, JSONObject data, String turn,ModelJobs.Job job,Delta delta) throws Exception {
        if(gateway.token.isEmpty() || !turn.matches("[a-zA-Z0-9_-]{8,128}"))throw new IOException("会话无效");
        job.check();
        HttpURLConnection connection=gateway.connect("/companion/stream","POST");
        try {
            job.attach(connection);
            connection.setDoOutput(true);
            connection.setReadTimeout(45000);
            connection.setRequestProperty("Content-Type","application/json");
            connection.setRequestProperty("Idempotency-Key",turn);
            try(OutputStream out=connection.getOutputStream()){out.write(data.toString().getBytes(StandardCharsets.UTF_8));}
            int status=connection.getResponseCode();
            if(status<200||status>=300){
                if(status==503)throw new IOException("模型尚未接通。请到模型设置保存密钥并测试连接。");
                if(status==429)throw new IOException("调用次数已达限制，请稍后再试。");
                throw new IOException("模型请求失败（HTTP "+status+"），可在模型设置检查连接。");
            }
            try(ModelStreams reader=new ModelStreams(new InputStreamReader(connection.getInputStream(),StandardCharsets.UTF_8),job)){
                String line;
                while((line=reader.line())!=null){
                    job.check();
                    if(line.trim().isEmpty())continue;
                    JSONObject item=new JSONObject(line);
                    if(item.has("error"))throw new IOException("本轮生成中断，可以重试。");
                    if(item.has("delta"))delta.append(item.getString("delta"));
                    if(item.optBoolean("done")){if(item.has("finish_reason"))ModelStreams.requireCompleteReason(item.optString("finish_reason",""));return item;}
                }
            }
            throw new IOException("连接提前结束");
        }finally{job.release(connection);}
    }
}
