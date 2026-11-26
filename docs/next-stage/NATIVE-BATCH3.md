# 批次 3 原生照片、短视频与录音

## 已实现

`utils/journey-media.js` 将媒体草稿与 Moment 分开：真实文件先保存到 `wx.env.USER_DATA_PATH` 下的账号散列命名路径，计算实际字节数和 SHA-256，描述符按账号持久化。分块上传使用后端公布的大小与 MIME 限制，保存稳定 client ID / operation ID，重启后查询服务器已收到的分片，只传缺失部分。暂存会话到期或取消后，用户明确重试会使用新的 client ID 和同一份已保存文件。

片刻编辑器提供相册照片、拍照、相册短视频、相机短片及原生录音。录音设置为 MP3、单声道、60 秒上限；可停止保留、试听及取消。离开页面会停止录音、暂停后续上传分块，不承诺小程序关闭后继续工作。文字和标题均不是媒体记录的必填项。

勾选附件必须收到后端 `complete` 的 `ready`，才可将真实 `media_ids` 绑定到 Moment。待传、暂停、失败、已上传待保存与已关联状态分别表达。取消勾选失败附件后，仍可单独保存文字。旧 Moment 的媒体引用在编辑时默认保留，也可明确取消勾选。

首个实际图片附件用作片刻卡片和时间线缩略图，详情显示真实照片并提供视频与声音播放。私有内容通过 `downloadFile` 的 Authorization header 下载到本机路径，不给媒体标签塞入私有 URL 或 token query。缓存复用前仍查询当前媒体授权；授权撤销、账号变化、页面销毁时清理可控下载缓存。本人选取的持久草稿文件保持账号隔离，用于恢复。

`utils/api.js` 增补错误 status/code，并让明确 `retry=false` 的调用在无 token 时停止。Journey 私有调用禁止自动 401 后带原草稿跨身份重发；重新连接先检查 `/me`。

## 检验

- `tests/journey-native-media.test.mjs` 18 项：真实 70,000 字节 SHA/hash 与 3 个分块、失败恢复、初始化中取消、失效会话重建、账号切换、缓存授权撤销与晚到下载清理、存储失败清理、非 ready 完成、10 秒录音回调与试听/停止、隐藏页面只保留录音草稿、HEIC 拒绝、无扩展名真实 JPEG、媒体单独保存前后时序、文字在附件失败时可独立保存。
- 合并原有 Journey、服务交易入口、原生视频与旧笔记本回归，共 74 项通过。日志：`evidence/batch3-native-tests.txt`。所有检查使用 Node 24.22.0。
- 原生 WXML/WXSS 实际编译由主任务汇总；本文件不将单元测试等同真机验证。

## 官方资料访问与未验证边界

本批尝试了官方域名限定检索、逐页打开及系统直接请求。检索返回空；浏览工具报不可重试打开错误；系统请求报 `developers.weixin.qq.com` DNS 无法解析。因此不能宣称已经读取并核实当前在线文档正文。待联网可复核入口：

- [RecorderManager.start](https://developers.weixin.qq.com/miniprogram/dev/api/media/recorder/RecorderManager.start.html)
- [wx.chooseMedia](https://developers.weixin.qq.com/miniprogram/dev/api/media/video/wx.chooseMedia.html)
- [FileSystemManager.saveFile](https://developers.weixin.qq.com/miniprogram/dev/api/file/FileSystemManager.saveFile.html)
- [wx.downloadFile](https://developers.weixin.qq.com/miniprogram/dev/api/network/download/wx.downloadFile.html)
- [文件系统](https://developers.weixin.qq.com/miniprogram/dev/framework/ability/file-system.html)

采用保守实现而非后台录制承诺：只录制前台可见操作，页面隐藏时停止；临时路径必须持久保存后才称作可恢复草稿；真正 MIME 内容由服务端完整校验，不能将 HEIC 改个名称冒充 JPEG。微信基础库版本差异、iOS/Android 实际编码、相机/麦克风权限拒绝、真机 10 秒声音及视频播放、合法 downloadFile 域名、实际沙盒磁盘配额仍需真实设备联调。完整离线同步队列属于批次 4，本批未提前实现。
