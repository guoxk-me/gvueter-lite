# 常见问题

**安装或启动失败**　先检查 `node -v`、`pnpm --version` 和 `vp --version`。仓库要求 Node 24.22.0 至 24.x 和 pnpm 12.25.1。全局 pnpm 切换失败时可通过 `corepack pnpm install --frozen-lockfile` 使用项目版本。Vite Plus 提供 vp 命令。

**真实联调写请求返回 403**　先查看响应业务码，区分 CSRF、权限和会话上下文错误。通过浏览器站点的 /api 发送请求，开发代理保留 changeOrigin: false，生产反代保留原始 Host（含非默认端口）。Nginx 配置使用 $http_host。检查浏览器 Origin、协议和代理转发值。[生产代理](../../deploy/nginx.conf)

**清理示例后 E2E 找不到页面**　先用 `pnpm run clean:demo -- --dry-run` 核对将被移除的页面和测试，需保留联系人时加 `--keep-contacts`。检查自定义测试中的路由、菜单与演示数据引用，再执行剩余用例。[清理脚本](../../scripts/clean-demo.mjs)

**生产检查报告 Mock 内容**　重新运行 `vp run build && vp run check:production`，从报错的 dist 文件追溯源码。演示凭据仅放在启用 Mock 的编译期分支，避免生产入口或公共字典引用。独立演示使用 `pnpm run build:mock`。[隔离检查](../../scripts/check-production.mjs)

**paired CI 检出后端失败**　检查工作流内的仓库路径和默认分支。公开后端可使用工作流令牌；私有配套仓库需配置仅能读取该仓库内容的 GNESTER_READ_TOKEN。契约不一致时先核对已合入后端的快照，再运行 `pnpm run check:contract -- --strict`。[CI 配置](../../.github/workflows/ci.yml)
