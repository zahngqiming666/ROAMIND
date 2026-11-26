# V1.4 Web/H5 与原生界面

本增量保留旧11个小程序页面，新增公司管理与客户增强页。品牌沿用游心红、山林绿、暖纸白、岩墨、金色与琥珀；摄影引用既有已授权素材。首页仍由原模块控制，新增管理与筛选在独立页面展开。

## Web 挂接契约

`web/completion-ui.js`导出 `initCompletion(C)`、`isCompletionPage(page)`、`completionPage(page,parts)`、`completionAction(el)`、`completionSubmit(form)`、`completionChange(el)`。C复用services上下文（api/esc/state/btn/money/can/dialog/refresh/toast/dataForm/needLogin）。模块返回未处理时false/null。

- 路由：`#catalog`、`#content-admin/home`、`#content-admin/reminders`、`#media-library`、`#payment/{diy|service|tour}/{business_id}`。
- action事件为`cmp-*`；目录详情复用旧`experience` action。submit id为`cmp-*`。
- 加载`public/completion.css`；在既有render/action/submit分发前加入上述模块；管理员导航仅授予`*`权限的用户展示。
- 首页消费公共GET `/home-layout`的`home.entries`/`home.modules`，按enabled/order编排。编辑页GET `/admin/home-layout`使用同一`{home}`响应，PUT提交entries/modules/reason。
- 提醒PATCH发送完整规则及version，避免静默覆盖并发变更。渠道为in_app/wechat/sms，目的地及产品线条件为可选。真实投递仍依赖通道授权与服务端调度。

目录支持关键词、地区、类别、预算、时长、季节、人群、状态、服务日期、人数和服务端验证排序。输入预算单位元，API单位分。保留consultation状态，不能将搜索结果视为最终预约确认。旧`/experiences`与详情继续存在，新增高级查询走`/catalog/search`。

视频采用MP4/WebM、32MiB上限、文件SHA256与服务端返回的32KiB分片；失败后停留本页可从失败分片继续。Web经Bearer认证获取Blob再播放，不将凭据拼到URL。原生经Bearer认证下载到临时文件后播放；服务端Range接口仍可用于有授权的播放器请求。

## 原生入口与权限

- 我的 → 高级体验筛选：`pages/completion/completion?mode=catalog`。
- 我的 → 公司服务管理：`pages/business/business`。同一入口也位于公司服务工作台。
- 公司manager可维护项目/参考价格、营业时间、档期、人员、员工权限与指标；dispatcher仅档期/指标；operator/viewer不显示公司管理写入按钮。原任务、报价、分配、核销与履约仍在旧services页，操作按钮按角色过滤；服务端权限是最终边界。
- 个体服务者继续使用原三项同意/协商改期/拒绝，未增加公司表单。
- 跟团订单 → 投诉与评价：`mode=aftercare&id=...`，GET aftercare返回tickets/reviews；POST tickets提交category/description/evidence，POST reviews提交rating/comment。投诉与评价失败保留输入。
- DIY、单项、跟团原订单都有微信支付入口。POST payment-intents后GET intent取得payment_params，仅完整服务端签名参数才调用wx.requestPayment。客户端成功回调不确认付款，也不改订单；提示等待服务端核验。未配置/尚未签发时明确显示不可用或准备中。
- 我的 → 受保护视频，或跟团售后中的视频证据。原生SHA256本地计算，精确分片，失败重试沿用会话、分片位置和幂等键。

## 验证

`node --test tests/native-completion.test.mjs`包含可执行控制器mock请求测试：公司权限、读取、失败保留草稿/幂等、筛选金额/状态、支付仅服务端签名、跟团投诉/评价、SHA256标准向量、视频精确分片与断点重试；也执行Web模块的目录、编排拒绝外链和提醒条件测试。先观察缺少控制器及SHA256用例失败，后实现通过。

`node tests/completion-browser.mjs`供主任务已启动的隔离预览运行，默认4321端口，可通过COMPLETION_BASE_URL指定；输出docs/v14/completion-browser-results.json及screenshots。不会自行启动服务。

以上mock控制器/浏览器验证不等于微信开发者工具、真机、商户实收退款或真实短信/微信投递。需外部补齐小程序域名/平台配置、微信商户与JSAPI权限，以及真机支付取消/网络恢复/视频编解码验收。
## 本轮后续补齐

共享首页配置已经挂接Web和原生。原生home独立控制器读取/config、/visual-config、/home-layout，按enabled/order排列入口和模块；安全hash映射为原生页面，住宿筛选使用既有类别存储与switchTab。仍维持九个默认入口与原有紧凑布局，不增加长首页。

提醒管理增加最近投递的实际状态和失败信息，失败项须填写人工复核依据后POST重试。付款提醒使用管理员明确登记的原订单付款截止时间：GET/POST `/admin/payment-deadlines`，界面输入北京时间并转ISO UTC；不把报价有效期当付款义务。隐私页面以独立 `/me/notification-preferences` GET/PUT管理微信/短信的可撤销明确授权，初始未选中不代表同意。

视频库GET `/media/uploads`显示本人元数据。原生跟团售后可上传或从本人视频库选择证据；创建投诉后POST `/media/:id/bind`，kind为tour_ticket、business_id为返回的投诉编号。视频关联失败保留已创建投诉和待关联状态，重试不会重新创建投诉。

原生assistant使用新dialogue控制器与旧controller混合，仅替换聊天，保留单项需求/推荐及人工联系流程。GET本人会话列表并恢复最近会话，支持新建、选择、删除；创建明确传model_consent（默认false），勾选仅影响下一新会话。POST `/ai/dialogue`发送conversation_id/message，可关联本人三条业务线订单。网络失败保留输入与消息幂等键；不在客户端伪造已完成需求或模型回答。现有会话保持创建时的模型同意，需新建会话改变选择。完整服务端限制见[DIALOGUE.md](DIALOGUE.md)。

Web客户导航、管理员工作台、跟团订单售后/支付、DIY付款、CSS与本地静态模块服务均已挂接。来源归因banner显示明确选择，仅已同意当前来源时在真实成功需求或报名提交后调用operationsTrackInquiry；统计失败不影响业务提交。

最终控制器专项包含22项通过案例。浏览器报告与截图由主任务隔离的本机4321预览生成，读取[completion-browser-results.json](completion-browser-results.json)确认最近一次通过时间；浏览器真实提交测试数据仅写入该隔离库。

原生在地发现者可跳转本人视频库上传，返回后选择本次发现的视频。原发现提交成功后再关联kind=discovery；关联失败缓存已创建记录并重试绑定，避免重复创建。

最终浏览器复核：2026-11-01 15:55（北京时间），12组检查通过，page_errors为空。包含真实H264编码测试片段的Blob解码播放、Range与越权拒绝、发现提交后视频绑定，以及Web多轮助手持久化/删除。测试片段为FFmpeg生成的1秒纯色验证素材，不是业务供给或用户素材。
