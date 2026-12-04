<div align="center">

<img src="public/logo.svg" width="64" height="64" alt="" />

<h1>Gvueter Lite</h1>

A Vue admin workspace with standalone demo data and a paired API.

[中文](README.md) · [English](README.en.md)

![CI](https://github.com/guoxk-me/gvueter-lite/actions/workflows/ci.yml/badge.svg) ![MIT](https://img.shields.io/badge/license-MIT-2563eb) ![Node 24](https://img.shields.io/badge/Node-24-417e38) ![TypeScript](https://img.shields.io/badge/TypeScript-3178c6) ![Vue-3.5%2B](https://img.shields.io/badge/Vue-3.5%2B-475569) ![shadcn-vue](https://img.shields.io/badge/shadcn--vue-475569) ![Vite_Plus](https://img.shields.io/badge/Vite_Plus-475569) ![pnpm-12.25.1](https://img.shields.io/badge/pnpm-12.25.1-475569)

[Live demo](https://gvueter-lite-mock.vercel.app) · [Use template](https://github.com/guoxk-me/gvueter-lite/generate) · [Guides](docs/README.md) · [Deploy with Vercel](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fguoxk-me%2Fgvueter-lite) · [Gnester Lite](https://github.com/guoxk-me/gnester-lite) · [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

</div>

## Preview

| Light dashboard                                             | Dark dashboard                                            |
| ----------------------------------------------------------- | --------------------------------------------------------- |
| ![Light dashboard](docs/assets/preview-dashboard-light.png) | ![Dark dashboard](docs/assets/preview-dashboard-dark.png) |

| Users                                         | Preferences                                         | Mobile                                    |
| --------------------------------------------- | --------------------------------------------------- | ----------------------------------------- |
| ![Users](docs/assets/preview-users-table.png) | ![Preferences](docs/assets/preview-preferences.png) | ![Mobile](docs/assets/preview-mobile.png) |

## What the template includes

| Capability             | Implementation                                                          |
| ---------------------- | ----------------------------------------------------------------------- |
| Sessions and contracts | Same-origin cookie sessions, CSRF checks and OpenAPI verification.      |
| Access control         | CASL gates actions and the API enforces five record scopes.             |
| Scaffolding            | Initialize a brand, generate CRUD modules and remove example pages.     |
| Tooling                | Vite Plus, Oxlint and automated module boundary checks.                 |
| Bundle budgets         | Gzip budgets cover sign-in and dashboard assets in both locales.        |
| Testing                | Standalone MSW demo plus paired Playwright smoke tests with PostgreSQL. |

Choose Admin or Specialist on the demo sign-in page to fill the credentials, then select Sign in.

Gvueter Lite is the Vue frontend of a full-stack admin template. It uses Vite Plus, TypeScript, shadcn-vue, TanStack Form/Query/Table, Zod and vue-i18n. You can explore the built-in pages with MSW or connect to the companion NestJS API. Sign in to the public demo with `admin` / `123456`. [Live mock demo](https://gvueter-lite-mock.vercel.app/) · [Gnester Lite](https://github.com/guoxk-me/gnester-lite)

```mermaid
flowchart LR
    Browser --> Edge[Caddy or Nginx over HTTPS]
    Edge --> Web[Vue static assets]
    Edge --> API[Same-origin NestJS API]
    API --> DB[(PostgreSQL)]
    API --> Files[Local volume or S3]
```

## Development

Use Node 24.22.0, pnpm 12.25.1 and Vite Plus. From the frontend checkout:

```sh
vp install --frozen-lockfile
vp run dev
```

The default development server uses MSW. Use the demo credentials above or `lin.wei` / `demo-only` for a restricted account. To use real sessions, check out `gnester-lite` alongside this directory, start its database, run migrations and initialize the administrator. Then start the frontend with the real adapter. [Backend quick start](https://github.com/guoxk-me/gnester-lite/blob/master/README.en.md)

```sh
VITE_API_MODE=real vp run dev
# If the API listens on port 3100:
VITE_API_MODE=real VITE_API_TARGET=http://127.0.0.1:3100 vp run dev
```

## Built-in pages

- **Workspace.** The responsive sidebar, breadcrumbs and account-specific tabs support pinning, refresh, per-page caching, focus mode and unsaved edits. Open the command palette with Cmd/Ctrl + K to search by name or path, revisit recent pages, switch themes or lock the screen. Display preferences include six theme colors, density, grayscale and color-vision options.
- **Dashboard and profile.** The home page shows 7- or 30-day trends in UTC, permission-aware shortcuts and device sessions. Accounts with audit read access and all-data scope see global metrics. Other accounts see their own. The profile page manages profile details, avatar, password, sessions and recent activity. Unread notifications update over SSE, with a 60-second polling fallback.
- **Authentication.** Cookie sessions, same-origin CSRF and `X-Auth-Context` protect the authenticated workspace. First login can require a password change. Screen locking survives a tab reload and preserves drafts. A restricted route redirects to `/forbidden`.
- **System administration.** Super administrators manage users, roles and global sessions. The monitor at `/system/monitor` shows Node.js, CPU, memory, PostgreSQL and storage metrics. Optional 15-second polling pauses when the page is inactive. Settings control site branding, security, upload limits and the optional watermark.
- **Scheduled jobs.** Super administrators use `/system/jobs` to enable or pause jobs, edit five-field UTC cron schedules, preview the next run in local time, trigger a run and filter execution history. The four maintenance jobs cover expired sessions, write receipts, audit logs and job history. Audit cleanup starts disabled.
- **Department and content administration.** Authorized users manage departments and members, dictionaries, files and targeted announcements. Audit CSV exports use the current filters and data scope, with a 5,000-row cap. User, dictionary and sample-table imports accept up to 500 rows and 5 MB, with templates and row errors. The file page previews images, PDFs and text/CSV/JSON up to 1 MiB for text previews.
- **Component examples.** Forms include schema validation, dialogs, drawers, nested selections, rich text, uploads, arrays and dependent fields. Tables demonstrate fixed columns, grouped headers, expandable rows, trees, URL filters, column settings, bulk actions, drag reordering and CSV. The detail page includes an approval history and print layout. Chart examples include lines, areas, bars and doughnuts.

## Login security and data scope

The login-security page shows 24-hour failures, source IPs and locked accounts. Audit readers see records in their effective scope. Super administrators may unlock an account, which records an audit event. Roles support all records, department and descendants, own department, self or selected departments. Department scopes include the account's own records. If a department assignment or custom selection is unavailable, the effective scope falls back to self. The error page supports retry and returning home. A client error reporter can be installed via `setClientErrorReporter` and the latest 20 diagnostics are retained in memory.

## Initialize a project and generate CRUD

Run these previews in the frontend directory. Remove `--dry-run` from `gen:module` to write the module. Initialization and demo cleanup require `--apply` to write changes.

```sh
pnpm run init:project -- --name my-admin --brand MyAdmin --edition Pro --db-name my_admin --port 3100 --dry-run
pnpm run gen:module -- --name projects --label Projects --group system --subject Project --fields 'code:string:required,name:string:required,status:enum(draft|active|archived),budget:number,enabled:boolean' --with-backend --apply-backend-wiring --with-data-scope --dry-run
pnpm run clean:demo -- --dry-run
```

The generator creates a Vue page, Zod contracts and HTTP methods. `--with-backend` adds a NestJS controller, service, entity and migration. `--backend-dir` overrides the sibling path. `--apply-backend-wiring` registers the permission, module and entity, otherwise the generator prints the registration points. Generated pages use the real API.

Use `--with-data-scope` on a new backend module to record the authenticated creator and the creator's department at creation. The role's currently visible creators determine list contents, totals and access to individual records. Out-of-scope reads, updates and deletes return `404 RECORD_NOT_FOUND`. Without that flag the generated module checks the `manage:<Subject>` permission alone.

`init:project` customizes branding, database name and API port, and accepts `--backend` for non-sibling checkouts. Check an existing local `.env` after initialization. Use `clean:demo --keep-contacts` to preserve the contacts fixture. After removing example pages, adapt any shell E2E scenarios that navigate to them. [Getting started](docs/guides/getting-started.md)

## Verification and paired CI

```sh
vp run verify
vp run test
vp run build
vp run check:production
vp exec playwright install chromium
vp run verify:all
```

Type checking, linting, formatting and dependency boundaries run independently of the production build. Production checks verify mock isolation and cold-load budgets. Browser tests use ports 4173 and 4174 and require Chromium. For a locally installed Chrome, use `PLAYWRIGHT_CHANNEL=chrome vp run verify:all`. Husky runs static checks before commits. [Bundle budgets](docs/guides/bundle-size.md)

To validate both repositories, install dependencies in both and start local PostgreSQL as described in the backend quick start. Run the following in the frontend:

```sh
pnpm run check:contract -- --strict
SCAFFOLD_TEST_POSTGRES=1 node --test scripts/init-project.test.mjs scripts/scaffold.test.mjs
pnpm run test:e2e:fullstack
```

The scaffold test generates scoped and unscoped modules in temporary copies. With the PostgreSQL flag it checks generated ownership predicates and migration rollback. The full-stack browser smoke creates its own database and temporary admin, checks password rotation, admin pages, job execution, file previews, notifications, audit downloads and logout, then cleans up its database and uploads. Test connections use localhost and support `TEST_DATABASE_PORT`, `TEST_DATABASE_USERNAME` and `TEST_DATABASE_PASSWORD`. Set `GNESTER_ROOT` to locate a non-sibling backend for the full-stack smoke.

For coordinated changes, push the backend and wait for its CI before pushing the frontend. The frontend `paired` job checks out the backend's default branch. A private checkout needs a read token in `GNESTER_READ_TOKEN`. [CI workflow](.github/workflows/ci.yml)

## Deployment

For a mock site, run `pnpm run build:mock`, serve `build/mock-demo`, expose `mockServiceWorker.js` at the site root and fall back to `index.html` for page routes. The Vercel configuration supplies these routes. For a real API, build with `VITE_API_MODE=real vp run build` and serve `dist/` with a same-origin `/api/` proxy. The Docker image uses Nginx, preserves the host header for CSRF checks and participates in the backend's production Compose stack. [Vercel configuration](vercel.json) · [Nginx configuration](deploy/nginx.conf) · [HTTPS deployment](https://github.com/guoxk-me/gnester-lite/blob/master/docs/deployment.md)

## Directory and dependency rules

| Location                                                   | Responsibility                                                                   |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `src/layouts/`, `src/router/`, `src/auth/`                 | Shell, route and menu definitions, safe return paths, login and session recovery |
| `src/config/`, `src/locales/`                              | Brand defaults and Chinese/English messages                                      |
| `src/components/ui/`, `src/components/{form,table,modal}/` | shadcn-vue primitives and business-independent components                        |
| `src/api/`, `src/http/`, `src/query/`                      | Zod contracts, Axios transport, identity-scoped queries and write recovery       |
| `src/features/`, `src/pages/`                              | Shared business features and page-private code                                   |
| `src/mocks/`, `tests/e2e/`, `scripts/`                     | MSW fixtures, browser flows, generators and verification                         |

Import components and Vue APIs explicitly. Shared modules cannot depend on features or pages. API modules cannot depend on UI. Resource pages keep their private code inside `pages/<group>/<resource>/`. `vue-tsc` checks templates, Oxlint checks scripts, and dependency-cruiser checks import direction. Direct dependency versions belong in the default pnpm catalog. Use `catalog:` in `package.json` and commit the updated lockfile.

The development-only contacts fixture at `/tests/fixtures/contacts.html` demonstrates paging, sorting, editing and recovery from lost write responses. Its data lives in IndexedDB. The HTTP client supports schema validation, downloads, raw responses and repeated-key array parameters. [HTTP client design](docs/contracts/http-client-redesign.md) · [Contacts example](src/pages/system/contacts/ContactsPage.vue)

[Product requirements](docs/prd.md) · [Shell design](docs/contracts/application-shell.md) · [Code review](docs/code-review-2026-11-30.md) · [Changelog](CHANGELOG.md) · [MIT license](LICENSE)

## Contributing and security

[Contribution guide](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Private vulnerability reporting](SECURITY.md) · [License](LICENSE)
