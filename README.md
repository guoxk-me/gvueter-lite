<div align="center">

<img src="public/logo.svg" width="64" height="64" alt="" />

<h1>Gvueter Lite</h1>

可独立体验、可连接真实 API 的 Vue 管理后台。

[中文](README.md) · [English](README.en.md)

![CI](https://github.com/guoxk-me/gvueter-lite/actions/workflows/ci.yml/badge.svg) ![MIT](https://img.shields.io/badge/license-MIT-2563eb) ![Node 24](https://img.shields.io/badge/Node-24-417e38) ![TypeScript](https://img.shields.io/badge/TypeScript-3178c6) ![Vue-3.5%2B](https://img.shields.io/badge/Vue-3.5%2B-475569) ![shadcn-vue](https://img.shields.io/badge/shadcn--vue-475569) ![Vite_Plus](https://img.shields.io/badge/Vite_Plus-475569) ![pnpm-12.25.1](https://img.shields.io/badge/pnpm-12.25.1-475569)

[在线演示](https://gvueter-lite-mock.vercel.app) · [使用模板](https://github.com/guoxk-me/gvueter-lite/generate) · [文档中心](docs/README.md) · [Deploy with Vercel](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fguoxk-me%2Fgvueter-lite) · [Gnester Lite](https://github.com/guoxk-me/gnester-lite) · [变更记录](CHANGELOG.md) · [贡献指南](CONTRIBUTING.md) · [安全上报](SECURITY.md)

</div>

## 界面预览

| 浅色首页                                             | 深色首页                                            |
| ---------------------------------------------------- | --------------------------------------------------- |
| ![浅色首页](docs/assets/preview-dashboard-light.png) | ![深色首页](docs/assets/preview-dashboard-dark.png) |

| 用户管理                                         | 显示偏好                                         | 移动端                                    |
| ------------------------------------------------ | ------------------------------------------------ | ----------------------------------------- |
| ![用户管理](docs/assets/preview-users-table.png) | ![显示偏好](docs/assets/preview-preferences.png) | ![移动端](docs/assets/preview-mobile.png) |

## 选择这个模板的理由

| 能力       | 实现                                                         |
| ---------- | ------------------------------------------------------------ |
| 会话与契约 | 同源 Cookie、CSRF 校验与 OpenAPI 快照对照。                  |
| 权限       | CASL 控制操作入口，后端按五档数据范围过滤记录。              |
| 二次开发   | 初始化品牌、生成 CRUD 模块、清理演示页。                     |
| 工程检查   | Vite Plus、Oxlint 与目录依赖检查。                           |
| 首屏性能   | 分别限制中英文登录页和首页的压缩体积。                       |
| 测试       | MSW 可独立演示，配套 CI 使用真实 PostgreSQL 运行浏览器冒烟。 |

在演示登录页选择「超级管理员」或「业务专员」填充账号，再点「登录」。

基于 Vite Plus（Vue 3 + TypeScript + shadcn-vue + TanStack Form/Query/Table + Zod + vue-i18n）的现代 Admin 全栈模板前端，可独立在 MSW 开发 Mock 模式下运行，也可通过 `VITE_API_MODE=real` 直接联调同级目录的 [gnester-lite](https://github.com/guoxk-me/gnester-lite) 后端。

在线体验可使用账号 `admin`、密码 `123456` 登录。[打开 Vercel Mock 演示站](https://gvueter-lite-mock.vercel.app/)

## v1.0 导航

[二开手册 / Getting started](docs/guides/getting-started.md) · [首屏体积报告](docs/guides/bundle-size.md) · [产品与接口契约](docs/prd.md) · [生产 HTTPS 部署](https://github.com/guoxk-me/gnester-lite/blob/master/docs/deployment.md) · [版本记录](CHANGELOG.md) · [MIT 协议](LICENSE)

```mermaid
flowchart LR
    Browser[浏览器] --> Edge[Caddy 或 Nginx · HTTPS]
    Edge --> Web[Vue 静态页面]
    Edge --> API[NestJS 同源 API]
    API --> DB[(PostgreSQL)]
    API --> Files[本地卷或 S3]
```

## 登录安全与数据范围

在「系统管理 → 登录安全」查看近 24 小时的登录失败次数、来源 IP 和当前锁定账号。具有审计读取权限的用户可以查看其数据范围内的记录。超级管理员可确认解锁，系统保留失败历史并记录操作人。

角色抽屉可配置五档数据范围。超级管理员拥有全部数据权限，用户、角色与全局会话管理归超级管理员。部门、文件、公告、审计与登录安全接口同时检查功能权限和数据范围。

| 范围           | 可见记录                         |
| -------------- | -------------------------------- |
| 全部           | 该功能内的全部记录               |
| 本部门及子部门 | 本部门、下级部门成员及本人的记录 |
| 本部门         | 本部门成员及本人的记录           |
| 仅本人         | 本人记录，可查看本人所在部门     |
| 自定义部门     | 所选部门成员及本人的记录         |

未分配部门或自定义部门全失效时，相应范围收缩为仅本人。首页和个人中心显示生效范围。本地 Mock 可用 `lin.wei` / `demo-only` 验证业务专员角色。

页面发生异常后可在当前标签重试，或返回首页。监控集成可使用 `src/composables/use-error-reporter.ts` 的 `setClientErrorReporter` 注册回调，内存保留最近 20 条诊断。

## 生成模块与清理示例

在前端项目根目录预览文件清单。

```sh
pnpm run gen:module -- --name projects --label 项目管理 --group system --subject Project --fields 'code:string:required,name:string:required,status:enum(draft|active|archived),budget:number,enabled:boolean' --with-backend --apply-backend-wiring --dry-run
pnpm run clean:demo -- --dry-run
pnpm run init:project -- --name my-admin --brand MyAdmin --edition Pro --db-name my_admin --port 3100 --dry-run
```

生成模块时移除 `--dry-run` 即可写入 CRUD 页面、接口、实体与迁移。默认配套后端路径是 `../gnester-lite`，可用 `--backend-dir` 覆盖。`--apply-backend-wiring` 同时登记模块、权限和实体，省略时打印手工接入位置。生成的接口使用 `manage:<Subject>` 功能权限，加上 `--with-data-scope` 可由服务端记录创建者和创建时的部门，并按创建者当前所属的数据范围限制列表、详情、更新与删除。

`init:project` 默认预览，加 `--apply` 后写入项目名称和指定的品牌、开发数据库名及 API 端口。默认识别同级 `../gnester-lite`，可用 `--backend <路径>` 指定后端。生产 Compose 的前端构建目录按两个仓库的实际位置写入。已有开发环境的本地 `.env` 由开发者维护。

`clean:demo` 默认预览，加 `--apply` 后清理示例。加 `--keep-contacts` 可保留联系人夹具。`node --test scripts/scaffold.test.mjs` 在临时副本中生成和清理后，检查两个项目的类型与依赖边界，并运行清理后的前端单元测试。完整模板中的部分 Playwright 外壳测试使用表单和表格示例作为导航目标，移除示例后，需将这些用例的目标替换为业务页面。

## 已交付能力

- **应用外壳**：响应式侧栏/折叠浮层、顶栏面包屑、多标签（最多 20 个，按账号在当前浏览器标签内恢复）、显式页面缓存、标签刷新和未保存编辑保护、标签固定和内容区最大化。`Cmd/Ctrl + K` 可按页面名称或路径搜索、返回最近访问的页面，以及执行切换主题或锁屏等动作。显示偏好支持六套主题色、标准或紧凑密度、灰阶和色弱模式。
- **首页仪表盘 (`/`)**：用户、角色与会话指标卡、按角色权限过滤的快捷入口、个人在线设备/会话管理、账号与生效权限概览。支持最近 7 天或 30 天的活跃趋势与分布统计（UTC）。同时具备审计读取权限和全部数据范围的账号查看全局统计。其余账号查看个人统计。
- 从账号菜单或命令面板锁屏后，刷新当前浏览器标签仍需输入当前账号密码。成功解锁可继续编辑原页面的草稿。锁屏期间暂停工作区轮询并屏蔽工作区打印。若本次验密错误达到账号失败阈值，当前会话会退出，需要在冷却结束或管理员解锁后重新登录。
- **组件中心**：
  - 详情页示例（`/components/detail`）展示可复制的采购单号、审批记录、明细和打印操作。
  - 表单体系（`/components/forms`、`/components/extended-forms`、`/components/complex-forms`）：`SchemaForm`、`FormDialog`、`FormDrawer`，内置 `NumberField`、Tiptap 富文本、树形选择、上传、数组字段、范围输入、异步选项源、级联联动与跨字段校验规则。
  - 表格体系（`/components/tables`、`/components/tree-table`、`/components/grouped-table`、`/components/fixed-table`、`/components/expandable-table`）：`DataTable`、`TableRowActions`、URL 同步、列设置、批量操作、行拖拽与 CSV 导出。
- **认证与权限**：Cookie 会话恢复、同源 CSRF、`X-Auth-Context` 一致性校验、首次登录强制改密（`/change-password`）。菜单和路由按当前账号权限开放，直接访问受限页面会进入 `/forbidden`。
- **系统管理**：
  - 超级管理员在定时任务（`/system/jobs`）配置五段 UTC Cron、预览本地执行时间、启停或手动运行任务，并在执行记录抽屉中按状态和触发方式筛选历史。
  - 超级管理员在系统监控（`/system/monitor`）查看 Node.js、内存、CPU、PostgreSQL 和文件存储指标。可手动刷新或开启每 15 秒刷新，切换到其他页面后暂停轮询。
  - 系统设置中的站点水印默认关闭。开启后在工作区显示账号、日期和配置的文字。
  - 超级管理员可管理用户（`/system/users`）、角色（`/system/roles`）和全局在线会话（`/system/sessions`）。
  - `/system/settings` 按 `manage:Setting` 控制访问。站点品牌、安全策略和上传限制在服务端保存，临时密码强制改密规则为只读。
  - `/components/charts` 提供折线、面积、柱状和环形图示例。基础表格、用户管理和字典项支持 CSV / Excel 模板下载、逐行校验、错误报告与批量导入。单次最多 500 行、文件最大 5 MB。
  - 具备相应权限的账号可维护部门及成员（`/system/departments`）、字典类型与字典项（`/system/dicts`），以及查看操作审计日志（`/system/audit-logs`）。导出 CSV 会应用当前筛选条件和账号的数据范围，最多导出 5,000 条，超过上限时页面会提示。
  - 公告管理（`/system/announcements`）支持按角色或用户定向发布。文件管理（`/system/files`）按公开上传策略限制文件大小和类型。图片、PDF 和 1 MiB 以内的文本、CSV、JSON 支持预览，其他文件可查看元信息并下载。
- **个人工作区**：顶栏通过 SSE 更新当前账号的未读通知数，断线和 Mock 模式使用 60 秒轮询。通知中心（`/notifications`）支持查看详情和标记已读。个人中心（`/profile`）支持编辑资料、上传头像、修改密码、管理在线设备，以及查看生效权限与个人操作记录。

## 真实全栈冒烟

在同级的 `gnester-lite` 安装依赖并启动本机 PostgreSQL 后，执行：

```sh
pnpm exec playwright install chromium
pnpm run test:e2e:fullstack
```

命令会创建随机命名的测试库，执行迁移、初始化临时管理员，启动真实 API 与前端。浏览器覆盖强制改密、管理页、文件预览、第二个会话接收公告、审计 CSV 下载和退出。测试结束会清理本次数据库和上传目录。数据库地址固定为本机，可用 `TEST_DATABASE_PORT`、`TEST_DATABASE_USERNAME`、`TEST_DATABASE_PASSWORD` 指定具备建库权限的测试账号。非同级检出可设置 `GNESTER_ROOT`。CI 的 paired 任务检出后端默认分支。若后端为私有仓库，`GNESTER_READ_TOKEN` 须具备该仓库的只读权限。

## 开发与联调

Node 24.22.0，pnpm 12.25.1。项目版本由 `.node-version`、`package.json` 和 `pnpm-lock.yaml` 共同记录。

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
- `src/layouts/`：应用外壳、导航、顶栏通知与多标签；`src/router/`：同源路由／菜单定义；`src/config/brand-defaults.json`：安装默认品牌，`src/config/brand.ts` 应用站点设置中的品牌。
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

开发检出执行 `pnpm install` 后，Husky 会在提交前运行静态检查。紧急情况下可使用 `git commit --no-verify` 跳过本次检查。

## 参与贡献与安全上报

[贡献指南](CONTRIBUTING.md) · [行为准则](CODE_OF_CONDUCT.md) · [私密安全上报](SECURITY.md) · [开源协议](LICENSE)
