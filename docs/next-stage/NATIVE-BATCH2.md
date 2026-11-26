# 批次 2：原生私人记录闭环

实施日期：2026-11-05。这里只记录原生客户端，整体批次状态以 `PROGRESS.md` 为准。

## 入口与兼容

四个持久标签为「片刻 / 旅程 / 去旅行 / 我的」：

- 片刻：`pages/journey/journey`，读取本人 `/moments` 档案，包括原旅程已删除或不可访问的个人记录。
- 旅程：`pages/journeys/journeys`，复用同一控制器与页面结构，以 Journey 列表为入口。
- 去旅行：原 `pages/home/home`，保留服务、跟团、定制、客服等业务。
- 我的：原 `pages/profile/profile`，保留原账号、隐私与业务工作入口。

旧 `trips` / `discover` / `assistant` 页面继续注册，改为普通页面。`utils/navigation.js` 根据当前标签清单选择 `wx.switchTab` 或 `wx.navigateTo`；`utils/home.js`、`utils/controller.js`、旧手账 `utils/notebooks.js` 的全部旧标签跳转均接入该助手。交易详情、支付、报价、服务和售后目的地未移除。旅程列表附「订单与报价」入口，明确与私人记录区分。

## 已实现

- Journey 列表、创建、详情、资料修改、按版本删除。名称、目的地、开始/结束日期可留空；时区可选择常用值或手动输入 IANA 名称。
- Moment 创建、详情、编辑、按版本删除；支持文字、情绪、自定义情绪、手动地点、成对坐标、同行人物注记、主动空白。保持原文空格与换行；编辑不会发送 `original_text`。
- 全局轻记录不要求先填写 Journey 表单。选「稍后整理」时，复用本人「随手记」或创建独立私密容器。默认容器创建和 Moment 保存分阶段，失败后复用稳定 client ID / operation ID，不重复创建容器。
- 精度支持 exact/day/month/year/unknown。日/月/年保留各自日期长度；未知日期不造时间。具体时刻输入必须明确带 UTC 偏移，并用发生时区归日。高级时间、同行与空白字段默认收起，记录不依赖复杂表单。
- Journey 内按本地日期浏览、日期筛选、游标分页；个人档案与旅程列表可继续加载，追加时按真实 ID 去重。
- 保存附近显示私密范围；所有新记录保存为 private，保存动作不触发发布。
- 草稿以 `youxin:journey-draft:v1:<customer-id>` 持久保存当前表单、原版本、操作标识和已创建的默认容器 ID。失败、离开与重新打开后可恢复；开始新的动作会先恢复待完成草稿，避免默默覆盖。
- 草稿写盘失败明确显示“未能保存”，不会谎称已落盘。用户可明确确认丢弃本地草稿。
- 写入前重新核对账号；所有私人请求返回后再检查账号范围。旧账号延迟返回的详情不会覆盖新账号界面。账号变化清空当前展示与编辑状态，但不把旧草稿上传给新账号。
- 编辑/删除仅开放给作者；Journey 删除提示保留每位作者个人记录。孤立 Moment 从个人档案仍可编辑，保存成功不会再次打开已删除容器。
- 文字修改保留未编辑的地点 metadata 和坐标。

## 视觉选择

新页面使用近白画布、近黑文字，海蓝主操作；旅程封面使用纸白、海蓝、珊瑚、沙棕、苔绿五色。私人档案不使用图库照片，不展示虚构媒体。片刻双列纸片以原文为主体；时间线维持日期顺序，详情展现完整原文。

新样式限定于 `.jx`，覆盖旧全局纸张按钮纹理、旋转与大幅动画；触控按钮至少 44 px。仅按钮透明度作轻量反馈，减少动态效果下停用。页面包括真实空状态、加载、局部错误/重连、草稿未保存和权限限制。

## 文件

新增：

- `miniprogram/utils/journeys.js`
- `miniprogram/utils/navigation.js`
- `miniprogram/pages/journey/journey.{js,json,wxml,wxss}`
- `miniprogram/pages/journeys/journeys.{js,json,wxml,wxss}`
- `tests/journeys-native.test.mjs`

修改：`miniprogram/app.json`、`utils/controller.js`、`utils/home.js`、`utils/notebooks.js`、旧首页标题以及三个已有原生测试加载器。主任务另外收敛首页/个人页与全局壳层，文件归属和验证由主任务记录。

编译检查发现旧 `pages/detail/detail.wxml` 在表达式内写了 `&amp;&amp;`。扫描全部 19 个 WXML，仅这一个表达式需要改为 `&&`；表达式外 URL 的实体保持原样。新增测试执行真实支付入口条件，验证只有已加载订单时显示支付入口。

## 验证

- `evidence/journeys-native-red-batch2.tap`：初始 9 项原生控制器/导航行为测试在功能不存在时失败。
- `evidence/journeys-native-edge-red-batch2.tap`：孤立 Moment 编辑后错误跳转的红阶段。
- `evidence/native-place-red-batch2.tap`：文字编辑丢失未编辑地点字段的红阶段。
- `evidence/native-owner-race-red-batch2.tap`：账号切换后旧私人详情响应进入新视图的红阶段。
- `evidence/native-expression-red-batch2.tap`：旧支付入口 WXML 条件语法的红阶段。
- `evidence/journeys-native-green-batch2.tap`：Node 24.22.0 上专项 **56/56 通过**，覆盖新记录、草稿恢复与账号隔离、稳定重试、版本冲突、分页、删除和孤立记录，以及原手账/支付/服务等控制器回归。
- `evidence/native-full-suite-batch2.tap`：最新并行开发快照为 **267 项 / 265 通过 / 2 失败**。两项失败为主任务刚补入、正在修复的 Web 回归：`actual repeated quick-save path uses GET for its existing container and preserves failed draft for retry`、`editing prose or place name retains existing place metadata while explicit clearing removes it`。原生专项保持通过；最终完整回归由主任务统一刷新。此前一次完整快照曾为 262/262 通过，不能替代最新状态。
- 主任务已使用真实 `wcc.exe` 验证新 Journey WXML，并使用 `wcsc.exe` 验证全部 25 个 WXSS；修复旧详情表达式后，完整原生编译由主任务重新执行并记录。

## 明确边界

这是本地草稿恢复，不是批次 4 的离线操作队列或后台同步。媒体、协作邀请、真实分享、Copy、Memory 与导出不在本原生子任务中提前做占位成功。版本冲突保留本机草稿并显示服务端错误，不静默覆盖云端。真实微信账号、请求域名、录音/媒体授权和真机行为仍须后续单列验收；原生编译与控制器自动化不等同真机验证。

主任务最终统一验收：`evidence/batch2-full.tap` 为269/269通过，以上267项快照是修复前历史证据。`evidence/native-batch2-compile.json` 确认全部19 WXML及26 WXSS编译通过；不是微信真机验证。

