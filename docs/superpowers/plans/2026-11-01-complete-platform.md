# 游心 V1.4完整开发 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** 补齐上轮清单中的产品开发缺口和可验证接入接口，保留真实业务数据与品牌设计。
**Architecture:** 沿用统一Context事务、SQLite/D1、追加迁移和Sites发布，新增独立模块后统一登记路由。支付、跟团售后、经营报表及界面分工，最后由主任务整合与独立复核。
**Tech Stack:** Node26本机/Node24+生产、Cloudflare Worker、Drizzle SQLite、原生小程序、现有Vanilla Web。
**Spec:** ../specs/2026-11-01-complete-platform-design.md

## Global Constraints
- 不删旧功能、不覆盖历史订单；原迁移0000–0004不重写，业务测试只使用隔离库。
- 品牌六色及真实日照金山摄影保留，首页维持入口定位。
- 金额为分；受认证写入幂等；供应商最小资料范围；资金回调不可用客户端声明替代验签。
- 微信商户仍申请中，本轮交付接口与配置检查，不执行未授权真实收退款。
- AI为千问/DeepSeek可切换；模型只能使用已核验候选与知识，不能改交易/库存/价格。
- 各子任务仅编辑分配文件，不自行发布、写密钥、修改旧数据；主任务统一生成迁移、接口文档与发布。

## Review Focus
- 重复/乱序支付通知、金额/主体不符不能重复入账或确认订单。
- 跨客户/跨供应商读写、已撤销权限及视频/附件访问必须拒绝。
- 跟团退改必须区分申请、审批、实际退款，累计退款不能超过实收。
- 规则/AI推荐须先过滤真实资质、地点、日期、库存；模型错误安全降级。
- 后台调度无浏览器仍能运行；未开通真实触发器时健康界面明确，不伪造成功。

## Task 0: 可迁移基线与测试路径
Files: server/sqlite.js、tests/service-fixture.mjs、tests/business.test.mjs、tests/path-compat.test.mjs。
- [x] 写中文路径/URL迁移测试，先确认失败。
- [x] 使用fileURLToPath在正确边界处理URL，修复目录迁移后的夹具路径。
- [x] 重跑原127项测试，记录基线。

## Task 1: 微信支付与退款接口
Files: server/wechat-pay.js、server/payment-routes.js、db/payment.schema.ts、db/ddl/payments.sql、tests/payments.test.mjs。
Interface: installPaymentRoutes(add); startLegacyPayment(c,b,p); paymentCallback(c,b); processPaymentJobs(env)。
- [x] 测试缺配置、JSAPI签名、AES-GCM通知、重放、金额/主体/币种、退款超额/乱序等失败行为。
- [x] 实现APIv3适配器、统一支付/退款请求记录，验真后写原资金事实账。
- [x] 查询/重试/健康与客户端支付参数，保证默认不发真实网络。
- [x] 专项测试与全套回归；列出主任务挂接点。

## Task 2: 跟团售后与统一经营分析
Files: server/aftercare.js、server/operations.js、db/operations.schema.ts、db/ddl/operations.sql、web/operations-ui.js、tests/operations.test.mjs。
Interface: installAftercareRoutes(add), installOperationsRoutes(add), initOperations(C)/operationsPage/operationsAction/operationsSubmit。
- [x] 写跟团工单、评价、退款政策/审批/实际结算、统一账和跨账号测试并确认失败。
- [x] 补齐状态机、证据、责任、退款上限、幂等、地脉事件。
- [x] 建立DIY/单项/跟团汇总，供应商质量与价格趋势/复核，来源链接、投放成本、转化漏斗。
- [x] 提供可操作Web/H5界面与真实空数据状态；专项和回归。

## Task 3: 客户内容能力与后台规则
Files: server/platform-content.js、db/platform.schema.ts、db/ddl/platform.sql、web/completion-ui.js、tests/platform.test.mjs。
Interface: /catalog/search、/admin/reminder-rules、/admin/home-layout、/media/uploads、/media/:id；runPlatformJobs(env)。
- [x] 高级筛选、完整提醒适用条件、入口安全编排、受保护视频分片及权限测试先失败。
- [x] 复用真实供给/订单数据实现，不生成虚构资源；视频MIME/大小/上传者校验与Range播放。
- [x] 完成前端高级筛选、提醒编辑与入口编排；保持默认首页结构。

## Task 4: 原生小程序增强
Files: miniprogram/pages/business/*、miniprogram/utils/business.js、既有services/controller与app.json、tests/native-completion.test.mjs。
- [x] 原生公司项目/价格/权限/经营指标、档期和服务人员管理功能测试。
- [x] 跟团工单/评价、全筛选及支付接口入口，保留旧页和三项极简接单。
- [x] 静态模板/事件和可执行控制器测试，真机外部验收单独标记。

## Task 5: 国内AI与后台运行
Files: server/domestic-ai.js、server/runtime-integrations.js、db/platform.schema.ts、tests/runtime-integrations.test.mjs、部署脚本与说明。
- [x] 先测无配置、超时、越权、模型伪造候选/价格、上下文隔离、调度认证/重放。
- [x] 实现千问/DeepSeek兼容接口和最小知识/候选上下文，不向模型发送直接身份资料。
- [x] 后台维护独立认证、健康监测、外部通知与地脉契约及配置就绪检查。

## Task 6: 整合、验收、交付
- [ ] 统一追加Drizzle迁移、契约与文档；完成模块挂接、支付旧入口兼容。
- [ ] 按原文档逐项复核，不以测试数替代范围验收；独立代码复核并修复重要问题。
- [ ] 全套测试、移动/桌面浏览器、生产构建；同一提交推送、打包和私有发布。
- [ ] 交付源码、迁移、接口、测试报告、部署手册，明确外部待授权/真机事项。
