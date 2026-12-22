# 从模板生成第一个 CRUD 模块

Gvueter Lite 提供用户、角色和个人中心作为业务起点。完整运维与组件示例见 [Gvueter](https://github.com/guoxk-me/gvueter)。[Lite 在线演示](https://gvueter-lite-mock.vercel.app)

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

## 自定义品牌和默认偏好

`pnpm run init:project -- --interactive --dry-run` 逐项询问项目名、站点名称、副标题、描述、Logo、语言、主题和开发代理地址。检查预演的文件清单和 JSON 报告，再用 `--apply` 执行。只初始化前端时加 `--frontend-only`，避免改写相邻的后端仓库。`--report` 可在没有差异时也打印报告。

```sh
pnpm run init:project -- --name my-admin --frontend-only --brand MyAdmin --edition Pro --description '团队工作台' --logo ./public/logo.svg --locale zh-CN --theme system --api-target http://127.0.0.1:3100 --dry-run
```

- 使用可信的 SVG 或 PNG 文件。站点 Logo 和 favicon 共用这份资源。自定义品牌时会移除模板的分享链接及预览图，部署前可在 `index.html` 填写自己的地址。
- 语言可选 `auto`、`zh-CN`、`en-US`，主题可选 `system`、`light`、`dark`。用户选择优先，重置后恢复安装默认值。
- `--api-target` 只接受 HTTP 或 HTTPS 源地址。开发时 `VITE_API_TARGET` 优先。联动修改后端端口请改用 `--port`，生产环境仍通过同源 `/api/` 反向代理。

## 用双语配置生成模块

从 [商品示例](../../scripts/fixtures/products.json) 复制一份修改。下面的命令直接使用示例，在新项目中运行一次即可。

```sh
pnpm run gen:module -- --config scripts/fixtures/products.json --dry-run
pnpm run gen:module -- --config scripts/fixtures/products.json
pnpm run build
pnpm exec playwright test --project=development generated-products.spec.ts
```

- `label` 和 `labelEn` 分别定义菜单、字段和选项的中英文名称，英文缺省时沿用主名称。`groupLabel` 和 `groupLabelEn` 只用于新分组。字段文案随页面加载。
- `required` 控制必填。`date` 接受有效的 `YYYY-MM-DD`，`image` 使用 HTTP(S) 或站内绝对路径并显示缩略图。`enum` 和 `relation` 使用配置中的固定选项，提交稳定的 `value`。关联选项由项目维护，不自动创建外键或远程查询。
- `filter: true` 启用筛选，文本按字面做不区分大小写的包含匹配，日期和选择项按值匹配。命令行可用 `--label-en Products --filters title,category`。`--config` 和 `--fields` 二选一。
- `mock`、`withTest`、`crudPermissions` 对应 `--mock`、`--with-test`、`--crud-permissions`。Mock 数据按用户在内存中隔离，刷新后重置。生成的开发测试覆盖两种语言，启用 Mock 时还会编辑并保存示例记录。
- 默认沿用 `manage`。分开授权时，页面需要 `read`，操作分别需要 `create`、`update`、`delete`。生成器不会给已有用户授权。
- `--with-backend` 会加载后端的 `scripts/paired-module.mjs`，请先安装两仓依赖，并将 `--backend-dir` 指向可信的配套版本。预览和写入都会检查权限、路由、实体和 DTO 冲突。`--force` 只能刷新同一模块的权限，不能借用其他模块的权限主体。联合生成时加上 `--apply-backend-wiring --force --crud-permissions` 拆分管理权限。原有授权在角色编辑页显示为四项操作，保存时按所选权限写回。生成器拒绝直接合并为管理权限，避免扩大只读角色的访问范围。
- 创建时才应用后端默认值。PATCH 至少提交一个可编辑字段，省略的字段保留原值。带数据范围的模块会先确认记录可见，再校验更新内容。
- 需要后端时，在**首次生成命令**附加 `--with-backend --apply-backend-wiring`，按需加 `--with-data-scope`。先预演并检查迁移。后端位置、覆盖文件和写入授权仅可通过命令行指定。`--force` 会覆盖生成文件，请先保存手工修改；已有表的结构变更仍要单独写迁移。

## 接入 AI 助手

本地 Mock 和 `pnpm run build:mock` 默认使用浏览器内的演示脚本，不请求外部模型。用 `admin` 登录后点击「工作空间 → AI 助手」或顶栏星光图标打开面板。也可以按 `⌘/Ctrl + J`，或在命令面板（`⌘/Ctrl + K`）中输入 `AI` 后回车。

桌面空间充足时，助手停靠在工作区右侧。拖动分隔线或聚焦后按左右方向键调整宽度，双击恢复默认宽度。宽度按当前账号保存在浏览器中。「宽屏展开」可临时放大，空间不足时自动切换为抽屉。

点击「会话与任务记录」可切换会话或查找历史任务。提问可以复制或编辑重发，回答和代码块可以单独复制。「重新生成」会切换到只读模式，包含写入步骤的任务不提供这个按钮。向上滚动会暂停跟随，点击「回到最新」恢复。

收起面板后，未发送的内容会保留，当前任务会继续。图标旁的圆点闪动表示任务正在进行，琥珀色圆点表示等待确认。要结束任务，请在面板中点击「停止」。已生成的正文会保留，停止不会撤销已完成的操作。连接中断时，先重新加载任务状态，再按「继续」恢复。已经完成的步骤会保留，等待确认的操作仍需确认。

选择示例后点击发送。试试“筛选已启用的业务专员，并打开用户列表”和“参考林微的角色，为张三起草账号 zhang.san”。

- 只读模式支持查询、页面导航和筛选。执行模式还可以准备账号草稿。确认草稿后点击“打开新增表单”，核对后手动保存。临时密码仅在管理页面显示。
- 真实 API 开发与正式构建默认关闭。初始化时可传 `--ai auto`、`--ai true` 或 `--ai false`。该选项设置项目默认值，保留源码和依赖。前端环境变量 `VITE_AI_ENABLED=true` 或 `false` 优先，改动后需重启开发服务或重新构建。关闭时不请求 AI 状态，也不打包助手面板。
- 真实后端使用 [Gnester Lite 的 AI 扩展](https://github.com/guoxk-me/gnester-lite/blob/master/docs/reference.md#ai-助手)。先按项目流程应用已有迁移。最小配置为 `APP_EXTENSIONS=ai`。已使用其他扩展时把 `ai` 追加到原列表，例如 `all,ai`。将 `AI_API_KEY` 注入后端进程，选择 `AI_PROVIDER=openai` 或 `AI_PROVIDER=deepseek` 并设置可用的 `AI_MODEL`。不要把密钥写入前端变量。
- 后端启用并且当前账号具备 `read:Ai` 后才显示入口。用户与角色工具还要求对应页面的访问权限。任务内容、页面信息和必要的工具结果会发给模型服务商，请勿输入密码或密钥。反向代理需透传 SSE，关闭响应缓冲。

```sh
VITE_AI_ENABLED=true VITE_API_MODE=real pnpm dev
VITE_AI_ENABLED=true VITE_API_MODE=real pnpm run build
```

### 给新模块添加工具

```sh
pnpm run gen:module -- --name orders --subject Order --label 订单 --fields 'code:string:required,title:string:required' --filters code --mock --with-ai
```

也可在模块 JSON 配置中设置 `"withAi": true`。上例生成 `src/features/ai/generated/orders.ts`，由助手自动注册，使用模块路由的权限、已有分页接口和允许的筛选字段。默认只传记录 ID 和总数。需要给模型提供更多字段时，请在工具中显式选取。Mock 模式下发送“查询 orders”可体验此工具。真实 API 还需要对应的业务接口，可按前文说明生成配套后端。

注册器位于 `src/composables/agent-tools/registry.ts`。使用严格的 Zod 参数契约和 `canUse` 权限回调。业务工具仍须使用受保护的业务 API。生成器只生成查询工具，新增写操作需要单独设计预览、确认和防重提交。

可用 `FULLSTACK_AI=1 pnpm run test:e2e:fullstack` 连接本地测试数据库运行全栈回归。模型端使用本地测试响应，不消耗外部额度。

## 发布与回退

1. 使用 [.github/workflows/ci.yml](../../.github/workflows/ci.yml) 验证模板、临时生成的项目和配套后端。准备发布时保留当前及上一版的前后端镜像标签、构建标识和配置。
2. 参考 [Dockerfile](../../Dockerfile) 和 [Nginx 配置](../../deploy/nginx.conf)，配合后端仓库的 `compose.prod.yaml`。同源代理保留含端口的 Host。前后端分开发布时先验证新 API 兼容上一版前端，再更新静态资源。
3. 检查 `/health/live`、`/health/ready`、`/version.json` 和登录页。核对版本标识，确认 HTML 和版本文件未被长期缓存，再用测试账号检查列表和写入操作。
4. 就绪检查或关键操作失败时停止切流，恢复上一版静态资源和兼容的 API 镜像，再重复健康检查。数据库变更单独评估和备份，避免直接对生产库执行逆向迁移。

## English quick start

Clone both repositories side by side and run the install commands above. Use the mock login to explore the built-in admin pages. In your project branch, preview initialization and demo cleanup before applying them. Generate the Projects module with backend wiring, migrate your development database and start the real API. Open the frontend with the matching API target and visit `/system/projects` to create, edit and delete a record. Generated modules enforce the registered permission. Add `--with-data-scope` to `--with-backend` for owner-scoped reads and writes. Out-of-scope IDs return 404. Push the backend first and wait for its CI before pushing the frontend.
