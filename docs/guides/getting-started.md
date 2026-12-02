# 从模板生成第一个 CRUD 模块

## 本地准备

安装 Node 24.22.0、pnpm 12.11.2 和 Vite Plus。真实联调还需要 Docker。在用于存放两个仓库的父目录运行以下命令。安装完成后，当前目录为前端仓库。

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

## 接入业务范围

生成器登记 `manage:Project`。如果项目归属部门，需要在自己的迁移和实体中增加归属字段，在后端 identity 编排层通过 DataScopeService 取得操作者范围，将条件同时应用到列表、总数、详情与写入。参考后端的 `src/modules/identity/users-admin.service.ts`。验收时使用两个不同部门的账号，覆盖有权限且在范围内、具备功能权限但超出范围、缺少功能权限三种情况。

| 修改位置 | 约定 |
| --- | --- |
| API | `contracts.ts` 声明 Zod 契约，`index.ts` 提供请求和查询键。查询与失效使用同一个身份前缀 |
| 页面 | 页面私有内容放在对应资源目录。使用 PageContainer、现有 shadcn-vue 控件和公共格式化函数 |
| 弹层 | 分别保存打开状态和数据快照，异步提交期间拦截重复点击，等关闭动画结束再释放数据 |
| 文案 | 同步维护 zh-CN 和 en-US。首屏与语言切换由公共语言加载器处理 |

后端运行 `pnpm run openapi:export && pnpm run openapi:check`。前端运行 `vp run verify && vp run test && pnpm run check:contract -- --strict`。本地新增数据表前先检查生成迁移。

## English quick start

Clone both repositories side by side and run the install commands above. Use the mock login to explore the built-in admin pages. In your project branch, preview initialization and demo cleanup before applying them. Generate the Projects module with backend wiring, migrate your development database and start the real API. Open the frontend with the matching API target and visit `/system/projects` to create, edit and delete a record. Generated modules enforce the registered permission. Add ownership or department filtering to each read and write when your business requires row-level access.
