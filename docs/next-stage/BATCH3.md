# 批次3：私人媒体

前置：批次2已通过269项测试、9组浏览器流程、19份WXML/26份WXSS实际编译及Web构建。此批只实现媒体；完整离线记录同步在批次4。

## 文件与责任

- 后端：server/journey-media.js、追加Drizzle模型/0010迁移/元数据、注册与维护作业、存储适配；tests/journey-media.test.mjs。
- Web：web/journey-media.js、记录编辑器和媒体卡片、public/journey.css；IndexedDB保存原始Blob和上传进度；tests/journey-media-ui.test.mjs。
- 原生：miniprogram/utils/journey-media.js、记录页控制器与模板；文件持久化、录音、鉴权下载；tests/journey-native-media.test.mjs。
- 独立验收：tests/journey-media-browser.mjs 和共享浏览器隔离fixture；实际照片、10秒WAV、MDN CC0编码视频、授权与重载验证。视频来源见 tests/fixtures/journey-media/SOURCES.md。

## 接口合同

GET `/journey-media/quota` 返回 quota（limit/used/reserved/available_bytes）与 limits（chunk_size=32768、各类型max_file_bytes、allowed_mimes）。

POST `/journey-media/uploads` 接受name/mime/size/sha256/client_id/可选journey_id，返回item/upload/chunk_size/deduplicated；upload.id即media.id。GET同路径/:id恢复会话及received_indices/received_bytes。PUT `/:id/chunks/:index`接受base64。POST `/:id/complete`校验完整内容并返回item及真实original版本。DELETE取消会话并释放额度。

GET `/journey-media/:id`读取授权元数据与版本，GET `/:id/content`鉴权读取、Range、no-store。DELETE `/:id`按version删除。Moment只绑定完整ready媒体ID。

支持JPEG/PNG/WebP，MP4/WebM视频，以及MPEG/MP4/WAV/OGG/WebM/AAC音频。HEIC不假转换。默认单图20MiB、视频32MiB、音频20MiB，总256MiB，服务端可配置。24小时仅限制未完成会话，不删除已保存媒体。

## 风险与验收

容量预留必须抗并发，重复文件只在本人范围去重。实际类型、大小、SHA256由服务端检验；静态地址不能读私有原件；运营管理员没有旁路。取消/失败释放，重试幂等，切账号不能继续上传前一账号内容。媒体未完成不显示云端保存；超额仍可保存纯文字。

原片是真实存储版本；此批不伪称服务端已经转码或去除EXIF。照片缩略浏览使用受保护的实际图像，媒体不外链公开。播放与下载沿用当前访问权限。
