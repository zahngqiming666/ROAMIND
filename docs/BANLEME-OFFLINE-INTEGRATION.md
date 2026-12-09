# 游心到办了么：旧版单项与批量行程通信

> 本文保留 2.1.x 的 `bangtask` 历史协议与当时接收端核对依据。3.0 的行程提醒入口已改为「行前准备包、每日晨报、硬预约」三级预览，使用 `banleme://import_tasks?source=roamind&version=1&payload=…`；当前发送规则、字段和接收端要求以 [3.0 联动协议](BANLEME-IMPORT-PROTOCOL.md) 为准。安装了旧版办了么不等于支持新协议，3.0 会检测对应处理入口并提供文本/日历后备。

## 2.1.x 发送端合约

行程提醒，包括只选一项和每项旁的「添加到办了么」，都使用办了么 PR #27 的 `bangtask:v2:` 握手，见文末「免费行程握手（v2）」。同城本体的 `tripKind` 是 `LOCAL`，不会发成会被办了么 `readSingle` 当成异地的 `bangtask:v1:` + `OUT_OF_TOWN`。付费服务不进入这份握手。游心不发送 `bangtask:v3:`，也不要求接收端声明版本 3。

## 本轮修复的缺口

核对基线为办了么 main `8ab3754278e2fd980af1fa3190ff62221ccfd6f6`（3.8 / 380）。办了么已经有多事项核对、选择和确认保存的界面，但其 `TaskShareCodec.decode` 原先只取第一个 `bangtask:v1:` token，`OfficeViewModel.receiveText` 也只把一个草稿交给核对页。把多条单项码拼接或改成 `ACTION_SEND_MULTIPLE` 都不能保证完整接收。

游心 2.1.8 增加一次发送所选安排的入口，并使用明确的 v2 批量包。办了么配套 3.8.1 / 381 接收补丁将整批已校验的候选交给原有核对页，保留原来的用户选择、取消和确认保存事务。没有改变提醒权限、通知调度或数据库。

接收补丁在独立源码中构建和验证，不混入另一工作树的改动，也不自动合入 main。实际发布状态与验证结果见本次交付记录。

## 一次发送，集中确认

用户在游心的“行程提醒”中按天或逐项选择安排，可以修改出发日、每项时间、提前量和默认时长，然后点击“发送到办了么”。未安排到具体日期的项目不能被选中；任一所选时间无效或已经过去时，整次发送停止，用户可以修改或取消选中。

游心用 `Intent.ACTION_SEND`、`text/plain` 和 `Intent.EXTRA_TEXT` 向用户选择的已安装包发送一个完整 token。公开接收链为：

`IncomingShareDecoder.decode → OfficeViewModel.receiveExternal → receiveText → TaskShareCodec.decodeMany → showReview → 用户集中核对与确认`

这条结构化分享链路不调用模型。打开办了么仅表示接收入口已打开；它不是保存成功回执。游心的反馈始终提示用户在办了么核对后确认，不自动重发，不声称事项已保存或提醒已调度。

## 格式和边界

单项继续使用 `bangtask:v1:`，批量使用 `bangtask:v2:`。后面均为 UTF-8 JSON 的 Base64URL，发送端不使用填充字符。

```json
{
  "v": 2,
  "items": [
    {
      "v": 1,
      "title": "出发去沙溪",
      "due": 1904603400000,
      "durationMinutes": 60,
      "notes": "大理到沙溪\n带水，到后联系",
      "location": "大理站",
      "lead": 30,
      "priority": 1,
      "tripKind": "OUT_OF_TOWN",
      "tripDay": "2030-05-10"
    }
  ]
}
```

示例中的时间戳必须由对应日期、时刻和时区计算；业务代码使用 `YYYY-MM-DDTHH:mm:00+08:00`，不依赖宿主隐式时区。接收端按自己的时区展示同一个绝对时间点。

