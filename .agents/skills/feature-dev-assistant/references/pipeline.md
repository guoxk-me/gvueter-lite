# Gvueter Lite 完整功能开发流程

仅在**完整开发模式**（新增完整业务模块或端到端管理页面）下按此流程推进；纯前端页面跳过后端阶段。

```text
阶段 1 需求与 Lite 边界评估 ─► 阶段 2 API 契约与权限设计 ─► 阶段 3 骨架生成或目录搭建
  ─► 阶段 4 列表/表单/交互实现 ─► 阶段 5 路由/权限/双语集成 ─► 阶段 6 门禁与预算验收
```

## 阶段 1：需求与 Lite 边界评估

- **必读**：`AGENTS.md`、[capabilities.md](capabilities.md)。
- 明确功能范围、字段清单、筛选项、导出需求、权限粒度（`manage` vs 细分 CRUD）、是否需要数据范围、是否需要 Lite AI 工具（`--with-ai`）。
- 核查是否需要新增依赖；严守 Lite 精简定位与首屏体积预算（Login ≤ 235 / Home ≤ 280 / CSS ≤ 24 KiB）。

## 阶段 2：API 契约与权限设计

- 如联动 `../gnester-lite`，先确认后端路由、DTO、数据范围与 `openapi.json`。
- 设计 `src/api/<domain>/contracts.ts`（Zod）与 `index.ts`（HTTP 函数与带 `identity.context` 的查询键）。

## 阶段 3：骨架生成或目录搭建

- 新业务 CRUD 优先走 [new-crud-module](../../new-crud-module/SKILL.md)（先 `--dry-run` 预览再生成）。
- 在现有模块扩展页面时，就近放在 `src/pages/<group>/<resource>/`，跨页面共享逻辑才提炼至 `src/features/`。

## 阶段 4：列表、表单与交互实现

- 列表遵循 [create-data-table](../../create-data-table/SKILL.md)，表单弹窗遵循 [create-form-dialog](../../create-form-dialog/SKILL.md)，数据接入遵循 [integrate-api](../../integrate-api/SKILL.md)。
- 确保加载态、空态、`role="alert"` 错误重试态完整。

## 阶段 5：路由、权限与双语集成

- 核对 `src/router/routes.ts`、`src/router/menu-groups.json`、`src/router/page-meta.ts` 及按钮级 `Can.vue`。
- 同步补齐 `src/locales/zh-CN.ts` 与 `src/locales/en-US.ts`（含新分组的 `nav.groups.<group>`）。

## 阶段 6：门禁与预算验收

- 依次执行：`vp run verify && vp run test`；涉及构建/体积或生产隔离时执行 `vp run build && vp run check:production`；涉及接口变更时执行 `pnpm run check:contract -- --strict` 并核对字段级 Zod 契约。
- 真实 API 联调使用 `VITE_API_MODE=real vp run dev`，如实说明已验证与未验证项。
