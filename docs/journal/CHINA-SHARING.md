# 国内在线界面测试与二维码

已部署至用户提供的腾讯云CloudBase环境：`panicky-wallaby-d6f786j7496ab30a`。

- [打开国内测试界面](https://panicky-wallaby-d6f786j7496ab30a-1258823183.tcloudbaseapp.com/#home)
- [打开二维码窗口](https://panicky-wallaby-d6f786j7496ab30a-1258823183.tcloudbaseapp.com/#share)
- 二维码PNG：`youxin-china-preview-qr.png`

首次访问腾讯云测试域名会出现服务商提示页，倒计时结束后点击“确定访问”。实际匿名浏览器已按此流程打开页面，验证手账、中文手写字体、封面与翻页动画；二维码从下载PNG经独立解码核对，目标为上方腾讯云地址。结果见`china-preview-results.json`。

界面预览使用独立示例数据，支持旅行者和运营视角，业务提交、上传、派单与付款关闭。108个文件已上传并通过远端校验；原有`__auth/`与`cloud-admin/`系统路径保留，无删除操作。照片、字体、图标和二维码库均随站点托管，页面没有外部素材请求。

二维码在浏览器本地生成，目标取当前托管域名；不是电脑的回环地址。国内部署包位于项目同级`youxin-cn-preview/site`，可直接上传至静态托管根目录，首页为`index.html`。官方CLI已通过设备授权登录，凭据不在部署包或源码交付中。

腾讯云默认域名用于开发测试，存在访问限制；面向正式用户时按[CloudBase官方域名说明](https://docs.cloudbase.net/hosting/manage)配置自定义域名。这一限制属于服务商测试域名，本轮不把测试预览标为正式商业上线。
