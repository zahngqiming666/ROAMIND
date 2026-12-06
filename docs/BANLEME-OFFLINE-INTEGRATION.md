# 游心到办了么：单项与批量行程通信

## 发送端当前合约

单项 `bangtask:v1:` 继续可用。`bangtask:v2:` 仍由发送函数保留，供已经声明版本 2 的接收端。游心的行程提醒页现在发送免费行程握手 `bangtask:v3:`，规则见文末「免费行程握手（v3）」。付费服务不进入这份握手。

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

## 免费行程握手（v3）

办了么 main 仍只稳定接收单项 `bangtask:v1:`。未合并的批量接收补丁只覆盖 `bangtask:v2:`，没有出发/返程，也不会把免费行程安排和付费服务分开。接收端若尚未落地新协议，游心按下面的合约发送，供从办了么 PR #26 分支继续对接。

游心提供的服务和行程安排是分开的。行程安排免费。发到办了么的是免费行程安排，不含包车、旅拍等付费服务，也不对行程安排收费。

### 跳转

用户选定已安装的办了么包后，游心仍用一次 `Intent.ACTION_SEND` 打开它：

| 项 | 值 |
|---|---|
| action | `android.intent.action.SEND` |
| type | `text/plain` |
| package | 用户选中的 `com.banleme.app`、`com.banleme.personal.circles` 或 `com.banleme.app.preview` |
| `Intent.EXTRA_TEXT` | 完整 `bangtask:v3:` token，粘贴同一段文本也应能进入核对 |
| `Intent.EXTRA_SUBJECT` | 行程标题，最多 60 字 |
| `com.banleme.TASK_SHARE_PROTOCOL` | `roamind.itinerary-reminders` |
| `com.banleme.TASK_SHARE_KIND` | `ITINERARY` |
| `com.banleme.TASK_SHARE_CHARGE` | `FREE` |
| `com.banleme.TASK_SHARE_VERSION` | `3` |

打开办了么只表示核对页已经打开，不是保存成功。游心不自动重发，也不声称提醒已经创建。

接收端在 `application` 元数据声明 `com.banleme.TASK_SHARE_VERSION=3` 后，游心才发送 v3。版本低于 3 时不发送这份握手，避免旧版只收下一部分；单项免费行程仍走 `bangtask:v1:`。同城且只选一项行程时，批量按钮也继续发送 v1，不制造出发或返程。

### 包体

`bangtask:v3:` 后面是不带填充的 Base64URL。UTF-8 JSON 最多 36,000 字节，编码最多 48,000 字符。一次 1 至 50 项，整包非法则整批拒绝。

```json
{
  "v": 3,
  "protocol": "roamind.itinerary-reminders",
  "kind": "ITINERARY",
  "charge": "FREE",
  "tripKind": "OUT_OF_TOWN",
  "title": "大理到沙溪",
  "items": [
    {
      "v": 1,
      "leg": "DEPARTURE",
      "charge": "FREE",
      "title": "出发去沙溪",
      "due": 1904603400000,
      "durationMinutes": 60,
      "notes": "大理到沙溪",
      "location": "大理站",
      "lead": 30,
      "priority": 1,
      "tripKind": "OUT_OF_TOWN",
      "tripDay": "2030-05-10"
    }
  ]
}
```

| 字段 | 约定 |
|---|---|
| `kind` / `charge` | 只允许 `ITINERARY` / `FREE`。没有 `services`、价格、服务编号或供应商字段 |
| `tripKind` | `OUT_OF_TOWN` 或 `LOCAL`。这是整趟行程的范围，不是收费类型 |
| 子项 `leg` | `DEPARTURE`、`PLAN`、`RETURN`。子项 `charge` 只能是 `FREE` |
| 子项 `tripKind` | 沿用单项协议的 `OUT_OF_TOWN`，表示这是一条行程提醒 |
| 异地 | 至少一项 `PLAN`。每一项 `DEPARTURE` 的 `due` 早于全部 `PLAN`，每一项 `RETURN` 的 `due` 晚于全部 `PLAN` |
| 同城 | 只有 `PLAN`，不补造出发或返程 |
| 顺序 | 出发、行程、返程；同组按 `due`。同名不同时间保留 |
| 付费服务 | `kind=service` 的包车、旅拍等不进入 `items`。游心在提醒页单独标出，并说明它们不随行程发送、不在这里计费 |

异地的判断：目的地不少于两个，或免费安排里已经有出发/返程，或标题与安排写明高铁、动车、火车、航班、飞机、机票、跨城。付费服务的名称不参与判断。

时间仍是 `YYYY-MM-DDTHH:mm:00+08:00` 的绝对毫秒。缺出发或返程时游心不发送残缺的 v3。提醒页直接询问，并进入行程安排页：没有对应安排时打开「添加安排」且位置为出发或返程；已有但时间不对时打开那一项。该页只编辑免费行程，不把用户带去服务目录。

## 来源

- [办了么基线 TaskShareCodec.kt](https://github.com/zahngqiming666/BAN-Leme/blob/8ab3754278e2fd980af1fa3190ff62221ccfd6f6/app/src/main/java/com/banleme/app/domain/TaskShareCodec.kt)
- [办了么基线 OfficeViewModel.kt](https://github.com/zahngqiming666/BAN-Leme/blob/8ab3754278e2fd980af1fa3190ff62221ccfd6f6/app/src/main/java/com/banleme/app/ui/OfficeViewModel.kt)
- [办了么基线 IncomingShareDecoder.kt](https://github.com/zahngqiming666/BAN-Leme/blob/8ab3754278e2fd980af1fa3190ff62221ccfd6f6/app/src/main/java/com/banleme/app/platform/IncomingShareDecoder.kt)
