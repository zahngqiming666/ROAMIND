# 批次4：离线外壳与身份边界

## 实现

`web/journey-bootstrap.js` 在网上核实身份后只保留账号ID和显示名，用来选择本机数据分区。离线恢复不会带回员工权限、完整客户资料或凭据，也不意味着云端会话仍有效。实际同步先核实 `/me`，并由 `X-Journey-Owner` 在服务端阻断凭据变化瞬间的错账号请求。

Cookie身份使用本机共享的最小档案；Bearer档案保留在当前标签的sessionStorage并绑定token的SHA256指纹，token不写入localStorage。不同Bearer标签不会互相覆盖身份。关闭后丢失Bearer会话的标签须重新验证身份才能访问对应分区；已保存的记录和待传附件保留。Cookie身份的关闭重开、断网恢复已在真实Chrome验证。

登录、退出、换账号和跨标签身份事件有独立的过期回调检查；已经退出后到达的旧登录、身份读取、验证响应不能重新解锁或回写旧档案。401使同步暂停，待核实原账号；不会换成另一个账号继续上传。

`scripts/sync-offline-assets.mjs` 从现有Web源文件生成公共离线外壳、资源清单及内容版本。原Node服务启动和Vinext构建前都会同步，不需要另外安装一套前端。`public/journey-sw.js` 只预缓存清单中的公共文件；断网导航回退到生成的 `offline.html`。API、原片、上传、分享、带认证头、跨源或任意动态页面均不进入此缓存。缓存升级只删除旧公共外壳，不删除账号记录库。

开发中改动源文件后，重启本地服务或重新运行构建以更新离线资源；浏览器在下一次注册检查时取得新版本。生成文件由脚本维护，不直接编辑。部署需HTTPS；本地loopback属于浏览器可用的安全环境。

## 验证

- `tests/journey-bootstrap.test.mjs` 与独立 `journey-bootstrap-review.test.mjs`：最小身份、401/403、账号变化、存储不可用、退出后的迟到响应、跨标签与不同Bearer分区。
- `tests/journey-shell-cache.test.mjs`：精确静态白名单、禁止私人响应缓存、凭据省略、仅清理过期公共外壳。
- `tests/journey-offline-shell-browser.mjs`：真实Chrome关闭页面后断网重开、检查CacheStorage内容；证据 `evidence/batch4-shell/latest-browser-report.json`。
- `tests/journey-offline-browser.mjs`：完整九组离线记录、附件解码、两个标签并发、联网恢复、冲突、墓碑、地图与切账号流程。证据 `evidence/batch4/latest-browser-report.json`。

本机存储不是服务器备份。用户清理浏览器数据、磁盘写入失败或浏览器禁止持久存储时，不能承诺待同步内容已经云端保存。写入失败保留表单并报错；本批没有以静默直传绕过本机队列。

实现参考：[MDN Service Worker](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers)、[MDN CacheStorage](https://developer.mozilla.org/en-US/docs/Web/API/CacheStorage)。