| 项目 | 约束 |
|---|---|
| 批量数量 | 1 至 50 项，保留顺序；同名不同日期或时间不能被去重丢弃 |
| v2 解码字节 | 最多 36,000 bytes |
| v2 编码长度 | 最多 48,000 Base64URL 字符 |
| 接收输入 | 最多 50,000 个 UTF-16 code unit；只允许一个版本化 token |
| v1 | 原有 24,000 编码字符 / 18,000 解码字节上限 |
| 子项 | 复用 v1 字段校验；任意子项不合法时整批拒绝，不返回部分成功 |
| 标题 | trim 后非空，最多 120 个 UTF-16 code unit；不截断标题 |
| 时间 | 毫秒时间戳 `1..4102444800000`；游心只发送已明确的日期和时间 |
| 时长 / 提前量 | 游心支持 1 至 10,080 分钟 / 0 至 43,200 分钟 |
| 说明 / 地点 | 最多 3,000 / 200 个 UTF-16 code unit |
| 字段范围 | 只发送提醒所需字段；不带私人对话、片刻、账号资料或本机记录 ID |

新接收器拒绝多个 v1/v2 token 混在同一次输入、损坏的 UTF-8、过大包、未知版本和非法子项。`decode` 这个旧单项 API 也不会默默取批量包的第一项。

## 旧版兼容和包发现

接收端在 `application` 中声明整数元数据：

```xml
<meta-data android:name="com.banleme.TASK_SHARE_VERSION" android:value="2" />
```

游心通过 PackageManager 读取这个能力值。发送多项前，界面和原生桥都会再次检查它；没有 v2 能力的旧版不会收到一个可能漏项的批量包。选择一项时仍走 v1，可继续使用每项旁的“添加到办了么”。没有安装办了么时可复制提醒码，或保存包含全部所选安排的日历文件。

支持的已知包名保持不变：`com.banleme.app`、`com.banleme.personal.circles`、`com.banleme.app.preview`。只向用户选定的已安装包发送，不发明没有声明的 deeplink。

## 验证范围

- Node 测试覆盖批量封装、顺序、多日同名事项、字段白名单和大小限制。
- 浏览器测试从可见行程入口选择多项，确认只调用一次发送、未定日期不发送、无效项目整批阻止、旧版单项兼容和未安装时复制。
- `android/qa/reminder-transfer.mjs` 用真实 JS 发送器产生中英文、换行、标点和 emoji 数据，交给真实 Java 原生桥校验器编译运行；它不是 Android 运行时测试。
- 配套办了么以这份真实发送数据运行原始 Kotlin 接收器及既有确认/取消流程测试，逐项核对标题、时间、说明、地点、时长、提前量和旅行日期。
- 当前环境无 adb 设备，模拟器加速检查报告缺少 VMX/SVM。没有把 JVM 或模拟桥结果写成真机通信成功。

最终计数、源码哈希、安装包版本与签名见 `docs/validation/DEMO-2.1.8.json` 及配套接收版本的验证记录。

## 免费行程握手（v2）

对齐办了么 PR #27，HEAD `44ef1d5f0925dae73c95f6e27cbad785d10c4780`，字段以该仓 `docs/roamind-trip-handshake.md` 为准。游心不发送 `bangtask:v3:`，也不读取或要求 `TASK_SHARE_VERSION` 大于 2。

游心提供的服务和行程安排是分开的。行程安排免费。发到办了么的是免费行程安排，不含包车、旅拍等付费服务，也不对行程安排收费。

订票提醒不是事项到点提醒。张董 2026-12-06 的原话是「订票提醒备注清楚」。订票提醒的文案在办了么里改。游心这里只记下这个区别：订票提醒用来把订票这件事写清楚，不是某条事项到了钟点之后的那一次提醒。

行程只在地点变更时成立。张董的原话是：「现在异地事项全部自动做成了行程，其实行程只有地点变更的时候需要，在地点变更期间（例如去了成都，在成都期间的就不能算行程）」。因此出发、换城、返程才是行程；到了当地之后、还停在同一地点的事项按当地事项发送，`tripKind` 为 `LOCAL`。不因为整趟去了外地，就把停留期间的活动都标成 `OUT_OF_TOWN`。

### 跳转

用户选定已安装的办了么包，并且 `com.banleme.TASK_SHARE_VERSION` 至少为 2 时，游心用一次分享打开导入页：

