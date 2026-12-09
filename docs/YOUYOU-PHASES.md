# 游游 AI：逐阶段实施记录

规范：[YOUYOU_AI_DEV_SPEC.md](../YOUYOU_AI_DEV_SPEC.md)。时间：2026-12-10（Asia/Shanghai）。本文件只记录已完成阶段与明确待做项，不把合成测试写成真实供应商/真机验收。

## Phase 0 — 完成

### 仓库摸底

| 范围 | 现有实现 |
|---|---|
| App | Java 原生 Android（minSdk29、target36）+ 打包的本地 WebView HTML/JS/CSS；没有 iOS App target |
| 页面/状态 | `android/client/youxin.js`、`client.js` 和 `mobile-review/*` 普通 JS 模块及浏览器事件；不引入另一个 UI 框架 |
| 书籍/行程 | `mobile-review/book.js` 的 JourneyBooks；localStorage 每书独立保存 |
| 行程契约 | `mobile-review/itinerary-model.js`；days{id,title} 与 entries{id,dayId,kind,refId,title,time,place,note,leg} |
| 手账契约 | book.pages[]，含 title/text/place/date、momentId/sourceMoment、layout/mediaPlacement、notes/stickers/materials |
| 原始媒体 | `mobile-review/app.js` IndexedDB `roamind.light-review.media.v1` 的 clips |
| 本地模型 | `DeviceCompanion.java`，Key 由 `Session`/Android Keystore 加密后存在 SharedPreferences，前端只取 has_key |
| 原生 STT | `SpeechInput.java` + `SpeechInputSession.java`；已有权限、超时、取消及页面/账号生命周期保护 |

### 工程决定

采用双段流式。`ModelStreams.completion` 已按 SSE 接收 `delta.content` 并检查结束原因，`ClientActivity` 经 `youXinDelta` 到现有气泡；只增加内容协议解析，不重写网络框架。分隔符尾部保留、JSON 校验和卡片挂载在 JS 层完成。

现有普通系统识别器即使设置 PREFER_OFFLINE 仍可能联网。新版本仅在可验证的 on-device 引擎存在时启动；无能力时聚焦文字输入。当前工程没有 iOS target，不添加无法构建的 iOS 空壳。

本轮配置、上下文与屏蔽标签全部本地。原账号网关能力继续属于既有服务代码，App 游游入口不再因登录服务器而把 Key 保存到服务器。

### Action Draft 本地映射

| 草稿类型 | payload 约定 | 确认后的目标 |
|---|---|---|
| itinerary_patch | operation=create/update/delete；更新/删除必须 target_id；创建/更新必须 plan{title,startDate,destinations,itinerary{days,entries}}；创建不允许 target_id，删除不允许 plan | 复用 ItineraryModel.validate，经 JourneyBooks.commitAction 写入。更新比较本地行程指纹并保留最新手账页、真实 routes/services；删除比较整书指纹并明确删除整本与关联书页 |
| journal_entry | operation=create/append/replace_page；追加/替换必须 journal_id；替换必须 page_id；entry{title,text,place,date,moment_ids} 与 entries[1..4] 二选一；replace_page 仅允许一项 | 原书 pages 增/改单页或新建 1–4 页手账。moment_ids 仅来自本次明确授权；空数组允许纯文字页。原片刻不改，sourceMoment/audioSource 保留原文与元数据；页面只用固定 compilationLayout，不接受模型自由 pages、坐标、贴纸或素材 URI |
| pre_trip_summary | target_id；summary{title,items,tips} | 原书独立 aiSummaries.pre 字段，不覆盖原行程或正文 |
| post_trip_summary | target_id；summary{title,items,quote} | 原书独立 aiSummaries.post 字段，不覆盖原行程或正文 |

