# 原生微信小程序重设计交付记录

日期：2026-11-07。本文件按用户最新白色参考更新，覆盖此前的深色底和「记录｜回忆｜跟团｜服务」四栏方案。AI 对话与分享功能由对应工作项维护；本轮实际编译包含它们的当前原生页面。

## 当前界面与入口

- 白色画布、黑色正文、灰色辅助信息。底部左侧白色悬浮胶囊内为四个图标：瞬间、游心服务、跟团旅行、我的；右侧独立圆形记录入口。实际 app.json tabBar 与 navigation.js 一致，profile 是 tab；回忆集合改为可导航的二级页面，仍可从顶部「回忆」和「我的旅程」进入。
- 默认主页是瞬间。正常从主页冷启动时，在其上自动打开一次独立记录页；关闭后返回瞬间，内部切换 tab 不再次弹出。分享等深链接冷启动保持原路由，之后内部回到瞬间也不强行弹出记录器。
- 记录页为白色全屏，输入框主动 focus。监听微信实际 keyboardHeight，把输入胶囊与关闭按钮放到报告的键盘高度上方；高度有边界限制。此处只证明绑定和控制器逻辑，未声明真机输入法已弹出。
- 四个主选项为「拍照／上传影像／拍摄视频／录音」。「上传影像」通过同一个相册选择器支持照片和视频（mediaType 为 image / video，最多 6 项）；分别保留真实 MIME、原始字节与既有 32 MB 文件上限、60 秒拍摄参数。拍照与拍摄视频继续分别传递 image / video + camera；相册传递 album，不在打开页面时请求摄像或麦克风。
- 左上时钟进入真实记录历史，按 recorded_at / created_at 从近到远排序，保留分页和本机记录。进入历史前保存当前账号草稿，返回恢复原输入和焦点；打开历史单条使用原鉴权详情页。
- 标题和旅程非必填。情绪、历史时间、旅程和可见性留在展开选项中。新增记录默认私密，保留原来的权限、草稿、离线队列、上传、冲突和成员可见性含义。

## 内容表现

- 图片只使用本人或当前有权读取的真实媒体，照片缩略高宽比限制为 0.75–1.5，完整详情仍可读原图。文字、声音和照片卡片主要圆角为 24px。
- 文字便签使用项目已有的 Long Cang / SIL OFL 字体资源（RoamindPaperNotes），轻微旋转、透明胶带与细纸边。只给无照片/音视频附件的文字记录使用手写正文；导航、表单、声音与交易信息保持系统字体。
- 文字/声音保持参考五色：朱红 #c45748、海青 #286c7d、沙色 #b29e8a、蓝紫 #758dec、深青 #1f4e52。按记录标识稳定分配，不推断人的情绪，不改原数据或原照片。浅色深墨、深色奶白。
- 音频点击卡片内播放/暂停，单例播放器允许继续同一声音；时长来自真实本机录音时长、服务端媒体 metadata.duration_seconds 或微信播放器实际 duration。没有可读时长时只显示「轻点播放」，不伪造秒数。
- 视频在原卡片中读取受保护媒体，再显示原生 controls；媒体按钮与播放器使用 catchtap，不冒泡成进入详情。页面隐藏、切换集合视图、进入缩放画布或打开记录器时停止声音并清除内嵌视频状态。账号/页面代次变化后丢弃迟到媒体响应。
- 旅程集合封面使用 GET /journeys 的真实 cover_media / visible_moment_count，最多三张，走现有鉴权下载；无可用照片时只显示文字占位。首次打开集合默认连续阅读。
- 服务首页使用已生成的情绪配图：coffee-morning、sunlit-room、blue-evening、windy-path，通过现有 apiBase 资源路径加载，并标明 AI 创作配图不代表实际供应商设施。本人媒体和真实商品图片不替换。

## 时间、地点与声音规则

- 新普通记录默认真实当前 ISO 时刻、exact 精度和时区，随后自动尝试微信 getLocation；用户已明确要求默认记录地点。页面显示当前时间和获取状态，拒绝或失败显示「未获取地点，可填写备注或重试」。可主动重试定位，不强制跳转设置，不阻塞一般文字或照片记录。
- 恢复草稿、编辑历史和明确导入旧媒体不会用今天覆盖其时间，也不会自动覆盖历史地点；原有近似日期/日期不详操作保留。定位迟到时如账号、草稿或手写地点已变化，丢弃或保留用户先前输入。
- 保存声音按选中附件的真实 MIME 判断；本机附件、已有云端附件均检查。必须有非空文字备注，或名称/地址等有意义地点，或有效经纬度对（含 0,0）。没有两者则显示解释并保留草稿和附件。原有声音只读不受影响；修改/新写入也由服务端 AUDIO_CONTEXT_REQUIRED 再验证。
- 天气没有已配置且可用于此产品的真实来源，本轮不保存或显示虚构天气。未扩展受保护 place 字段白名单。

