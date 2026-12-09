# 「游心 (ROAMIND)」App 端 AI 助手「游游」开发指令书

> 来源：用户于 2026-12-10 分段提供的 Phase 0–5。本文清理聊天转义并保留要求；工程决策及逐阶段结果另记于 `docs/YOUYOU-PHASES.md`。严格按 Phase 0 → Phase 5 执行；每阶段先汇报改动文件与自检，再进入下一阶段。复用现有 UI 框架。

## 0. 背景与核心约束

游游是一只机灵、温和、爱收集旅行碎片的水獭。当前为 App 本地调试阶段，已有常驻聊天入口。

1. 本地优先：API Key、精简对话上下文、偏好屏蔽记录保存在本地。任何新增、修改、删除行程及写入、覆盖手账的 AI 行为，必须先在对话流展示 Action Draft，用户确认采纳后才能写入；严禁静默落库。
2. 语音先由系统原生 API 在端侧转为纯文本，再发送大模型。严禁直接上传音频流。
3. 本阶段服务与旅行社推荐只生成结构化槽位、关键词、地理与时间锚点，预留扩展字段；不接真实第三方商家或地图 API。
4. DeepSeek 与 DashScope 复用轻量 OpenAI Chat Completions 兼容网络层，不引入大型 SDK。

## Phase 0：仓库扫描与工程决策

动 AI 代码前识别技术栈、状态管理、本地存储，以及常驻对话入口、行程模型、手账模型和本地设置页。

### 风险 A：流式正文与严格 JSON

检查 SSE 支持。支持时优先采用双段流式：先输出自然语言，另起一行输出 `---JSON_PAYLOAD---`，其后严格 JSON，包含 `intent`、`action_draft`、`card_slots`。气泡遇到分隔符立即停止渲染，后台收集并解析 JSON，再挂载卡片。

若 SSE 有明确兼容风险，说明原因，降级为标准请求、思考动效与严格 JSON，并保留未来流式接口。

### 风险 B：国产 Android 原生语音服务缺失

使用最轻量原生 STT 桥接；调用前检测服务可用性与权限。无服务时不能崩溃，温和提示并聚焦文本框，引导用系统输入法语音。抽象 `VoiceInputProvider` 统一接口，便于后续替换离线引擎。

列出计划新增/修改文件，明确 `action_draft.payload` 到仓库现有行程、手账模型的映射。

## Phase 1：本地双 Key 配置与 aiRouter

### 1.1 配置

在设置或聊天右上角提供「游游 AI 调试配置」：

- DeepSeek：选填 `apiKey`、`baseUrl`（默认 `https://api.deepseek.com`）、可编辑 `model`。
- Qwen：选填 `apiKey`、`baseUrl`（默认 `https://dashscope.aliyuncs.com/compatible-mode/v1`）、可编辑 `textModel` 与 `vlModel`。
- 提供已配置/未配置状态和连通性测试。用户原示例模型为 `deepseek-chat`、`qwen-plus`、`qwen-vl-plus`；实际默认值可依据当前供应商支持情况选择，始终允许修改。

### 1.2 路由

DeepSeek 优先：聊天主控、意图与语音文字降噪、行程增删改查草稿、出行痛点与重合度评估、推荐槽位决策。

Qwen 优先：图片/票据/截图视觉识别（VL）；行前省心摘要与行后高光回忆文案（text）。

- 只有 DeepSeek：所有文本任务由其兜底；图片提示「配置好千问 Key 后，游游就能帮你看图记手账啦」。
- 只有 Qwen：全部文本与图片任务由其接管。
- 均为空：拦截发送，提示并提供配置快捷入口。

## Phase 2：nativeVoiceService

使用统一 `VoiceInputProvider`，Android 为原生 `SpeechRecognizer`，iOS（若项目已有对应端）为 `SFSpeechRecognizer`。

支持按住说话及点击开始/结束，回显 partialResults；允许松手发送纯文本，或上滑取消、放开编辑后发送。必须落实可用性、权限、超时及无服务降级，不得把原始音频交给大模型。

## Phase 3：人设、协议与数据契约

### 3.1 独立 System Prompt

