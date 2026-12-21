# Gvueter Lite

Vue 3、TypeScript 和 shadcn-vue 构建的轻量 RBAC 管理后台。适合从账号、权限和第一个业务列表开始开发。需要组织架构、审计、运维、图表或高级表格的项目可使用 [Gvueter 完整版](https://github.com/guoxk-me/gvueter)。

[在线演示](https://gvueter-lite-mock.vercel.app) · [English](README.en.md) · [二次开发指南](docs/guides/getting-started.md)

## 本地运行

使用项目声明的 Node 24、pnpm 和 Vite Plus。

```sh
vp install --frozen-lockfile
vp run dev
```

开发模式使用本地 MSW。登录页可选择超级管理员（`admin` / `123456`）或业务专员体验不同权限。表单内可切换语言。登录页和顶栏的主题按钮依次切换跟随系统、浅色和深色模式。

## 页面与组件

- 首页显示账号、角色与快捷入口。超级管理员可查看用户和角色数量。
- 用户管理支持查询、新增、编辑、重置临时密码和删除。角色管理支持分配权限，内置系统角色受保护。
- 个人中心可修改显示名称、邮箱和密码。Cookie 会话、首次改密、菜单权限和直接访问守卫覆盖登录到退出流程。
- 工作区支持移动导航、命令面板、标签缓存和未保存编辑确认。公共表格提供分页、排序、列设置、选择和 CSV 导出，公共表单支持异步选项、日期时间与自定义控件。

## 可选 AI 助手

本地 Mock 和独立演示构建默认启用。用管理员登录，在「工作空间」点击「AI 助手」，或通过顶栏星光图标、`⌘ / Ctrl + J` 或命令面板打开。试试“筛选已启用的业务专员，并打开用户列表”或“参考林微的角色，为张三起草账号 zhang.san”。助手会展示步骤和草稿，创建用户仍需在原表单手动保存。

真实构建默认关闭。开启方式、模型配置和生成业务查询工具见[接入 AI 助手](docs/guides/getting-started.md#接入-ai-助手)。

## 开发与部署

使用 `init:project` 初始化品牌，使用 `gen:module` 生成业务页面及可选的配套后端代码。[快速开始](docs/guides/getting-started.md)

真实联调需运行 [Gnester Lite](https://github.com/guoxk-me/gnester-lite)，并以 `VITE_API_MODE=real VITE_API_TARGET=http://127.0.0.1:3000 vp run dev` 启动前端。生产站点使用同源 `/api`，以 `VITE_API_MODE=real vp run build` 构建至 `dist/`。独立演示站使用 `vp run build:mock` 生成 `build/mock-demo/`。

```sh
vp run verify:all
node scripts/check-api-contract.mjs --strict
node --test scripts/init-project.test.mjs scripts/scaffold.test.mjs
```

[开发文档](docs/README.md) · [贡献指南](CONTRIBUTING.md) · [MIT 许可证](LICENSE)
