---
name: create-data-table
description: >-
  Guides implementing or modifying a server-paginated DataTable view in
  gvueter-lite with filters, URL sync, TableExport, batch actions, and proper
  empty/error states. Use when building a list page or adding columns, filters,
  sorting, export, or batch operations.
---

# 构建与扩展数据列表（Gvueter Lite）

## Prerequisites

- 领域 API 与 Zod 响应契约已按 [integrate-api](../integrate-api/SKILL.md) 就绪，且了解分页参数结构。
- 复用 [PageContainer](../../../src/components/layout/PageContainer.vue)（`layout="table"`）与 [DataTable](../../../src/components/table/DataTable.vue)。

## Steps

1. **查询与分页协调**：
   - 在页面私有 `queries.ts` 中通过领域 API 定义列表查询，查询键必须包含 `useQueryRuntime().identity.value?.context ?? ''` 与完整筛选/排序/分页参数。
   - **提交筛选条件时恢复第 1 页**，避免筛选后停留在空页码。
   - 需要程序化翻页或获取已提交快照时，使用表格实例的 `getRequest()` 与 `await goToPage(page)`（处理 `success` / `failed` / `superseded` / `not-executed`）。
2. **列配置与公共格式化**：
   - 日期、字节、User-Agent、首字母统一从 [src/utils/index.ts](../../../src/utils/index.ts) 引用，不手写零散格式化函数。
   - 私有图片列通过 `loadImage(row, { signal })` 传递 `AbortSignal`，配合 `imageAlt` 保持可访问性。
3. **筛选 URL 同步（按需）**：
   - 需要分享或刷新保留筛选条件时，使用 [useTableUrlSync](../../../src/components/table/use-table-url-sync.ts)，显式声明 `fields` 与 `sortableFields`；同一页面存在多张表时各自配置 `prefix`。
4. **同步核对导出与批量操作**：
   - 增删或修改列表展示列时，同步检查 [TableExport.vue](../../../src/components/table/TableExport.vue) 的 `exportable` / `exportValue` / `read` 配置，确认当前页、选中行、全部筛选结果三种导出语义正确。
   - 批量操作部分成功时，`execute(ids)` 返回 `{ failures: [{ id, message }] }`（失败 ID 类型与值必须与提交项严格一致且无重复），业务层负责刷新受影响查询。
5. **状态反馈与双语**：
   - 严格区分“请求成功但无数据（空状态）”与“请求失败（带 `role="alert"` 的错误提示与防重点击重试按钮）”。
   - 所有列标题、筛选项、按钮与空态文案同步写入 `zh-CN.ts` 与 `en-US.ts`。

## Verification Gate

- `vp run verify && vp run test` 通过。
- 交互自检：筛选重置第 1 页、排序与分页切换、错误重试态、以及列改动后的导出列对齐。

## Common Pitfalls

- 修改了列表列展示或枚举文案，却遗漏同步导出列映射。
- 把后端报错静默吞成 `[]`，导致用户看到“暂无数据”而非可重试的 `role="alert"` 错误提示。
- 在 Lite 中直接引入虚拟滚动或重型 Excel 依赖导致突破 Home ≤ 280 KiB 预算。
