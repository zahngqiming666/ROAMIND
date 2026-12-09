# 游心 3.0：桌面与提醒逐模块记录

执行规范：[DESKTOP_WIDGETS_BANLEME_SPEC.md](../DESKTOP_WIDGETS_BANLEME_SPEC.md)。日期：2026-12-10（Asia/Shanghai）。游游 AI Phase0–5已完成后开始本项。

## 架构扫描与决定

当前交付App使用Java原生Android壳、本地WebView普通JS模块、自有`AndroidClient.request`桥；没有Capacitor或Cordova。`JourneyBooks`将每本行程/手账保存在localStorage，`store.moments`存片刻元数据，IndexedDB的clips保存原始媒体。页面继续使用现有sheet、form guard、toast和导航。

三态和提醒筛选全部在JS层。保留`days/entries`、稳定ID和route/service引用，扩展现有模型；统一`ItineraryState`负责兼容读取、状态变化、撤销和快照投影。旧版有效time按既有确定时间保留，新节点默认flex_pool；未分配日期的旧条目留在待安排区，day_index为0，不冒充今日节点。旧记录读取不使用不断变化的当前时间作为updated_at，避免每次读取改变指纹。

Java只接收有限快照、绘制RemoteViews、处理桌面点击的即时状态、保存队列、快记原生页和发系统Intent。`widgetBridge`以当前账号绑定快照，启动/resume先回流，再更新。队列采用读取→JS持久化→按ID确认清除，存储失败不清空；照片先持久复制并导入IndexedDB，再确认收件箱。AI新建或修改同样先走确认卡，桌面控件引导及办了么发送均只由用户点击触发。

原生端侧语音复用已有可用性检测。系统固定小组件无回调不认定成功，提供长按桌面手动添加与设置重试。跨App只发送协议，不假称接收端已经导入；找不到支持协议的应用时提供文本/日历后备。

### 修改范围

- Module1：`mobile-review/itinerary-model.js`、新增`itinerary-state.js`、`itinerary-view.js/.css`、`book.js`；`android/client/widget-bridge.js`、`client.js`、AI草稿/上下文/prompt与原生上下文字段验证；构建和审稿页面组装。
- Module2：原生WidgetStore/Bridge、AppWidgetProvider、RemoteViewsService、QuickCaptureActivity、资源/manifest/lifecycle桥；JS收件箱、两步添加与设置入口。
- Module3：JS三级提醒服务与预览、行程入口；原生Intent检测与系统日历桥、manifest查询；协议文档与测试。

## Module 1 — 完成

新增 `itinerary-state.js`、`widget-bridge.js` 与原生 `WidgetSnapshotPayload/State/Store`，扩展现有 model、itinerary-view、AI草稿/上下文/确认卡/prompt、ClientActivity 生命周期及打包。新节点默认弹性池，固定预约才显示必填时间；直接去了/跳过/恢复/挪到明天，完成提示3秒可打开准确行程的新私密片刻，跳过沉底。延期撤销只合并目标条目并核对后续变化，保留其他修改。

快照由JS生成，原生只验证/保存/广播。云备份关闭仍更新；当前行程、账号与来源绑定，失败不假称保存成功。原生存储已覆盖commit先改缓存再失败的恢复；切换账号清可见快照。AI缺省普通安排走弹性池，修改保留原状态，确认前不写入；后续清单修改使旧AI草稿失效。

验证：状态机18项、快照JS桥7项、确认写入23项，AI相关集成57项通过；实际聊天14组回归通过。新清单页面12组、原行程2组与日期时间1组浏览器场景通过，320/390px及844×390横屏无横溢/页面异常。原生context24项、快照15项、prompt/SSE12项通过；61个生产Java源+R完整编译。修复了`Set.of`不兼容Android10的真实风险，纯Java模块额外通过Java8 API编译。

上述原生存储为故障模拟与编译验证，桌面启动器与真机行为在Module2之后另列验证边界。

## Module 2 — 完成

新增 `TodayWidgetProvider`、`QuickWidgetProvider`、`TodayRemoteViewsService`、`WidgetActionReceiver`、`WidgetViews`、`WidgetPinController/State`、`WidgetQueuePayload` 和独立资源；扩展 `WidgetSnapshotState/Store`、manifest 与 `ClientActivity`。看板直接打钩/跳过，快照与待同步变更在同次持久提交中保存；账号与控件 nonce 校验防止旧桌面事件误写。原生仅负责显示与明确的点击结果，不重算行程规划。完成当前预约而快照尚未重算时，提示打开游心更新下一站，不误称没有其他预约。

