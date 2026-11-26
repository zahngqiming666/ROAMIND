# 游心历史工程审计

## 采用的基线

新版继承 2026-11-07 的 `new-chat-3/work/youxin-platform-v1.5.1`。这个目录的包版本仍为 1.5.1，不能只按包名判断先后。早期审计副本只有 15 个原生页面，tab 包含首页、发现、行程、客服和我的。11 月 7 日工作树有 27 个原生页面、独立 Journey/Moment、0019 号对话迁移以及原生私有媒体与离线实现。11 月 5 日源码评审关于「尚无独立旅程」的结论仅适用于早期版本。

核查了当前机器可读的系统盘用户项目目录、桌面、下载、文档及 Codex 历史空间，并在 E 盘检索游心、ROAMIND、Youxin、项目配置和 Git HEAD。部分系统保护目录及其他项目内缓存拒绝读取。以下结果仅覆盖可读范围。历史候选树中未找到包含对象和分支引用的原始 Git 仓库；不能据此断言历史远端不存在。原目录保留。

| 本地材料 | 核验内容 |
|---|---|
| Documents/Codex/2026-11-05/new-chat/work/source-review/youxin-platform-v1.5.1 | 早期静态审计副本，含 Drizzle、Web、原生小程序、交易服务及测试。 |
| Documents/Codex/2026-11-05/new-chat/outputs/游心下一阶段分批开发提示词.md | 增量规划、默认私密、共同旅程、分享、Copy Journey、离线队列。 |
| Documents/Codex/2026-11-05/new-chat-3/work/youxin-platform-v1.5.1 | 11 月 7 日主基线。核对服务端、20 个连续编号 SQL 文件、原生页面、Web 模型、测试和 67 份次阶段 Markdown 资料。 |
| Documents/Codex/2026-11-05/new-chat-3/outputs | 完整源码 ZIP、回忆与旅程截图、交互录屏、白色应用版、播放器、纸张和头像缓存修订。历史演示截图没有充当新版截图。 |
| Desktop/youxin-platform-v1.5.1 | 次候选目录，可读列表缺少完整服务端和测试；没有将其覆盖到主工作树。 |
| Downloads/游心_ROAMIND_项目完整介绍_2026.pdf | 读取 19 页产品介绍。第 5 页明确四个入口，第 13 页列出选择性分享和离线 HTML，第 14 页列出闭环，第 16 页说明信任边界。 |
| Desktop/灵罗集团/个人/全品牌VI系统包/VI系统/游心/Youxin-VI | 原始图形、字标、颜色、图标、应用延展。tokens 明确标注是 11 月 1 日 VI 提案。 |
| Desktop/灵罗集团/游心 | 四张 11 月 5 日图像素材。 |
| 已知 `youxin-platform-v1.5.1-source.zip`、指定「指导思想与提示词写作母版」 | 在本次可读位置没有核实到同名文件；有上面列出的已解压源码、阶段完整源码包、规划和新版截图可交叉核验。 |

## 源码与实际行为

| 已核对模块 | 旧实现证据 | 新版处理 |
|---|---|---|
| 旅行手账及片刻 | server/journey-core.js、journeys.js、journey-gallery.js；miniprogram/utils/journeys.js；真实发生时间、时区、日期精度、默认私密 | 保留独立领域与历史数据。首次打开且未登录可写本机手记、恢复草稿。 |
| 私有媒体与同步 | journey-media.js、journey-sync.js；小程序持久文件、按作者缓存、操作 ID、附件单独重试；声音原来强制地点或备注，现场录音还校验人物 | 保留所有权及同步控制，取消声音的附加信息必填。 |
| 共同旅行 | journey-collaboration.js、对应成员授权迁移及撤权测试 | 继续依赖服务端授权、作者与合作范围。 |
| 分享与复制 | journey-sharing.js、journey-share-http.js、journey-copy.js、离线 HTML 与作者撤销路径 | 沿用隐私裁剪、拒绝越权读取和计划来源关系；离线副本不可远程撤回。 |
| 回忆与导出 | journey-memory.js、journey-export.js、journey-zip.js；原生搜索、年度、通知同意、本人导出页 | 保留有来源的整理稿、搜索、真实文件下载。 |
| Travel 与地脉 | tours.js、services.js、payment-routes.js、aftercare.js、platform.js、operations.js | 保留报价、库存、预约、支付、退款与履约主链，使用同一份交易存储。 |
| 伙伴对话 | dialogue.js、domestic-model.js、model-adapter.js、journey-dialogue.js | 继承会话与旅程关联。外部模型调用须有配置与实测证据。 |
| 视觉与入口 | 旧版四胶囊入口外加记录按钮；记录抽屉、纸张标签、画布、内联播放器、黑白双主题 | 按最新截图改为左侧回忆/跟团/游心服务胶囊，右侧独立记录；记录内左侧输入胶囊与发送键、右侧独立关闭。 |
| 旧后台与第三方依赖 | 运营工作流、供应商、环境配置、Worker/D1 与 SQLite 支持；真实微信登录需服务端 code2Session 凭据 | 旧测试及截图不能代替本版租户验收、真实模型、支付或真机验证。 |

## 本轮回归证据

对 `tests/*native*.test.mjs`、`profile-avatar-client.test.mjs` 、`contracts.test.mjs` 和伙伴检索套件 使用 Node 24 运行，291 项通过、0 项失败。加入 JPEG 导入候选后，扩大到原生、媒体与回忆等 382 项测试，全数通过。包括首次离线写入、草稿恢复、重启读取、装载账号后隔离，以及历史测试中的协作撤权、离线附件和导出场景。原生编译、IDE 项目打开、自动化 AppID 拒绝的具体边界见同目录交付说明。第三方联通及完整测试汇总以根目录验收报告为准。

