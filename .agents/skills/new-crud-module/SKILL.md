---
name: new-crud-module
description: >-
  Scaffolds a new CRUD business module in gvueter-lite using pnpm run gen:module
  (writes by default; always preview with --dry-run first), including optional
  --with-ai and paired gnester-lite backend wiring. Use when creating a brand-new
  admin resource module in gvueter-lite.
---

# 新增 CRUD 业务模块（Gvueter Lite）

## Prerequisites

- 确定参数：`--name`（kebab-case，如 `projects`）、`--label`（中文标题）、`--group`（如 `system` 或自定义分组）、`--subject`（单数 PascalCase 权限主体，如 `Project`）、`--fields`（如 `'code:string:required,name:string:required,budget:number,enabled:boolean'`）。
- **默认行为警告**：`scripts/gen-module.mjs` **默认直接落盘写入**，必须先带 `--dry-run` 预览再正式执行。
- 若需联动 `../gnester-lite` 生成后端模块，确认两仓均已安装依赖，且同一模块**只用前端联合生成，不再单独跑后端 `pnpm gen:module`**。

## Steps

1. **先预演（必做）**：根据需要组合 Lite 支持的参数（`--with-backend`、`--apply-backend-wiring`、`--with-data-scope`、`--crud-permissions`、`--with-ai`、`--with-test`、`--mock`）：
   ```sh
   pnpm run gen:module -- \
     --name <kebab-name> \
     --label <中文名> \
     --group <group> \
     --subject <PascalSubject> \
     --fields '<field:type[:required],...>' \
     --with-backend --apply-backend-wiring --with-test --dry-run
   ```
   - 如需按人/部门隔离行级数据，首次生成即加 `--with-data-scope`（须与 `--with-backend` 同用）。
   - 如需为模块生成 Lite AI 助手工具定义，加 `--with-ai`。
2. **确认预演输出后移除 `--dry-run` 正式写入**。
3. **补齐菜单分组与双语文案**：如使用了新 `--group`，在 [src/locales/zh-CN.ts](../../../src/locales/zh-CN.ts) 和 [src/locales/en-US.ts](../../../src/locales/en-US.ts) 补齐 `nav.groups.<group>`，按需调整 [src/router/menu-groups.json](../../../src/router/menu-groups.json) 层级。
4. **按业务需求完善页面与 API**：对照 `src/api/<name>/contracts.ts` 与 `src/pages/<group>/<name>/`，补齐字段展示、筛选、表单校验和导出列。
5. **联动后端时完成迁移与 OpenAPI 同步**：
   - 在 `../gnester-lite` 审阅生成的建表迁移并跑 `pnpm check && pnpm run openapi:export && pnpm run openapi:check`；
   - 真实联调时在后端跑 `pnpm migration:run` 并给角色分配权限，再用 `VITE_API_MODE=real vp run dev` 验证新增/编辑/删除与权限边界（403 / 越界 404）。

## Verification Gate

1. `vp run verify && vp run test` 通过（包含依赖边界与双语递归键检查）。
2. `vp run build && vp run check:production` 通过（守住 Lite 预算 Login ≤ 235 / Home ≤ 280 / CSS ≤ 24 KiB 且零 Mock 泄漏）。
3. 联动后端时执行 `pnpm run check:contract -- --strict` 并核对字段级 Zod 一致性。

## Common Pitfalls

- 忘记先加 `--dry-run` 直接覆写文件；或对已手改模块误用 `--force` 导致手改内容丢失。
- 仅运行 Mock 模式以为新生成模块可工作——生成模块默认对接真实 API，Mock 模式仅内置模板样例处理器（除非显式生成 `--mock`）。
- `--with-data-scope` 必须在首次建表前决策；已有生产表后补归属需单独编写回填迁移。
