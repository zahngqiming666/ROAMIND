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

## Module 1 — 进行中

## Module 2 — 尚未开始

## Module 3 — 尚未开始

最终报告将区分纯逻辑/生产前端合成桥/原生完整编译结果，与尚需真机验证的launcher、相机、端侧引擎和办了么接收端。
