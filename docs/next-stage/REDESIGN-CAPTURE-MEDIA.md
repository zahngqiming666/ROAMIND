# 采集入口、声音上下文与窗口内播放

## 本次实现

- `web/journey-media.js` 的 `mediaComposerMarkup({compact:true,capture:true})` 提供拍照、上传影像、拍摄视频、录音四个入口。上传影像统一接受照片与视频；三个文件输入沿用真实上传队列、大小/类型限制、失败重试及设备草稿；录音沿用真实 MediaRecorder。旧调用的混合附件入口保留。
- 新采集面板自动尝试设备定位。`captureLocation(form,{automatic:true})` 只在采集模式开启，保留已有手动地点；重试按钮显式调用同一函数。只有真实返回的有效经纬度会写入表单，并调用 `onChange` 保留草稿。拒绝、不支持或超时有明确状态，照片和文字仍可保存。自动定位不请求麦克风。
- `validateMediaAudioContext(form,value)` 在保存前检查录音中、待保留录音、设备附件和已上传音频：必须有非空备注，或有效地点/坐标。`mediaDraftHasAudio(form)` 供调用方检测音频。心情、留白和来源标签不能替代备注。服务器 `journey-audio-rule.js` 在 `momentData` 的最终媒体关联处执行同一规则，覆盖创建、修改及同步；错误为 422 `AUDIO_CONTEXT_REQUIRED`。历史内容仍可读取，移除全部音频后可保存无上下文的其他内容。
- 列表中的云端与设备视频都有原生 controls、playsinline、metadata 预加载，无自动播放。列表声音按钮使用实际 audio 播放/暂停、真实元数据时长和 ARIA 状态；播放另一声音会暂停前者，卸载页面会暂停播放器再释放私密 Blob URL。
- 列表照片挂载 `data-action="jx-open-moment"` 和 `data-id`，支持 Enter/空格。设备照片的实际宽高比会缓存供瀑布流布局使用。
- 时间默认值及页面布局由根任务接入；未接入天气服务，没有虚构天气或向第三方传输 GPS。

## 验证

2026-11-07，Node 24.22.0：

`node --test tests/journey-audio-rule.test.mjs tests/journey-media*.test.mjs tests/journey-native-media.test.mjs`：77/77 通过（含原生媒体回归）。额外覆盖权限等待期间手工输入坐标不被自动定位覆盖，此用例先失败后通过。

`node tests/journey-capture-browser.mjs`：4/4 通过，使用真实 Chrome、独立本地 SQLite、真实附件字节、真实 MediaRecorder 和 IndexedDB。定位与麦克风使用浏览器测试权限和测试坐标/音频源，未声称真实手机权限验证。

针对性测试日志：`evidence/capture-media/targeted-tests.log`。

最终浏览器证据：`evidence/capture-media/2026-11-06T19-39-32-898Z-39540/report.json`，页面错误为零，服务已关闭。

浏览器测试覆盖：四入口和定位写入、照片上传解码；待保留/已上传声音缺上下文拒绝而备注可保存；声音实际播放推进、互斥播放及卸载暂停；云端/设备视频 controls 和实际播放推进。本机视频缺 controls 的新用例先失败，修复后通过。

旧 browser 测试的音频样本补了明确测试地点/备注以满足新规则。全站视觉、最终集成回归和微信真机检查由根任务统一验证，本文件不把组件测试当成这些检查的结果。

## 审查修复

独立审查发现的录音请求重复和初始化异常音轨泄漏已修复：权限等待期间只允许一次请求，取消后返回的旧音轨会关闭，录音器构造/启动失败会释放已获取的音轨。真实 Chrome 连点用例先失败后通过；独立审查还复验了取消再开始及旧请求晚返回不会影响新请求。

同步测试现在使用匹配的 `op_id`/幂等键并断言 `AUDIO_CONTEXT_REQUIRED`，避免把其他 422 当成音频规则通过。Web 根任务将音频验证移到 `momentPayload` 后，使用最终地点；补充测试覆盖保留国家/地区以及明确清空原地点。

后续复核发现自动定位等待附件草稿及额度查询。现已在建立 composer 并安装关闭保护后立即独立发起定位，之后才读取附件和额度；这些读取挂起不会推迟 GPS。新增控制额度响应保持未完成的回归，先复现 GPS 调用次数为 0，再修复到额度仍挂起时 GPS 已请求并写入真实测试坐标。此补丁运行 `node --test tests/journey-media-ui.test.mjs`：18/18 通过，日志 `evidence/capture-media/gps-quota-independence-tests.log`。未重跑完整套件，根任务负责最终统一回归。

## 文件边界

产品代码：`web/journey-media.js`、`server/journey-audio-rule.js`、`server/journey-core.js` 的小型集成。

测试：`tests/journey-audio-rule.test.mjs`、`tests/journey-media-ui.test.mjs`、`tests/journey-capture-browser.mjs`；已有音频样本更新于 `journey-media.test.mjs`、`journey-media-review.test.mjs`、`journey-media-browser.mjs`、`journey-offline-browser.mjs`、`journey-sharing-browser.mjs`。

未修改页面壳层、全局导航、全局样式或原生页面。
