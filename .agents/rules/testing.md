---
description: Rules for Vite+ linting/formatting, Vitest unit tests, Playwright E2E, production checks, and Conventional Commits in gvueter-lite.
---

# 测试、检查与提交规范

## Vite+ 工具链分工

- 类型检查：`vp run type-check`（`vue-tsc -b`）
- 静态检查：`vp run lint`（Vite+ 内置 Oxlint，不引入 ESLint）
- 代码格式化：`vp run format:check` / `vp run format`（Vite+ 内置 Oxfmt，`singleQuote: true`，不引入 Prettier）
- 边界与契约：`vp run check:boundaries`、`pnpm run check:contract -- --strict`

## 测试分层与验证矩阵

| 场景                                   | 推荐命令                                                                  |
| -------------------------------------- | ------------------------------------------------------------------------- |
| 日常快速验证                           | `vp run verify && vp run test`                                            |
| 生产隔离与 Lite 预算（235/280/24 KiB） | `vp run build && vp run check:production`                                 |
| 浏览器 E2E（Mock 夹具）                | `vp run test:e2e`（或仅跑受影响 spec）                                    |
| 真实前后端联调烟雾                     | `vp run test:e2e:fullstack`（需同级 `../gnester-lite` 与本地 PostgreSQL） |
| 全量 CI 验收                           | `vp run verify:all`                                                       |

- 局部组件与工具单测就近放置在 `src/` 对应目录；跨页面浏览器 E2E 集中放在 `tests/`。
- **严禁用 Mock 结果替代真实后端验收**：`vp run dev` 默认启用 MSW Mock；真实联调使用 `VITE_API_MODE=real vp run dev`。
- 精准格式化优先运行 `vp fmt <变更文件>` 或确认 `git diff` 仅包含当前任务文件，最后以 `vp run verify` 兜底。

## 提交规范

- 遵循 Conventional Commits（由 [scripts/check-commit-msg.mjs](../../scripts/check-commit-msg.mjs) 校验），首行 ≤ 100 字符，格式 `<type>(<scope>): <subject>`。
- 跨仓联动变更先合入 `gnester-lite/master` 待 CI 通过，再合入本仓 `main`。
