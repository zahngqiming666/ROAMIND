# 游心第二阶段实施计划

**Goal:** 完成 Journey → Moment → Memory → Share → Copy → Travel → Service → Record 闭环并重做双端体验。

**Architecture:** 保留统一 API、事务、交易和 SQLite/D1；建立独立 Journey 领域，Web 新模块 + 原生小程序同步能力。新增纯时间/内容模型由脚本同步两端。

**Tech Stack:** Node 24.22+、ES modules、SQLite/D1、Drizzle、WXML/WXSS、原 Vinext 部署壳。

**Spec:** REQUIREMENTS.md 与 DESIGN.md；用户当前授权覆盖原文禁止重写的实现约束，功能及隐私要求不变。

## 全局执行约束

严格 0→10，一次一个主批次；同批可并行分工。先写有意义的行为测试，观察失败，再实现并验证。每批记录真实文件、接口、证据、缺口后进入下批。只追加迁移，不自动发布、不创建收费资源、不发起真实付款或通知。

## Review focus

账号切换时草稿/媒体隔离；异步撤权与旧幂等响应；旅程删除后作者原文存续；分享隐藏信息是否仍出现在 JSON/媒体中；跨时区/未知日期不得伪造归日。

## 批次与任务

- [x] **0 审计**：BASELINE.md、PLAN.md、ACCEPTANCE.md、PROGRESS.md、独立后端/客户端/参考报告；已有 Node24 测试全部通过。
- [x] **1 数据底座**：server/journey-core.js、server/journeys.js、drizzle/0009_journey.sql、db/journey.schema.ts、web/journey-model.js 与原生生成副本。GET/POST /journeys，GET/PATCH/DELETE /journeys/:id、/moments/:id，分页 days/moments，from-source 预演/稳定转换。测试无订单创建、管理员无旁路、迁移重复、原文/时间/版本/墓碑。
- [x] **2 记录闭环**：web/journeys-ui.js、public/journey.css、client.js/router/static whitelist、miniprogram/pages/journey/*、app.json；私人创建/编辑/删除、情绪/地点/同行/日期、账号草稿、分页、现代导航。验收新用户创建18日/100日旅程、补记、重载、手机布局。
- [x] **3 媒体**：server/journey-media.js、追加媒体迁移、web/journey-media.js、原生上传/录音。上传会话、分片/哈希/签名验证、配额占用释放、取消重试、私密播放/Range、Moment绑定；331/331，浏览器8/8，原生19/26实际编译。
- [x] **4 离线和地点**：web/journey-offline.js、原生队列、/journeys/sync、公共SW外壳；399/399，新浏览器9/9、旧记录9/9、媒体8/8，双端编译通过；本人新输入可恢复下载，撤权远端内容清除。
- [x] **5 共同旅程**：server/journey-collaboration.js、成员界面、定向邀请接受拒绝撤销/到期、退出移除；457/457、双账号7/7、原生21/28、构建和lint通过。作者原文不随容器丢失。
- [x] **6 分享**：server/journey-sharing.js、独立 share 页面/路由、预览/裁剪控件、分享撤销/举报申诉。531/531、真实浏览器6/6、原生24/31编译、Web/Worker构建通过；BATCH6-REVIEW.md记录隐私与生命周期修复。
- [x] **7 服务**：server/journey-services.js 和双端服务节点，连接真实商品/需求/预约/订单、收藏/询价/原购买入口、已履约评价、最小化 outbox 地脉事件。验证原业务规则、去重和私密字段不外发。
- [x] **8 Copy**：服务端复制授权/幂等/来源根与父引用，客户端私密草稿编辑，接入原需求入口；测试没有媒体/情绪/同行/订单复制和无自动购买。
- [x] **9 Memory**：server/journey-memory.js、回忆/年度/搜索、导入确认、结构化导出与授权媒体包、独立整理结果/通知设置；测试真实来源、闰日、未知精度、原文不覆盖、导出实际打开。
- [x] **10 回归交付**：完整业务测试、构建、Web 390/768/1440、原生校验及可用编译、截图、权限审查、迁移/备份/恢复演练；源码包与状态清单、可运行说明。

## 依赖和发布

外部微信、支付、通知与地脉按配置接入；缺失时实现真实接口/失败状态/隔离测试，明确待联调。部署仍由原工程流程承担，本轮本地交付，无生产变更。

