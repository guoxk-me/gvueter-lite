# Gvueter Lite

> 精简版 Vue 3 + TypeScript + Vite+ + Tailwind CSS 4 + shadcn-vue + TanStack Query/Table/Form 管理后台模板（配套 `gnester-lite`）。
> 本文件与 `.agents/` 面向**业务项目开发**；模板自身维护规范见 [docs/template-maintenance.md](docs/template-maintenance.md)。

## 不可违背红线

1. **Lite 定位与首屏预算**：仅保留精简管理后台骨架（`auth`/`home`/`profile`/`system`），不擅自引入重型图表、富文本、Excel 等完整版依赖；严格遵守构建预算 **Login JS ≤ 235 KiB、Home JS ≤ 280 KiB、CSS ≤ 24 KiB**（`vp run build && vp run check:production`）。
2. **显式导入与组件规范**：所有 Vue API 与组件均显式导入（无自动导入插件）；UI 控件统一使用 `src/components/ui` 的 shadcn-vue 组件，禁用原生 HTML 控件与 `NativeSelect`（下拉用 `Select` 或 `Combobox`）。
3. **依赖与目录边界**：直接依赖统一维护在 `pnpm-workspace.yaml` 默认 `catalog`，`package.json` 仅写 `catalog:`，保持 `catalogMode: strict`；共享层不得依赖 `features/` 或 `pages/`，调整依赖后必过 `vp run check:boundaries`。
4. **弹窗、数据与双语**：弹窗分离 open 状态与数据快照（关闭动画结束前不卸载）；异步确认用 `Button` 加载防重；缓存键必带 `useQueryRuntime().identity.value?.context ?? ''`；`zh-CN` 与 `en-US` 同步更新；Mock 不得进入生产产物。
5. **AI 助手编译期开关**：AI 能力受 `__AI_ENABLED__` 控制，关闭态不得把 AI 依赖打入主包。
6. **生成器默认行为**：本仓 `pnpm run gen:module` **默认直接写入文件**，预览前必须显式加 `--dry-run`。

## 先读后写（任务路由）

修改代码前，按任务类型先读取对应 `.agents/rules/` 文件（不依赖工具自动加载）：

| 当前任务                                          | 必须先阅读                                                                                                                                     |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 任何代码新增、修改或重构                          | [.agents/rules/coding-standards.md](.agents/rules/coding-standards.md)、[.agents/rules/feature-delivery.md](.agents/rules/feature-delivery.md) |
| 调整目录结构、公共组件、依赖或首屏体积            | [.agents/rules/architecture-and-boundaries.md](.agents/rules/architecture-and-boundaries.md)                                                   |
| 开发页面、表格、表单、弹窗或错误反馈              | [.agents/rules/components-and-ui.md](.agents/rules/components-and-ui.md)                                                                       |
| 接入接口、Zod 契约、查询缓存、权限、AI 或双语文案 | [.agents/rules/api-and-query.md](.agents/rules/api-and-query.md)                                                                               |
| 编写单测、E2E 或执行交付验收                      | [.agents/rules/testing.md](.agents/rules/testing.md)                                                                                           |

## Skills（`.agents/skills/`）

| Skill                                                                  | 触发场景                                                            |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------- |
| [feature-dev-assistant](.agents/skills/feature-dev-assistant/SKILL.md) | 统筹分析/日常增量/完整业务开发、查阅公共能力清单与收尾 DoD 反查     |
| [new-crud-module](.agents/skills/new-crud-module/SKILL.md)             | 通过 `gen:module` 新增 Lite 业务模块（支持 `--with-ai` 与联动后端） |
| [create-data-table](.agents/skills/create-data-table/SKILL.md)         | 实现服务端分页列表、筛选 URL 同步、导出与批量操作                   |
| [create-form-dialog](.agents/skills/create-form-dialog/SKILL.md)       | 实现 `SchemaForm` 表单弹窗/抽屉、快照生命周期与异步提交             |
| [integrate-api](.agents/skills/integrate-api/SKILL.md)                 | 新增领域 API Zod 契约、身份隔离查询键、缓存失效与后端契约核对       |

## 核心验证命令

- 快速校验（类型 + Oxlint + Oxfmt + 边界 + 契约）：`vp run verify`
- 单元测试与脚本测试：`vp run test`
- 生产隔离与 Lite 首屏预算：`vp run build && vp run check:production`
- 严格后端路由契约检查：`pnpm run check:contract -- --strict`（仅核对方法与路径，字段变更须另核 Zod）

## 延伸阅读

- 开发文档总入口：[docs/README.md](docs/README.md) · 二开指南：[docs/guides/getting-started.md](docs/guides/getting-started.md)
- 贡献与提交规范：[CONTRIBUTING.md](CONTRIBUTING.md) · 模板维护：[docs/template-maintenance.md](docs/template-maintenance.md)
