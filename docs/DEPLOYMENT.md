# 部署与迁移

## 2.0.3 独立运行包

解压 ROAMIND-2.0.3-server.zip 后进入 ROAMIND 目录，使用 Node 24。包内有 Web、运营后台、API、数据库迁移和媒体服务。操作系统的运行账户须能写入工作目录。示例手账、测试数据库和测试账号没有装入该运行包。正式启动不提供演示身份，误用带演示标记的数据库会在迁移前停止。

新装使用 deploy.env.example。已有服务继续使用原 DATABASE_PATH 和 PRIVATE_STORAGE_PATH，升级前一起备份数据库与媒体。PUBLIC_HTTPS_ORIGIN 填写反向代理公开的 HTTPS 源。微信登录需要同一 AppID 的服务端凭据。启用模型密钥托管时设置持久的 ROAMIND_MASTER_KEY。手机缓存的调试地址须由正式版配置取代。

## 独立 Node 服务

推荐先使用单实例 Node 24 + SQLite + 私有文件目录完成真实业务试运行。需要多实例、高并发或 PostgreSQL/MySQL 时，先实现适配与一致性迁移，不要把多个独立 SQLite 文件当作共享生产数据库。

```powershell
Copy-Item deploy.env.example .env
# 在本机安全地编辑 .env；密钥只留在服务端
node --env-file=.env scripts/bootstrap-staff.mjs --external-id staff:owner --name 游心管理员 --issue-session
node --env-file=.env server/local.mjs --production
```

初始化命令只有持有服务器文件权限的人才能执行。`--issue-session` 会在本地终端一次显示 8 小时访问凭证；通过 Web 的登录页输入。不要把凭证写入文档、截图、URL 或公开聊天。也可以为已实际登录的 `wechat:<openid>` 客户授予管理员。

生产模式监听配置端口，必须置于 HTTPS 反向代理后；禁止把开发模式暴露在公网。文件与数据库目录应只由服务运行用户和备份操作人员访问。`AUTH_MODE` 由部署入口确定：独立服务为 standalone，Sites 为 sites；不要让客户端控制该值。

`DATABASE_PATH` 指定业务数据库路径，默认 `work/youxin.sqlite`。附件当前保存在项目下 `work/private-files`，备份时必须同时保留。Node 定时器每 30 秒处理提醒和 outbox；进程停止期间不会发送，恢复后会处理逾期任务。

## 微信小程序

1. 在微信公众平台取得自有小程序 AppID 和服务端 Secret。
2. 服务端配置 `WECHAT_APP_ID`、`WECHAT_APP_SECRET`；Secret 不能进入 `miniprogram/`。
3. 微信开发者工具导入 `miniprogram/`，在 `project.config.json` 替换 `touristappid`，在 `app.js` 设置正式 HTTPS `apiBase`。
4. 配置请求域名、业务隐私说明、位置权限和上传相关权限。当前位置只在用户开启授权并主动请求推荐时取得。
5. 使用真实 code 调用服务端 `/auth/wechat`，验证账号隔离、过期会话、撤销权限及账号注销。
6. 测试不同机型、安全区域、中文输入、附件、低网速与弱性能设备。当前已执行实际WXML/WXSS编译与原生控制器/真实本地API测试；touristappid在已登录开发者工具打开返回code 10，因此未完成微信模拟器视觉或真机验收。

微信登录代码已实现服务器 code2Session 流程，尚未使用真实项目验证。微信支付API v3下单、通知签名/解密、查单和退款代码及本地协议测试已存在；默认未启用，真实商户证书/密钥/回调与退款需单独联调。通知网关与鉴权回执已实现，真实微信模板/短信通道尚未接通。不能通过修改前端状态替代真实接入。

## Sites 私有 Web 部署

`.openai/hosting.json` 绑定 `DB`（D1）和 `BUCKET`（R2），使用附带 Vinext/Sites 构建链。当前 Site ID 保留在该清单中，不应另行创建重复 Site。

私有 Site 使用平台登录身份。首次初始化管理员可临时设置 `OWNER_PRIVATE_MODE=true`，只适用于经过确认的**单一所有者私有 Site**。首次所有者登录后，应关闭该引导变量，并使用数据库员工授权。若需要通过 `ADMIN_USER_IDS` 引导，只填平台稳定用户 ID，以逗号分隔；数据库中被停用或过期的员工不应由引导规则自动恢复。

改变 Site 受众或用于多个运营人员前，先关闭所有者引导并核实成员权限。私有 Site 的平台登录边界不适合普通微信客户端直接调用；面向游客的小程序应连接独立 HTTPS API。

Sites 的数据库迁移、静态资源和 Worker 由发布流程处理。本版本导出了 Worker scheduled 入口，但**当前 Site 没有配置无人值守的定时触发器**。可在工作台「地脉同步」手动运行作业；部署常驻 Node 服务时有每 30 秒调度。若要在 Workers 上全天处理提醒，需配置合法的计划触发并完成实际验收。

## 迁移管理

`db/schema.ts` 与其导出的 Journey schema 是源定义。修改模型后运行 `npm run db:generate`，检查新 SQL，再依次应用。已经应用的 SQL 和元数据不可重写。业务数据和测试商家不属于迁移种子。

独立服务启动自动读取 `drizzle/*.sql`，将已应用文件记入 `_youxin_migrations`。迁移事务失败会回滚并停止启动。发布前先对副本迁移并检查外键、唯一约束和恢复流程。

本地 D1 构建预览与 Node SQLite、线上 D1 是三个不同数据库。构建后可依照 Sites starter 的命令向本地 D1 应用迁移，不要把预览数据直接导入线上。

## 上线前必须补齐

- 真实经营主体、服务资质、供应商合作和内容使用授权。
- 实际人工联系电话、服务条款、隐私政策、保留期限、投诉与退款规则。
- 微信账号、合法请求域名、隐私审核、真机验收；使用微信付款前另完成商户与支付开发。
- 生产备份计划、恢复演练、提醒调度、日志与告警渠道。
- 真实供给逐项核验，禁止导入自动测试供应商或测试评价。

## 第二阶段交付限制

本轮仅本地开发与验证，没有发布或更新原历史CloudBase/Sites预览。Node要求24.22或更高Node24版本；Dockerfile对应24.22.0，但本机没有Docker，未声称镜像构建实测。新迁移0009–0015为增量，原0000–0008保持；迁移前完整保存DB+私有对象。具体恢复演练见 OPERATIONS.md 与 next-stage/evidence/batch10-paired-restore.json。
