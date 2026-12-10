# 表单与表格

用户管理页展示从筛选到编辑的完整流程。列表查询键包含账号上下文、筛选条件和分页参数，抽屉通过独立模型加载、校验和保存。[用户管理页](../../src/pages/system/users/UsersPage.vue) · [编辑抽屉](../../src/pages/system/users/UserEditDrawer.vue)

使用 SchemaForm、FormDialog 或 FormDrawer 声明字段、跨字段校验和自定义插槽。异步选项可按关键字检索并分页加载。[表单控件](../../src/components/form/)

DataTable 支持服务端分页与排序、列宽与显隐记忆、行选择、批量操作和全屏。启用 URL 同步时声明可分享的字段及编解码器。CSV 导出支持当前页、选中记录及全部筛选结果。[表格](../../src/components/table/) · [URL 同步](../../src/components/table/use-table-url-sync.ts)
