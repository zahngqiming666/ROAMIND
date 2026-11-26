# 批 6 冻结接口合同

所有私有写入沿用 Idempotency-Key，私有前缀 journey-shares / journey-share-grants / journey-share-reports / journey-share-appeals 增加 X-Journey-Owner 检查。现有 journeys / moments 前缀保持。公开读取路径不加 expected-owner；可携 Bearer 访问 private/members，身份不符统一 404。

## 草稿、预览与发布

POST `/journeys/:id/shares` 创建选定旅程快照；POST `/moments/:id/shares` 创建作者自己单片刻快照（selection 必须只有此 id）。后者 source_mode=moment，个人档案中的作者原文即使已退出/删除容器也可另建新分享；members 范围仍需要当前容器关系。前者 source_mode=journey，发布者退出或容器失效后旧分享也失效。

请求：
```json
{
  "title":"另行输入的公开标题，默认一段旅程",
  "scope":"private",
  "expires_in_hours":168,
  "selection":[{"moment_id":"id","version":1,"public_caption":"另行确认的公开文案","grant_id":"可选","sensitive_hotel":false}],
  "settings":{
    "location":"hidden",
    "hide_people":true,
    "hide_time":true,
    "hide_prices":true,
    "hide_hotels":true,
    "include_original_text":false,
    "include_media":false,
    "confirm_original_unredacted":false,
    "confirm_public_caption":true
  }
}
```

scope=private/members/link/public，默认 private；expires_in_hours 可为 null（不设期限）或 1–8760。最多 50 个不重复片刻，source version 必须匹配。settings 各项默认如上，confirm_public_caption 默认 false。酒店由用户显式 sensitive_hotel 标记，hide_hotels 时排除此片刻，不进行字符串猜测。location=region 只保留 country/region；full 才包含坐标等已选字段。

任何 hide_* 为 true 或 location 非 full 时，都不能选择原文或原片，否则 422。选择原文/原片还必须 confirm_original_unredacted=true。未做人脸、声音、EXIF 或自由文字自动脱敏，必须明确告知。emotion 也属于原始自由文字，只在 include_original_text 允许时进入快照。非空公开文案需 confirm_public_caption=true；它是用户另行确认的输入，不是自动匿名化结果。Journey 原标题不自动复制。公开结构永不含价格对象；若允许原文/原片，内部价格无法伪称已隐藏。

- PATCH `/journey-shares/:id`：上述 payload + version，仅 draft 可编辑。
- GET `/journey-shares?journey_id&cursor&limit`、GET `/journey-shares/:id`：本人管理项，返回 `{items,next_cursor}` / `{item}`。管理 item 包含 id/version/status/title/scope/settings/selection/source_mode/expires_at/published_at，以及发布后 token/url（仅本人）。
- POST `/:id/preview` `{version}` → `{item,preview_hash,view}`，服务端持久化当前预览。
- POST `/:id/publish` `{version,preview_hash}` → `{item,url:'/s/<token>',token,view}`。仅发布当前已预览结果，来源或授权变化返回 409；view 内容不能在发布时偷偷扩大。发布后编辑须建新草稿。
- POST `/:id/revoke` `{version}` → `{item}`，即刻阻断后续读。

## 唯一发布视图与媒体

GET `/published-journeys/:token` → `{view}`。导出 `readPublishedShare(request,env,token)` 直接返回同一 view，供 Node/Worker HTML 使用，不依赖 api.js。link/public 可匿名；private 仅发布者；members 需当前同行权限，身份不符 404。草稿 JSON/HTML 永远 404。

```text
view = {title,scope,published_at,expires_at,notice,
 items:[{key,public_caption,text?,emotion?,place?,companions?,
 time?:{local_date,occurred_at,time_precision,timezone},intentional_blank,
 media:[{key,kind,mime,content_url}]}]}
```

无作者/账号/source IDs、original_text 历史、EXIF、文件名、sha、录入时间。items/key、media/key 是仅分享内使用的随机标识。content_url 为完整 `/api/v1/published-journeys/<token>/media/<asset>`，限制到本分享选定媒体；支持 Range/no-store，存储读取后重验分享/来源/授权。

预览 view 使用相同媒体 URL；draft 仅已存预览且请求身份为草稿 owner 可读取该媒体，匿名仍 404。双端必须认证 fetch/download 预览原片，不用裸私有 src。后续来源删除、账号停用、撤回作者授权或失去共同关系，后续 view 不再返回相关 items/media。快照不自动加入新增或编辑内容，已被他人保存的副本无法收回。

## 指定版本作者授权

无需另造请求社交系统，作者直接向明确发布者发授权：

- POST `/moments/:id/share-grants` `{moment_version,publisher_id,scope,mode:'caption_only'|'original',public_caption?,confirm_unredacted?,expires_in_hours?}` → `{item}`。作者须本人且片刻已由作者选择对同行可见；私密片刻返回 422 SHARE_GRANT_VISIBILITY，不静默改变可见性。publisher 为同 Journey 有效成员；scope 四选一，须与目标分享 scope 完全一致。默认有效 168 小时，范围 1–8760。
- caption_only 只授权该 grant 的 public_caption，不授予原文/原片/地点人物时间等字段；original 须 confirm_unredacted=true，允许指定版本，发布者仍可进一步裁剪。
- 借用 selection.public_caption 须等于 grant.public_caption；省略时服务端取已授权文案。共同成员身份不等于公开许可。
- GET `/journey-share-grants?direction=received|created&moment_id&cursor&limit`、GET `/:id`；POST `/:id/revoke` `{version}` 仅作者。
- item 含 id/moment_id/moment_version/publisher_id/author_id/scope/mode/public_caption/status/expires_at/version。状态 active/revoked/expired；来源新版本、删除、作者停用或关系失效会派生 invalid（GET 不写库）。失效后接收方 public_caption=null，只保留许可处理元数据；作者自己的历史文案可留。退出事务撤销 grant，重新加入不会恢复。

## 举报、撤下与申诉

- POST `/published-journeys/:token/reports` `{reason,client_id}` → `{submitted:true,id}`；可匿名，服务端限流且相同 client_id 同内容幂等，先校验当前读权限。已登录客户端携捕获账号的 X-Journey-Owner，optional-auth 后头与当前身份不符返回 401 ACCOUNT_CHANGED（含旧账号头与匿名）；有身份再加提交时 active guard。无头匿名仍允许，普通公开 GET 不变。举报不自动撤下。
- GET `/journey-share-reports?cursor&limit` 运营权限；只返回报告和已发布裁剪视图，不得查看私人原始行。
- POST `/journey-shares/:id/takedown` `{version,reason}` 运营权限，仅已发布 link/public；返回最小 id/status/version，禁止借此获取私人分享。
- POST `/journey-shares/:id/appeal` `{version,reason}` 仅分享作者 → `{item:appeal}`；申诉真实持久化，不自动恢复。
- GET `/journey-share-appeals?cursor&limit` 运营权限；POST `/journey-share-appeals/:id/resolve` `{version,decision:'restore'|'reject',reason}`。恢复仍受当前来源、期限和作者授权约束。

单独 HTML renderer 只接受上述 view，社交 title/description 来源相同白名单。不嵌私人应用数据；所有页面和媒体 no-store。原生独立只读 token 页不加载私人 Journey 控制器，真实微信转发授权另验。
