# 最终交付预检：运行、备份、接入与源码包

检查日期：2026-11-05。范围：只读核对当前代码、公开配置示例和已有证据；未读取真实密钥、数据库内容或私有对象，未连接外部平台，未部署、运行生产容器或新开恢复演练。主代理随后明确授权修复已发现的 Docker 缺运行依赖，修复及静态验证见下文。界面正在按用户新的参考重构，本文件不是整批前台验收结论。

## 当前结论与发布阻碍

1. **容器启动回归已修复，尚未做镜像运行验收。** `server/local.mjs` 依赖 `scripts/sync-offline-assets.mjs`，旧 Dockerfile 没有复制它，静态依赖测试实际 RED。现仅补这一个必要脚本，并固定基础镜像 `node:24.22.0-bookworm-slim`，与已验证的 Node 24.22.0 / package engines 一致。运行时本地 import 闭包和非 root 用户/数据卷静态检查 2/2 GREEN，没有扩大 COPY 到测试或私密 work。当前机器 `Get-Command docker` 没有结果，未构建镜像、验证基础镜像下载或启动容器，不能把静态通过称为 Docker 运行通过。
2. **现有备份脚本只保证 SQLite 快照，不保证数据库与对象存储联合快照。** DB 与 BUCKET 必须按同一停写窗口成对备份；上传、合并、删除与 GC 仍运行时，分别做 DB 快照和复制目录可能得到缺文件或过时引用。当前无自动成对备份/还原脚本，也无本轮 Journey 全库+媒体恢复演练。
3. **生产微信配置仍是模板。** 小程序 `project.config.json` 为 `touristappid`，`app.js` 的 `apiBase` 为 `http://127.0.0.1:4317`。这两个仓库内事实尚不满足正式微信发布。真实服务器是否另有配置没有读取或推定，仍需正式 AppID、HTTPS 域名/隐私设置与真机联调证据。
4. **接入文档有真实漂移，最终包需统一。** 旧 `docs/DEPLOYMENT.md`、`docs/INTEGRATIONS.md` 还写“支付未实现”，但现 `server/wechat-pay.js` / payment routes 已实现可配置 APIv3，未配置时拒绝真实交易；`docs/v14/ACCEPTANCE.md` 较准确。README 的页数、表数、视觉方案、验收链接也已落后。不能把旧“未实现”继续当当前事实，也不能将接口已实现改写成商户已开通。
5. **私有 Sites 的公共链接可达性尚未被本地浏览器证明。** Worker 有 `/s/` 和 published API，但部署受众若仍是平台私有，平台网关可在应用之前要求登录；必须在拟交付的部署方式下从真正匿名设备核实 link/public 可达性，不能用本地 `visitor` 代替。

## 准确运行与验证命令

所有命令从源码根目录执行。使用 Node **24.22.0 或满足项目最低要求的 Node 24 版本**；系统里另一个 Node 22 不可用于 `node:sqlite` 的 backup 能力验证。本机只读复用的 Node 24.22.0 已用 `--version` 核对；交付包不应塞入本机工具链。

```powershell
# 先确保 PATH 中 node 是已准备好的 Node 24.22+。
$YouxinNode = (Get-Command node).Source
& $YouxinNode --version

# 本地开发：只监听 127.0.0.1，身份是明确的开发模拟。
& $YouxinNode server/local.mjs
```

默认端口 4317；`DATABASE_PATH` 默认 `<源码>/work/youxin.sqlite`，`PORT` 可配置。启动自动按文件顺序应用 `drizzle/*.sql`，当前是 0000–0015 共 16 个文件；最终打包时重新核对最后 journal，不写死“永远只有 16 个”。本地启动会同步生成 public/offline 静态壳，因此源码目录的对应 public 路径必须可写。独立 Node API/Web 的运行依赖为 Node 内建模块，不需先安装前端框架依赖。

以下是**正式部署操作示例，预检没有执行**：

