---
description: Core coding standards for readable, maintainable Vue 3 and TypeScript code in gvueter-lite.
---

# 编码规范（可读易改、高内聚低耦合）

## 核心原则

- **可读易改优先**：优先写出直观、易删改的代码。单次使用的简单逻辑就地编写，不为简单字段拷贝、单行格式化或假想的未来扩展制造多余抽象层。
- **高内聚、低耦合**：
  - 组件聚焦 UI 与交互编排；连接、订阅、定时器、复杂状态协调抽入 composable。
  - 公共组件通过 props/slots/回调接收业务行为，不反向耦合具体页面逻辑。
  - 页面私有组件与查询函数就近留在 `src/pages/<group>/<resource>/`，减少无意义跨目录拆文件。
- **收敛修改边界**：只改当前任务需要的文件，禁止顺手重构无关代码、无故格式化未改动文件或擅自新增重型第三方依赖。

## 命名与显式导入

- Vue 页面与组件文件使用 `PascalCase.vue`（如 `UsersPage.vue`）；普通 TS/composable/工具文件使用 `kebab-case.ts`（composable 以 `use-` 开头）。
- 布尔状态使用 `is`/`has`/`can`/`should` 前缀；数组使用复数名；事件处理清晰表达动作（如 `handleSubmit`、`openEditDialog`）；接口与类型使用 `PascalCase`（不加 `I` 前缀）。
- **显式导入**：Vue API、类型及 `src/components/ui/*/index.ts`、`src/components/*/index.ts` 均显式导入（编译期宏 `defineProps`/`defineEmits` 保持原生用法），不依赖自动导入插件。

## TypeScript、状态与异步安全

- 禁止显式 `any`；API 数据类型从 Zod 契约（`z.infer`）派生，避免在页面与 API 之间重复手写同构接口。
- 区分三类状态归属：局部 UI 状态用组件 `ref`/`shallowRef`；服务端数据归 TanStack Query；跨页面业务共享才放 `src/features/`。
- 异步提交必须防重复触发、明确处理异常并在卸载或重新请求时处理竞态/取消（`AbortSignal`）。
- 生产代码中禁止残留 `console.log`；注释只解释**为什么（业务约束、动画时机、兼容性）**，不复述代码。删除功能时同步清理死代码、未用导入、孤立文案键与失效测试。
