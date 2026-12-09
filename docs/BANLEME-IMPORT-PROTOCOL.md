# 游心 → 办了么旅行提醒协议

版本：URI 参数 `version=1`。实现依据：[桌面与提醒规范](../DESKTOP_WIDGETS_BANLEME_SPEC.md)。本模块只准备提醒，不自动发送、复制、写入日历或更改行程。

## 分工与确认边界

`mobile-review/banleme-sync-service.js` 是纯 JS 模块，CommonJS 导出与浏览器 `window.banlemeSyncService` 使用同一实现。它通过 `ItineraryState.read(book)` 读取明确选定的行程，完成三层筛选、真实日期转换、预览、选择校验与编码。调用者负责提供当前账号的可信本机书本，不应把全库资料传入。

界面先显示可勾选的完整任务、备注、提醒时间和不可选原因。发送前需要重新核对账号、行程版本与已保存的行前提示，再以最新书本、表单选项和当前时间重建预览。`payload()` 会再次检查实际提醒时刻，防止预览打开较久后把已过时的提醒送出。更改这次预览的出发日不写回书本。

原生桥接收原始 JSON 对象，验证白名单和大小后自行构造固定 URI，不接受 JS 提供的任意 URI。只在明确点击时打开目标应用。打开接收应用不等于对方已经保存或导入；结果文案必须让用户核对。

## JS API

```js
const preview = banlemeSyncService.build(book, {
  now: Date.now(),
  wakeTime: '08:30',
  leadMinutes: 45,
  // 可选，仅用于这次预览；省略时用 book.startDate。
  startDate: '2030-05-10',
  // 可选，用户编辑优先，包括空字符串。
  preparationText: '自己的核对清单'
});

// selectedIds 是用户勾选的 external_id 数组。
const wire = banlemeSyncService.payload(preview, selectedIds, {now: Date.now()});
const text = banlemeSyncService.plainText(wire);
const uri = banlemeSyncService.uri(wire);       // 纯编码；不打开应用。
const ics = banlemeSyncService.calendar(wire); // 纯字符串；不保存文件。
```

导出成员：

| 成员 | 返回与用途 |
| --- | --- |
| `DEFAULTS` | `wakeTime='08:30'`、`leadMinutes=45`、明确标注“通用清单”的准备文字 |
| `LIMITS` | 下文的数量、字段和 UTF-8 字节上限 |
| `preparationText(book)` | 优先使用已采纳并保存在 `book.aiSummaries.pre.tips` 的提示；没有时返回通用清单 |
| `build(book, options)` | `{source, trip_id, tasks, notices, disabled}` |
| `payload(preview, selectedIds?, {now}?)` | 新的严格 wire 对象；省略 ID 数组时选取所有可选项 |
| `validate(wire, {now, allowPast}?)` | 重新校验并返回干净 wire；默认拒绝已到或已过的实际提醒时刻 |
| `serialize(wire, options?)` | 验证后的 JSON 字符串 |
| `uri(wire, options?)` | 固定协议 URI |
| `plainText(wire, options?)` | 人类可读的时间、时区、提前量与备注 |
| `calendar(wire, {now}?)` | 标准换行、转义和 UTF-8 折行的 ICS 字符串 |

`allowPast:true` 仅用于诊断或检查已有数据，不应用在发送路径。格式化函数默认也会重查时间。没有日期的预览返回空 `tasks` 与 `MISSING_DATE` 提示；非法日期或字段会抛出带 `code` 的可读错误。

预览的 `notices` 为 `{code,message,external_id?}`，`disabled` 为 `{external_id,code,reason}`。它们仅供界面显示，**不进入 wire**。任务仍使用下文的六个字段，没有私有 UI 状态。不存在的本地时刻没有可用 ISO，因此只生成带任务标识的说明，不伪造一个平移后的任务。

## 三层生成规则

### 1. `preflight`：单条行前准备

仅当出发日期晚于当前本地日期时生成。优先安排在出发前两天 20:00；该时刻已过时改用前一天 20:00。如果两个时段都已过，不挪到“现在”，而是显示最后一个候选并禁选。一天只有一个准备包；每趟行程最多一条。

用户传入的 `preparationText` 总是优先，空字符串表示不生成这一层。省略时，使用书本上**已采纳并持久保存**的 `aiSummaries.pre.tips`；不从未采纳 AI 草稿、聊天记录或其他行程推断事实。没有已保存提示时使用明确标注的通用核对清单，例如证件、充电用品、个人必需品、天气，以及“如有已预订的交通、住宿或活动，自行核对时间、地址与凭证”。通用文字不声称用户已经订票或预约。

### 2. `morning_brief`：每个行程日一条晨间候选

对每个行程日生成一条候选，默认 08:30，用户可以取消勾选。标题形如 `游心 Day2 简报：1个硬预约 + 3个随缘点`。计数只来自该日全部待进行的硬锚点与弹性池；有安排时备注包含当天主题、硬预约时间和弹性点。空白日、全部完成或全部跳过的日子仍显示 `0个硬预约 + 0个随缘点`，备注为“今日无硬安排，随缘慢逛。”，不恢复已经完成或跳过的条目。晨间时刻已过时，候选保留可见但禁止选择。

### 3. `hard_anchor`：明确固定时间的安排

只有 `status='pending'` 且 `node_type='hard_anchor'` 的已分配日期节点生成独立提醒，使用有效 `exact_time`。已确认的付费预约同样可以生成，服务价格或收费性质不是排除条件。旧数据的有效 `time` 由 `ItineraryState.read` 兼容为硬锚点。

