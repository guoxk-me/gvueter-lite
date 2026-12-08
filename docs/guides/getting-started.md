# 从模板生成第一个 CRUD 模块

## 本地准备

安装 Node 24.22.0、pnpm 12.25.1 和 Vite Plus。真实联调还需要 Docker。在用于存放两个仓库的父目录运行以下命令。安装完成后，当前目录为前端仓库。

```sh
git clone https://github.com/guoxk-me/gvueter-lite.git
git clone https://github.com/guoxk-me/gnester-lite.git
cd gvueter-lite
pnpm install --frozen-lockfile
(cd ../gnester-lite && pnpm install --frozen-lockfile)
```

运行 `pnpm dev` 后可用 `admin` / `123456` 进入本地 Mock 示例。要开始二开，请先在自己的项目分支预览文件清单，再应用更改。

```sh
pnpm run init:project -- --name my-admin --brand MyAdmin --edition Pro --db-name my_admin --port 3100 --dry-run
pnpm run init:project -- --name my-admin --brand MyAdmin --edition Pro --db-name my_admin --port 3100 --apply
pnpm run clean:demo -- --dry-run
pnpm run clean:demo -- --apply
pnpm run gen:module -- --name projects --label 项目管理 --group system --subject Project --fields 'code:string:required,name:string:required,budget:number,enabled:boolean' --with-backend --apply-backend-wiring
```

生成结果包括 `src/pages/system/projects/`、`src/api/projects/`、后端实体、迁移、控制器及权限登记。运行以下命令启动真实后端，在另一个终端启动前端。首次初始化时妥善保存终端显示的一次性密码。

```sh
cd ../gnester-lite
test -f .env || cp .env.example .env
pnpm db:up
pnpm migration:run
pnpm admin:init
pnpm start:dev
```

```sh
# 在 gvueter-lite 根目录
VITE_API_MODE=real VITE_API_TARGET=http://127.0.0.1:3100 pnpm dev
```

已有本地 `.env` 时，核对数据库名和 HTTP 端口是否与初始化参数一致。登录后打开 `/system/projects`，依次新建、编辑、删除一条项目记录。生成模块使用真实 API，Mock 模式只提供模板内置的处理器。

## 扩展菜单

`gen:module --group operations` 将模块写入 `src/pages/operations/` 并登记菜单分组。首次生成后可在两种语言的 `nav.groups.operations` 设置显示名称。已有分组会沿用现有文案和层级。

[菜单分组](../../src/router/menu-groups.json) 中的键是分组 ID，值是父分组 ID。根分组的值为 `null`。例如把 `operations` 的值设为 `"system"` 后，侧栏和命令面板都会将其页面归入“系统管理 / 运营”。菜单先按页面权限筛选，再显示有可见页面的分组。点击桌面面包屑中的分组，可在命令面板中检索该分组及其子分组下的入口。

[页面元数据](../../src/router/page-meta.ts) 中的 `meta.badge` 可引用工作区提供的计数，如 `unreadNotifications`。外部链接在 `menuDestinations` 声明 `external: true` 和 HTTPS 地址，点击后在新标签打开。内嵌文档使用 `EmbeddedPage.vue` 路由和源码声明的 `meta.frame`。内置示例展示仓库的 MIT 许可证；业务可将其配置为 `{ url: 'https://docs.example.com/report' }`。目标服务需允许当前站点嵌入，iframe 采用只读沙箱。

## 接入业务范围

上面的 Projects 默认只校验 `manage:Project`。如果新模块需要行级权限，在首次生成时加入 `--with-data-scope`。下面用另一个模块演示，先预览，确认后移除 `--dry-run` 再运行。

```sh
pnpm run gen:module -- --name contracts --label 合同管理 --subject Contract --fields 'title:string:required' --with-backend --apply-backend-wiring --with-data-scope --dry-run
```

创建者和创建时的部门由登录会话写入 `created_by_user_id`、`department_id`。读写权限按**当前角色可见的创建者**判断，部门列保留创建时的归属。归属字段只出现在返回记录中。已部署的模块如需增加归属，应新增迁移并为已有记录确定创建者。

用真实 API 验收 `/system/contracts`：

1. 给两个不同部门的账号分配 `manage:Contract` 和“本部门”范围，各建一条合同。列表与总数应只包含本部门可见创建者的合同。
2. 用账号 A 读取、修改、删除账号 B 的合同 ID，均应得到 `404 RECORD_NOT_FOUND`。回到账号 B 核对原记录仍在。
3. 把账号 A 切换为“全部”，应能读取两个部门的合同。移除功能权限后，受保护的接口应返回 403。

| 修改位置 | 约定 |
| --- | --- |
| API | `contracts.ts` 声明 Zod 契约，`index.ts` 提供请求和查询键。查询与失效使用同一个身份前缀 |
| 页面 | 页面私有内容放在对应资源目录。使用 PageContainer、现有 shadcn-vue 控件和公共格式化函数 |
| 弹层 | 分别保存打开状态和数据快照，异步提交期间拦截重复点击，等关闭动画结束再释放数据 |
| 文案 | 同步维护 zh-CN 和 en-US。首屏与语言切换由公共语言加载器处理 |

后端运行 `pnpm run openapi:export && pnpm run openapi:check`。前端运行 `vp run verify && vp run test && pnpm run check:contract -- --strict`。本地新增数据表前先检查生成迁移。联动变更先推 `gnester-lite/master`，确认后端 CI 通过后再推 `gvueter-lite/main`。前端的 `paired` 作业检出后端默认分支，测试模块生成和真实浏览器联调。

## English quick start

Clone both repositories side by side and run the install commands above. Use the mock login to explore the built-in admin pages. In your project branch, preview initialization and demo cleanup before applying them. Generate the Projects module with backend wiring, migrate your development database and start the real API. Open the frontend with the matching API target and visit `/system/projects` to create, edit and delete a record. Generated modules enforce the registered permission. Add `--with-data-scope` to `--with-backend` for owner-scoped reads and writes. Out-of-scope IDs return 404. Push the backend first and wait for its CI before pushing the frontend.
