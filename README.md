# gvueter-lite

基于 Vite Plus（Vue 3 + TypeScript + shadcn-vue + TanStack Form/Query/Table + Zod + vue-i18n）的现代 Admin 全栈模板前端，可独立在 MSW 开发 Mock 模式下运行，也可通过 `VITE_API_MODE=real` 直接联调同级目录的 [gnester-lite](../gnester-lite) 后端。

## 已交付能力

- **应用外壳**：响应式侧栏/折叠浮层、顶栏面包屑、多标签（右键菜单 + 键盘操作）、菜单搜索（`Cmd/Ctrl + K`）、中英文切换、亮/暗/跟随系统主题与显示偏好持久化。
- **首页仪表盘 (`/`)**：实时核心指标卡、按角色权限过滤的快捷入口、个人在线设备/会话管理、账号与生效权限概览。
- **组件中心**：
  - 表单体系（`/components/forms`、`/components/extended-forms`、`/components/complex-forms`）：`SchemaForm`、`FormDialog`、`FormDrawer`，内置 `NumberField`、Tiptap 富文本、树形选择、上传、数组字段、范围输入、异步选项源、级联联动与跨字段校验规则。
  - 表格体系（`/components/tables`、`/components/tree-table`、`/components/grouped-table`、`/components/fixed-table`、`/components/expandable-table`）：`DataTable`、`TableRowActions`、URL 同步、列设置、批量操作、行拖拽与 CSV 导出。
- **真实鉴权与系统管理**：
  - Cookie 会话恢复、同源 CSRF、`X-Auth-Context` 一致性校验、首次登录强制改密 (`/change-password`)、403 无权页 (`/forbidden`)、个人资料/修改密码/在线设备管理弹窗。
  - 超级管理员系统管理：用户管理 (`/system/users`)、角色管理 (`/system/roles`)、全局在线会话 (`/system/sessions`)、操作审计日志 (`/system/audit-logs`)。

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

## Docker 生产部署与 CI

独立的 Mock 演示站使用 `pnpm run build:mock` 构建，静态目录为 `build/mock-demo`。部署时将前端页面路由回退到 `index.html`，并从站点根目录提供 `mockServiceWorker.js`。演示账号为 `admin`，密码为 `123456`。

- 镜像构建：[Dockerfile](Dockerfile) 默认以 `VITE_API_MODE=real` 构建静态产物并打包到 `nginx:1.27-alpine`，由 [deploy/nginx.conf](deploy/nginx.conf) 提供 SPA 回退与 `/api/` 同源反代（保留 `$http_host` 满足后端 CSRF 校验）。
- 全栈一键启动见 `../gnester-lite/compose.prod.yaml`。
- 持续集成见 [.github/workflows/ci.yml](.github/workflows/ci.yml)（自动执行 `verify`、单测、生产构建、`check:production` 与 Playwright E2E）。

全局 Vite Plus 不是项目依赖的替代品；项目脚本使用本地 `vite-plus`。初始化前已执行 `vp upgrade`，再通过 `vp create vite:application -- --template vue-ts` 生成模板。因为仓库已有 PRD，在临时空目录生成后合入，未覆盖既有文档与 Git。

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
- `src/layouts/`：A 版布局、导航组件、内存标签与占位内容；`src/router/`：同源路由／菜单定义；`src/config/brand.ts`：品牌配置。
- `src/components/ui/`：官方 shadcn-vue 生成源码；自有封装位于 `form/`、`table/`、`modal/`。
- `src/http/`、`src/query/`：传输边界、查询默认策略、写入保护与恢复。
- `src/pages/system/contacts/`：保留的联系人页面和查询组合，当前未注册为应用业务路由。
- `src/pages/auth/login/`：已确认设计的登录表单与会话状态页；`src/auth/` 协调恢复、登录、退出及身份隔离，`src/router/session-navigation.ts` 维护守卫和安全返回地址。开发环境通过 Mock 验证，生产尚未连接认证适配器。设计及验证记录见 [登录页交付说明](docs/prototypes/login-design/README.md)。
- `src/api/contacts/`：联系人 HTTP 请求、查询键和接口契约。
- `src/mocks/`：仅开发使用的 MSW、IndexedDB 和故障控制面板；不进入生产构建。
- `src/styles/main.css`：Tailwind、组件主题和 shadcn-vue 状态 variants。
- `scripts/`：验证工程规则的测试；`tests/e2e/`：开发／生产外壳与导航、联系人夹具、HTTP 流程；`tests/fixtures/contacts.html` 仅供开发测试访问。
- `dependency-cruiser.config.mjs`：基于解析后依赖的方向规则，包含类型导入、再导出、字面量动态导入和 Vue 脚本。

