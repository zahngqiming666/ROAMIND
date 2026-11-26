# 运行与部署
Windows 下在工程目录执行 `.\启动游心.ps1`。浏览器打开 http://127.0.0.1:4317/ 。运营工作台位于 /ops/，伙伴和账号设置位于 /companion.html 。执行 `.\停止游心.ps1` 可停止该端口由启动脚本创建的实例。PowerShell 启动器优先使用本机 Codex 已装 Node 24.22+，其余机器可将 Node 24.22+ 加入 PATH。只运行本地 API 与 Web 不依赖 npm 安装。

首次启动默认建立空业务库并允许回环演示身份，用于本机设计与运营测试。独立演示数据可用 `node scripts/demo.mjs` 启动，端口默认 4318。演示命令只写入自己的 work/demo，重复运行不会重建已有数据。将 .env.example 复制成 .env 后按需填写。DATABASE_PATH、PRIVATE_STORAGE_PATH 可指向数据盘。以 Ctrl+C 停止前台演示。生产环境不要复制任何演示库。

局域网联调使用 `.\启动游心.ps1 -Lan -Port 4319`。手机使用电脑局域网 IP 和该端口，Android 模拟器可用 10.0.2.2。此模式要求真实的本地账号会话。Web 注册入口在 /companion.html ，小程序与 Android 可在连接设置注册。HTTP 仅用于受控本地测试。微信真机和正式版需要 HTTPS 合法域名、AppID 与凭据。账号注册不会赋予运营权限。

重新生成完整接口清单用 `node scripts/generate-api-docs.mjs`。运行回归用 `node --test tests/*.test.mjs operations/tests/*.test.mjs`；运营扩展测试另见 operations/README.md。浏览器测试需 package-lock.json 对应依赖和 BROWSER_EXECUTABLE_PATH 指向本机 Chrome。原生构建与 DevTools 导入见本目录中对应说明。

正式部署可从随附 Dockerfile 的独立 Node 服务开始。挂载持久卷，外层 TLS，固定允许的 Origin；关闭 LOCAL_DEV 模拟账号，按业务范围启用独立账号，将 COOKIE_SECURE 设为 true。在独立环境配置微信、小程序、订阅消息、支付回调签名、生产数据库、私有存储、监控和备份恢复。生产凭据通过运行时环境注入。外部通知按真实回执更新，支付与退款以经验证的回调或人工凭据记账。数据库凭据、模型主密钥和移动签名文件分开备份，勿上传源码仓库。

D1/对象存储部署入口保留在 worker/；用独立的新部署标识。在生产迁移前验证目标 SQLite 方言支持 FTS5 trigram，运行权限和事务测试。工程未绑定历史 Sites 项目；部署前请配置独立目标。S3 协议适配、CDN、转码、微信支付和真机联调状态见验收矩阵。


## S3 兼容私有对象存储

Windows 可双击 `启动游心.cmd` 打开本机游心。用完双击 `停止游心.cmd`。自选端口和局域网参数见下文。
将 STORAGE_DRIVER 设为 s3，配置 S3_ENDPOINT、S3_BUCKET、S3_REGION、S3_ACCESS_KEY_ID、S3_SECRET_ACCESS_KEY，可选 S3_SESSION_TOKEN。使用 path-style SigV4，仅允许 HTTPS 或回环测试地址。客户端仍从经过授权的 API 读取私有对象。生成新对象前先验证测试桶权限和恢复。HTTPS 反向代理保留 Host，设置 PUBLIC_HTTPS_ORIGIN 为唯一外部 HTTPS origin，隔离后端监听。

## 平台职责
/ops/ 维护项目供给和库存。授权用户可从 /support.html 给具体工单和工作人员开放单条片刻选定字段，撤销后员工须失去读取权。模型策略页 /model-operations.html 显示使用量汇总、供应商开关与每日配额，不收集聊天或密钥。测试账号与真实账号权限保持独立。

## 版本资料

[数据库字典](DATABASE.md) 来自全新库的实际结构。[API 清单](API.md) 与机器可读定义可重新生成。管理员按职责启动运营台，平台模型策略和客服工单查阅从侧栏进入。项目照片由经理确认授权后提交，游客可看到审核发布的缩略图和署名。服务器使用 SQLite 成对媒体备份时保留可恢复的主密钥。
