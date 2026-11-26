# ROAMIND 2.0.1 本地架构
Web、原生微信小程序及 Android Java 原生界面连接同一个 /api/v1。业务层仍是模块化单体。SQLiteD1 适配器实现预处理和批量事务，既有 D1 Worker 入口保留。所有客户端从服务端取得业务身份、数据所有权与容量。Android 使用本机 SQLite 队列恢复，微信和 H5 使用各自平台存储。

## 主要边界
|模块|存储与调用|
|---|---|
|Journey|journeys、journey_days、moments、moment_revisions、journey_media；所有权归作者。通过邀请和成员权限共享。|
|Travel 与地脉|services、tours、orders 与 payment 路由复用原状态机。operations 对供应商与项目做成员授权，项目配额与原报名、订单关联。|
|分享|分享策略先裁剪可发布信息，再生成链接与离线 HTML。发布后撤销立即限制后续在线读取。已下载副本仍由持有人控制。|
|API|server/api.js 负责请求类型、来源、登录、幂等、资源校验与提交。server/v12.js 安装各领域的合同。|
|模型|server/companion.js 处理用户授权、受控凭据、索引检索。domestic-model.js 对已核验证据做只读选择；companion-stream.js 提供实际流式对话。|
|本地部署|server/local.mjs 提供业务 API 与静态资源；start-local.mjs 管理数据目录与密钥。默认回环监听。局域网模式关闭演示身份，使用独立账号或微信会话。|

迁移 0000–0019 保留历史数据。0020 增加运营工作台，0021 引入账号与 FTS5 记忆索引，0022 记录已完成的流式回合，0023 添加可撤销的私人向量索引，0024 随删除清除对话中的来源引用。0025–0029 依次增加媒体说明、流式回合防重、识别回执、限时客服授权和模型用量策略。0030 为既有路线与日期追加可空的适用人群、强度与自由时段字段。每个 SQL 文件通过 _youxin_migrations 登记。重复启动只应用新迁移。SQLite 的 FTS5 trigram 需要支持该扩展的 Node 运行时。当前验证版本为 24.22.1。

本地数据库与原媒体目录须成对备份；另行保护 model-vault.key 或服务端 ROAMIND_MASTER_KEY。旧版数据库升级前，在副本上启动并演练恢复。不能只复制正在写入的 WAL 数据库主文件。scripts/backup.mjs 使用 SQLite 备份 API，scripts/verify-paired-restore.mjs 提供恢复检查。

