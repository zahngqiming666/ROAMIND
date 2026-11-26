# 原生批次9：回忆、整理与本人导出

状态：批9原生功能READY，定向测试与实际编译通过。视觉/交互不以此封板：用户新增Cosmos录屏纠偏，下一步遵循主代理DESIGN-REVISION，不自行另定方向；没有开启新业务批次。

## 页面与范围

新增非tab `pages/journey-memory/journey-memory`，从片刻/我的进入。四个主tab不变。同页包括那年今日、年度档案、五维检索、独立整理稿、偏好/通知设置和本人导出。`pages/journey-record/journey-record`复用原始片刻控制器/模板，支持 `moment_id`回原始记录和`import=1`导入；不会把Memory自己的整理备注伪装成原文。

Memory只读本人未删Moment，引用真实日期、原话、地点、情绪、同行注记与媒体数量，可返回原片刻查看真实媒体。那年今日严格往年同月日，02-29不挪用02-28。年度采用后端完整统计口径，明确有记录的日/容器/地点标签与媒体，未知年份独立；无里程、访问热度或计划已走过推断。所有列表用游标继续读取，不以首20条当全部；独立整理单稿最多明确选100条。

整理稿采用确定性来源引用，显示生成时间、来源版本是否一致/修改/删除。标题、整稿备注、逐条个人备注单独保存；接受/拒绝/删除仅操作整理稿，不改原文，不自动公开。来源改变显示当前原文并禁止接受；来源已删只显示失效，不从旧quote复活。要基于新版本重新整理，需要重新明确选择生成。

偏好学习与站内提醒独立默认关闭。主动填写地点/兴趣、排除错误标签、清除并关闭学习均可操作；不写旧商业preferences。通知时区与跨午夜安静时段明确可改，起止相同=全天静音。页面可用不需要开通知，外部微信推送明确未接通，不把站内设置成功称为已送达。

## 媒体导入

照片/短视频沿chooseMedia，声音文件沿chooseMessageFile选择MP3/M4A/WAV/OGG/AAC，设备不支持时提示录音或Web。沿原真实持久文件/哈希/分片/完成确认，不改扩展名伪造媒体格式。

导入默认time_precision=unknown、日期为空，改精度也不自动填今天。用户必须确认本次所选附件共同的发生日期/时区/精度；不读取lastModified，不声称提取EXIF，日期不同提示分次导入。修改日期/时区/精度或新增附件会撤销本次确认；确认和草稿按账号保存在本机。显式导入所选附件全部ready/linked后才允许保存片刻，离线或失败保留草稿/重试，可取消附件选择；普通记录继续批4原文字先同步、附件后补行为。

## 导出与文件生命周期

原生沿冻结 `/journey-exports`接口创建/分页/撤销15分钟本人任务。可选整个本人档案或具体当前旅程；JSON无媒体字节，ZIP可含本人实际媒体。共同可读不等于导出权，导出时再次由服务端核对所有权。

下载使用wx.downloadFile的Bearer和捕获X-Journey-Owner，无永久公开token。HTTP成功后JSON必须能解析为youxin.archive.v1+author_only+完整数组形状；ZIP必须具有真实PK起始及完整ZIP64目录尾部（结构检查，不冒称原生完整解码）。下载后再次GET任务验证状态/期限，账号/页面变化、撤销/过期/错误JSON/截断ZIP均拒绝并删除可控文件。

成功文件用FileSystemManager.saveFile存入带账号散列的本机路径，可查看JSON计数摘要。ZIP和JSON不交给不支持它们的wx.openDocument；显式点击按钮调用wx.shareFileMessage，用户自行选择接收位置带走。文件转发期间有明确生命周期锁：onHide不提前删正在读取的文件，成功/失败/取消回调后按隐藏状态清理；切号始终清私人状态，迟到回调不报成功。普通离页dispose清理；撤销及再次使用时发现到期清理。不承诺回收已由用户带走的副本，也不把小程序文件域说成系统下载目录。

## 验证证据

- `tests/journey-memory-native.test.mjs` 8/8：包含真实SQLiteD1+handleApi闰日/年度/未知精度/五维字面检索→独立稿生成/改备注/accept→来源改写changed/删除null→reject/delete→独立学习/通知/全天安静/clear，确认原文及商业preferences不被改；两项handoff隐藏/切号回归先RED再GREEN。
- `tests/journey-export-native.test.mjs` 7/7：实际文件字节、错误JSON、截断ZIP、到期/撤销/账号迟到清理；真实SQLite+handleApi上传实际PNG→下载本人JSON→ZIP64解包archive.json/README/media，媒体字节及SHA-256与原文件一致，其他用户canary不进入。
- `tests/journey-native-media.test.mjs` 23/23，其中新增真实原生控制器+API三类导入：PNG照片、真实MP4视频、真实M4A声音，分片完成后明确2004-02-29/2018/unknown与Pacific/Auckland归属，private Moment和媒体哈希一致，未创建订单。测试样本仅隔离fixture，不种入产品为用户记忆。
- `tests/journeys-native.test.mjs` 新增导入确认/重启/无自动今天/修改时间不推断等回归。
- 12个原生相关文件合计 **162/162通过**，`evidence/batch9-native-tests.txt`。
- 实际微信编译器 **29 WXML/35 WXSS全部通过**，输出487279/147123字节，`evidence/native-batch9-compile.json`。
- 定向ESLint 0 errors，3项既有unused参数/表达式warning。

## 尚未声称的验收

以上为实际原生编译、控制器与真实API/数据库/文件字节验证；没有微信真机、部署域名或真实微信文件转发实机验证，外部通知未接通。现界面视觉未宣称符合用户新Cosmos要求，待统一交互重构与真实预览。

官方微信API网页本环境无法打开；腾讯官方文件系统说明 https://intl.cloud.tencent.com/ind/document/product/1219/61747 确认saveFile保存小程序文件域。没有据此编造openDocument对JSON/ZIP的支持；shareFileMessage能力运行时检查，不支持时明确Web带走档案。
