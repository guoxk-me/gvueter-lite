---
description: Rules for domain API Zod contracts, identity-scoped TanStack Query keys, auth/CSRF, i18n dictionaries, menus, and optional AI hooks in gvueter-lite.
---

# 接口契约、查询缓存与国际化

## API 模块与查询缓存

- 领域 API 放在 `src/api/<domain>/`：`contracts.ts` 用 Zod 声明请求/响应契约与类型，`index.ts` 导出契约、HTTP 请求函数与领域查询键。
- 页面通过领域 API 请求数据，复用 [src/api/client.ts](../../src/api/client.ts) 与 [src/http/client.ts](../../src/http/client.ts)；禁止页面自行保存 Cookie、手工拼接鉴权头或绕过封装发请求。
- 所有缓存读取与失效操作均使用领域查询键，并携带身份隔离前缀：`useQueryRuntime().identity.value?.context ?? ''`（[src/query/runtime.ts](../../src/query/runtime.ts)）。
- 写操作优先复用 [src/query/use-resource-mutation.ts](../../src/query/use-resource-mutation.ts)；需要防重回执恢复的写入（`X-Operation-Id`）在确认后端支持后接入 [src/query/confirmed-write.ts](../../src/query/confirmed-write.ts)。

## 路由、菜单与权限

- 受限页面在 [src/router/routes.ts](../../src/router/routes.ts) 声明权限，页面操作按钮使用 [Can.vue](../../src/features/auth/Can.vue) 或 [src/auth/permissions.ts](../../src/auth/permissions.ts) 保持同源判断（最终安全边界仍由后端接口强制校验）。
- 菜单分组维护在 [src/router/menu-groups.json](../../src/router/menu-groups.json)，页面元数据在 [src/router/page-meta.ts](../../src/router/page-meta.ts)。

## 国际化与后端契约核对

- 按 `common`、`shell`、`pages` 等已有命名空间组织文案，**同步更新 [src/locales/zh-CN.ts](../../src/locales/zh-CN.ts) 与 [src/locales/en-US.ts](../../src/locales/en-US.ts)**（递归键一致性测试会自动检查双语对齐）。
- 后端接口变更后运行 `pnpm run check:contract -- --strict` 对照最新 `../gnester-lite/openapi.json`。注意该脚本主要核对 **HTTP 方法与路径**，字段名、必填性与类型变更必须人工/单测核对对应 `contracts.ts`。
- 涉及 Lite AI 工具扩展时，参考 [src/features/ai/assistant-tools.ts](../../src/features/ai/assistant-tools.ts)，确保受 `__AI_ENABLED__` 门控且不在前端存放模型密钥。