```powershell
# 仅第一次准备，已有 .env 不要覆盖；由部署人员在受控位置填写。
Copy-Item -LiteralPath .env.example -Destination .env

# 只有服务器操作人员执行；--issue-session 在终端显示短期秘密凭证。
# 不将此命令输出保存进交付日志、截图、聊天或源码。
& $YouxinNode --env-file=.env scripts/bootstrap-staff.mjs --external-id staff:owner --name 游心管理员 --issue-session
& $YouxinNode --env-file=.env server/local.mjs --production
```

生产入口固定 `AUTH_MODE=standalone`、`LOCAL_DEV=false`，过滤客户端伪造的 oai-/x-local- 身份头，不提供 `/dev/session`；监听 `0.0.0.0`，需置于真正配置的 HTTPS 反向代理和网络边界后。Node 内部 30 秒调度原维护作业及 Journey 媒体/Memory 作业。不要用开发启动命令对公网提供服务。

最终冻结后再运行，不以本预检代替最终测试：

```powershell
npm run install:ci                  # 按 package-lock 安装构建/验证依赖
npm test                           # Node tests/*.test.mjs 全量
npm run lint
npm run build                      # 自动同步离线静态资源，再构建框架
& $YouxinNode scripts/verify-native.mjs
& $YouxinNode --test tests/delivery-runtime.test.mjs
```

`verify-native.mjs` 需本机微信开发者工具的真实 wcc.exe/wcsc.exe，或设置 `WECHAT_COMPILER_DIR`。WXML/WXSS 编译不是微信登录、商户支付、真机转发/下载的验收。浏览器测试需已安装 Playwright 与兼容 Chrome，各批 `tests/*-browser.mjs` 仍是隔离测试；最终交互已重构时需更新并实际跑对应脚本，不能重复引用旧截图作为新界面结果。

若 Docker 环境可用，后续只先构建 `docker build -t youxin:delivery-check .`，再按授权做隔离运行检查；本次没有执行该命令。镜像只复制 server/web/public/drizzle、必要三个脚本和 package.json，运行账户为 node，完整 `/app/work` 是持久卷。镜像中原生客户端及自动测试不是运行时需求；完整源码包仍须保留它们。

## SQLite + BUCKET 的成对备份与恢复

备份脚本：`scripts/backup.mjs`。它使用 Node `DatabaseSync` 只读打开源库，调用 `node:sqlite.backup` 创建新目标，再执行 `PRAGMA integrity_check` 和 `foreign_key_check`；目标已存在会拒绝覆盖。它不复制 BUCKET、环境、源码或撤销变更日志。

```powershell
# 路径由运营明确指定；备份目标是新路径，不能在公开源码/静态目录内。
& $YouxinNode scripts/backup.mjs '<实际业务.sqlite>' '<受控备份集>/database.sqlite'
```

该调用在服务在线时可得到数据库的一致快照；**不能直接把正在写入的主 .sqlite 文件复制出来并忽略 WAL**。若要得到可恢复的“数据库+全部媒体”备份集，本工程目前最清楚的方式是：

1. 停止接收新写入，结束在途上传/合并/删除，停止所有写入者、Node 进程和外部维护触发，确认进程退出后开始备份。不要一边 GC 一边复制附件。
2. 使用上述 backup 脚本生成 DB 快照，再完整复制同一源码实例的 `work/private-files` 到**同一个受控备份集**，保留原相对 key。BUCKET 包括旧 files/private_media 与 Journey 原件、版本、分片和对象清理登记所对应的对象；不能只保留缩略图或只备 ready 原件却声称断点会话也可恢复。
3. 记录时间、源码交付版本/摘要、Node 版本、已应用迁移清单、DB/对象文件 SHA-256 清单、文件数量/总字节及完整性结果。环境和真实密钥单独进入受控凭证/备份管理，不能进入源码 ZIP；本预检没有建立或验证实际备份计划。
4. 恢复时保留故障 DB/WAL/SHM 和原对象目录的受控副本，用新路径恢复 DB；恢复配对 BUCKET 后，才在隔离环境启用同版本代码。`DATABASE_PATH` **只切数据库**，本地 `BUCKET` 路径仍固定在正在运行的源码根下 `work/private-files`，没有 `BUCKET_PATH` 配置，不能误以为换库自动换了附件库。可用独立解压目录隔离还原实例，避免覆盖当前业务对象。
5. 先验证 DB integrity/FK、旧交易与实收退款事实、Moment 原文/修订/精度、媒体 hash/范围读取、quota/resume、分享撤销/作者退出/账号停用、通知去重和 outbox/inbox 幂等，再决定恢复业务。旧备份会回退权限事实：近期撤销的会话、分享、许可、成员和注销状态需要受控核对并补回，不能直接对外开放旧权限。