## 数据与导航修正

- 已载入 60 条 → 打开第 46 条 → 返回，恢复全部已载入分页、日期筛选、视图和滚动位置。详情自己的读位不覆盖集合读位；AI 返回同样先复核并补齐分页。
- 列表内保存保留原列表，集合内保存保留集合与日期，编辑单条保留详情返回栈。独立记录页保存完成返回其下方页面，并如实提示私密同步或本机待同步状态；新建旅程不强制进入详情。
- 详情独立「移入旅程」面板：先同步、解析 cloud IDs 并读取最新版本，只列出可编辑目标。调用已有 POST /moments/:id/move；失败保留选项与幂等键。成功始终私密并撤回旧分享，本机更新归属/版本、失效封面、递增 readEpoch；并发本机编辑进入明确冲突保留原稿。
- tours-home / services-home 是实际 tab 包装；原 tours / services 继续作为带参数的非 tab 详情页，订单、咨询返回栈和预约流程保留。修正原 tours 条件和循环的静态字符串为真实 WXML 绑定。
- AI 服务预填只在 from=assistant 且 owner 匹配时消费，按白名单填草稿并保留 SKU 复核；不会自动预约或提交。

## 文件清单

基础和导航：miniprogram/app.{js,json,wxss}；components/gallery-header.wxml；custom-tab-bar/index.{js,wxml,wxss}；styles/gallery-system.wxss、gallery-commerce.wxss；utils/navigation.js、controller.js（profile tab 选择态）。

记录和回忆控制器：utils/journeys.js、journey-gallery.js、journey-canvas.js、record-composer.js、journey-capture-context.js、journey-inline-media.js、journey-media.js、journey-move.js、journey-offline.js。

记录和回忆页面：pages/journey/journey.{js,json,wxml,wxss}、journey-wall.wxml、journey-context.wxml、journey-gallery.wxss、journey-white.wxss；pages/journeys/journeys.{js,json}；pages/journey-record/journey-record.{js,json}；pages/record-history/record-history.{js,json,wxml,wxss}；pages/journey-memory/journey-memory.{wxml,wxss}；pages/profile/profile.{json,wxml}。

商业入口：utils/services.js；pages/tours/tours.{wxml,wxss}；pages/services/services.{wxml,wxss}；pages/tours-home/tours-home.{js,json,wxml,wxss}；pages/services-home/services-home.{js,json,wxml,wxss}。

测试：tests/redesign-native.test.mjs（现 27 项）；tests/journeys-native.test.mjs；tests/journey-native-media.test.mjs；tests/journey-paper-native.test.mjs。未修改共享生成模型、同步脚本、Web、服务端或原始源码 ZIP。既有字体文件直接引用，没有改生成字体。

## 验证证据

- Node v24.22.0 执行全部 tests/*native*.test.mjs：223 项通过，0 失败。包含真实 SQLite 媒体导入及服务端新声音约束、现有 AI/分享/离线/权限测试。
- 随后的最后启动、历史排序和视图切换媒体清理改动：redesign-native + journey-canvas-native 36 项通过（27 + 9），0 失败。该次为小范围验证，不等于又一次完整全套结果。
- scripts/verify-native.mjs 调用本机微信开发者工具 wcc.exe / wcsc.exe：36 个 WXML、48 个 WXSS 通过。最新输出 WXML 535649 bytes，WXSS 375051 bytes。机器证据：work/native-compile/result.json。
- 新增回归涵盖冷启动一次/深链接不抢路由、默认真实精确时间、定位拒绝和跨账号迟到响应、实际 MIME 声音约束、摄像/相册来源区分、键盘高度边界、草稿/历史返回、单例音频暂停继续、原位播放不跳转、集合切换停止播放，以及此前分页/移动/权限问题。

- 最新「上传影像」合并增量：journey-native-media + redesign-native **53 项通过，0 失败**。新增真实 PNG / MP4 字节的同次相册选择回归，核对两类 MIME、原始字节、6 项数量、60 秒拍摄参数、camera / album 区分及四入口文案；真实编译再次通过 36 WXML / 48 WXSS。

## 真实验证边界

没有原生真机手机截图证据。Node 中 wx mock 证明控制器行为，WXML/WXSS 实际编译证明微信语法可编译，两者都不等于真机验收。仍需开发者工具交互/真机检查：微信键盘实际弹出与遮挡、safe area、自动定位权限流程与系统拒绝重试、相册/麦克风权限、原生音视频控件、实际媒体解码、网络切换下读位、微信文件保存/打开。生产微信登录、支付与供应商履约不在本轮编译证明范围内。

集合封面需部署本轮 GET /journeys 字段；旧接口缺字段时显示文字占位。新声音写入规则需部署 AUDIO_CONTEXT_REQUIRED 后端校验。默认地点只有系统真正返回时才记录，天气保持未接入。
