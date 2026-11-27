# 游心 ROAMIND 微信小程序 2.0.4 正式源码

解压后在微信开发者工具导入 `miniprogram` 文件夹，该目录包含 app.json 和 project.config.json。

上线前在 `miniprogram/utils/deployment.js` 填写已部署的 productionApiBase HTTPS 源站，使用自己的微信项目权限配置对应 request、uploadFile 和 downloadFile 合法域名。项目已开启域名校验。

首页或书架中的「＋ 新建手账」可创建一本空白私人手账。「写第一个片刻」保存后会回到本手账；图片将作为可读封面。仅在设备创建的访客资料保存在该设备，已有账号的离线队列在连接恢复后按账号处理。

「跟团」里的目的地摄影用于筛选线路，实际可报名线路由运营服务提供。点「摄影署名」可查看作品出处和使用授权。「游心服务」的氛围配图用于说明需求类型，表单和服务内容以实际运营接入为准。

本包不含账户、业务数据、私钥和平台凭证。请在接入自己的域名、微信身份、支付配置后进行物理手机验收和提审。录制首帧使用的设备解码器与 OpenH264 兼容实现随包保留，其授权位于 `miniprogram/pages/journey-memory/openh264/LICENSE.txt`。
