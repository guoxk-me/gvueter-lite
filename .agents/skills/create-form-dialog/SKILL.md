---
name: create-form-dialog
description: >-
  Guides implementing create/edit SchemaForm dialogs and drawers in gvueter-lite
  with open/snapshot separation, close-animation preservation, async Button
  submission locks, and DiscardDialog handling. Use when creating or updating
  modal/drawer forms or confirmation dialogs.
---

# 构建表单弹窗与异步确认（Gvueter Lite）

## Prerequisites

- 已在 `src/api/<domain>/contracts.ts` 声明提交与详情 Zod 契约。
- 复用 [SchemaForm](../../../src/components/form/SchemaForm.vue)、[FormDialog](../../../src/components/form/FormDialog.vue)、[FormDrawer](../../../src/components/form/FormDrawer.vue) 与 [DiscardDialog](../../../src/components/modal/DiscardDialog.vue)。

## Steps

1. **分离 `open` 状态与数据快照**：
   - 用独立状态分别维护弹窗开关（`open`）与当前编辑记录快照（`editingRecord`）。
   - 打开编辑弹窗时**浅拷贝/克隆**表格行对象初始化表单模型，禁止直接双向绑定修改表格中仍在渲染的行数据。
   - **关闭动画结束前严禁清空或卸载内容**：不要在 `DialogContent` / `AlertDialogContent` 上对数据快照使用 `v-if`，等关闭动画完成后再释放快照。
2. **字段控件与校验**：
   - 所有表单输入通过 `SchemaForm` 或 `src/components/ui` 中的 shadcn-vue 组件实现；下拉统一使用 `Select` 或 `Combobox`，**禁用 `NativeSelect` 与原生 HTML 控件**。
   - 表单校验复用领域 Zod 契约；新增与编辑分别初始化默认值，编辑提交仅发送后端允许的可写字段。
   - 上传字段使用 `control: 'upload'`，对接 `upload(file, { signal, onProgress })`，上传进行中或存在失败文件时禁止提交表单。
3. **异步提交与确认弹窗规范**：
   - 提交期间展示加载态、禁用重复点击并拦截关闭弹窗；提交失败保留用户输入并展示接口错误，不清空表单。
   - **删除/状态切换等异步确认弹窗使用 `Button` 执行异步提交**；`AlertDialogAction` 点击即自动关闭，只用于同步确认。
   - 存在未保存修改关闭时，接入 `DiscardDialog` 避免误丢输入。
4. **写后缓存失效与双语**：
   - 提交成功后按当前身份上下文精准失效对应领域列表/详情查询键，并提示操作成功。
   - 同步更新 `src/locales/zh-CN.ts` 与 `src/locales/en-US.ts` 的字段标签、校验与提示文案。

## Verification Gate

- `vp run verify && vp run test` 通过。
- 手工/组件单测核实：新增与编辑切换不串值、关闭动画无闪烁卸载、重复点击不会发出双请求、接口报错时输入仍保留。

## Common Pitfalls

- 在 `DialogContent` 内写 `v-if="currentRow"` 并在 `@update:open="false"` 时立刻置 `currentRow = null`，导致关闭动画瞬间内容塌陷。
- 在异步删除确认中直接用 `AlertDialogAction`，导致请求尚未返回弹窗就被自动关闭。
- 下拉控件误用 `NativeSelect` 或忘记测试键盘方向键与展开面板样式。
