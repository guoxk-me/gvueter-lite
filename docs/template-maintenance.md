# 模板自身维护指南（Maintainers Only）

> 本文件仅面向维护 `gvueter-lite` 模板仓库本身的作者。使用本模板开发业务项目的开发者请阅读 [AGENTS.md](../AGENTS.md) 与 [开发文档](README.md)。

## 1. 初始化与模块生成脚本维护

- [scripts/init-project.mjs](../scripts/init-project.mjs) 负责项目品牌、默认语言、主题、API 代理与 Lite 专属的 `--ai`（`auto`/`true`/`false`）初始化；本仓**不包含**完整版的 `clean:demo` 脚本。
- [scripts/gen-module.mjs](../scripts/gen-module.mjs) **默认写入文件**（传 `--dry-run` 仅预览），支持 Lite 专属的 `--with-ai` 与联动后端 `--with-backend --apply-backend-wiring --with-data-scope --crud-permissions`。
- 修改初始化、模块生成、契约检查或原子变更管线（`scripts/project-changes.mjs`）后，必须运行：
  ```sh
  node --test scripts/init-project.test.mjs scripts/scaffold.test.mjs scripts/check-api-contract.test.mjs scripts/check-commit-msg.test.mjs
  ```

## 2. 完整版 vs Lite 版边界守卫

- `gvueter-lite` 与 `gvueter` 独立演进。修复共同能力（认证、表格、表单、壳层、安全）时先核实 `gvueter` 是否存在相同问题，但**严禁**将完整版的演示页、图表、富文本、Excel 或松弛预算带入 Lite。
- 每次改动后务必守住 Lite 预算上限（[scripts/check-bundle-budget.mjs](../scripts/check-bundle-budget.mjs)：Login JS ≤ 235 KiB、Home JS ≤ 280 KiB、CSS ≤ 24 KiB）。

## 3. `g-cli` 与后端配对 CI 对齐

- `g-cli` 通过 `gh:guoxk-me/gvueter-lite#main` 拉取本模板（`aiToggle: true`、`removeDemo: false`、`defaultBackendExtensions: 'none'`）。
- 调整 `init-project.mjs` 参数或默认配置时，同步核对 `g-cli/src/templates.ts` 与 `g-cli/src/init.ts`。
- 跨仓接口调整按顺序推进：先合入 `gnester-lite/master` 待 CI 绿，再合入 `gvueter-lite/main`（配对作业会拉取 `gnester-lite` 默认分支验证模块生成与全栈联调）。

## 4. 规范防漂移同步清单

| 模板变更类型 | 必须同步检查 |
| --- | --- |
| 调整 `dependency-cruiser.config.mjs` 或预算阈值 | [AGENTS.md](../AGENTS.md) · [.agents/rules/architecture-and-boundaries.md](../.agents/rules/architecture-and-boundaries.md) |
| 增删共享组件或组合函数 | [.agents/skills/feature-dev-assistant/references/capabilities.md](../.agents/skills/feature-dev-assistant/references/capabilities.md) |
| 变更 `gen-module.mjs` 参数或模板 | [.agents/skills/new-crud-module/SKILL.md](../.agents/skills/new-crud-module/SKILL.md) · [docs/guides/getting-started.md](guides/getting-started.md) |
| 变更 `package.json` 脚本或 Node/pnpm 版本 | [AGENTS.md](../AGENTS.md) · [CONTRIBUTING.md](../CONTRIBUTING.md) · [.agents/rules/testing.md](../.agents/rules/testing.md) |
