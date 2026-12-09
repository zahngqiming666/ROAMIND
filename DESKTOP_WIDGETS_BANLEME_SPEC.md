# 游心 3.0：桌面双控件、弹性三态清单与办了么联动

来源：2026-12-10 用户追加的开发指令。执行顺序为 **YOUYOU_AI_DEV_SPEC Phase 0–5 全部完成 → 本文架构扫描 → Module 1 → Module 2 → Module 3 → 合并 main、清理、本地构建 3.0**。每个 Module 完成后先汇报文件与自检。禁止 GitHub Actions 构建。

## 架构边界

- 先扫描目录、实际 Android Java/JS 桥与行程/手账本地存储，不假定工程使用 Capacitor/Cordova。
- 薄原生、厚 JS：三态清单状态机与三级提醒筛选完全在 JS；Java 仅负责 AppWidget/RemoteViews 渲染、透明 QuickCaptureActivity、SharedPreferences/本地文件桥与 Intent。
- 添加桌面控件、向办了么发送提醒都需显式点击确认。不得后台写入别的 App 或强弹系统固定窗口。
- requestPinAppWidget 不支持、取消、国产 ROM 无回调均有温和手动添加指引；设置可重新添加。

## Module 1 — 硬锚点与弹性池

扩展现有 ItineraryItem/节点，保留旧数据兼容：

```ts
interface ItineraryItem {
  id: string; trip_id: string; day_index: number; title: string;
  location_name?: string; address?: string;
  node_type: 'hard_anchor' | 'flex_pool';
  exact_time?: string | null;
  fuzzy_slot?: 'morning' | 'afternoon' | 'evening' | 'anytime';
  status: 'pending' | 'done' | 'skipped';
  postponed_from_day?: number | null;
  updated_at: number;
}
```

- 新节点默认弹性池，不强制时间。只有勾选“有预约/赶车等固定时间”才切硬锚点、显示时间选择器并要求有效精确时间。
- “去了”：打钩划掉，轻量提示“顺手记个片刻？”3 秒自动消失。
- “随缘跳过”：沉底、半透明灰显，随时恢复；无红字、无“已逾期”。
- “挪到明天”：day_index + 1，进入次日弹性池，记录 postponed_from_day，支持轻量撤销。
- 每次变更和打开 App，由 JS `widgetBridge.syncTodaySnapshot` 生成今日快照：trip_title、day_index、city、最近下一个硬锚点、今日清单、wayfinder_next。桥写入 native SharedPreferences 并刷新桌面。

## Module 2 — 双控件与透明快记

### 显式两步添加

创建行程成功后显示轻量确认条：“要把这趟行程贴到手机桌面，不用开 App 也能打钩记片刻吗？”点击后检测固定支持；先固定今日看板，再经回调/明确延迟引导固定快记条。一个 requestPinAppWidget 只请求一个控件，不静默连弹；失败提供长按桌面手动添加步骤和设置重试入口。

### 今日游心看板（4×2，可纵向到 4×3）

- 顶栏 Day X · 城市，右侧突出下个硬锚点时间/标题；没有则“今日无硬安排，随缘慢逛”。空白处打开对应行程。
- RemoteViewsService 列表按硬锚点、弹性池、跳过排序。
- 左侧勾选、右侧跳过发 Broadcast，原生仅对快照做即时状态显示并将动作写入 `widget_status_deltas`，刷新控件；不启动主 App。

### 游游片刻快记（4×1）

四个动作全部打开原生透明 `QuickCaptureActivity`，**不冷启动主 App WebView**：随手写 text、语音记 voice、拍一张 photo、问路卡 wayfinder。

- Activity 使用透明无标题主题并 excludeFromRecents。
- text：底部半透明圆角输入卡，自动焦点与键盘；发送后写 `quick_capture_inbox`（时间、trip_id、day_index），提示“游游帮你收进小兜里了”并关闭。
- voice：复用可验证端侧 STT、权限与降级；partial 回显，确认文字后入队并关闭，不发送音频。
- photo：系统相机/相册，保存本地 URI 和时间到收件箱后关闭；取消与权限失败不产生空记录。
- wayfinder：从本地快照读取下个节点，地名与地址全屏高对比大字、临时提高窗口亮度，空白关闭。
- 启动/resume 回流：JS 取 `widget_status_deltas` 合并主库；取 `quick_capture_inbox` 归入对应行程/天数的片刻，可匹配本地2.5D贴纸。采用读取→保存成功→确认清除，避免中断丢失；幂等去重，失败保留队列。

## Module 3 — 三级提醒与办了么协议

行程页提供“同步关键提醒到办了么”，先显示可勾选/增减预览；可改起床时间（默认 08:30）、硬锚点提前量（默认45分钟）。所有筛选在 JS。

1. 未开始行程的行前准备总包：必带/核对清单合一条，出发前1–2天晚间（示例20:00）。
2. 每天最多一条晨间简报：`游心 Day{X} 简报：{N}个硬预约 + {M}个随缘点`，备注当日要点。
3. 只有 pending hard_anchor 生成精准提醒，使用 exact_time；弹性池永不生成独立闹钟。

URI：`banleme://import_tasks?source=roamind&version=1&payload=<URL_SAFE_BASE64_JSON>`

```json
{
  "source": "roamind",
  "trip_id": "trip_2026_yn_01",
  "tasks": [
    {
      "external_id": "roamind_trip_2026_yn_01_d2_brief",
      "tier": "morning_brief",
      "title": "游心 Day2 简报：1个硬预约 + 3个随缘点",
      "notes": "14:00 洱海约拍；随缘：龙龛码头、喜洲古镇、菌子火锅",
      "trigger_time_iso": "2026-12-15T08:30:00+08:00",
      "remind_before_minutes": 0
    },
    {
      "external_id": "roamind_item_9981",
      "tier": "hard_anchor",
      "title": "【硬预约】洱海独立摄影师约拍集合",
      "notes": "地点：龙龛码头北口",
      "trigger_time_iso": "2026-12-15T14:00:00+08:00",
      "remind_before_minutes": 45
    }
  ]
}
```

`external_id` 稳定，用于接收端幂等。原生发 Intent 前检测是否有支持 banleme scheme 的应用；未安装/旧版不支持时提示“未检测到支持联动的办了么 App”，提供复制纯文本日程或写入系统日历降级，不崩溃、不假称已导入。

## 最终逐项自检

- [ ] 默认弹性池、三态/挪明天/撤销、无红字逾期、持久化。
- [ ] 新建行程的显式添加引导、两步固定与手动降级。
- [ ] 桌面看板打钩/跳过不启动主 App，回流状态准确。
- [ ] 快记四模式为透明原生页，提交关闭，回流不丢失/不重复。
- [ ] 提醒三级过滤、弹性池不产生精准闹钟、未安装办了么安全降级。

尚未实施；执行结果记录在各 Module 完成后追加的工程报告中。真机 launcher、相机、端侧引擎及外部办了么接收端的验证范围需如实列明。
