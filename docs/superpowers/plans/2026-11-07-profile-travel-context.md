# 我的旅行、特别珍藏与跨城记录
日期：2026-11-07。用户已授权自主决定并执行，不额外请求方案确认。沿用隔离源码，无生产部署。
## 用户要求与解释
按新的 Cosmos 个人页参考实现头像/姓名、顶部工具、双按钮和两栏内容。「我的旅行」展示真实可访问 Journey；「特别珍藏」为本人私密收藏的 Journey，不冒充社交关注，不展示虚构数字。原订单、支持、隐私、账号功能转入设置，保持可达。
记录时取得本次真实位置并识别省/城市。与本人上次已保存、含行政区的记录比较，跨城市/省时明确选择开始新旅程或放入已有可写旅程；取消不创建旅程，不改旧记录。无已知基线时不虚构跨城。
未取得地点或行政区信息时仍保留原时间、文本、影像和其他真实元信息；声音继续遵守地点或备注规则。新记录 location_pending 标记进入下一次主页提醒，可手填省/市/地点，保留原发生时间和版本。无天气源仍空。
## 接口契约
- place 新增 country_code, province, province_code, city, city_code 字符串；原字段保留。
- Moment 新增 location_pending boolean，老数据默认 false；新采集无行政区时 true，手补行政区后 false。同步、版本冲突、编辑保留一致。
- GET /journey-capture-context => {last_location: {place,journey_id,moment_id,recorded_at}|null,pending_count:number,pending:[Moment前24条]}。只看本人；最新已知行政区记录，创建排序，排除已删除/失效旅程。待补列表支持 GET /moments?location_pending=1&limit=24。
- GET /journey-profile => {journey_count,treasure_count}，可访问真实集合与本人珍藏数。
- GET /journey-treasures => {items:[{id,journey_id,version,journey:Journey含授权cover_media}],total,next_cursor}；POST 同路径 {journey_id} 幂等收藏；DELETE /journey-treasures/:id {version}，不改被收藏内容。撤权/删除内容不再泄露。
- 共享 web/journey-location-model.js 与生成的小程序副本：hasAdministrativePlace(place), normalizeAdministrativePlace(place), localityFromProvider(payload,coords), compareLocations(previous,current) => {changed,comparable,level,previous_label,current_label}。不同城市/省依据明确字段，绝不使用距离阈值。
## 城市识别选型
客户端 BigDataCloud reverse-geocode-client：只允许本次设备标准 API 获取的新鲜 WGS84 坐标，不能从服务端调用、批量或用历史坐标；拒绝 IP fallback。一次用户同意，清楚说明坐标+IP传给该服务用于识别城市，提供手动选项和撤回入口；按账号保存偏好。超时/无网无定位转待补。https://www.bigdatacloud.com/docs/free-api/free-reverse-geocode-to-city-api
不使用公共 Nominatim 默认接口，不引入过时边界数据判断城市。
## 批次与文件归属
- [x] 后端与共享模型：迁移、schema、私密珍藏/上下文 API、行政区纯函数和现有共享字段兼容，权限/版本/同步测试。独立 worker 拥有 server、db、drizzle、共享 location model 及对应测试；不碰 Web 页面。
- [x] 原生：个人页、珍藏、跨城选择、定位授权/失败待补、主页提醒与手补，现有离线队列和媒体保留，原生测试与编译。独立 worker 拥有 miniprogram（共享生成模型除外）。
- [x] Web 个人页：独立 profile-travel.js + 样式，app-shell 的 profilePage 入口、真实珍藏和设置，参考图构图；独立 worker 不碰 client/journeys/media 文件。
- [x] 根任务 Web 记录：客户端识别授权、跨城选择、稳定旅程归属、location_pending 的保存/补录/主页提醒，接入共享模型。root 拥有 web/journeys-ui.js、journey-media.js、capture-layout.js、client.js 和新 travel-context UI 模块。
- [x] 根任务整合：静态/构建/离线资产清单同步；实际浏览器新/旧用户、跨城/同城/不确定、拒绝/离线/迟到响应、手补不改时间、收藏权限和五宽度。独立审查后全套、构建、原生编译、新版源码与预览。
## 审查重点
账号切换隔离；自动结果不能覆盖手填；异步定位在取消后不再操作；跨城未确认不能误存入旧旅程；取消选择无空旅程；待补仅针对本次新记录不批量骚扰历史；本次当前位置不能补写为过去记录地点；离线新旅程的本地 ID 经过现有同步映射；录音规则保留。

## 本轮追加要求（以最后一次澄清为准）
- 我的旅行 / 特别珍藏标签；单个「我的回忆」主按钮承载回忆和年度档案。「我们的回忆」主按钮移除，其共同旅程、邀请、分享与作者授权集成左上角单个分享入口。右上角留空，昵称下方为小编辑按钮，订单 / 设置放页面内。
- 文字是整段手写在同一张彩色标签纸上，纸贴在白色背景上；不是逐行纸条。保留原色系及纸张随时间温暖化。
- Logo 进入真实记录搜索；游心服务、跟团旅行各有常驻大圆角搜索栏，保留实际筛选参数。我的订单为真实业务合并时间线，可按服务 / 跟团筛选并分页。
- 闪电改对话气泡。真实 assistant 消息产生未读点（无数字），在实际显示且对话页面可见后标读，按账号持久隔离，后台回复不能被离开动画误判为已读。
- 设置统管偏好、提醒、城市识别、分享、工作入口与支持；退出登录。注销原因可跳过，投诉 / 倾诉只有显式提交才创建记录，未配置电话不编造号码。
- 注销为真实15天缓冲期，可撤回。精确到期后清理个人内容/媒体/会话/权限，保护共同旅程其他作者的原文；必要交易记录去标识保留并向用户说明。存储失败重试、启动补偿、并发慢写不得恢复已清内容。
- 注销到期与新增未结业务不能形成锁死；未结业务先处理。服务器确认清理时，只清当前账号设备缓存，不能波及另一账号或在缓冲期提前清除。


