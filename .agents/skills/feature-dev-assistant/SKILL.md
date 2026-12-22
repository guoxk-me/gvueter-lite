---
name: feature-dev-assistant
description: >-
  Orchestrates frontend feature development, daily incremental edits, and
  read-only code reviews in gvueter-lite. Selects the right working mode, checks
  reusable Lite components/utilities first, routes to specialized UI/API/CRUD
  skills, and executes a final DoD delivery check. Use for any non-trivial page,
  component, API integration, bug fix, or review in gvueter-lite.
---

# Gvueter Lite 开发小助手

## 1. 先选模式

| 模式              | 触发示例                                               | 行为                                                                                                                                         |
| ----------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| **分析/审查模式** | `/plan`、review、先分析、评估方案                      | 只读核查代码、契约与预算风险，给出依据与建议，**不修改文件**                                                                                 |
| **日常增量模式**  | 加一个表格筛选项、修弹窗 Bug、改字段、调接口           | 定位页面/API → 按 [feature-delivery.md](../../rules/feature-delivery.md) 核查联动影响（导出/双语/契约/权限）→ 实施验证；**不贴完整阶段清单** |
| **完整开发模式**  | 从零开发一个业务管理模块、新增完整业务页面与前后端联调 | 按 [references/pipeline.md](references/pipeline.md) 分阶段推进，纯前端任务跳过后端阶段                                                       |

## 2. 先读后写（先查公共能力，拒绝重复造轮子）

1. 先查阅 [references/capabilities.md](references/capabilities.md)，确认 `DataTable`、`SchemaForm`、`FormDialog`、`PageContainer`、`TableExport`、`useTableUrlSync`、`Can.vue`、`@/utils` 等既有能力路径，优先复用。
2. 严守 Lite 精简定位：不把重型图表、富文本、Excel 等依赖塞进 Lite，注意首屏预算 **Login ≤ 235 / Home ≤ 280 / CSS ≤ 24 KiB**。
3. 涉及具体场景时按需进入对应专项 Skill：
   - 新增 CRUD 模块：[new-crud-module](../new-crud-module/SKILL.md)
   - 构建/扩展数据列表：[create-data-table](../create-data-table/SKILL.md)
   - 构建表单弹窗/抽屉：[create-form-dialog](../create-form-dialog/SKILL.md)
   - 接入领域 API 与查询：[integrate-api](../integrate-api/SKILL.md)

## 3. 确认门边界

- **直接执行**：读取代码、复用现有组件与工具、补齐 Zod/双语/单测、运行 `vp run verify && vp run test`。
- **先确认再写入**：需求存在交互或业务歧义、需要新增直接第三方依赖（尤其影响首屏体积）、调整认证/路由守卫/权限模型、大范围跨模块重构、联动修改后端数据库结构。

## 4. 结束前反向自查（DoD）

收尾前对照改动逐项反查，**做了左列缺右列先补齐**（如实标出“已完成 / 不适用 / 未验证”）：

- [ ] **组件与显式导入**：全部显式导入；仅用 shadcn-vue，无原生 HTML 控件或 `NativeSelect`
- [ ] **弹窗与表单**：open 与数据快照分离、关闭动画结束前不卸载、异步按钮防重锁、编辑不改表格原行
- [ ] **列表与导出**：筛选重置第 1 页、区分空态与 `role="alert"` 错误重试、列改动已同步 `TableExport`
- [ ] **接口与缓存**：Zod 契约在 `contracts.ts`、查询键含 `identity.context`、写后正确失效缓存、Mock 未混入生产包
- [ ] **路由、权限与双语**：菜单/权限同步、`zh-CN.ts` 与 `en-US.ts` 键完全对齐
- [ ] **本地门禁**：通过 `vp run verify && vp run test`（涉及构建/体积时补跑 `vp run build && vp run check:production`）