新增 `QuickCaptureActivity/Draft/Media`：四个快记按钮始终直达独立透明原生窗口，不创建主 WebView。文字自动聚焦；已授权的端侧语音从明确点击开始，中间识别回显、最终文字可编辑；照片先复制并同步本机文件；问路卡使用今日快照并临时提高窗口亮度。取消不产生空记录，恢复/旋转与失败重试保留同一记录 ID，成功才关闭。

新增 `widget-inbox.js`、`widget-guide.js/.css`，挂载行程保存、设置、启动与 resume。收件采用读取→本机保存→按ID确认，照片先存入 IndexedDB；保存/ACK失败可恢复，重复记录不重建，失效行程的片刻保留为未归属资料。来源日期和行程保留，现有排版不被快记覆盖。创建行程只出现轻提示，两个控件分别由用户点击添加；系统未回调不假称成功，8秒后提供手动指引。Android返回先关闭引导并保留底层草稿。构建脚本同步替换所有安装身份占位，支持独立包名的组件与任务栈。

验证：JS收件箱15项、快照桥7项、草稿写入23项通过；实际打包前端18个独立引导/收件场景全部有通过证据，包含真实localStorage/IndexedDB故障、重开幂等与返回键，页面异常及外部请求均为0。原生快照15项、队列/pin/nonce12项、快记17项通过；已有语音权限与生命周期29项回归通过。AAPT2资源编译/链接、74个生产Java源完整编译通过；纯快照与队列模块也通过Java8 API编译。

边界：原生测试为生产逻辑的JVM故障模拟与完整编译，前端使用合成Android桥；没有实体Android设备或模拟器，尚不能声称已验证OEM启动器、相机及真实端侧语音。

## Module 3 — 完成

新增 `banleme-sync-service.js`：三级规则、日期/时区、已过提醒过滤、选择、稳定 `external_id`、URL-safe Base64、纯文本与日历描述均由 JS 生成。仅未出发的行程有一份行前准备，每个实际行程日有一条晨报；独立提醒只来自待完成硬锚点。空白日保留零硬预约/零随缘点简报，未安排日期的条目不猜测日期。已完成、跳过和弹性节点不会进入独立闹钟。

替换 `reminders.js`，新增 `banleme-sync.css`，在行程页加入清晰的「同步关键提醒到办了么」。预览允许改日期、晨报时间、提前量和准备清单、逐项勾选；调整不反向改写行程。发送前重算并核对行程版本、已采纳摘要、当前账号和时间；数据变化要求重新核对，不发送旧预览。防重复点击，关闭后迟到回调不重新弹窗。

新增 `BanlemePayload/Dispatch/Intent.java` 与 manifest 查询、Client 桥。原生只做有限协议校验、处理程序检测和单次系统 Intent。版本1协议固定为 `banleme://import_tasks?source=roamind&version=1&payload=…`。找不到兼容接收端时显示「未检测到支持联动的办了么 App」，保留复制文本与逐条日历编辑；日历每次由用户点击打开一条事件，不申请直接写日历权限，不声称已保存。接收端如何按 `external_id` 幂等写入见 [协议](BANLEME-IMPORT-PROTOCOL.md)。

验证：纯 JS 24/24；真实打包前端 14/14 浏览器场景，最后晨报补丁相关3场景定向复测通过；320/390px和844×390横屏无横溢、主操作至少44px。原生协议/异常13/13，Java8 API兼容编译、AAPT2资源编译/链接和77个生产Java源完整编译通过。实际JS生成的三层提醒输入生产Java后，中文/emoji、各字段、URI解码和时区语义一致；五条日历开始时间均等于原始事件时刻，没有误减提前量。

最终集成回归：全部单元/业务测试1428/1428；常驻聊天14/14、三态行程12/12、桌面引导与收件18/18。三态浏览器夹具补齐Module2新增的账号绑定收件响应后通过，未为通过测试更改生产保存行为。上述实际页面没有脚本异常或外部请求。

验证边界：原生为生产逻辑JVM测试与完整编译，前端原生能力由合成桥驱动；没有实体Android设备、模拟器或办了么接收端。OEM固定组件、相机、真实端侧引擎和接收端持久化仍需真机核验。本次不修改办了么仓库，不将Intent已打开等同于接收端已经导入。