Vue API、类型和所有组件统一显式导入。基础 UI 与公共组件从 `src/components/ui/*/index.ts`、`src/components/*/index.ts` 公开入口导入；同一能力内部可以使用相对导入。`defineProps`、`defineEmits` 等 Vue 编译期宏保持框架原生用法，无需导入。

边界规则阻止 API 依赖 UI／页面、公共能力依赖业务、HTTP 依赖导航，以及跨资源页面的私有引用。页面边界以已规划的 `pages/<group>/<resource>/` 为单位，例如 `pages/system/users/`；新增不同层级的页面布局时必须先扩展规则及反例。动态拼接的导入路径不属于静态解析保证范围。组件依赖通过显式 import 纳入依赖分析；类型检查拒绝未导入的组件，工具测试验证泛型组件契约与缺失导入。

全部直接依赖（含开发依赖）的版本范围统一声明在 `pnpm-workspace.yaml` 的默认 `catalog` 中，`package.json` 只使用 `catalog:` 引用；具体安装版本由 `pnpm-lock.yaml` 锁定。启用 `catalogMode: strict`，新增依赖通过 `vp add <包名>`（开发依赖加 `-D`）接入 catalog；升级时更新 catalog 中的版本范围并运行 `vp install`，同时审查锁文件。CI 使用 `vp install --frozen-lockfile`。

保留 Vite Plus 生成器的 Vite 别名覆盖，没有新增 packages 工作区。`vite` 指向与 Vite Plus 配套的 core alias，不另装独立版本。Node 与 pnpm 版本继续由各自的运行环境声明管理。文档与历史归档不参加工程自动格式化。

完整契约见 [PRD](docs/prd.md)，基础工程记录见 [Phase 1](docs/contracts/frontend-foundation.md)，核心组件接入与验收记录见 [Phase 2](docs/contracts/frontend-phase-2.md)。

HTTP 使用原生 Axios 实例与拦截器，提供 `get/post/put/patch/delete`、schema 校验、`requestEmpty`、`requestRaw`、`requestWithResponse` 和文件下载。Axios 原生参数序列化默认将数组编码为重复参数名；JSON 请求错误统一为对象式 `ApiError`。调用示例、拦截器顺序与原生恢复语义见 [HTTP 客户端设计](docs/contracts/http-client-redesign.md)。

本机已有 Chrome 时可运行 `PLAYWRIGHT_CHANNEL=chrome vp run verify:all`，使用隔离测试上下文验收；默认仍使用 Playwright 管理的 Chromium。老版本 pnpm 自管理切换失败时，直接使用 `vp run <脚本>` 与 `vp exec <工具>`，由 Vite Plus 选择项目声明的包管理器。

组件源码来自 shadcn-vue CLI 2.8.2 的 reka-nova 样式，不代表最终设计定稿。全局样式使用系统字体，避免外部字体请求。Phase 2 所需的状态 variants 已从该版本的 CSS 收录到全局样式，未把整个 CLI 加为运行依赖。以后新增组件时按生成结果审查实际 CSS 与包依赖。

## 联系人页面

2026-10-26 曾将联系人直接接入项目首页；2026-11-05 按用户确认改为 A 版外壳，所有业务导航继续占位。联系人实现保留，浏览器回归访问开发专用 `/tests/fixtures/contacts.html`，该测试入口不进入生产构建。开发 Mock 从 53 条固定联系人开始，支持搜索草稿、服务端分页／单列排序、当前页选择、新增／编辑、字段校验和保存刷新。开发专用“模拟场景”可验证读取失败、明确拒绝、保存成功后刷新失败、响应丢失及延迟响应；数据和场景在本机 IndexedDB 保存，使用“重置模拟数据”恢复。