已有 `tests/concurrency.test.mjs` 实际覆盖旧交易库 backup→新 SQLite 实例→integrity/FK/订单状态/审计；它**没有**证明当前整个 Journey DB+BUCKET 成对恢复。用户档案 JSON/ZIP 导出只含本人白名单数据，不能替代灾备，不能用于恢复完整交易库、所有权关系和管理员权限。

Sites 绑定 `DB`（D1）和 `BUCKET`（R2），声明在 `.openai/hosting.json`。Node 备份脚本不适用于线上 D1，也不意味着 R2 已有备份/版本保留。平台备份与对象版本窗口需在对应环境制定、授权并演练；本预检未访问平台账户。Worker 有 scheduled 入口，或可由服务器调度 `node --env-file=.env scripts/maintenance.mjs`；真实定时器激活及健康记录仍须实际验证。

## 外部接入状态：默认配置和真实联调分开

根目录未发现真实 `.env` / `.env.*`（除 `.env.example`）或 `.dev.vars` 文件；这仅是**文件名检查**，不证明服务进程、秘密管理器或线上平台没有配置。没有读取任何运行时秘密。以下默认行为来自当前代码和公开 `.env.example`，不是对生产账户状态的猜测。

| 能力 | 代码/源码默认事实 | 仍需的真实条件与证据 |
|---|---|---|
| 微信登录 | 服务端 code2Session 已实现；示例 AppID/Secret 空；未配置时 503。原生仍 touristappid + 本地 HTTP apiBase | 自有 AppID/Secret、正式 HTTPS 请求域名与隐私审核；真实 code/过期会话/账号隔离/注销真机验证 |
| 微信支付/退款 | `wechat-pay.js` APIv3 签名、通知验签/解密与旧资金账接线已实现。默认 WECHAT_PAY_ENABLED=false，商户/证书/私钥/APIv3 key/通知地址空，未满足 health 时 503 | 商户与 JSAPI 权限、AppID 绑定、商户序列号/私钥、可信平台公钥和序列号、32 字节 APIv3 key、HTTPS 支付/退款通知地址；真实到账/退款与重复通知核对。fixture 密码学测试不是实际交易 |
| 地脉 | 内部 inbox/outbox、白名单、event_key 幂等和退避可运行；DIMAI_URL/TOKEN 默认空时走内部记录 | 外部目标 HTTPS URL、专用凭证、字段协议与对端幂等/失败重试联调；本轮只有本地 stub 成败测试，没有真实外网目标 |
| 短信/微信订阅通知 | 通用网关与回执代码已存在；SMS/WECHAT_NOTICE 的 URL/TOKEN/TEMPLATE_ID、NOTICE_CALLBACK_TOKEN 默认空，缺授权记录失败/未授权，accepted 不冒充 delivered | 自有网关、官方模板/用户授权、可信回执、送达/失败证据。Memory 新提醒只站内 generic 文案，外部仍 not_connected |
| 千问/DeepSeek/旧只读模型网关 | 适配已实现，AI_MODEL_ENABLED=false；所需服务端 key/token 默认空。只允许既定只读任务，失败有规则降级 | 真实服务端密钥、地域/模型可用性、明确用户许可及真实联调。Memory 整理为 deterministic_v1，不调用这些外部模型 |
| D1/R2/定时器 | 绑定声明和 Worker scheduled 函数存在；Node 30 秒 timer 已接作业 | 正式绑定、存储权限、配额/备份与实际无人值守健康记录。仅源码配置或本地测试不能证明线上正在调度 |

本预检未发微信/支付/地脉/通知/模型请求，没有真实商户订单、模板发送、付费模型或生产改动。正式主体、资质、政策、内容授权、供应商合作和人工值守也不能由测试夹具替代。

## 最终源码包材料与排除规则

