# 本机账号数据清理范围

`web/account-local-cleanup.js` 导出 `clearLocalAccountData(owner, options)`。调用方必须先拿到服务端明确的 `ACCOUNT_DELETION_DUE` 或 `ACCOUNT_INACTIVE`，停止当前账号的记录同步、草稿与媒体写入，并清理页面内存/身份状态。申请注销后的 15 天 pending 阶段不调用本模块。模块自身不请求服务器，不判断注销状态，也不注销其他页面。

仅删除以下指定 owner 的数据：

- IndexedDB `youxin-private-records-v1` 的 `accounts`：逐行匹配 `row.owner === owner`。
- IndexedDB `youxin-private-media-v1` 的 `uploads`：逐行匹配 `row.owner === owner`，包含附件 Blob。
- localStorage：`youxin-private-v1:${encodeURIComponent(owner)}:` 命名空间下的草稿，以及 `youxin:city-lookup-consent:v1:${owner}`、`youxin:assistant-read:v1:${owner}`。
- sessionStorage：`youxin-dialogue-v2:${owner}`；`youxin-service-intent` 只有 JSON 中 `_owner` 或 `owner` 明确匹配、且两者没有归属冲突时删除。

不清空数据库，不删除数据库，不触碰其他账号、未标注 owner 的服务 intent、通用旅行需求草稿、公共配置、登录返回地址或身份凭证。身份缓存与凭证由调用方已有的账号生命周期逻辑处理。没有数据库时中止初始建库事务，不创建空库。

成功返回 `{owner, complete:true, stores}`，各 store 提供 `status` 与实际删除数 `deleted`。API 缺失、浏览器权限拒绝、事务失败、存储删除未生效均不会被当成成功：抛出 `code = LOCAL_ACCOUNT_CLEANUP_PARTIAL`，在 `error.result` 保留各存储的已完成与失败状态。失败时已成功的其他存储不会回滚；调用可安全重试。只确认当前浏览器中、已停止写入的指定账号存储清理，不声称其他设备、独立备份或仍运行的其他页面已同步删除。
