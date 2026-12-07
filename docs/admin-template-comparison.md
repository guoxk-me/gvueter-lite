# Gvueter Lite 与热门 Vue 后台模板的能力对比

按当前 `main` 工作区核对（基线 `c0ac2ac`，包含已有未提交修改）。参照 Vue Vben Admin、vue-pure-admin、SoybeanAdmin 的公开版本，并结合同技术栈（shadcn / Tailwind / TanStack）与常见企业后台二开范式做交叉复核。三者官方仓库均超过一万颗星，适合作为同技术栈样本；比较侧重开发者复制模板后能完成哪些业务操作。[Vben](https://github.com/vbenjs/vue-vben-admin) · [Pure](https://github.com/pure-admin/vue-pure-admin) · [Soybean](https://github.com/soybeanjs/soybean-admin)

## 实施入口

下表保留对比时的差距与验收目标。当前实现可从这些入口试用。

| 模块 | 入口与行为 |
| --- | --- |
| 工作区 | 从用户管理打开多名用户，每条记录有独立地址和标签。标签可拖动排序、中键关闭。导航支持嵌套分组、徽标、外链和内嵌页。 |
| 发布与异常 | 构建会输出 `version.json`。生产环境自动检查更新，可用 `VITE_CHECK_UPDATES` 显式启停。离线提示随连接恢复收起，`/500` 可重试。 |
| 数据表格 | 表格导出菜单提供 CSV 和 Excel。基础表格演示按钮权限，字典管理支持行内改排序，树表支持虚拟滚动。[表格契约](contracts/data-table.md) |
| 表单与媒体 | 复杂表单页的预约示例可试用分步校验、级联选择和精确到秒的日期时间区间。文件管理可缩放旋转图片，个人资料可裁剪头像。 |
| 账号安全 | 在个人中心通过当前密码绑定认证器、生成一次性恢复码；登录页可凭账号和恢复码重设密码。 |
| 通知和字典 | 首页“待阅读通知”取自当前账号未读记录。点击后直达通知详情并同步已读，通知页可按状态切换。筛选、发布表单和徽标共用 `useDict('notice_type')`。 |

## 基线对比与验收目标

以下按**二开撞墙频率与投入产出比**分为三档，便于分批实现。实现时统一遵循仓库约束（shadcn-vue 组件、`catalog:` 依赖管理、目录边界、双语文案与 `vp run verify && vp run test`）。

### P0：二开骨架与高频阻断项

| 顺序 | 可观察到的差距（Inspected） | 实现建议与验收场景（Assumed） |
| --- | --- | --- |
| 1. 字典业务消费层（`useDict` / `<DictBadge>`） | 系统管理已有完整的字典类型与字典项 CRUD 及公开选项接口 `listDictOptions`，但全仓只有通知分类手写了一套针对 `notice_type` 的 `useQuery`、`Map` 查表与 Badge 颜色映射。新建业务模块时，每个状态或分类字段都要重复复制一遍。[字典接口](../src/api/dicts/index.ts) · [字典管理页](../src/pages/system/dicts/DictsPage.vue) · [现有字典消费层](../src/features/dicts/use-dict.ts) | 抽象通用的 `useDict(code)`（复用 `dictsQueryKeys.options` 与当前 `authContext` 隔离）、`<DictBadge>` 展示组件，以及可直接传入 `SchemaForm` 下拉控件的字典 `optionsSource` 辅助函数；并将通知分类重构为调用该公共层。验收：列表筛选、表单下拉、表格 Badge 共享同一缓存，修改字典项后自动失效刷新。 |
| 2. 源码菜单扩展（多级菜单、自定义分组、外链/iframe、徽标） | `MenuGroup` 被写死为 `'components' \| 'system'`；侧栏只渲染「根项 + 一层分组 → 页面」两级结构，不支持 3 级嵌套菜单、菜单徽标（如未读数）与外链/内嵌 iframe 页面；模块生成器 `gen:module` 也硬编码禁止其它 `group`。[页面元数据](../src/router/page-meta.ts) · [侧栏实现](../src/layouts/AppSidebar.vue) · [模块生成器](../scripts/gen-module.mjs) | 保持前端源码声明菜单的定位，把菜单树升级为支持递归多级子菜单、自由扩展业务分组、可选外链/iframe 节点与动态徽标；同步放开 `gen:module --group` 对自定义分组的支持。验收：3 级菜单在展开态、折叠浮层、移动端抽屉、命令面板和键盘导航下均可用，权限过滤后空分组自动隐藏。 |
| 3. 按记录打开详情与多实例标签 | Vben 和 Soybean 都能区分同页的多个标签。我们已有详情展示和打印，但采购单示例固定使用一个单号；外壳按路由名查找已有标签，KeepAlive `key` 绑定在路由名上，登录回跳 `safeReturnPath` 按静态路径精确匹配，面包屑也只渲染不可点击的两级文本。项目契约已约定路由名加路径参数区分标签。[Vben 标签规则](https://doc.vben.pro/guide/essentials/route.html#fullpathkey) · [Soybean 标签源码](https://github.com/soybeanjs/soybean-admin/blob/main/src/store/modules/tab/shared.ts) · [详情示例](../src/pages/components/detail/DetailExamplePage.vue) · [外壳导航](../src/layouts/use-shell-navigation.ts) · [外壳布局](../src/layouts/AdminLayout.vue) · [顶栏面包屑](../src/layouts/AppHeader.vue) · [回跳守卫](../src/router/session-navigation.ts) · [外壳契约](contracts/application-shell.md) | 选已有资源（或详情示例）做成「列表 → 按 ID 读取详情」的完整流程：tab 身份与 KeepAlive 改为按「路由名 + 路径参数」区分，`safeReturnPath` 改用 `router.resolve` 校验受授权的动态路由，补充动态修改当前标签标题（如 `订单 #PO-0418`）与可点击的多级面包屑。验收：A、B 两条记录可各开一签且标题可区分，复制 B 的地址可直达，未登录访问 B 经登录后能回到 B，关 B 后 A 的状态仍可用；列表翻页、改筛选仍复用原标签。 |
| 4. 前端发布更新提示 | 三个样本都提供新部署提示（Pure 位于完整版），详见下方各版本源码。我们在路由加载报错后已有重新加载按钮，尚未发现用户停留旧页期间主动识别新构建的实现。[Vben 检查更新](https://doc.vben.pro/guide/in-depth/check-updates.html) · [全局导航错误处理](../src/main.ts) | 构建时产出版本清单或利用构建哈希，在生产环境定时轮询及页面恢复可见（`visibilitychange`）时比对；发现新版本后弹出非侵入式通知，提供「立即刷新」与「稍后」。验收：同一版本只提示一次；有未保存编辑时沿用现有 `DiscardDialog` 保护；开发与 Mock 模式下可配置关闭或可控触发。 |

### P1：高频生产能力与组件闭环

| 顺序 | 可观察到的差距（Inspected） | 实现建议与验收场景（Assumed） |
| --- | --- | --- |
| 5. 表格 Excel (`.xlsx`) 导出 | `TableExport` 目前只调用 `downloadTableCsv` 导出 CSV（业务用户用 Excel 打开 CSV 常遇到长编号变科学计数法/编码异常）；而项目 `package.json` 已经安装了 `write-excel-file`（当前仅用于导入模板下载），尚未接入表格导出。[表格导出](../src/components/table/TableExport.vue) · [导入与模板下载](../src/components/table/table-import.ts) · [依赖清单](../package.json) | 在 `TableExport` 中复用已安装的 `write-excel-file/browser`，提供 CSV 与 Excel (`.xlsx`) 两种导出格式，保持「当前页 / 已选行 / 全部结果」与进度/取消能力一致。验收：导出的 `.xlsx` 在 Excel 中长数字列不丢失精度，可中途取消且不泄漏请求。 |
| 6. 按钮级权限声明式封装与范例 | CASL 权限模型已拆出 `read / create / update / delete / manage`，但全仓主要在路由与菜单层调用 `session.can(...)`，页面内缺少统一的 `<Can>` 组件或细粒度按钮权限范例，新增业务页容易写法不一。[权限能力定义](../src/auth/ability.ts) · [路由权限辅助](../src/auth/permissions.ts) | 提供薄封装的 `<Can>` 组件（支持隐藏或禁用模式及 tooltip 提示，底层复用 `session.can`），并在一个已有业务页或组件示例中演示「只读角色进入页面后隐藏新增、禁用删除」。验收：角色权限变更或跨窗口切换账号后按钮状态即时同步，服务端仍保留最终校验。 |
| 7. 标签栏微交互（中键关闭、拖拽排序） | 标签栏已支持固定/取消固定、右键关闭左右/其他/全部、未保存圆点、滚动渐隐和键盘菜单，但缺少鼠标中键关闭与拖拽重排。[标签栏实现](../src/layouts/AppTabs.vue) | 为非固定标签补充 `@auxclick` 中键关闭，以及同区（非固定标签之间）拖拽调整顺序并持久化到 `sessionStorage`。验收：中键点击未保存标签仍触发放弃确认；固定标签保持在左侧且不可被拖到普通标签之后。 |
| 8. 网络离线提示与 500 独立兜底页 | 异常体系已有 403、404、会话状态页与局部 `ErrorBoundary`，但缺少类似 Vben 的断网提示（已安装 `@vueuse/core`）和 500 独立错误页。[路由清单](../src/router/routes.ts) · [错误边界](../src/components/error/ErrorBoundary.vue) | 基于 `useOnline` 在断网时展示顶部状态条或通知、恢复联网时自动收敛；补充独立的 `/500` 服务端异常兜底页以与 403/404 视觉体系对齐。验收：断网与恢复状态准确反馈且不遮挡锁屏/弹窗；500 页提供重试与返回首页。 |

### P2：按真实业务出现时机补齐

| 顺序 | 可观察到的差距（Inspected） | 实现建议与验收场景（Assumed） |
| --- | --- | --- |
| 9. 表格行内编辑与虚拟滚动 | 公共表格已有列设置、固定列、树表、行拖拽、合计行、批量操作和单元格插槽；但尚无行内保存/取消范例，表格契约也将虚拟滚动标记为待确认。[Pure 编辑示例](https://github.com/pure-admin/vue-pure-admin/blob/main/src/views/table/edit/demo1/columns.tsx) · [表格契约](contracts/data-table.md) · [字典管理页](../src/pages/system/dicts/DictsPage.vue) · [生成的 CRUD 页](../scripts/templates/module-page.vue.tpl) | 行内编辑可先用字典项排序或名称做一例（支持撤销、失败保留输入、成功后与刷新结果一致），验证后再决定是否抽公共能力；遇到千行级不分页列表或大树表时，再引入 `@tanstack/vue-virtual` 补齐虚拟滚动。 |
| 10. 表单高频控件与分步表单 | 现有 `SchemaForm` 已支持分组、联动、动态数组、异步分页选项、树选择和富文本，但缺少 `datetime-range`（日期时间区间）、`cascader`（级联选择）和分步表单范例。[表单类型](../src/components/form/types.ts) · [复杂表单页](../src/pages/components/forms/ComplexFormsPage.vue) · [Pure 官方变更记录](https://github.com/pure-admin/vue-pure-admin/blob/main/CHANGELOG.zh_CN.md) | 优先在出现精确到时分秒检索需求时补 `datetime-range`，在首个长流程表单出现时补「当前步校验 → 返回保留输入 → 确认页提交一次」的分步表单示例；级联选择按省市区/多级类目需求扩展。 |
| 11. 媒体交互与安全登录扩展 | 文件预览已支持图片、PDF 和 <=1MB 纯文本，但图片无缩放/旋转灯箱；个人中心上传头像直接提交原图无裁剪；登录页「忘记密码」为联系管理员提示，且尚未将已有的 `FormPinInputField` 串成 TOTP 2FA 流程。[文件预览](../src/pages/system/files/FilePreviewDialog.vue) · [个人中心](../src/pages/profile/ProfilePage.vue) · [登录表单](../src/pages/auth/login/LoginForm.vue) | 按需为图片预览增加缩放/旋转操作、为头像上传增加正方形裁剪；面向对外交付或高安全场景时，再补齐 TOTP 2FA 绑定/校验与自助找回密码流程。 |
| 12. 业务工作台与列表快捷状态分栏 | Vben 工作台示例包含项目、待办和动态；`shadcn-admin` 等现代后台列表顶部常带按状态快速切换的统计 Tab。当前首页已有按权限筛选的快捷入口、账号会话与活跃趋势，但尚无真实任务来源。[Vben 工作台](https://github.com/vbenjs/vue-vben-admin/blob/main/playground/src/views/dashboard/workspace/index.vue) · [当前首页](../src/pages/home/HomePage.vue) · [统计接口](../src/api/dashboard/contracts.ts) | 有真实任务或审批来源时，在首页接入「我的待处理」并直达详情记录；在订单/工单类业务列表按需组合状态切换分栏，避免造假数据撑版面。 |

## 已经覆盖的能力

| 领域 | 本地实现 |
| --- | --- |
| 组织、权限与系统管理 | 用户、角色、五档数据范围、部门树与成员列表、字典、会话、登录安全、审计、公告、实时通知（SSE）、文件、定时任务（含 Cron 与执行记录）和系统监控均有对应入口。[路由清单](../src/router/routes.ts) · [权限手册](guides/auth-and-permissions.md) · [部门与成员](../src/pages/system/departments/DepartmentsPage.vue) |
| 组件与数据操作 | 树表、多级表头、固定列、展开行、行拖拽、合计行、列宽与列顺序、批量操作、CSV 导出、CSV/Excel 导入、异步分页选项、字段联动、树选择、富文本、详情描述与打印、文件预览和全站水印均已有实现。[表格契约](contracts/data-table.md) · [表单字段](../src/components/form/types.ts) · [文件预览](../src/pages/system/files/FilePreviewDialog.vue) |
| 外壳与工程 | 命令面板搜索（`⌘K`）、锁屏（含 SSE 断开与 `inert` 隔离）、账号隔离的标签恢复、页面缓存、未保存保护、子树级 `ErrorBoundary`、显示偏好、移动导航与 WebMCP 均已落地；仓库还提供 Mock 演示、前后端 CRUD 生成、依赖边界检查、包体预算、OpenAPI 契约检查和真实后端浏览器冒烟配置。[外壳](../src/layouts/AdminLayout.vue) · [二开手册](guides/getting-started.md) · [CI](../.github/workflows/ci.yml) |

## 哪些差异取决于产品定位（不建议盲目追）

**后台菜单管理编辑器。** Vben、Pure、Soybean 均有后端菜单模式或菜单编辑示例（其中部分示例保存仍为占位）。我们在前端源码声明页面与菜单、后端提供授权。先完成上文第 2 项「源码多级菜单与自定义分组扩展」即可满足绝大多数项目；等出现「运营人员必须不发版动态调整菜单」的明确需求，再评估菜单表与管理页。[Vben 权限模式](https://doc.vben.pro/guide/in-depth/access.html) · [页面元数据](../src/router/page-meta.ts) · [外壳契约](contracts/application-shell.md)

**多套导航布局与花哨切换动画。** Soybean 提供侧栏、顶栏与混合导航配置。本项目选定单侧栏 + 软卡片工作区，已有折叠、移动导航、密度和配色。除非下游项目明确要求横向或混合导航，否则不值得承担多布局带来的键盘焦点与窄屏交互维护成本。[Soybean 布局类型](https://github.com/soybeanjs/soybean-admin/blob/main/src/typings/app.d.ts) · [产品范围](prd.md) · [显示偏好](../src/composables/use-display-preferences.ts)

**重型可视化低代码能力（表单设计器 / 网格拖拽仪表盘）。** 与本项目以强类型 `SchemaForm` + Zod 契约 + 手写可维护源码为核心的定位冲突，不建议引入。

本次 Executed 为仓库源码核对与外部一手资料对照。功能判断属于 Inspected，优先级与实施顺序属于 Assumed。未运行竞品应用，也未对本项目重跑类型检查、测试、构建或浏览器验收。

## 外部模板的交付范围

三个项目都是 MIT 开源后台模板。以下结论来自官方文档和固定提交的源码检查，未运行上游应用。

| 模板 | 对比所用版本 |
| --- | --- |
| Vue Vben Admin | V5 的 `apps/web-antd` 为应用入口，`playground` 提供单独的系统管理示例，`@vben/plugins` 提供可选集成。[项目说明](https://github.com/vbenjs/vue-vben-admin/blob/1b46346fd1fad2aeabae9d379341471821eb753f/README.zh-CN.md) · [应用](https://github.com/vbenjs/vue-vben-admin/tree/1b46346fd1fad2aeabae9d379341471821eb753f/apps/web-antd) · [示例](https://github.com/vbenjs/vue-vben-admin/tree/1b46346fd1fad2aeabae9d379341471821eb753f/playground/src/views) |
| vue-pure-admin | 完整版和精简版均开源。官方推荐从精简版起项目；下文的精简版指非国际化 `pure-admin-thin/main`。[版本说明](https://github.com/pure-admin/vue-pure-admin/blob/42548d729ab73c9f3360cabf24124a6dca89910c/README.md) · [精简版](https://github.com/pure-admin/pure-admin-thin/blob/f0ff132561ab684bb78379239adf29f9a38ac7f1/README.md) |
| SoybeanAdmin | 核对 Naive UI 版。默认 `main` 保留核心框架，预览站的完整菜单来自 `example` 分支。[官方版本说明](https://admin-docs.soybeanjs.cn/zh/guide/intro) · [主分支](https://github.com/soybeanjs/soybean-admin/blob/61f2e7ff52de4448696f5d0b5ecaf38f171bc2f5/README.md) · [示例分支](https://github.com/soybeanjs/soybean-admin/tree/bb58386b3b994f1b92bd0ac34ec539341e2c0d0a/src/views) |

### Vue Vben Admin

| 能力 | 已核对的行为与来源 |
| --- | --- |
| 可配置菜单与路由 | 框架支持前端角色过滤、后端菜单和混合模式。可视化菜单管理在 playground，菜单列表有配套 mock。[访问控制](https://github.com/vbenjs/vue-vben-admin/blob/1b46346fd1fad2aeabae9d379341471821eb753f/docs/src/guide/in-depth/access.md) · [菜单管理](https://github.com/vbenjs/vue-vben-admin/blob/1b46346fd1fad2aeabae9d379341471821eb753f/playground/src/views/system/menu/list.vue) · [列表接口](https://github.com/vbenjs/vue-vben-admin/blob/1b46346fd1fad2aeabae9d379341471821eb753f/apps/backend-mock/api/system/menu/list.ts) |
| 树表、树选择与主从管理 | playground 的部门列表启用 VXE 树表，用 `ApiTreeSelect` 选上级。用户页选中部门后，把部门 ID 传给右侧用户分页查询。[部门树表](https://github.com/vbenjs/vue-vben-admin/blob/1b46346fd1fad2aeabae9d379341471821eb753f/playground/src/views/system/dept/list.vue) · [上级选择](https://github.com/vbenjs/vue-vben-admin/blob/1b46346fd1fad2aeabae9d379341471821eb753f/playground/src/views/system/dept/data.ts) · [部门与用户](https://github.com/vbenjs/vue-vben-admin/blob/1b46346fd1fad2aeabae9d379341471821eb753f/playground/src/views/system/user/list.vue) |
| 表单联动 | 公共表单支持 schema 级依赖。字段声明 `dependencies.triggerFields`，依赖变化时可以重算显隐、禁用、必填、校验规则和组件参数。[Vben Form 文档](https://doc.vben.pro/components/common-ui/vben-form.html) |
| 业务工作台 | web-antd 自带项目入口、快捷导航、待办和动态。工作台使用页面示例数据，真实业务需接入自己的数据源。[工作台实现](https://github.com/vbenjs/vue-vben-admin/blob/1b46346fd1fad2aeabae9d379341471821eb753f/apps/web-antd/src/views/dashboard/workspace/index.vue) |
| 异常与更新提示 | 应用提供无权限、未找到、内部错误及离线页面。框架可配置更新检查间隔，发现新版本后询问是否刷新。[异常页](https://github.com/vbenjs/vue-vben-admin/tree/1b46346fd1fad2aeabae9d379341471821eb753f/apps/web-antd/src/views/_core/fallback) · [检查更新](https://doc.vben.pro/guide/in-depth/check-updates.html) |
| 富文本与文件预览 | 可选的 `@vben/plugins/tiptap` 封装编辑和富文本预览。web-antd 的上传适配器还支持图片预览；本次核实的附件类型为图片。[Tiptap 示例](https://github.com/vbenjs/vue-vben-admin/blob/1b46346fd1fad2aeabae9d379341471821eb753f/playground/src/views/examples/tiptap/index.vue) · [图片预览](https://github.com/vbenjs/vue-vben-admin/blob/1b46346fd1fad2aeabae9d379341471821eb753f/apps/web-antd/src/adapter/component/index.ts) |
| 标签页布局 | 可按路由固定标签、设置固定顺序、缓存页面，并决定同一路径的不同查询参数是否开成多个标签。[路由与标签配置](https://doc.vben.pro/guide/essentials/route.html) |

### vue-pure-admin

| 能力 | 已核对的行为与来源 |
| --- | --- |
| 可配置菜单与路由 | 精简版从接口加载并注册动态路由。完整版另有菜单管理界面，可配置父级、排序、按钮、外链和 iframe；新增与修改流程留有待接入的业务接口。[精简版路由](https://github.com/pure-admin/pure-admin-thin/blob/f0ff132561ab684bb78379239adf29f9a38ac7f1/src/router/utils.ts) · [菜单字段](https://github.com/pure-admin/vue-pure-admin/blob/42548d729ab73c9f3360cabf24124a6dca89910c/src/views/system/menu/README.md) · [保存处理](https://github.com/pure-admin/vue-pure-admin/blob/42548d729ab73c9f3360cabf24124a6dca89910c/src/views/system/menu/utils/hook.tsx) |
| 树表、树选择与主从管理 | 完整版有树表及 Element Plus 树选择示例。用户页点选部门后按 `deptId` 查询用户，取消选择会清除该条件。[树表](https://github.com/pure-admin/vue-pure-admin/blob/42548d729ab73c9f3360cabf24124a6dca89910c/src/views/table/base/tree.vue) · [树选择](https://github.com/pure-admin/vue-pure-admin/blob/42548d729ab73c9f3360cabf24124a6dca89910c/src/views/tabs/index.vue) · [用户查询](https://github.com/pure-admin/vue-pure-admin/blob/42548d729ab73c9f3360cabf24124a6dca89910c/src/views/system/user/utils/hook.tsx) |
| 表单联动 | 完整版菜单表单根据菜单类型显示 iframe 地址或按钮权限字段，用 Vue 条件渲染实现。配置式表单示例另行引入第三方 `plus-pro-components`。[菜单表单](https://github.com/pure-admin/vue-pure-admin/blob/42548d729ab73c9f3360cabf24124a6dca89910c/src/views/system/menu/form.vue) · [PlusForm 示例](https://github.com/pure-admin/vue-pure-admin/blob/42548d729ab73c9f3360cabf24124a6dca89910c/src/views/schema-form/form/base.vue) |
| 业务工作台 | 完整版首页展示统计图、列表和最新动态，数据来自页面示例。精简版首页仅显示项目名。[完整版首页](https://github.com/pure-admin/vue-pure-admin/blob/42548d729ab73c9f3360cabf24124a6dca89910c/src/views/welcome/index.vue) · [精简版首页](https://github.com/pure-admin/pure-admin-thin/blob/f0ff132561ab684bb78379239adf29f9a38ac7f1/src/views/welcome/index.vue) |
| 异常与更新提示 | 精简版带 403、404、500 路由。完整版在生产环境集成 `version-rocket`，每五分钟检查 `version.json`，提示用户更新。[精简版异常路由](https://github.com/pure-admin/pure-admin-thin/blob/f0ff132561ab684bb78379239adf29f9a38ac7f1/src/router/modules/error.ts) · [完整版更新检测](https://github.com/pure-admin/vue-pure-admin/blob/42548d729ab73c9f3360cabf24124a6dca89910c/src/App.vue) |
| 富文本与文件预览 | 完整版有 wangEditor 编辑器和 `vue-pdf-embed` PDF 页面。PDF 示例支持分页、旋转和打印，接入业务时需提供文件地址。[编辑器](https://github.com/pure-admin/vue-pure-admin/blob/42548d729ab73c9f3360cabf24124a6dca89910c/src/views/editor/components/EditorBase.vue) · [PDF 预览](https://github.com/pure-admin/vue-pure-admin/blob/42548d729ab73c9f3360cabf24124a6dca89910c/src/views/able/pdf.vue) |
| 标签页布局 | 精简版带多标签导航、右键操作和 Chrome 风格标签。可按路由隐藏或固定标签。[精简版标签栏](https://github.com/pure-admin/pure-admin-thin/blob/f0ff132561ab684bb78379239adf29f9a38ac7f1/src/layout/components/lay-tag/index.vue) · [路由字段](https://github.com/pure-admin/vue-pure-admin/blob/42548d729ab73c9f3360cabf24124a6dca89910c/src/views/system/menu/README.md) |

### SoybeanAdmin

| 能力 | 已核对的行为与来源 |
| --- | --- |
| 可配置菜单与路由 | main 从静态角色路由或后端授权路由生成菜单。example 的菜单编辑器能配置路由和布局；提交只输出参数并提示成功，业务接入还需实现写接口。[路由与菜单生成](https://github.com/soybeanjs/soybean-admin/blob/61f2e7ff52de4448696f5d0b5ecaf38f171bc2f5/src/store/modules/route/index.ts) · [示例菜单提交](https://github.com/soybeanjs/soybean-admin/blob/bb58386b3b994f1b92bd0ac34ec539341e2c0d0a/src/views/manage/menu/modules/menu-operate-modal.vue) |
| 树表、树选择与主从管理 | example 用 `NDataTable` 展示带 `children` 的菜单。角色编辑抽屉按角色 ID 打开菜单授权树，支持勾选，保存逻辑为占位。此处核实了角色与菜单授权的关系，独立的树下拉及部门树筛用户页面未核实。[菜单表](https://github.com/soybeanjs/soybean-admin/blob/bb58386b3b994f1b92bd0ac34ec539341e2c0d0a/src/views/manage/menu/index.vue) · [菜单结构](https://github.com/soybeanjs/soybean-admin/blob/bb58386b3b994f1b92bd0ac34ec539341e2c0d0a/src/typings/api/system-manage.d.ts) · [角色抽屉](https://github.com/soybeanjs/soybean-admin/blob/bb58386b3b994f1b92bd0ac34ec539341e2c0d0a/src/views/manage/role/modules/role-operate-drawer.vue) · [授权树](https://github.com/soybeanjs/soybean-admin/blob/bb58386b3b994f1b92bd0ac34ec539341e2c0d0a/src/views/manage/role/modules/menu-auth-modal.vue) |
| 表单联动 | example 菜单编辑器按菜单层级和类型显示布局或页面字段，并按图标类型切换控件，联动写在业务表单内。[菜单编辑器](https://github.com/soybeanjs/soybean-admin/blob/bb58386b3b994f1b92bd0ac34ec539341e2c0d0a/src/views/manage/menu/modules/menu-operate-modal.vue) |
| 业务工作台 | main 首页组合统计卡、折线图、饼图和项目动态，项目动态使用示例数据。[首页](https://github.com/soybeanjs/soybean-admin/blob/61f2e7ff52de4448696f5d0b5ecaf38f171bc2f5/src/views/home/index.vue) · [项目动态](https://github.com/soybeanjs/soybean-admin/blob/61f2e7ff52de4448696f5d0b5ecaf38f171bc2f5/src/views/home/modules/project-news.vue) |
| 异常与更新提示 | main 带 403、404、500 页面。生产环境开启更新检测后，每三分钟比较首页构建时间，页面恢复可见时也会检查；用户可取消或刷新。[内置页面](https://github.com/soybeanjs/soybean-admin/tree/61f2e7ff52de4448696f5d0b5ecaf38f171bc2f5/src/views/_builtin) · [检测与通知](https://github.com/soybeanjs/soybean-admin/blob/61f2e7ff52de4448696f5d0b5ecaf38f171bc2f5/src/plugins/app.ts) |
| 富文本与文件预览 | 两者都在 example 插件示例。名为 `quill` 的页面实际导入 `wangeditor`；PDF 页用 `vue-pdf-embed`，支持翻页、旋转、打印和下载。[编辑器实现](https://github.com/soybeanjs/soybean-admin/blob/bb58386b3b994f1b92bd0ac34ec539341e2c0d0a/src/views/plugin/editor/quill/index.vue) · [PDF 预览](https://github.com/soybeanjs/soybean-admin/blob/bb58386b3b994f1b92bd0ac34ec539341e2c0d0a/src/views/plugin/pdf/index.vue) |
| 标签页布局 | main 提供 Chrome、滑块等标签样式，右键可固定或取消固定、关闭左侧或右侧标签。[标签栏](https://github.com/soybeanjs/soybean-admin/blob/61f2e7ff52de4448696f5d0b5ecaf38f171bc2f5/src/layouts/modules/global-tab/index.vue) · [右键操作](https://github.com/soybeanjs/soybean-admin/blob/61f2e7ff52de4448696f5d0b5ecaf38f171bc2f5/src/layouts/modules/global-tab/context-menu.vue) |