建议从明确白名单创建新的 staging 目录，不直接压缩整个当前工作目录。当前 `work/` 已有大量隔离测试数据库、WAL/SHM、ZIP 和工具输出；存在性/数量见 `evidence/delivery-precheck-inventory.json`，未读取其私密内容。

应保留：server、web、miniprogram（实际客户端源及生成的共享模型）、app/worker/lib/components/hooks、public 已授权产品资产、db 全模型、drizzle 全部已发布 SQL+meta、scripts、vendor 及许可证、测试代码和明确的无个人数据回归 fixture、package.json+package-lock.json、必要构建配置、Dockerfile/.dockerignore、`.env.example`、更新后的 README/API/运维/接入/验收和需求批次文档。原生共享模型必须经各自 sync 脚本一致校验，不只留其中一端。

| 必须排除 | 原因 |
|---|---|
| `work/**`、`**/*.sqlite`、`**/*.sqlite-wal`、`**/*.sqlite-shm`、实际 `.db`、备份集、`private-files/**` | 开发/测试或真实账号、订单、会话、媒体与后台权限事实，不能成为生产种子或公开源码 |
| `.env*`（仅保留 .env.example）、`.dev.vars*`、实际 PEM/key/p12/pfx/证书秘密、credential/token 文件 | 真实凭证仅服务端受控保存；不要靠 .gitignore 自动判断压缩工具会排除 |
| node_modules、dist、.next、.wrangler、.sites-runtime、.vinext、coverage、临时 caches/logs、下载 ZIP | 依赖和构建/预览数据，体积大且可能携带本地状态；需要构建产物时另出清楚标识的产物包 |
| 浏览器 user-data/storageState/cookies、Playwright trace/HAR、未审核运行截图/日志、用户导出 JSON/ZIP | 可能含认证信息、私密正文、原图或本机路径；验收证据单独筛选脱敏，不整目录打包 |
| project.private.config.json（任意层级）、.agents/.codex、.taste-skill 与本机工具状态 | 个人开发环境和会话脚手架，不属于可复现产品运行输入；当前 .gitignore 只特指根层小程序私有配置，打包需递归检查 |
| 用户参考录屏、未获转交许可的外部素材、用户原始上传 | 功能参考/私人输入不能随源码自动对外分发 |

`tests/fixtures/journey-media/*.bin` 是明确的隔离回归样本，来源/许可证在其 SOURCES.md；可以随**测试源码**保留，不能拷到 public、种入用户账号或伪称真实旅行内容。图片/字体/vendor 许可证与来源文档必须随对应产品资产保留。`.openai/hosting.json` 是当前项目绑定元数据，不是通用生产凭证；交付给现项目维护者时核对用途，不能自动新建/覆盖另一个 Site 或将已有私有项目宣称公开部署。

public/offline、offline.html、journey-assets.js 为构建/启动生成，源码包可排除后由同步脚本重建；`public/journey-sw.js` 和同步脚本是源文件，必须保留。包内生成资源若选择保留，须从最终冻结源重新生成，不能混入旧 UI。

最终交付应有：源文件 SHA-256 清单、ZIP 自身 SHA-256、文件数/字节数、迁移清单与旧 SQL hash 对照、最终同一冻结版本的测试/lint/build/原生/真实浏览器结果，以及明确未完成的外部接入与新 UI 验收边界。当前没有 Git 仓库可依靠 `git archive` 自动提供追溯，必须用明确 staging 白名单和 hash；本预检未制作最终 ZIP，也未声称当前变动中的界面已经冻结。

## 本轮证据

- `evidence/delivery-runtime-red.txt`：缺少 sync-offline-assets 和未锁定最低 Node 版本，2 项实际失败。
- `evidence/delivery-runtime-green.txt`：最小 Docker 修复后 2/2 静态检查通过；检查入口所有字面量本地 import 的镜像文件闭包、数据卷与非 root 用户，不冒充 Docker 构建或启动。
- `evidence/delivery-precheck-inventory.json`：仅文件名、大小和 Node 版本的只读清点，不含数据库/私有媒体/密钥内容。
- 备份恢复、生产部署、外部调用和最终源码包：本轮均未执行，等待当前开发冻结后的明确收尾阶段。
