# Contributing / 参与贡献

Use Node 24.22.0 or later in the 24.x line and pnpm 12.25.1. Install Vite Plus (vp) for the frontend.

## Local development / 本地开发

```sh
vp install --frozen-lockfile
vp run dev
# With a running companion API
VITE_API_MODE=real vp run dev
```

## Review / 提交检查

Use shared shadcn-vue controls, keep shared modules independent of pages and features, and update both locale dictionaries. Keep dialog snapshots through the close animation. Keep demo fixtures out of production bundles. Manage direct dependency versions in the default pnpm catalog. Follow [AGENTS.md](AGENTS.md) and `.agents/` rules/skills for module boundaries, coding standards, and project conventions. Template maintainers see [docs/template-maintenance.md](docs/template-maintenance.md).

```sh
vp run verify && vp run test
vp run build && vp run check:production
vp run test:e2e
pnpm run check:contract -- --strict
```

Use a Conventional Commit subject such as `fix(session): restore after reconnect`. Supported types are feat, fix, docs, style, refactor, perf, test, build, ci, chore and revert. Include the checks you ran in the pull request. For paired changes, land the backend on `master`, wait for CI and then land the frontend on `main`.

从上方命令启动开发环境并运行对应检查。依赖版本统一维护在 pnpm catalog 中。跨仓接口变更先合入后端，待 CI 通过，再用前端严格契约检查核对接口。参与讨论请遵守[行为准则](CODE_OF_CONDUCT.md)，安全问题请参阅[上报方式](SECURITY.md)。