`flex_pool` 永不生成独立闹钟。`done`、`skipped` 不进入简报计数或独立提醒。未分配行程日的节点不猜日期，另有可见提示。

## 时间、时区与夏令时

`trigger_time_iso` 是**事件本身的原时刻**，不是提前后的闹钟时刻。`remind_before_minutes` 是提前量；实际提醒时刻为事件时刻减去该分钟数。默认硬预约提前 45 分钟，准备与简报提前量为 0。

所有本地时间按设备当前时区对**目标日期**转换，包含该目标日期适用的夏令时偏移；不固定为 UTC 或北京时间，也不沿用“今天”的偏移。日期加减按日历日处理，不能按固定 24 小时跨夏令时叠加。项目暂不推断目的地时区：旅行者改变设备时区后，应重新生成并核对预览。

当实际提醒时刻已经到达或过去，预览仍显示候选及原因，但禁止选择；可调整出发日、晨间时间或提前量。跨午夜提前提醒同样检查实际时刻。夏令时跳跃造成不存在的本地时间会显式提示，不把 02:30 悄悄改成 03:30；重复时段生成明确偏移的候选并禁选，要求调整时间以消除歧义。

## Wire 结构与限制

```json
{
  "source": "roamind",
  "trip_id": "trip-a",
  "tasks": [
    {
      "external_id": "roamind_6_trip-a_item_11_appointment",
      "tier": "hard_anchor",
      "title": "【硬预约】湖边集合",
      "notes": "地点：龙龛码头北口",
      "trigger_time_iso": "2030-05-10T14:00:00+08:00",
      "remind_before_minutes": 45
    }
  ]
}
```

示例的 `+08:00` 仅代表该示例设备的目标日期偏移。

| 字段 | 限制 |
| --- | --- |
| 根字段 | 只允许 `source, trip_id, tasks`；`source` 必须为 `roamind` |
| `trip_id` | 1–160 字符，ASCII 字母、数字、下划线、连字符；拒绝污染保留名 |
| `tasks` | 实际传输 1–512 项；不得重复 external ID |
| `external_id` | 1–400 个 ASCII 字母、数字、下划线、连字符，必须以 `roamind_` 开头 |
| `tier` | 仅 `preflight`、`morning_brief`、`hard_anchor` |
| `title` | 非空，最多 200 个 UTF-16 单元，单行 |
| `notes` | 可空，最多 2000 个 UTF-16 单元 |
| `trigger_time_iso` | 真实 ISO 日期时间，必须带 `Z` 或显式偏移；生成时含秒 |
| `remind_before_minutes` | 整数 0–1440；准备与简报为 0 |
| 总 JSON | **UTF-8 编码后最多 128 KiB**，不是字符数量 |

超量会返回明确错误，不截断任务、标题或备注。完整预览可能超过传输字节预算，此时可以减少勾选后再生成 wire；单个字段超长仍需修改内容。预览候选数量也有 512 项上限。拒绝额外字段、原型污染对象、不完整代理对、非法控制字符、重复准备包和同日期的重复简报。

### 稳定编号

编号使用长度分段，防止真实 ID 内含分隔文字时产生碰撞：

```text
基础段：roamind_{tripId长度}_{tripId}
准备包：{基础段}_preflight
晨间包：{基础段}_day_{dayId长度}_{dayId}_brief
硬预约：{基础段}_item_{itemId长度}_{itemId}
```

同一任务重生成保持 ID；硬预约移到另一行程日、更改时间仍使用同一 item ID。晨间简报基于稳定 day ID，而非可能变化的日序号。接收端可据此幂等更新，但游心不能假称外部接收端已落实去重或保存。

## URI 编码与原生调用

```text
banleme://import_tasks?source=roamind&version=1&payload=<URL_SAFE_BASE64_UTF8_JSON_WITHOUT_PADDING>
```

先将验证后的 JSON 编成 UTF-8，再用 URL-safe Base64（`-`、`_`，无 `=` padding）编码。不要对中文使用 UTF-16 Base64，不要额外双重 URL 编码。原生入口是 `Client.banleme('send', wire)`；原生会再次验证，按相同规则构造 URI，然后查找支持该 scheme 的接收应用。

原生 `status` 返回可用性，`send` 返回是否成功打开应用。未安装、不支持或打开失败时，界面提供明确点击的纯文本复制和系统日历后备。单次 `calendar` 入口只接收一个已确认 Task，预填事件原时刻、标题及备注，不猜结束时间，不连续弹出多个编辑器。

ICS 辅助函数使用稳定 UID、事件的真实 UTC 时刻和对应提前量的 VALARM；不编造事件时长。文本正确转义，按最多 75 个 UTF-8 字节折行且不拆开 Unicode 字符。它只返回字符串，导出或保存仍需调用者明确触发。

## 验证范围

运行 `node --test tests/banleme-sync-service.test.mjs`。覆盖三层、付费硬预约、弹性/完成/跳过排除、已保存准备提示、稳定 ID、预览过期、跨午夜、闰日、目标日期时区与整小时/半小时夏令时、中文/emoji URI往返、严格字段和大小上限、ICS转义及源对象不变。浏览器 UMD 路径另覆盖无 Node Buffer / 无 TextEncoder 的纯 JS 编码。

这些测试验证发送端逻辑，不证明某个外部办了么版本已经接收、保存、去重或触发了提醒。原生 Intent 与真实接收端的验证范围需在最终报告单独说明。
