# 游心到办了么：现有离线分享协议核对

核对基线：`zahngqiming666/BAN-Leme` 的 `main` 提交 `e364b7308b99955f53d6c7d7c04e404bee3bcbf9`（3.7 / 371）。本记录来自源码只读检查；没有修改 BAN-Leme，也没有声称完成跨应用真机验收。

## 已有入口与确认边界

公开入口是 `com.banleme.app.MainActivity`，Manifest 声明了 `ACTION_SEND`、`ACTION_SEND_MULTIPLE`、`ACTION_PROCESS_TEXT`，支持 `text/plain`。没有声明用于此功能的 `ACTION_VIEW` / URI scheme，不能发明 deeplink。

游心应发送 `Intent.ACTION_SEND`，MIME 为 `text/plain`，把说明文字和一个克隆码放入 `Intent.EXTRA_TEXT`，可用 `EXTRA_SUBJECT` 提供说明标题。只有用户主动选定的单项日程被发送。接收链为：`IncomingShareDecoder.decode` → `OfficeViewModel.receiveExternal` → `receiveText` → `TaskShareCodec.decode` → 核对确认页。

这条路径在解析克隆码后直接返回，不调用模型。办了么要求用户核对时间、提醒方式、目标空间并确认后才写入日程。发送端启动目标 Activity 只表示打开了接收入口，没有成功回执可证明用户已保存或提醒已调度；按钮反馈应为“已打开办了么，请核对后保存”。通知、精确闹钟等系统授权仍由办了么按其原流程处理。

## 编码

格式为 `bangtask:v1:` 加 UTF-8 JSON 的 **Base64URL，无填充**。字符集为 `A–Z a–z 0–9 _ -`，不能使用普通 Base64 的 `+`、`/` 或 `=`。

```js
// Android 可使用 java.util.Base64.getUrlEncoder().withoutPadding()。
const payload = {
  v: 1,
  title: '洱海东岸散步',
  due: epochMilliseconds, // 从已明确的日期、时间和时区计算
  durationMinutes: 90,
  notes: '来自游心 · 用户已选择的这项日程',
  location: '用户确认的集合地点',
  city: '大理',
  priority: 0,
  tone: 'DEFAULT',
  lead: 15,
  repeatMode: 'NONE',
  repeatUnit: 'WEEK',
  repeatEvery: 1,
  repeatZone: 'Asia/Shanghai'
};
```

`TaskShareCodec.decode` 仅取输入中**第一个**匹配的 token，当前协议没有批量导入。多个 token 拼进一次分享仍只处理第一项，因此本轮使用“选择一项 → 打开办了么 → 用户确认”的现有能力。`ACTION_SEND_MULTIPLE` 也不能把这个单项 codec 变成批量协议。

## 已核实约束

| 字段 | 接收端规则 |
|---|---|
| 完整输入 | 不超过 50,000 个 UTF-16 code unit |
| 编码部分 | 8–24,000 个 Base64URL 字符；解码后不超过 18,000 bytes |
| `v` | 必须为 `1` |
| `title` | trim 后非空，最多 120 个 UTF-16 code unit；发送端也应先校验，不能悄悄截断用户标题 |
| `due` | 毫秒时间戳，范围 `1..4102444800000`；或显式 `null` |
| `durationMinutes` | 正整数，只能与非空 `due` 一起使用 |
| `notes` | 最多 3,000 个 UTF-16 code unit |
| `location` / `city` | 最多 200 / 100 个 UTF-16 code unit |
| `contact` / `next` | 各最多 200 个 UTF-16 code unit；本轮无需发送联系人 |
| `priority` | `0..2` |
| `lead` | `null` 或 `0..43200` 分钟；只发送用户选择的提前量 |
| `tripKind` | 可省略，或 `LOCAL` / `OUT_OF_TOWN` |
| `tripDay` | ISO 日期；仅允许在 `tripKind` 非空且 `due` 非空时提供 |
| `deadlineDate` | ISO 日期；有 `due` 时必须为空或省略 |
| `calendarDay` | ISO 日期；只能在 `due` 为空时提供 |
| `repeatMode` | `NONE` / `FIXED` / `AFTER_COMPLETION`；后两者要求有 `due` |
| `repeatUnit` / `repeatEvery` | `DAY` / `WEEK` / `MONTH` / `YEAR`；间隔 `1..365` |
| `repeatZone` / `advanceZone` | 空或合法 `ZoneId`，最多 80 字符 |
| `advanceDays` | `null` 或严格整数 `1..365`，并且需要日期锚点 |
| `advanceHour` / `advanceMinute` | 严格整数 `0..23` / `0..59`，缺省为 `9` / `0` |

### 时间与日期

`due` 是绝对时间点，不是“本地时间字符串”或秒数。发送端用日程明确的时区（云南行程通常为 `Asia/Shanghai`）解析日历日期和 `HH:mm`，再转为 epoch milliseconds；不要依赖运行宿主或手机的隐式时区。接收端 `toDraft` 会把这个时间点按办了么当前 clock zone 展示，但不改变时间点。

只有日期、没有确认时间的条目不能猜一个闹钟时间。可传 `due:null` 和 `calendarDay` 进入日期事项核对，或先让用户补齐时间再发送。`tripDay` 允许保留旅行日期与提醒锚点的区别，但不能同时错误填写非空 `deadlineDate` 与 `due`。

相同标题、时间和日期的已有事项会显示重复提示，用户再次保存仍可能创建新事项；现有协议没有外部记录 ID 的幂等回执，发送端不要自动重发或声称自动去重。

## 包查询

`app/build.gradle.kts` 明确声明以下安装身份：

- 标准版：`com.banleme.app`
- 圈子并装版：`com.banleme.personal.circles`
- 预览版：`com.banleme.app.preview`

游心可为这三个已知包增加 Android `<queries><package .../></queries>`，或声明 `SEND` + `text/plain` 查询。找到用户选择的已安装包后用 `setPackage` 限定发送；若均未安装，应说明并提供保留日程文件或系统分享入口。预览版是否可继续使用由目标应用自身决定，不能把“已安装”当成“接收成功”。

## 核对来源

- [AndroidManifest.xml](https://github.com/zahngqiming666/BAN-Leme/blob/e364b7308b99955f53d6c7d7c04e404bee3bcbf9/app/src/main/AndroidManifest.xml)：MainActivity 的分享入口；提醒 receiver 为私有。
- [TaskShareCodec.kt](https://github.com/zahngqiming666/BAN-Leme/blob/e364b7308b99955f53d6c7d7c04e404bee3bcbf9/app/src/main/java/com/banleme/app/domain/TaskShareCodec.kt)：v1 编解码、长度与时间约束、重复提示、单 token 限制。
- [IncomingShareDecoder.kt](https://github.com/zahngqiming666/BAN-Leme/blob/e364b7308b99955f53d6c7d7c04e404bee3bcbf9/app/src/main/java/com/banleme/app/platform/IncomingShareDecoder.kt)：仅读取 Intent 中携带的内容。
- [OfficeViewModel.kt](https://github.com/zahngqiming666/BAN-Leme/blob/e364b7308b99955f53d6c7d7c04e404bee3bcbf9/app/src/main/java/com/banleme/app/ui/OfficeViewModel.kt)：`receiveExternal`、`receiveText` 与 `confirmDrafts` 的离线核对和确认保存流程。
- [app/build.gradle.kts](https://github.com/zahngqiming666/BAN-Leme/blob/e364b7308b99955f53d6c7d7c04e404bee3bcbf9/app/build.gradle.kts)：三种包名和当前版本。
