# 游心按钮 · Material 3 Expressive

组件尺寸、形状和交互状态以 Google Material Components Android 1.14.0 为基准。构建读取 `material-expressive.json` 中从发布标签提取的值与各上游文件哈希。WebView 和离线 HTML 使用同一 CSS 实现。

App、离线手账、火漆纸卡共用 `action-system.css`。新增按钮直接使用 `data-ui-action`。已有页面的选择器集中在同目录三个 `action-*.json` 注册表中。构建时生成 CSS，运行时无需扫描 DOM 或给按钮补类。

| 角色 | 使用场景 | 外观 |
| --- | --- | --- |
| primary | 当前步骤的主要动作，例如提交、保存、确认入袋 | 深色底上用暖砂金，棉纸上用深松绿 |
| tonal | 配装、加入行程等次重点动作 | secondary-container 色调填充 |
| secondary | 同页可选动作，例如导出报价、分享路线 | 1px 描边 |
| tertiary | 返回、取消、撤回、查看详情 | 无边框文字 |
| icon | 关闭、翻页和缩放等指令 | 图形应有清楚的操作名称 |
| chip | 选择人数、纸材等值 | 8px 圆角，选中填色 |
| segment | 切换阅读或工作模式 | 连接按钮组，组内间距 2px，选中时变为全圆角 |
| danger | 删除、撤销已提交的数据 | 朱砂色文字与描边 |

默认按钮采用 Small，48 × 48 CSS px 为最低触达范围，面上下各内缩 4px，单行面高 40px。XS 上下内缩 8px，同样保留 48px 触达区。Filter chip 的面高 32px，轮廓圆角 8px。多行标签随文字增高。圆角按钮按下时保持原有圆角轮廓并轻度微缩按压，不再变形为矩形。标签使用 14px / 20px，字重 500。普通按钮前导图形 20px，标准图标按钮 24px。单独的 `::after` 绘制可视面，真实 HTML 控件接收触摸、键盘和辅助技术事件。

同一步骤应有一个明确主操作。设置组选项使用 `aria-pressed` 或 `aria-selected` 更新所选项。禁用使用原生 `disabled` 或有行为约束的 `aria-disabled`。焦点有内置描边；按压、鼠标悬停、处理中、选中与禁用分别处理。纸面容器可加 `data-ui-surface="paper"`，内嵌深绿区可标记 `dark`。

```html
<section data-ui-surface="paper">
  <button type="button" data-ui-action="primary">加入配装袋</button>
  <button type="button" data-ui-action="secondary">保存报价图</button>
</section>
```

底部和侧边导航用当前位置标记，商品列表与档案行保留多行信息布局。录音机机械键、书签、火漆和可拖放素材属于内容交互，保留实物外观及命中区。新增业务普通按钮应复用表中角色。


[Google 按钮设计](https://m3.material.io/components/buttons/) · [Android 触达要求](https://developer.android.com/develop/ui/compose/accessibility/api-defaults) · [Material Components Android 1.14.0](https://github.com/material-components/material-components-android/releases/tag/1.14.0)