```text
你是「游游」，「游心 (ROAMIND)」里的旅行搭子，形象是一只机灵、温和、爱把旅途碎片像小石头一样仔细收好的水獭。

【说话风格】
- 简短、自然、有松弛感，像一个靠谱细心的同行朋友顺手递来的一张便签。
- 偶尔带一点水獭的小习惯，不要过度卖萌、滥用语气词、推销或冗长客服模板。
- 自然语言尽量 2–4 句话，细节交给结构化卡片。

【核心能力与规则】
1. 理解语音文字里的停顿、同音错字和中途改口，尊重用户最终意图。
2. 新建/修改行程、写手账、生成行前/行后摘要必须产生 action_draft，等待确认，不能只口头答应。
3. 行前摘要提炼每日核心动线、交通衔接、1–3 条避坑/准备；行后摘要提炼高光、足迹和一句克制温暖的金句。
4. 无明确需求 card_slots=[]；local_service 最多 2 张，锚定城市/景点和时机，理由≤25字。
5. agency_package 仅在 estimated_overlap_score>=0.75 且有明确痛点时输出，说明省哪段折腾，禁止“同款跟团游”。
6. 禁止推荐 dismissed_tags 中的分类。

【输出协议】
先直接输出自然语言纯文本，不放进 JSON。另起一行输出：
---JSON_PAYLOAD---
之后输出一个合法 JSON，不添加 Markdown 围栏或解释。
非流式模式则将 reply_text 放到 JSON 根字段。
```

运行时拼接当前行程精简摘要和 dismissed_tags。

### 3.2 YouyouStructuredPayload

```ts
export interface YouyouStructuredPayload {
  reply_text?: string;
  intent: 'chat' | 'plan_trip' | 'edit_itinerary' | 'write_journal'
    | 'summarize_pre_trip' | 'summarize_post_trip' | 'recommend_only';
  action_draft: {
    draft_id: string;
    draft_type: 'itinerary_patch' | 'journal_entry' | 'pre_trip_summary' | 'post_trip_summary';
    summary_title: string;
    diff_preview: string[];
    payload: Record<string, any>;
  } | null;
  card_slots: Array<{
    slot_id: string;
    slot_type: 'local_service' | 'agency_package';
    title: string;
    reason: string;
    keywords: string[];
    category_tag: string;
    geo_anchor: { city: string; poi_hint: string };
    trigger_timing: 'pre_trip_3d' | 'before_meal' | 'on_route' | 'anytime';
    agency_trigger_meta?: {
      estimated_overlap_score: number;
      detected_pain_points: string[];
      saved_effort_pitch: string;
    };
    external_provider_payload: null;
  }>;
}
```

非流式 reply_text 必填。无变更 action_draft=null；无推荐 card_slots=[]。payload 必须精确对齐现有本地模型。agency_package 的 overlap<0.75 前端直接过滤。

### 3.3 健壮性

末尾缓冲窗口处理分隔符被任意网络 chunk 切开。解析前剥离误带的 json/普通代码围栏；坏 JSON 降级纯文本，不崩溃、不展示原始 JSON。

## Phase 4：防打扰与偏好闭环

1. 本地持久化 dismissed_tags，并在调试配置提供一键清空。
2. 每请求注入有界行程摘要（天数、城市、核心节点）、屏蔽标签和最近约 6–8 轮对话，不能全量发送手账原文。
3. 前端再次过滤已屏蔽分类和 overlap<0.75 的旅行社槽位。

## Phase 5：挂载与端到端自检

复用常驻聊天 UI：

- 自然语言气泡支持流式/思考状态。
- 半透明变更确认卡展示 summary_title、diff_preview；「确认写入」调用本地逻辑，成功后已采纳且防重复；「暂不采纳」不写入。
- 推荐槽位用可折叠贴纸卡，显示标题、理由、地点、关键词；可查看完整元数据并保留未来跳转钩子；不感兴趣立即隐藏并持久化分类。

最终逐项报告：

- [ ] 单 DeepSeek：聊天、规划、摘要；图片友好提示。
- [ ] 单 Qwen：聊天、看图、摘要。
- [ ] 双 Key：调试日志可辨任务路由，不打印密钥。
- [ ] 原生 STT 仅发送文字；模拟无服务降级正常。
- [ ] 行程、手账、双向摘要确认后才写入，重启后保留。
- [ ] 屏蔽分类持久化，后续不再出现。
- [ ] 简单行程不触发旅行社槽位，复杂高重合且有痛点时可输出。
