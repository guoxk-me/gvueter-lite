# 未提交改动审查摘要 · 2026-11-24

本次审查覆盖工作区相对 HEAD 的改动，包含暂存、未暂存和未跟踪文件。共发现 **12 项问题（1 项 P1、10 项 P2、1 项 P3）**。建议先修复行菜单目标错误，因为用户可能对另一条记录执行操作。

## P1 · 行菜单可能作用于另一条记录

先右击 A 行并关闭菜单，再右击 B 行的展开明细，菜单仍可能收到 A。整个表体共用触发器，只有普通数据行会更新目标。应把菜单绑定到实际触发的行，并让明细行明确关联所属记录，或在明细行禁用菜单。[TableContent.vue 第 891 行](../src/components/table/TableContent.vue#L891)

## P2 · 行操作与反馈

| 问题 | 触发场景与修复建议 | 位置 |
| --- | --- | --- |
| 确认时仍能执行已禁用的动作 | 弹窗打开后，后台刷新可以禁用动作，但确认仍调用打开时保存的回调。提交前按 ID 重新取得当前动作，检查其可见且可用。 | [TableRowActions.vue 第 59 行](../src/components/table/TableRowActions.vue#L59) |
| 普通异步行操作失败后没有提示 | 无需确认的动作返回被拒绝的 Promise 时，组件只解除锁定，还会触发 `unhandledrejection`。捕获错误并显示反馈，或返回 Promise 交由调用方处理。 | [TableRowActions.vue 第 46 行](../src/components/table/TableRowActions.vue#L46) |
| 复制失败仍显示成功 | 剪贴板不可用或写入被拒绝时，单元格仍显示勾选，订单页也会提示编号已复制。两处都应在写入成功后更新反馈，失败时提示手动复制。 | [TableContent.vue 第 373 行](../src/components/table/TableContent.vue#L373)、[FixedTablePage.vue 第 122 行](../src/pages/examples/tables/FixedTablePage.vue#L122) |

## P2 · 表格布局与交互

| 问题 | 触发场景与修复建议 | 位置 |
| --- | --- | --- |
| 固定普通列会移动树形展开控件 | 在部门树中左固定「部门编号」后，缩进和展开按钮从「部门名称」移到编号列。固定列排序时保留层级列位置，或按稳定列 ID 渲染树控件。 | [use-column-layout.ts 第 120 行](../src/components/table/use-column-layout.ts#L120)、[TableContent.vue 第 993 行](../src/components/table/TableContent.vue#L993) |
| 拖拽结果与指示线不一致 | 把 A 拖到相邻 B 的前半区，指示线显示在 B 前，放手后 A 却出现在 B 后。行、列拖拽都应传递 `before` 或 `after`，移除源项后再计算插入位置。 | [列拖拽第 209 行](../src/components/table/TableContent.vue#L209)、[行拖拽第 360 行](../src/components/table/TableContent.vue#L360) |
| 第四个筛选项无法展开 | 恰好四个字段且启用默认折叠时，CSS 隐藏第四项，展开按钮却只在超过四项时出现。让按钮和隐藏规则使用相同阈值。 | [DataTable.vue 第 831 行](../src/components/table/DataTable.vue#L831)、[隐藏规则第 1276 行](../src/components/table/DataTable.vue#L1276) |
| 表头固定快捷操作无法用键盘触发 | 左右固定控件是可点击的 `span`，父元素设有 `aria-hidden`。复用视图设置中的 shadcn-vue Button，提供可访问名称、按下状态和焦点样式。 | [TableContent.vue 第 811 行](../src/components/table/TableContent.vue#L811)、[仓库组件规则](../AGENTS.md#L5) |
| 复制按钮的暗色样式影响根节点 | 生产 CSS 将该规则编译成 `.dark{color:#4ade80}`。应把完整后代选择器放进 `:global(...)`，或在复制按钮上使用 dark 变体。 | [TableContent.vue 第 1434 行](../src/components/table/TableContent.vue#L1434) |

## P2 · URL 同步

| 问题 | 触发场景与修复建议 | 位置 |
| --- | --- | --- |
| 未启用同步的分页和排序被覆盖 | 关闭分页同步后，配置每页 10 条的表仍可能使用适配器默认的 20 条。关闭排序同步后，打开外部筛选链接也会清除本地排序。适配器应省略未管理的字段，DataTable 应保留对应本地值。 | [适配器第 151 行](../src/components/table/use-table-url-sync.ts#L151)、[DataTable.vue 第 443 行](../src/components/table/DataTable.vue#L443) |
| 分享或刷新链接会恢复已清除的筛选 | 默认值为 `true` 时取消勾选，或清空默认非空的关键词，参数都会被省略，重开链接又恢复默认值。与默认值比较后，应允许将 `false` 编码为 `0`，并保留显式空字符串参数。 | [use-table-url-sync.ts 第 159 行](../src/components/table/use-table-url-sync.ts#L159) |

## P3 · 交互原型的下拉控件

负责人、渠道和每页条数使用原生 `select`，展开后显示系统菜单。改用项目的 shadcn-vue Select，便可在原型中验收选项样式、键盘操作和移动端点击区域。[原型第 891 行](prototypes/violet-admin-pro.html#L891)、[仓库下拉规则](../AGENTS.md#L8)

## 验证记录

- **Executed** — 类型检查、Lint、格式检查、依赖边界检查、117 个单元测试、生产构建及产物隔离检查均通过。
- **Executed** — 浏览器全量测试通过 **152/153**。关闭当前标签后，首页标签未获得预期焦点。该用例单独复跑通过，失败原因尚未确定。[断言位置](../tests/e2e/foundation.spec.ts#L592)
- **Executed** — 直接调用列布局逻辑复现了左固定部门编号后的列顺序变化；生产 CSS 中也确认了全局暗色选择器。
- **Inspected** — 其余问题来自代码审查，触发条件和建议列于上文。
