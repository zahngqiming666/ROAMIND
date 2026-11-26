# 验收矩阵

所有“通过”必须有实际命令或浏览器证据。当前不代表商业上线。

|场景|批次|证据/状态|
|---|---|---|
|原业务基线|0|Node24.22：209/209，evidence/baseline-backend.txt|
|原生静态结构与旧手账|0|29/29，evidence/client-tests-batch0.tap|
|无订单创建 Journey、旧关联重复不重建|1|243/243，REVIEW-BATCH-1.md|
|跨用户、运营管理员不能读取私人档案|1|243/243，REVIEW-BATCH-1.md|
|18日/超过60日完整访问，跨时区补记|1–2|100日、第100天与跨时区补记浏览器通过|
|一句话/情绪/地点/主动留白，草稿重启|2|269/269；evidence/batch2/latest-browser-report.json 9/9|
|单照片/单视频/单音频、私有媒体配额与重试|3|331/331；evidence/batch3/latest-browser-report.json 8/8；真实解码播放、重载、取消和越权|
|断网记录/重启/恢复/重复重试/冲突|4|399/399；evidence/batch4/latest-browser-report.json 9/9（含真实下载）；身份与公共缓存17/17、Chrome双标签IDB通过|
|两人协作、退出、撤权和原文存续|5|457/457；真实双账号7/7；成员和邀请三档截图、原生21/28及Web构建通过；evidence/batch5/latest-browser-report.json|
|分享裁剪、撤销、源码/API/媒体不泄露|6|531/531；真实分享6/6，含原片解码和举报/撤下/申诉/恢复/撤销；24 WXML/31 WXSS及Web构建；BATCH6-REVIEW.md|
|真实服务评价回流地脉，不传私人记忆|7|580/580；Chrome5/5；原生26/32；真实原评价与本地inbox、503重试最小payload，外部地脉待联调；BATCH7-REVIEW.md|
|Copy只生成私密计划，无订单或虚假经历|8|真实Chrome6/6，独立私密计划/来源撤销/原咨询闭环|
|Memory源记录、统计、闰日、未知时间|9|真实Chrome6/6，来源/日期/导入/实际JSON与ZIP验证|
|导入/导出/媒体包实际可用且权限正确|9|真实Chrome6/6，来源/日期/导入/实际JSON与ZIP验证|
|迁移、备份、恢复与旧业务回归|10|735/735全仓、构建通过，成对恢复与应用7场景及四档截图验证|
|Web桌面/平板/手机截图和完整路径|10|735/735全仓、构建通过，成对恢复与应用7场景及四档截图验证|
|微信工具编译/微信真机/真实外部接入|10|分别记录，不用浏览器替代真机|


最终以PROGRESS.md、batch10-full.txt、batch10-browser-summary.json、application-revision/latest-browser-report.json及native-paper-compile.json为准。WXML/WXSS已真实编译，touristappid导致模拟器打开code10，真机及真实外部联调未完成，不视为商业上线。
