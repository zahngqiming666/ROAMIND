# 内部界面审查

这是仓库维护工具，不在普通 App 导航里出现。它只读取颜色规则、共享手账配色与预览组件，不连接业务 API，不读取旅行记录或账号资料。

## 使用

需要 Node 24.22.0 以上，无额外运行依赖。在仓库根目录执行：

```sh
npm run ui:tokens
npm run ui:audit
npm run ui:review
```

浏览器打开命令给出的 `http://127.0.0.1:4178`。可用 `npm run ui:review -- --port 4180` 改端口；服务器始终只监听本机，并且只提供明确列出的工具资源。未暴露仓库目录、数据库或任意文件读取路径。

`ui:audit` 默认写入 `work/ui-audit.json`；自定义输出可用：

```sh
npm run ui:audit -- --json work/release-ui-audit.json
```

输出包括可读摘要和 JSON。颜色或生成资源漂移失败返回退出码 **1**；参数、文件读取等导致检查无法执行时返回 **2**。不要用只看控制台“完成”或四舍五入后的数字代替退出码判断。

## 单文件离线快照

要把当前审查工具交给没有仓库环境的人，在仓库根目录生成一个可下载后直接用浏览器打开的 HTML：

```sh
node scripts/build-ui-review.mjs
node scripts/build-ui-review.mjs --output ../deliverables/ROAMIND-UI-Review-2.1.2.html
```

不传输出路径时，文件写入仓库旁的 `deliverables` 目录，文件名中的版本取自 Android `versionName`。生成器先只读核对颜色资源是否与 token 源一致；如有漂移会停止，不修改 App 资源。HTML 内嵌原审查页、四份样式、三份共享全局脚本、共享颜色检查算法和 token 数据，并保留 Phosphor Icons 的 MIT 许可。它不加载外部资源、不访问业务接口；来源网址只作为文字保留。

文件中的 **2.1.2 离线快照** 代表生成时的规则，不会联网更新。持续维护请使用上面的仓库工具，修改颜色后重新生成快照。审查记录仍保存在当前浏览器；`file://` 存储支持由浏览器决定，移动或重命名文件、换浏览器、清除存储，都可能使旧记录不可见。读取被禁止时会禁用保存，写入失败时会保留表单并明确报错，不会将未写入的记录显示为已保存。重要记录请及时导出 JSON；保存失败时先复制未提交的备注。

`design/review/standalone.browser.mjs` 可用真实 Chrome 验证生成文件：设置 `ROAMIND_REVIEW_HTML` 指向 HTML，按文末说明设置浏览器与 Playwright 路径后执行 `node design/review/standalone.browser.mjs`。此检查使用 `file://`，覆盖主题、七种状态、九份配色、记录保存/重载/导出、存储拒绝和零外部请求。

## 检查什么

`design/color-checks.js` 由命令行与可视页共同使用，同一算法检查：

- 深浅两套主题下，正文和次要文字对 `bg / surface / raised` 至少 4.5:1。
- 主按钮文字对按钮底色至少 4.5:1；焦点轮廓和关键控件边界对背景至少 3:1。
- 七种状态的文字对状态底色至少 4.5:1，状态边界对底色至少 3:1，并具备文字、图标和含义。
- `miniprogram/utils/journal-design.js` 的九份现有手账配色中，正文、次要文字、强调文字对纸色至少 4.5:1。
- 项目规则不能被调低来掩盖失败；生成器 `--check` 检查生成 CSS / JS 与 token 源文件漂移。

算法采用 WCAG 的相对亮度计算，sRGB 分段阈值为 0.04045。色值必须是不透明 `#RGB` 或 `#RRGGBB`，不猜测透明色的真实背景。通过判定直接比较原始浮点值；例如 **4.499:1 不通过 4.5:1**。JSON 保留原始数值。

自动色值通过不代表整个 App 已通过无障碍审查。真实图片背景、透明层、具体字号、焦点顺序、读屏名称、触控区域仍需检查。44 CSS 像素是本项目的控件目标，不作为全部页面已经合格的声明。可视页会演示真实共享组件，便于人工核对。

参考：

- [WCAG 2.2 文字对比度说明](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)
- [WCAG 2.2 非文本对比度说明](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)
- [WCAG 2.2 相对亮度定义](https://www.w3.org/TR/WCAG22/#dfn-relative-luminance)

## 审查记录

选择页面、问题类型、严重程度，并填写复现步骤后保存。记录使用这个工具独立的浏览器存储键 `roamind.internal.ui-review.v1`，不混入 App 的本机数据。可以按页面、类型和程度筛选，标记已解决或重新打开，并导出包含检查证据的 JSON。

导出会保留记录创建时间、预览主题、视口尺寸、当前处理状态与原始检查值。工具不会将它们发送到服务器。请勿在备注里填写手机号、账号密钥或用户个人资料。浏览器存储清理或更换端口会影响记录可见性，重要审查完成后请导出留档。若已有记录无法解析，工具会停止写入并保留原值，不自动清空。

## 维护与回归

颜色只改 `design/ui-tokens.json` 后重新生成，不手改生成 CSS / JS。手账配色仍以共享 `journal-design.js` 为准。

```sh
node --test tests/ui-colors.test.mjs
```

可选真实浏览器检查位于 `design/review/review.browser.mjs`。使用仓库 Playwright 或通过 `ROAMIND_PLAYWRIGHT` 指定模块；`ROAMIND_QA_BROWSER` 指定已安装浏览器，`ROAMIND_QA_OUT` 指定报告和截图目录。脚本检查 320px 深浅主题、控件尺寸、反馈、记录保存/重载/筛选/导出及存储隔离。全部是合成审查内容。
