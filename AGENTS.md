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