未知写入在发送前登记最小 sessionStorage 标记，阻止相关目标重复写入；关闭或同标签刷新后仍可核实。自动核实每个操作至多一次，手动核实不重发写入。存储失效明确提示，当前内存保护继续有效。当前保留本地固定身份适配器，不代表正式认证和后端幂等已验收。联系人能力请求 `/api/contacts` 和 `/api/operations/:operationId`，实际服务仍需按契约接入；当前生产占位页不发起这些请求。

新资源接入可参考 `src/pages/system/contacts/ContactsPage.vue` 的字段、列和容器组合，同目录 `queries.ts` 的查询工厂，以及 `src/api/contacts/` 的 DTO 与核实函数。公开类型从 `src/components/form` 与 `src/components/table` 导出。

Executed（2026-10-16）：`PLAYWRIGHT_CHANNEL=chrome vp run verify:all` 通过，包含 39 项测试、12 项浏览器测试、生产构建和产物隔离；独立目录冻结锁文件安装及类型检查通过。详细证据与未验证范围见 Phase 2 文档。

HTTP 重构初次验收（2026-10-16）：同一完整命令通过，当时为 52 项测试与 14 项浏览器测试；新增真实 HTTP 文件／进度／取消场景，隔离目录冻结锁文件离线安装通过。此前加入的 qs、@types/qs 已按后续决定移除，参数编码使用 Axios 原生能力；认证和真实后端验收继续按契约推进。

提交前复验 Executed（2026-10-19）：移除 qs 后 `PLAYWRIGHT_CHANNEL=chrome vp run verify:all` 全部通过，当前为 53 项测试、14 项浏览器测试，含类型／Lint／格式、依赖边界、生产构建与示例隔离。

2026-11-17 按用户要求移除全部自动导入：删除 Vue API／组件注入插件、生成声明及组件发现脚本。新增或调整公共组件时，在所属 index.ts 明确导出，并在使用处显式 import；无需生成或提交全局声明。

项目内页面迁移验收 Executed（2026-10-26）：`PLAYWRIGHT_CHANNEL=chrome vp run verify:all` 8/8 任务通过，56 项测试、14 项浏览器测试、类型／Lint／格式、依赖边界和生产 Mock 排除全部通过。开发／生产首页均完成新增与校验；另以冷预构建缓存复验联系人完整流程、文件进度和请求取消。未新增依赖，未接真实后端。

## A 版布局与导航（2026-11-05）

`/examples/tables` 已接入表格示例，复用共享 DataTable 展示 36 条本地项目数据，支持筛选、排序、分页跳转、当前页选择、批量归档与恢复。各表格统一提供列设置和 CSV 导出，可导出当前页、已选记录或全部筛选结果。`/`、`/contacts`、`/examples/forms`、`/system/users`、`/system/roles` 仍渲染静态占位，不挂载联系人编辑或其他业务组件。菜单、URL、面包屑、多标签共用路由记录；支持直接访问、刷新、浏览器前进后退，未知地址保留外壳并可回首页。首页固定，关闭当前标签先选左邻；提供关闭其他／全部。占位页无查询可重取，暂不展示刷新入口。

当前尺寸为侧栏 224px／折叠 72px、顶栏 56px、标签栏 44px。2026-11-16 起取消 1120px 最小宽度：768px 以下使用手机导航抽屉，768px 起保留桌面侧栏；内容边距按视口采用 16px／24px（768px 起）。1024px 以下搜索与账号收紧为图标入口，手机隐藏全屏入口。标签过多时仅标签栏横向滚动。侧栏折叠后支持悬停、焦点和方向键展开子菜单，Esc 关闭。品牌在 `src/config/brand.ts` 配置。底部原型评审工具未接入应用。

本轮只实现布局与导航，不新增认证或权限逻辑。Header 已恢复头像占位、姓名与个人信息弹层；当前使用明确标注的示例用户，尚未接入登录身份。标签及折叠／标签显示设置只存在于当前应用内存；刷新恢复默认，不宣称已完成完整外壳契约中的账号归属恢复、权限过滤、KeepAlive、编辑关闭保护、语言／主题和跨窗口偏好同步。

