# AGENTS.md

## 组件使用

- 所有 UI 组件统一使用 shadcn-vue 组件，不直接使用原生 HTML 元素实现组件。
- 优先复用项目 `src/components/ui` 中已有的 shadcn-vue 组件；缺少所需组件时按项目约定引入，不用原生 HTML 控件替代。

- 下拉选择统一使用 shadcn-vue `Select`（或适合搜索的 `Combobox`），不得使用 `NativeSelect` 或系统原生下拉菜单替代。验收需展开下拉面板，检查选项样式、键盘操作和移动端点击区域。

## 依赖管理

- 所有直接依赖（包括 `dependencies` 和 `devDependencies`）的版本统一在 `pnpm-workspace.yaml` 的默认 `catalog` 中维护。
- `package.json` 中使用 `catalog:` 引用，不直接填写版本号、版本范围或 npm alias；npm alias 也在 catalog 中定义。
- 新增、升级或移除依赖时，同步维护 catalog、`package.json` 和 `pnpm-lock.yaml`，通过包管理器更新锁文件，不手工修改锁文件。
- 保持 `catalogMode: strict`，不得通过关闭严格模式绕过 catalog 管理。

## 目录与依赖方向

- `src/components/ui/` 保存 shadcn-vue 源码，其他 `components/` 子目录提供业务无关的公共组件。跨页面的业务组件和逻辑放在 `features/<domain>/`，页面私有实现放在 `pages/<group>/<resource>/`。
- 跨 feature 的通用能力下沉到共享层。共享层不得依赖 feature 或页面。纯函数放在 `src/utils/`，仅依赖 utils 和 types。调整目录依赖后运行 `vp run check:boundaries`。

## 数据与页面

- API 模块的 `contracts.ts` 声明 Zod 契约与类型，`index.ts` 导出契约、HTTP 函数和查询键。页面通过 API 模块请求数据。缓存和失效操作都使用领域查询键，以 `useQueryRuntime().identity.value?.context ?? ''` 隔离身份。
- 使用 `PageContainer` 选择 table、content 或 split 布局。从 `@/utils` 引用日期、字节、User-Agent 和首字母展示函数，保留页面需要的精度和语言。

## 弹窗与错误反馈

- 弹窗分别维护 open 状态和数据快照。保留快照直到关闭动画完成，避免在 DialogContent 或 AlertDialogContent 上通过数据的 v-if 提前卸载。
- 异步确认使用 Button，提交期间显示加载态、禁用重复操作并拦截关闭。AlertDialogAction 会自动关闭，只用于同步确认。
- 查询失败时显示带 `role="alert"` 的错误信息和防重点击的重试按钮。明确处理异常并区分空数据和请求失败。

## 国际化与验证

- 按 common、shell、pages 等已有命名空间组织文案，同时更新 zh-CN 和 en-US。递归键一致性测试会检查两种语言。
- 运行 `vp run verify && vp run test` 和受影响的 E2E。跨仓路由变更后运行 `pnpm run check:contract -- --strict` 对照最新的后端快照。
