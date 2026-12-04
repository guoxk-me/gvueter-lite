# 表单与表格

以联系人页为例，先在领域 API 中定义 Zod 契约，再配置字段、列表列和提交回调。字段路径对应表单模型。选择控件复用已有 Select 或可搜索的 Combobox。新增与编辑分别初始化模型，避免修改表格中仍在展示的行对象。[联系人页](../../src/pages/system/contacts/ContactsPage.vue) · [表单契约](../contracts/form.md)

`SchemaForm` 负责字段渲染与校验。对话框和侧边抽屉分别使用 `FormDialog` 和 `FormDrawer`。打开时复制记录，提交期间禁用重复操作，关闭动画结束后再清理快照。提交失败时保留输入并展示接口错误。[表单组件](../../src/components/form/)

## 服务端列表

给 DataTable 提供分页请求，提交筛选后将页码恢复为第一页。查询键包含账号上下文与查询参数。请求失败时显示重试入口，成功但没有记录时展示空状态。[联系人查询](../../src/pages/system/contacts/queries.ts)

需要分享筛选条件时使用 `useTableUrlSync`。在 `fields` 中列出可写入 URL 的字段及编解码器，在 `sortableFields` 中声明可排序列。默认使用 replace 更新地址，多个表格可分别设置 prefix。[URL 同步](../../src/components/table/use-table-url-sync.ts)

## 导入、导出与写入恢复

用户和字典导入先校验输入并检查预览，再确认写入。导出列通过表格配置指定可读值，检查选中范围与当前分页，避免把单页误作整个查询结果。[导入接口](../../src/api/imports/) · [表格契约](../contracts/data-table.md)

公告发布和文件上传使用操作编号及内容指纹。响应丢失时保留待确认操作，由相同账号复用编号并查询结果。新增写入场景需先确认后端支持对应回执，再接入恢复流程。[写入确认](../../src/query/confirmed-write.ts)