路由采用 Vue Router HTML5 history。部署时未知的非静态文件路径需回退 `index.html`，参见 [Vue Router 官方部署说明](https://router.vuejs.org/guide/essentials/history-mode.html)；当前 Vite 开发与预览支持直接访问。此处未部署服务器。

Executed（2026-11-05，A 版接入）：`PLAYWRIGHT_CHANNEL=chrome vp run verify:all` 8/8 通过，59 项单元／组件／工程测试、16 项浏览器测试、类型／Lint／格式／依赖边界、生产构建与 Mock 隔离均通过。最后修正二级菜单 38px 样式后，重新通过 verify、build、check:production 和开发／生产 4 项外壳浏览器测试。Inspected：真实应用 1440px 展开、折叠、偏好抽屉截图；1280px 无横向溢出，900px 保持 1120px 最小宽度并允许滚动。未接真实后端、认证权限或部署生产环境。

视觉精简（2026-11-05）：保留 A 的经典侧栏结构及导航能力；品牌仅展示在左上角，移除重复页脚／装饰账号，菜单和标签通过浅底色与留白表达层级。方形折叠按钮保留在侧栏和 Header 交界处，缩小为 28px，使用侧栏底色且不加外框／阴影。占位页不再使用装饰骨架线条，显示偏好只展示可操作开关。当前截图见 `docs/prototypes/application-shell-lite.png`。

参考色调调整（2026-11-05）：以 `/Users/guoxk/me/i/pen/basic.pen` 的浅色语义变量为准，外壳使用暖石灰背景 `#FAFAF9`、白色表面、浅灰侧栏 `#F5F5F4` 与紫罗兰强调色 `#7C3AED`；选中态为 `#F5F3FF` / `#5B21B6`。颜色通过 `.shell-theme` 同步到导航和弹层，既有业务夹具主题保持独立。顶栏 56px、标签栏 40px，二级菜单 36px；方形折叠按钮保持交界处居中。占位说明直接放在内容画布上，取消大块空卡片。该版取代上文早期深色视觉，未修改参考设计文件。最新截图为 `docs/prototypes/application-shell-basic.png`。

比例与间距精修（2026-11-05）：保留已确认的 basic 配色；当前侧栏 224px／折叠 72px、顶栏 60px、标签栏 44px，工具控件 36px、页签 32px。补回侧栏右边线、对齐的品牌／顶栏底线、标签栏底线及二级菜单短引导线，选中页签有浅紫细描边；折叠按钮仍为交界处居中的 28px 方形。业务页面与占位组件未改动。最新截图 `docs/prototypes/application-shell-refined.png`。

折叠侧栏与个人信息块（2026-11-05）：保持已确认色调与 224px／72px 侧栏比例。折叠图标按钮统一 44px，分组以短分隔线区分；二级浮层宽 208px，与侧栏间隔 8px，包含标题、浅紫选中态和 Lucide 勾选图标。透明鼠标通道跨过浮层间隙，保留键盘导航、Esc 与焦点恢复。交界处的方形按钮分别使用 Lucide `PanelLeftClose` / `PanelRightClose`。Header 右侧恢复 Lucide 头像占位、姓名和可打开的个人信息弹层，目前为“示例用户／预览账号”；未接认证、个人资料编辑或退出登录逻辑，业务页不变。截图为 `docs/prototypes/application-shell-account.png` 与 `application-shell-account-collapsed.png`。

动画与标签菜单（2026-11-05）：侧栏宽度使用 240ms 过渡，交界按钮跟随同一网格列；二级展开为 200ms，文字和浮层轻微淡入淡出，遵循 prefers-reduced-motion。移除标签栏右侧操作按钮，改为标签右键菜单，关闭当前／其他均针对右键目标，首页不可关闭，保留标签小叉并支持 Shift+F10。Executed：verify、build、3 项应用组件测试、开发／生产 6 项浏览器测试通过；包含动画中间帧与按钮边界同步、减少动态效果、非当前标签右键操作和键盘菜单。Inspected：正式应用预览。最新无右侧操作入口截图为 `docs/prototypes/application-shell-motion.png`。