```text
Intent(ACTION_SEND).setType("text/plain").putExtra(EXTRA_TEXT, token).setPackage(包名)
```

`EXTRA_TEXT` 是完整的 `bangtask:v2:` token。打开办了么只表示导入页已经打开，不是保存成功。同城即使只有一项，也是 `bangtask:v2:`，`items` 里 `tripKind` 为 `LOCAL`，不写 `departure` / `return`。异地即使只添加一项，也要带上出发和返程；缺了就不发送，并进入行程页补录。版本低于 2 时不发送。旧的 `bangtask:v1:` 编码函数仍留在代码里，行程提醒页不再用它把同城标成 `OUT_OF_TOWN`。

### 包体

信封是 `v: 2`、`kind: "ITINERARY"`、`charge: "FREE"`。`items` 只放行程本体，不写 `leg`。出发和返程放在信封的 `departure`、`return`，形状与本体相同，并且带地点。

```json
{
  "v": 2,
  "kind": "ITINERARY",
  "charge": "FREE",
  "items": [
    {
      "v": 1,
      "title": "古桥散步",
      "due": 1904603400000,
      "durationMinutes": 60,
      "notes": "大理到沙溪",
      "location": "玉津桥",
      "lead": 30,
      "priority": 1,
      "tripKind": "LOCAL",
      "tripDay": "2030-05-10"
    }
  ],
  "departure": { "v": 1, "title": "出发", "location": "大理站", "tripKind": "OUT_OF_TOWN" },
  "return": { "v": 1, "title": "返程", "location": "沙溪", "tripKind": "OUT_OF_TOWN" }
}
```

示例里的时间戳必须按 `YYYY-MM-DDTHH:mm:00+08:00` 计算。上面的数字只说明字段位置。

| 字段 | 约定 |
|---|---|
| 口令 | `bangtask:v2:`，Base64URL，无填充。JSON 最多 36,000 字节 |
| 本体 | `items` 里不出现 `leg`，尤其不能是 `PLAN`。标题以「出发」开头的活动仍是本体 |
| 出发 | `departure.due` 早于最早一条本体，地点非空 |
| 返程 | `return.due` 晚于最晚一条本体的结束，也就是 `due + durationMinutes`，地点非空 |
| 异地 | 出发、返程在信封上，`tripKind` 为 `OUT_OF_TOWN`。换城的本体也是 `OUT_OF_TOWN`。缺出发或返程时不发送 |
| 停留 | 到了当地、地点没有再变的事项是 `LOCAL`。例如去了成都，在成都期间的活动不是行程 |
| 同城 | 本体 `tripKind` 为 `LOCAL`，不写 `departure` 或 `return`。只选一项或点每项旁的按钮，同样是这一条 v2，不发 `bangtask:v1:` |
| 异地单项 | 只含被点中的本体，并带上出发和返程。缺了不发送，询问后进入行程页 |
| 付费服务 | 不放入 `items`、`departure`、`return` 或 `services` |

异地的判断：目的地不少于两个，或安排上明确标了出发/返程，或标题与安排写明高铁、动车、火车、航班、飞机、机票、跨城。单凭标题「出发去沙溪」不算出发。付费服务的名称不参与判断。

缺出发或返程时，提醒页询问并进入行程安排页：没有这项时打开「添加安排」，已有但时间或地点不对时打开那一项。该页只编辑免费行程，不把用户带去服务目录。

## 来源

- [办了么基线 TaskShareCodec.kt](https://github.com/zahngqiming666/BAN-Leme/blob/8ab3754278e2fd980af1fa3190ff62221ccfd6f6/app/src/main/java/com/banleme/app/domain/TaskShareCodec.kt)
- [办了么基线 OfficeViewModel.kt](https://github.com/zahngqiming666/BAN-Leme/blob/8ab3754278e2fd980af1fa3190ff62221ccfd6f6/app/src/main/java/com/banleme/app/ui/OfficeViewModel.kt)
- [办了么基线 IncomingShareDecoder.kt](https://github.com/zahngqiming666/BAN-Leme/blob/8ab3754278e2fd980af1fa3190ff62221ccfd6f6/app/src/main/java/com/banleme/app/platform/IncomingShareDecoder.kt)
