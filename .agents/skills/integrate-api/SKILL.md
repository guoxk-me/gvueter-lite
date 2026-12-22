---
name: integrate-api
description: >-
  Guides adding or updating a domain API module in gvueter-lite with Zod
  contracts, identity-scoped TanStack Query keys, mutation invalidation, and
  backend OpenAPI parity checks. Use when integrating new backend endpoints or
  modifying request/response schemas.
---

# 接入领域 API 与查询缓存（Gvueter Lite）

## Prerequisites

- 确认后端接口路径、HTTP 方法、请求/响应结构与错误码（如对接 `../gnester-lite`，先查阅其最新 `openapi.json`）。
- 参考现有标准实现：[src/api/users/contracts.ts](../../../src/api/users/contracts.ts) 与 [src/api/users/index.ts](../../../src/api/users/index.ts)。

## Steps

1. **声明 Zod 契约（`src/api/<domain>/contracts.ts`）**：
   - 使用 Zod 定义列表项、详情、查询参数、创建/更新载荷 Schema，并通过 `z.infer` 导出 TypeScript 类型，避免重复手写类型。
   - 保持 `src/api/` 纯净：仅依赖 `src/api/`、`src/http/`、`src/types/`，严禁导入任何组件、路由或 Query 运行时。
2. **编写传输函数与查询键工厂（`src/api/<domain>/index.ts`）**：
   - 统一通过 [src/api/client.ts](../../../src/api/client.ts) 发请求并经由 Zod 解析响应，不绕过客户端手写鉴权头或存储 Cookie。
   - 导出领域查询键工厂函数，所有 key 均以当前身份上下文 `context` 作为前缀（调用处取 `useQueryRuntime().identity.value?.context ?? ''`）。
3. **在页面或 feature 中组合 Query 与 Mutation**：
   - 列表与详情查询传入完整参数和身份上下文；写操作复用 [src/query/use-resource-mutation.ts](../../../src/query/use-resource-mutation.ts)，成功后按同身份前缀精确失效关联查询。
   - 需幂等防重与结果恢复的写操作（`X-Operation-Id`）确认后端支持后再接入 [src/query/confirmed-write.ts](../../../src/query/confirmed-write.ts)。
4. **同步 Mock 与契约校验**：
   - 若修改的是模板内置模块且维护本地 Mock 演示，同步更新 `src/mocks/` 处理器，确保 Mock 仍与生产构建彻底隔离。
   - 运行严格路由契约检查，并**人工/单测核对变更的 DTO 字段名、必填性与类型**（`--strict` 主要核对 HTTP 方法与路径）：
     ```sh
     pnpm run check:contract -- --strict
     ```

## Verification Gate

- `vp run verify && vp run test` 通过（包含 `check:boundaries` 与 `check:contract`）。
- 若涉及生产依赖或 Mock 改动，补跑 `vp run build && vp run check:production`。

## Common Pitfalls

- 在 `src/api/` 内直接调用 `useQueryRuntime()` 或导入 `@/components`，会触发 `dependency-cruiser` 报错。
- 缓存失效漏传身份前缀，导致切换账号后串读或失效失败。
- 仅看到 `check:contract -- --strict` 通过就忽略字段名/类型变更，导致真实联调时 Zod 运行时报错。
