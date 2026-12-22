---
description: Rules for shadcn-vue UI controls, PageContainer, DataTable, SchemaForm, dialog snapshot lifecycle, and error feedback in gvueter-lite.
---

# 组件、表格表单与交互规范

## UI 控件与页面容器

- 所有 UI 控件统一使用 `src/components/ui` 中的 shadcn-vue 组件，禁止用原生 HTML 控件替代业务组件。
- 下拉选择统一使用 shadcn-vue `Select`（或支持搜索的 `Combobox`），**严禁使用 `NativeSelect` 或系统原生下拉菜单**；验收须展开下拉面板检查样式、键盘操作与移动端点击区域。
- 页面布局统一使用 [PageContainer](../../src/components/layout/PageContainer.vue) 选择 `table`、`content` 或 `split` 布局；日期、字节、User-Agent、首字母展示函数统一从 [src/utils/index.ts](../../src/utils/index.ts) 引用。

## 弹窗与异步提交生命周期

- 弹窗（`Dialog` / `AlertDialog` / `FormDialog` / `FormDrawer`）必须**分别维护 `open` 状态与数据快照**：
  - 打开编辑时克隆行数据，禁止直接修改表格中仍在展示的行对象；
  - 保留数据快照直至关闭动画完成，**禁止在 `DialogContent` 或 `AlertDialogContent` 上用数据的 `v-if` 提前卸载内容**。
- **异步确认使用 `Button`**：提交期间展示加载态、禁用重复点击并拦截关闭；`AlertDialogAction` 会自动关闭弹窗，**仅用于同步确认**。
- 存在未保存修改时配合 [DiscardDialog.vue](../../src/components/modal/DiscardDialog.vue) 拦截误关。

## 表格、表单与错误反馈

- 服务端列表使用 [DataTable](../../src/components/table/DataTable.vue)：提交筛选后恢复第 1 页；需分享筛选条件时使用 [useTableUrlSync](../../src/components/table/use-table-url-sync.ts)；批量操作部分成功时返回 `{ failures: [{ id, message }] }`，业务层刷新受影响查询；改动表格展示字段时同步核对 [TableExport.vue](../../src/components/table/TableExport.vue) 导出列。
- 表单优先使用 [SchemaForm](../../src/components/form/SchemaForm.vue) 搭配 `FormDialog` / `FormDrawer`，提交失败保留用户输入并展示接口错误。
- **明确区分空数据与请求失败**：查询失败必须显示带 `role="alert"` 的错误信息与防重点击重试按钮，不可把报错伪装成空列表。

## 参考文档

- [docs/guides/forms-and-tables.md](../../docs/guides/forms-and-tables.md) · [docs/contracts/data-table.md](../../docs/contracts/data-table.md) · [docs/contracts/form.md](../../docs/contracts/form.md)
