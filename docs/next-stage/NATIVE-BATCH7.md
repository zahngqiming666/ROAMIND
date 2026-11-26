# 原生批次7：把服务放回自己的旅程

状态：原生实现、真实接口集成与编译验收完成。仅批次7，不开始 Copy 或 Memory。

## 已实现

Journey 和本人 Moment 增加「本人服务」入口；私人档案中增加「我的服务关联与收藏」，不增加主导航。服务面板分为已关联、找服务、本人预约与订单、收藏，采用现有纸色与海蓝样式、44px 触控区域。档案中的全局关联可在原容器退出或删除后继续找到。

只接受后端可核验引用。关联写入仅发送 kind/business_id，不把私人标题、Moment原文、情绪、同行、媒体发送给交易或评价接口。节点默认本人私密，前台不提供公开开关；共同Journey仅owner/editor可新增关联，Moment仅作者管理，查看者不通过客户端按钮越权。

服务标识与当前核验状态来自实际服务投影。失效供给保留历史服务名称，显示当前不能预约，并取消核验徽标。推荐、计划、已预订、已履约来自实际业务状态；取消、过期、拒绝、取消中、售后、退款等优先显示明确中文状态，不把取消事实重新标为新计划。供给是否可预约与原交易状态分别展示。

进入查看、询价、购买或评价前重新读取真实服务引用与 action；不执行任意URL。所有新增服务写入捕获账号、携 X-Journey-Owner、禁止自动重登重试，失败保留幂等标识，不提前显示收藏/关联成功。页面隐藏和账号变化清理私人服务列表，迟到响应不得写入新账号或新页面。

## 复用的真实入口

| 对象 | 原生入口 | 实际业务 |
| --- | --- | --- |
| 服务 SKU | pages/detail/detail?kind=resource&id=SKU | experiences/:id、原 bookings 申请；不声称已付款 |
| DIY 订单 | pages/detail/detail?kind=order&id=ORDER | orders/:id、原支付/售后/取消 |
| DIY 消费评价 | pages/detail/detail?kind=review-new&id=ORDER&item_id=ITEM | orders/:id/reviews；补可选 item_id 透传，六维评分、完成限制、去重规则均复用 |
| 按需预约 | pages/services/services?mode=booking&id=BOOKING | service-bookings/:id，原售后和真实预约状态 |
| 按需询价 | pages/services/services?mode=request&sku_id=SKU | 重新读取 journey-services/references/sku/:id，按核验后的service_type/destination设置preferred_sku_id；原表单留空description，不自动提交 |
| 按需消费评价 | 原 booking 页内独立评价区 | 复用已有 service-bookings/:id/review，五维评分、实际完成、每预约唯一 |
| 跟团报名 | pages/tours/tours?mode=records&id=BOOKING | 原本人真实报名记录列表 |
| 跟团订单/评价 | tours?mode=order / completion?mode=aftercare&line=tour&id=ORDER | 原合同/支付/售后，完成且行程结束后一次评价 |

按需消费评价接口原本存在，但原生页缺少控件，本批补齐入口而未新建评价体系。三类消费评价均使用独立表单，不复制 Moment；已捕获草稿账号并发送 X-Journey-Owner，账号变化后禁止提交旧草稿。

## 服务依据

指标使用后端实际label/unit，保留来源、观察起止日期、样本数与最低5样本说明。ratio显示百分比，rating显示1–5分，未知显示「未知」而非0。明确区分供给方责任占比与整体投诉率，不把供应商自行记录的开始时间宣称为核实准时。

## 实际验证

- 新增 tests/journey-services-native.test.mjs：14/14。
- 其中一条为实际 SQLiteD1 + handleApi + 原生控制器完整集成：核验SKU → 询价预填 → 收藏 → 私密关联；计划与收藏不生成订单；共同成员看不到彼此私人服务；真实按需注册/接单/确认/开始/完成 → 原生独立消费评价 → 重复评价拒绝；原Moment不变，integration_events payload没有私人canary。
- 既有记录、分享、共同旅程、离线、媒体、原交易原生相关回归连同本批合计125/125，通过证据 evidence/batch7-native-tests.txt。
- 微信原生wcc/wcsc实际全量编译：26 WXML /32 WXSS通过，405045/135914 bytes；样式使用-pc全文件模式，证据 evidence/native-batch7-compile.json。
- 定向ESLint无错误，仅旧services.js的tomorrow未使用警告。

本次验证不冒充小程序真机发布。微信实际跨页返回、已部署登录/支付/媒体域名继续按原实环境联调；没有新增自动下单、支付成功模拟或真实外部地脉通知。
