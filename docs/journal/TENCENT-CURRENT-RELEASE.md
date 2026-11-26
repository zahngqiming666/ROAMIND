# 腾讯云当前版本 · 2026-11-07

版本：`youxin-20261107T004750Z`。验证时间：2026-11-07 08:51（Asia/Shanghai）。

入口：https://panicky-wallaby-d6f786j7496ab30a-1258823183.tcloudbaseapp.com/#home

## 已发布的内容

- 当前 `web/` 应用模块和 `public/` 样式、字体、头像、纸张纹理。
- 新版瞬间、游心服务、跟团、个人主页以及记录入口。
- 只读 API 快照适配。数据来自临时新建的隔离库：1 段示例旅程、5 个示例片刻、4 张示例照片。未上传本机真实数据库、用户附件或凭据。
- API 修改、上传、预约和付款返回明确的只读提示；未知筛选不伪造成功或返回不相干数据。
- 页面显示演示提示，不能把此入口当作真实账号服务。

## 实际云端状态与边界

CloudBase CLI 3.9.1 的当前只读查询确认：原环境正常，静态托管在线，云函数 0 个、CloudRun 容器服务 0 个。因此此次是原静态预览的最新版更新，不是完整后端上线。

完整服务需要另行配置腾讯云运行环境、持久数据库与私有对象存储、真实身份校验，并联调已有 API；当前 SQLite/D1 与 R2 接口不能通过上传静态文件转成这些云端服务。真实微信登录、付款、推送和模型接入也没有由这次发布自动完成。

## 验证证据

- `work/tencent-upgrade/youxin-20261107T004750Z/verification.json`：179 个资源 SHA-256、75 个模块引用、69 个入口资产引用检查通过；游心服务、跟团和个人页代码渲染通过；片刻/媒体、记录上下文与回忆读取通过。
- `work/tencent-upgrade/youxin-20261107T004750Z/remote-assets-verification.json`：11 个关键资源经公开 CDN 读取后 SHA-256 一致，模块 MIME 正确。
- `work/tencent-upgrade/youxin-20261107T004750Z/remote-entry-verification.json`：根 URL、`index.html` 和带版本参数 URL 均 HTTP 200，HTML 哈希与当前包一致；`__auth/index.html`、`cloud-admin/index.html` ETag 未变。
- 腾讯云上传校验：版本目录 180/180 个文件，根入口 1/1 个文件通过。
- 相关自动化测试 21/21 通过。浏览器控制工具持续超时，本轮未完成远端视觉/真机验收，不将代码渲染与资源校验称作真机验收。

## 发布与回滚

构建：`node scripts/build-tencent-preview.mjs`；验证：`node scripts/verify-tencent-preview.mjs`。生成目录写在 `work/tencent-upgrade/latest-build.json`。

先将 `site` 上传到其 `releases/<release>`，验证后仅将 `entry` 内容上传到根目录，不使用 `--prune`，不删除历史版本或系统目录。

**CLI 根路径注意：根目录发布时省略 cloudPath 参数，不能传 `/`。** 本轮传 `/` 时 CLI 校验寻找 `/index.html`，自动回滚导致根入口短暂 404。改为省略参数后恢复并独立校验通过。不要仅以 CLI 声称已回滚作为恢复证据。

旧首页完整备份：`work/tencent-upgrade/backup-original`。回滚时将其复制到独立回滚目录的 `index.html`，只上传此目录至根路径，再核对公开 URL。旧根路径资源均保留。腾讯云另有该次失败发布的备份 `.cloudbase-backup/1794012578876/`，未清理。

同步连接卡：`node scripts/write-tencent-entry.mjs`；脚本读取已验证的 `work/tencent-upgrade/deployed.json`，不会仅凭构建成功就声明已发布。
