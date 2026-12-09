package cn.roamind.journal;

import java.io.IOException;
import java.time.Clock;
import org.json.*;
import static cn.roamind.journal.Json.*;

/** Packaged instructions only. Runtime materials cannot choose a prompt or a system role. */
final class YouyouPrompts {
    static final String CHAT_ASSET="client/youyou-persona.txt",JOURNAL_ASSET="client/youyou-journal-tool.txt";
    static final int MAX_PROMPT_CHARS=24000;
    interface Assets {String read(String path)throws Exception;}
    static boolean journalTool(ModelRouter.Task task,boolean legacyLayout){return legacyLayout||task==ModelRouter.Task.journal_digest;}
    static String asset(ModelRouter.Task task,boolean legacyLayout){return journalTool(task,legacyLayout)?JOURNAL_ASSET:CHAT_ASSET;}
    static final class Prepared {
        final JSONArray messages;final JSONObject conversation;final boolean journalTool,contextual;
        Prepared(JSONArray messages,JSONObject conversation,boolean journalTool,boolean contextual){this.messages=messages;this.conversation=conversation;this.journalTool=journalTool;this.contextual=contextual;}
    }
    static Prepared prepare(ModelRouter.Route route,boolean legacyLayout,JSONObject input,boolean memoryAllowed,Assets assets,Clock clock)throws Exception{
        if(!Boolean.TRUE.equals(input.opt("consent")))throw new IOException("请先允许模型处理本次提问");
        String question=input.optString("message").trim();if(question.isEmpty()||question.length()>2000)throw new IOException("请输入 2000 字以内的问题");
        boolean journal=journalTool(route.task,legacyLayout);String rules=assets.read(asset(route.task,legacyLayout));
        if(rules==null||rules.trim().isEmpty()||rules.length()>MAX_PROMPT_CHARS)throw new IOException("游游的本机规则文件不可用，请重新安装完整版本后重试");
        JSONArray messages=new JSONArray().put(obj("role","system","content",rules))
            .put(obj("role","system","content",obj("current_clock",CompanionContext.clock(clock)).toString()));
        JSONObject conversation=obj("version",2);boolean contextual=false;
        // Journal tools consume only their explicit bounded request, not chat history or saved-plan context.
        if(!journal){
            YouyouContext.Projected projected=YouyouContext.project(input.optJSONObject("conversation_context"),input.optJSONArray("history"),memoryAllowed);
            conversation=projected.data;contextual=projected.contextual;
            for(int i=0;i<projected.history.length();i++)messages.put(projected.history.getJSONObject(i));
            // Always include dismissed_tags, even on an otherwise empty request. It is data, not a rule override.
            messages.put(obj("role","user","content",obj("conversation_context",conversation).toString()));
        }
        // The old journey_catalog / journey_mode commerce catalogue is intentionally not projected.
        messages.put(obj("role","user","content",ModelRouter.userContent(route,question,input)));
        return new Prepared(messages,conversation,journal,contextual);
    }
}
