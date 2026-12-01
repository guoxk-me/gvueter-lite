# gvueter-lite

基于 Vite Plus（Vue 3 + TypeScript + shadcn-vue + TanStack Form/Query/Table + Zod + vue-i18n）的现代 Admin 全栈模板前端，可独立在 MSW 开发 Mock 模式下运行，也可通过 `VITE_API_MODE=real` 直接联调同级目录的 [gnester-lite](https://github.com/guoxk-me/gnester-lite) 后端。

在线体验可使用账号 `admin`、密码 `123456` 登录。[打开 Vercel Mock 演示站](https://gvueter-lite-mock.vercel.app/)

## 已交付能力

- **应用外壳**：响应式侧栏/折叠浮层、顶栏面包屑、多标签（最多 20 个，按账号在当前浏览器标签内恢复）、显式页面缓存、标签刷新和未保存编辑保护、菜单搜索（`Cmd/Ctrl + K`）、中英文切换、亮/暗/跟随系统主题与显示偏好持久化。
- **首页仪表盘 (`/`)**：用户、角色与会话指标卡、按角色权限过滤的快捷入口、个人在线设备/会话管理、账号与生效权限概览。支持最近 7 天或 30 天的活跃趋势与分布统计（UTC）。具有审计读取权限的用户查看全局数据，其他用户查看个人数据。
- **组件中心**：
  - 表单体系（`/components/forms`、`/components/extended-forms`、`/components/complex-forms`）：`SchemaForm`、`FormDialog`、`FormDrawer`，内置 `NumberField`、Tiptap 富文本、树形选择、上传、数组字段、范围输入、异步选项源、级联联动与跨字段校验规则。
  - 表格体系（`/components/tables`、`/components/tree-table`、`/components/grouped-table`、`/components/fixed-table`、`/components/expandable-table`）：`DataTable`、`TableRowActions`、URL 同步、列设置、批量操作、行拖拽与 CSV 导出。
- **认证与权限**：Cookie 会话恢复、同源 CSRF、`X-Auth-Context` 一致性校验、首次登录强制改密（`/change-password`）。菜单和路由按当前账号权限开放，直接访问受限页面会进入 `/forbidden`。
- **系统管理**：
  - 超级管理员可管理用户（`/system/users`）、角色（`/system/roles`）和全局在线会话（`/system/sessions`）。
  - `/system/settings` 按 `manage:Setting` 控制访问。站点品牌、安全策略和上传限制在服务端保存，临时密码强制改密规则为只读。
  - `/components/charts` 提供折线、面积、柱状和环形图示例。基础表格、用户管理和字典项支持 CSV / Excel 模板下载、逐行校验、错误报告与批量导入。单次最多 500 行、文件最大 5 MB。
  - 具备相应权限的账号可维护部门及成员（`/system/departments`）、字典类型与字典项（`/system/dicts`），以及查看操作审计日志（`/system/audit-logs`）。
  - 公告管理（`/system/announcements`）支持按角色或用户定向发布。文件管理（`/system/files`）支持上传、下载、复制链接和删除。
- **个人工作区**：顶栏显示未读通知数，通知中心（`/notifications`）支持查看详情和标记已读。个人中心（`/profile`）支持编辑资料、上传头像、修改密码、管理在线设备，以及查看生效权限与个人操作记录。

## 开发与联调

Node 24.22.0，pnpm 12.11.2。项目版本由 `.node-version`、`package.json` 和 `pnpm-lock.yaml` 共同记录。

```sh
vp install --frozen-lockfile

# 1. 默认开发模式（内置 MSW Mock，无需启动后端；预览账号 admin / 123456）
vp run dev

# 2. 真实后端联调模式（连接本地 gnester-lite，默认反代 /api -> http://127.0.0.1:3000）
VITE_API_MODE=real vp run dev
# 如后端监听自定义端口（例如 3100）：
VITE_API_MODE=real VITE_API_TARGET=http://127.0.0.1:3100 vp run dev
```

## 部署与 CI

独立的 Mock 演示站使用 `pnpm run build:mock` 构建，静态目录为 `build/mock-demo`。部署时将前端页面路由回退到 `index.html`，并从站点根目录提供 `mockServiceWorker.js`。仓库内的 [Vercel 配置](vercel.json) 已包含这些路由规则。

- 镜像构建：[Dockerfile](Dockerfile) 默认以 `VITE_API_MODE=real` 构建静态产物并打包到 `nginx:1.27-alpine`，由 [deploy/nginx.conf](deploy/nginx.conf) 提供 SPA 回退与 `/api/` 同源反代（保留 `$http_host` 满足后端 CSRF 校验）。
- 全栈一键启动见 `../gnester-lite/compose.prod.yaml`。
- 持续集成见 [.github/workflows/ci.yml](.github/workflows/ci.yml)（自动执行 `verify`、单测、生产构建、`check:production` 与 Playwright E2E）。

自行构建真实后端版本时运行 `VITE_API_MODE=real vp run build`，将 `dist/` 部署到提供同源 `/api/` 的站点。

## 检查

```sh
vp run verify               # 类型、Oxlint、Oxfmt、依赖边界
vp run test                 # 组件、HTTP、查询、未知写入、类型负向样例与边界
vp run build               # 生产构建
vp exec playwright install chromium # 首次准备浏览器
vp run verify:all           # 快检、测试、构建、Mock 隔离、开发/生产浏览器流程
```

`vp run lint:fix` 和 `vp run format` 显式写回，其余验证不修复源码。`build` 不代替 `type-check`。`test:e2e` 需要已有 `dist/`，自行启动 4173 开发服务和 4174 生产预览；端口被占用时失败，不复用不明服务。完整验收需要 Chromium，缺失时明确失败。

检查链不使用 ESLint 或其插件、解析器、兼容层。TypeScript 保持 strict；Vue 开启严格 v-model、未知组件与指令检查。合法的属性／原生事件可以透传到 shadcn 的 Reka Primitive，因此不启用要求所有透传属性均在 defineProps/defineEmits 声明的额外检查；已声明 prop 的类型和模板表达式仍由 vue-tsc 验证。vue-tsc 负责 Vue 模板类型，Oxlint 负责脚本规则；当前不启用 Oxlint typeAware/typeCheck，避免将独立 TypeScript 检查冒充 Vue SFC 类型检查。模板语法、交互和样式另由编译与浏览器验证。

## 目录与依赖

- `src/App.vue`：按会话与路由组合恢复状态、独立登录页或外壳，共享通知出口；`src/main.ts` 装配 Session、QueryClient、Router，首次恢复期间先挂载状态页，守卫确认后才挂载受保护页面。
- `src/layouts/`：应用外壳、导航、顶栏通知与多标签；`src/router/`：同源路由／菜单定义；`src/config/brand.ts`：品牌配置。
- `src/components/ui/`：官方 shadcn-vue 生成源码；自有封装位于 `form/`、`table/`、`modal/`。
- `src/http/`、`src/query/`：传输边界、查询默认策略、写入保护与恢复。
- `src/pages/system/contacts/`：保留的联系人页面和查询组合，当前未注册为应用业务路由。
- `src/pages/auth/login/`：登录表单、改密页与会话状态页；`src/auth/` 协调恢复、登录、退出及身份隔离，`src/router/session-navigation.ts` 维护守卫和安全返回地址。真实会话适配器由 `src/api/auth/` 提供。设计及验证记录见 [登录页交付说明](docs/prototypes/login-design/README.md)。
- `src/api/contacts/`：联系人 HTTP 请求、查询键和接口契约。
- `src/mocks/`：开发 Mock 和独立演示站使用的 MSW 处理器、IndexedDB 存储与联系人故障控制面板。
- `src/styles/main.css`：Tailwind、组件主题和 shadcn-vue 状态 variants。
- `scripts/`：验证工程规则的测试；`tests/e2e/`：开发／生产外壳与导航、联系人夹具、HTTP 流程；`tests/fixtures/contacts.html` 仅供开发测试访问。
- `dependency-cruiser.config.mjs`：基于解析后依赖的方向规则，包含类型导入、再导出、字面量动态导入和 Vue 脚本。

Vue API、类型和所有组件统一显式导入。基础 UI 与公共组件从 `src/components/ui/*/index.ts`、`src/components/*/index.ts` 公开入口导入；同一能力内部可以使用相对导入。`defineProps`、`defineEmits` 等 Vue 编译期宏保持框架原生用法，无需导入。

边界规则阻止 API 依赖 UI／页面、公共能力依赖业务、HTTP 依赖导航，以及跨资源页面的私有引用。页面边界以已规划的 `pages/<group>/<resource>/` 为单位，例如 `pages/system/users/`；新增不同层级的页面布局时必须先扩展规则及反例。动态拼接的导入路径不属于静态解析保证范围。组件依赖通过显式 import 纳入依赖分析；类型检查拒绝未导入的组件，工具测试验证泛型组件契约与缺失导入。

全部直接依赖（含开发依赖）的版本范围统一声明在 `pnpm-workspace.yaml` 的默认 `catalog` 中，`package.json` 只使用 `catalog:` 引用；具体安装版本由 `pnpm-lock.yaml` 锁定。启用 `catalogMode: strict`，新增依赖通过 `vp add <包名>`（开发依赖加 `-D`）接入 catalog；升级时更新 catalog 中的版本范围并运行 `vp install`，同时审查锁文件。CI 使用 `vp install --frozen-lockfile`。

保留 Vite Plus 生成器的 Vite 别名覆盖，没有新增 packages 工作区。`vite` 指向与 Vite Plus 配套的 core alias，不另装独立版本。Node 与 pnpm 版本继续由各自的运行环境声明管理。`docs/` 下的文档与历史归档不参加工程自动格式化。

完整契约见 [PRD](docs/prd.md)，基础工程记录见 [Phase 1](docs/contracts/frontend-foundation.md)，核心组件接入与验收记录见 [Phase 2](docs/contracts/frontend-phase-2.md)。

HTTP 使用原生 Axios 实例与拦截器，提供 `get/post/put/patch/delete`、schema 校验、`requestEmpty`、`requestRaw`、`requestWithResponse` 和文件下载。Axios 原生参数序列化默认将数组编码为重复参数名；JSON 请求错误统一为对象式 `ApiError`。调用示例、拦截器顺序与原生恢复语义见 [HTTP 客户端设计](docs/contracts/http-client-redesign.md)。

本机已有 Chrome 时可运行 `PLAYWRIGHT_CHANNEL=chrome vp run verify:all`，使用隔离测试上下文验收；默认仍使用 Playwright 管理的 Chromium。老版本 pnpm 自管理切换失败时，直接使用 `vp run <脚本>` 与 `vp exec <工具>`，由 Vite Plus 选择项目声明的包管理器。

组件源码来自 shadcn-vue CLI 2.8.2 的 reka-nova 样式，不代表最终设计定稿。全局样式使用系统字体，避免外部字体请求。Phase 2 所需的状态 variants 已从该版本的 CSS 收录到全局样式，未把整个 CLI 加为运行依赖。以后新增组件时按生成结果审查实际 CSS 与包依赖。

## 联系人回归示例

开发服务通过 `/tests/fixtures/contacts.html` 提供联系人示例。可在这里验证搜索、服务端分页与排序、新增、编辑，以及读取失败、保存后刷新失败或写入响应丢失时的恢复流程。联系人数据和模拟场景保存在本机 IndexedDB，可通过“重置模拟数据”恢复初始列表。

接入新资源时，可参考 [联系人页面](src/pages/system/contacts/ContactsPage.vue) 的表单与表格组合、[查询工厂](src/pages/system/contacts/queries.ts) 和 [联系人 API](src/api/contacts)。写入状态不确定时，查询层使用 sessionStorage 中的操作标记阻止重复提交，并通过操作 ID 核实结果。

## 设计与审查记录

- [应用外壳与导航](docs/contracts/application-shell.md) 记录布局、键盘交互、显示偏好及历次验收。
- [11 月 30 日代码审查](docs/code-review-2026-11-30.md) 记录七项问题、前后端修复，以及 12 月 1 日的复验结果。