每个草稿绑定当前账号、会话、当前轮次与源数据 SHA-256 指纹，先显示再采纳；scope 只存有限 ID、指纹和短标题，不存整书、原片刻或 media/base64。行前摘要比较行程及原行前摘要指纹；行后摘要比较整书及原行后摘要指纹，正文修改会使旧行后草稿失效。模型不能指定底层存储键或调用任意函数。

适配 API 为 `YouyouDrafts.currentOwner()`、`setContext({session})`、异步 `capture({session,turnId,bookId,momentIds})`、`prepare(action,scope)`、`accept(record)`、`decline(record)`、`status(record)`。`owner` 可省略，默认绑定本机账号和来源；若显式传入，必须使用 `currentOwner()` 返回值。`capture`/`prepare`/`decline` 不写业务数据。返回记录为不可变克隆，可 JSON 保存后恢复；重开历史会话先 `setContext({session})`，离开时 `setContext({})`。取消后应保存 `decline` 返回的 `declined:true` 记录。`status` 返回 pending/applying/applied/declined/unavailable；只有用户明确点击确认时调用 `accept`。

本机单 WebView 写入边界使用 before-image 事务记录，书籍数据、删除墓碑（删除时）与独立采纳回执共用一个提交点；提交前不更新内存，失败回退，回退失败阻止后续相关写入，启动先恢复。回执不放在手账键前缀中，避免被备份误认成书籍。幂等 ID 由账号、会话、轮次与 draft_id 绑定；刷新后重复确认不会重复创建，已删除产物也不会因旧回执复活。同 ID 不同 payload 拒绝，模型的 summary_title/diff_preview 不作为可信展示；本地重算删除整本、删改天数/安排和具体变化。

字段边界：计划标题最多 60 字，目的地 0–32 项，days 1–128 项、entries 0–128 项；条目 kind 仅 activity/route/service，activity 不得带商家引用，route/service 必须引用原行程已有真实 ID。每个手账 entry 标题最多 80 字、正文最多 8192 字、moment_ids 0–32 项且不重复。来源列表最多 128 条。所有字段采用白名单，未知目标/页/片刻、重复 ID、原型污染键、getter、非 JSON 数据和模型自由布局一律拒绝。

独立聊天提示源为 `android/client/youyou-persona.txt`，其中 payload 与本表及本地 validator 对齐。`journal-layout` 和 `journal_digest` 是既有只读工具，使用 `youyou-journal-tool.txt`，仍返回各调用方指定的纯 JSON（排版 `{theme,opening,rhythm}` 或片刻提炼 `{pages:[...]}`），不进入聊天双段协议。`background` 只决定任务槽，不决定输出协议。运行时资料不能替换这两个打包的 system asset；日期时区仍来自原生 `current_clock`。

### 文件计划与自检

- Phase1：DeviceCompanion、ModelRouter、ModelJobs、ClientActivity；新增 ai-router、youyou-settings，并复用现有设置面板。
- Phase2：VoiceInputProvider、SpeechInput/Session、youxin-voice。
- Phase3：独立 prompt、youyou-protocol、youyou-drafts 与 JourneyBooks 适配。
- Phase4：youyou-context、设置中的清空屏蔽入口。
- Phase5：youxin.js 的气泡/草稿/槽位挂载、图片输入、阶段与端到端测试。

已核对源码、关键存储和写入 API。已确认现有单 Key 切换会丢失另一家的配置引用，以及所有生成共用一个任务槽会让后台整理取消聊天；Phase1 修复这两项。

## Phase 1 — 完成

新增 `ModelRouter.java`、`DeviceModelSettings.java`、`android/client/ai-router.js`、`youyou-settings.js/.css`，修改 `DeviceCompanion`、`ModelJobs`、`ClientActivity`、现有聊天与构建打包入口。Key 按两供应商独立加密，旧单 Key 原密文迁移；视图只回传 has_key，空值保留、单项移除、配置失败原子回退。

