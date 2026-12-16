# 表单与表格

用户管理页展示从筛选到编辑的完整流程。列表查询键包含账号上下文、筛选条件和分页参数，抽屉通过独立模型加载、校验和保存。[用户管理页](../../src/pages/system/users/UsersPage.vue) · [编辑抽屉](../../src/pages/system/users/UserEditDrawer.vue)

使用 SchemaForm、FormDialog 或 FormDrawer 声明字段、跨字段校验和自定义插槽。异步选项可按关键字检索并分页加载。[表单控件](../../src/components/form/)

DataTable 支持服务端分页与排序、列宽与显隐记忆、行选择、批量操作和全屏。启用 URL 同步时声明可分享的字段及编解码器。CSV 导出支持当前页、选中记录及全部筛选结果。[表格](../../src/components/table/) · [URL 同步](../../src/components/table/use-table-url-sync.ts)

## 列展示与批量重试

在列配置中使用 \`type: 'image'\` 展示固定尺寸的缩略图。公开图片可直接读取 URL，私有图片通过 \`loadImage\` 调用业务接口并返回图片 Blob。将第二个参数 \`signal\` 传给请求，以便滚出可视区域或离开标签页时取消读取。使用 \`imageAlt\` 提供可读名称。

\`\`\`ts
const columns: DataTableColumn<Account>[] = [
  { id: 'avatar', title: '头像', field: 'avatarUrl', type: 'image', imageAlt: (row) => row.name },
  { id: 'email', title: '邮箱', field: 'email', copyable: true },
  {
    id: 'status',
    title: '状态',
    type: 'status',
    read: (row) => (row.enabled ? '启用' : '停用'),
    statusVariant: (row) => (row.enabled ? 'default' : 'secondary'),
  },
];
\`\`\`

通过表格实例的 \`getRequest()\` 取得已提交的查询快照，包含筛选、排序、分页和上下文，不包含未提交的输入。使用 `await goToPage(page)` 等待目标页读取。返回的 `status` 为 `success`、`failed` 或 `superseded`。无效页码、当前页或暂停查询时返回 `not-executed`，保留未提交的搜索草稿。

批量操作的 \`execute(ids)\` 全部成功时可继续返回空值。部分成功时返回 \`{ failures: [{ id, message }] }\`，每条失败记录的 ID 必须与提交时的类型和值一致且不能重复。表格取消成功项的勾选，显示失败原因，重试仅提交仍被选中且符合条件的失败项。业务层负责刷新受影响的查询。请求结果不确定时先核实写入状态，避免重复执行。

## 快捷保存与上传

独立的 \`SchemaForm\` 可通过 \`save-shortcut\` 启用 Ctrl+S 或 ⌘S。编辑弹窗和抽屉已启用。焦点位于当前表单内时，快捷键沿用保存按钮的校验和提交锁。

上传字段使用 \`control: 'upload'\`，初始值为文件数组。用 \`props.upload(file, { signal, onProgress })\` 对接业务上传接口，按 0 到 100 上报进度，成功后返回 \`UploadedFileItem\`。图片可设置 \`listType: 'picture'\` 并在返回值中提供 \`url\`。上传中或失败待处理时禁止提交，可取消、重试或移除。设置 \`compact: true\` 可收起拖放区，独立使用 \`FileUploadTrigger\` 时可传入 \`loading\` 和 \`progress\`。
