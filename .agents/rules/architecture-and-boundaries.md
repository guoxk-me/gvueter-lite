---
description: Rules for directory layering, dependency-cruiser boundaries, strict pnpm catalog, Lite bundle budgets, and __AI_ENABLED__ isolation in gvueter-lite.
---

# 架构、依赖边界与 Lite 预算

## 目录分层与依赖方向

| 目录                                       | 职责                                                                              | 边界约束（由 `dependency-cruiser.config.mjs` 强制校验）       |
| ------------------------------------------ | --------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `src/components/ui/`                       | shadcn-vue 基础源码                                                               | 不依赖更高层 `components/*` 或业务层                          |
| `src/components/`                          | 业务无关公共组件（`error`/`form`/`layout`/`media`/`modal`/`preferences`/`table`） | 不依赖 `api`/`pages`/`layouts`/`router`/`auth`/`features`     |
| `src/features/`                            | 跨页面业务能力（当前仅 `ai`、`auth`）                                             | 不依赖 `pages`/`layouts`；不同 feature 间禁止私有互引         |
| `src/pages/`                               | 路由页面与页面私有实现（`auth`/`home`/`profile`/`system`）                        | 页面私有文件禁止跨页面引用                                    |
| `src/api/`                                 | 领域 Zod 契约、HTTP 函数与查询键                                                  | 仅依赖 `api`/`http`/`types`，不依赖 UI 或 Query               |
| `src/http/`、`src/query/`、`src/auth/`     | 传输层、查询运行时与认证权限                                                      | `http` 不依赖路由/页面/组件/认证                              |
| `src/utils/`、`src/types/`、`src/locales/` | 纯函数、纯类型、双语字典                                                          | `utils` 仅依赖 `utils`/`types`；`types` 与 `locales` 各自纯净 |

## 依赖管理与 Lite 守卫

- 所有直接依赖（`dependencies` / `devDependencies`）版本统一维护在 [pnpm-workspace.yaml](../../pnpm-workspace.yaml) 默认 `catalog`，[package.json](../../package.json) 仅使用 `catalog:` 引用，保持 `catalogMode: strict`，通过 pnpm `12.25.1` 更新锁文件。
- **守住 Lite 精简边界**：严禁引入重型图表、富文本、Excel 等非必要重依赖；构建后必须通过 [scripts/check-bundle-budget.mjs](../../scripts/check-bundle-budget.mjs)：
  - Login 页 gzip：**JS ≤ 235 KiB，CSS ≤ 24 KiB**；
  - Home 页 gzip：**JS ≤ 280 KiB，CSS ≤ 24 KiB**。
- **Mock 与 AI 编译期隔离**：生产构建必须通过 [scripts/check-production.mjs](../../scripts/check-production.mjs) 确认零 Mock 泄漏；AI 能力通过 `__AI_ENABLED__`（[vite.config.ts](../../vite.config.ts)）按需裁剪，关闭 AI 时不得将 AI 模块静态打包进核心入口。

## 验证方式

- 依赖方向：`vp run check:boundaries`
- 生产隔离与预算：`vp run build && vp run check:production`
- 深度契约：[docs/contracts/architecture.md](../../docs/contracts/architecture.md) · [docs/guides/bundle-size.md](../../docs/guides/bundle-size.md)