文本主控/规划优先 DeepSeek；摘要优先 Qwen text；图片只用 Qwen VL。首选未配 Key 时文本降级另一家；网络报错不偷偷换供应商重发。无 Key 在前端拦截，有配置入口。前台、人工整理、自动后台和连通测试四个任务槽互不抢占。

默认模型依据 2026-12-10 查验的供应商文档采用 deepseek-flash / qwen-plus / qwen3-vl-plus，均可手工修改：

- [DeepSeek 官方接入文档](https://api-docs.deepseek.com/)
- [Qwen OpenAI 兼容接口](https://www.alibabacloud.com/help/en/model-studio/qwen-api-via-openai-chat-completions)

验证：原生路由/凭据/隔离14项、既有SSE/取消20项、前端路由7项、真实设置组件5组、实际聊天入口路由6组全部通过。聊天回归17次合成请求与17条生产 aiRouter 路由日志一一对应，没有页面异常或外部 HTTP 请求。无真实 Key/供应商调用，不将合成结果写成供应商连通验收。

原生全部55个Java源文件在此阶段完整编译通过。最终APK仍将在全部Phase完成后从最终代码构建。

## Phase 2 — 完成

新增原生 `VoiceInputProvider`、`AndroidOnDeviceVoiceInputProvider` 以及前端 `voice-input-provider.js`、`youyou-voice.css`；修改 `SpeechInput/Session`、`youxin-voice.js`，在打包入口挂载并更新端侧提示。

只允许可验证的 Android on-device 引擎；API29/30、没有端侧引擎或能力检查失败时不申请录音权限、不创建普通识别器，切回文字并保留草稿。权限授权后、开始前复查能力。原生及桥均有超时，取消、页面退出、后台与晚到结果不复活旧会话。

交互支持按住说话/松手编辑、上滑取消以及独立的44px点击开始/结束按钮；partial 回显，最终文字先回填草稿，用户确认发送才进入模型。没有音频上传路径。

自检：29项原生纯Java场景、18组实际页面合成语音桥测试全部通过；320px控件无横向溢出、页面异常0；57个Java源完整编译通过，根分支合并后的staged脚本语法检查通过。未宣称真机麦克风、OEM引擎或转写准确率验收。仓库没有iOS目标，未添加不能构建的iOS空壳。

## Phase 3 — 完成

新增独立 `youyou-persona.txt` / `youyou-journal-tool.txt`、原生 `YouyouPrompts`，以及 `youyou-protocol.js`、`youyou-drafts.js`；扩展 JourneyBooks 的权威快照、事务写入与采纳回执，并在打包入口注册。旧商家目录不再注入新聊天；只读手账工具继续返回各自的纯 JSON，用户在既有编辑器审阅后手动保存。

双段协议支持任意网络分块、Unicode、误带围栏、JSON-only、漏分隔符、BOM 和错误对象/数组；结构化内容不会在中途或最终回复露出。取消/截断不生成可采纳草稿。intent 与 draft_type/operation 交叉校验，损坏 JSON 保留自然语言。推荐槽位实施字段、数量、地理时机、25字理由、痛点与0.75阈值校验；同城接送不自动包装成旅行社方案。

所有业务变更采用本地重算预览、来源指纹、账号/会话绑定、确认后事务提交。数据与回执共用提交点，重复确认/重启不会重复创建；存储失败回退，回退失败启动恢复。手账页使用已验证的固定文字/媒体/音频区域，模型不能指定自由坐标。

自检：原生prompt与SSE11项、前端协议30项、确认写入21项全部通过；受影响片刻管理/编排/画布25项通过。确认层涵盖13个逐写故障点、启动恢复、并发、刷新幂等、撤回、目标与素材变化；根分支重跑协议30项/适配21项通过，staged资产与脚本组装成功、无冲突标记。原生58个Java源编译通过。独立审查发现的中途JSON泄露和否定需求误触发均已修复并回归。

扩大检查中发现13项原有测试夹具/旧文案失败，已对比6660f51原文件证明同名失败一致；没有将其写为全仓测试通过。后续阶段仅修复与实际交付相关的具体问题。

## Phase 4 — 完成

新增前端 `youyou-context.js`、`youyou-request.js` 和原生 `YouyouContext.java`；修改 `YouyouPrompts`、`DeviceCompanion`、设置清空屏蔽入口与打包注册。屏蔽标签与对话历史按当前账号隔离保存在本机，读写失败不会悄悄覆盖旧记录。历史最多20段、每段40条，完整确认草稿保持三重指纹校验；加载历史不改变当前草稿会话。历史不保存Key、原始协议内容、图片base64或整份来源快照。

每轮请求只组装明确选择的行程/手账摘要、最多8条本人片刻、当前屏蔽标签，以及最近最多16条、合计6000字的有效对话。行程限制16天/32节点，手账限制8页摘要；总资料预算24000个UTF-16单元。原生独立复核授权、所选ID、类型与预算，所有截断明确标为不完整；不完整计划不能生成覆盖原计划的可确认草稿。

请求先捕获来源版本，再同步组装最终摘要；生成结束后重新读取屏蔽偏好。取消、损坏响应、账号切换不创建可写草稿。推荐只使用该轮之前的用户需求作为依据，模型自己写出的痛点不能充当推荐依据。旧书页引用来源与槽位文字也纳入归属和敏感数据检查。

自检：前端context/history21项、只读请求10项、原生context20项、实际prompt/SSE12项全部通过；59个Java源完整编译通过。独立审查验证旧页来源隔离、敏感槽位过滤、历史草稿无损恢复、账号切换与配额失败不覆盖。原有13项及全量回归再发现的7项旧测试夹具问题均已修复，相关定向回归通过；最终全仓结果在Phase5与桌面模块完成后记录。

## Phase 5 — 完成

现有 `android/client/youxin.js` 常驻入口已接通 `YouyouRequest → aiRouter → YouyouProtocol`，自然语言逐段显示，资料选择、图片附件、历史、确认卡与槽位在原界面内扩展。新增 `youyou-cards.js/.css`、`youyou-images.js`、`youyou-chat.css`，更新打包入口、上下文历史元数据和前导思考标签处理。模型输出只能生成待审草稿，确认前业务数据不变化；取消/退出/换账号不会让晚到结果写入。

资料由用户明确选中自己的行程/手账与关联片刻。图片仅在当前草稿内保存并压缩重编码，最多4张、总计6MiB，不进入本地聊天历史；新需求入口会清理上一份未发附件与资料选择。确认卡显示本地重新计算的完整变化，双击只写入一次，已写入后历史保存失败只重试历史。推荐槽位再次读取最新屏蔽偏好，调试元数据默认折叠。

实际 staged 页面合成端到端14组通过（28次原生模拟请求与28条元数据路由日志对应），另1组覆盖320px及844×390横屏附件/资料展开组合。确认卡实际浏览器15组、图片18组、语音23组、头像生命周期6组通过；页面异常均为0。附件解码测试确认17个临时URL全部释放，没有外部HTTP或附件持久化。协议35项、上下文22项、请求10项和确认写入21项均包含在全仓 **1357/1357** 单元测试中（失败0、跳过0）。

修复了回归中发现的外部新需求残留旧附件、停止记录重开被误标为失败、短横屏授权栏被挤出，以及兼容接口前导 `<think>` 内容露出问题。已在实际生产脚本与样式上复测。

这些结果验证本地逻辑、当前生产前端和模拟原生边界；本轮没有用户真实Key，也没有连接Android真机/模拟器，不能据此宣称供应商连通性、设备麦克风或国产ROM验收。真实供应商连通性可在设置页使用“连通性测试”检查。

## 后续模块

游游AI Phase0–5完成。接下来严格按 `DESKTOP_WIDGETS_BANLEME_SPEC.md` 的 Module1→3 开发，全部完成、最终验证后再合并main与本地出包。

