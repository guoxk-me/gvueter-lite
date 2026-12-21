# Gvueter Lite

A Vue 3, TypeScript and shadcn-vue starter for role-based administration. Start here for accounts, roles and a first business module. Projects that need departments, auditing, monitoring, charts or advanced table examples can use [Gvueter](https://github.com/guoxk-me/gvueter).

[Live demo](https://gvueter-lite-mock.vercel.app) · [中文](README.md) · [Getting started](docs/guides/getting-started.md)

## Run locally

With Node 24 and Vite Plus installed, run:

```sh
vp install --frozen-lockfile
vp run dev
```

Development uses a local MSW service. Choose the administrator account on the login form (`admin` / `123456`) or select the operator to try restricted access. You can change languages on the form. The theme button on the login page and in the header cycles through system, light and dark modes.

## Included

- Session recovery, temporary passwords, mandatory password changes and protected routes.
- A home dashboard, user and role management, editable profile and account password.
- Responsive navigation, searchable menus, cached tabs and unsaved-change protection.
- Schema-driven forms with async choices, date and time controls and custom fields. Flat tables support filtering, sorting, paging, persisted column widths and visibility, row selection and CSV export.

## Optional AI assistant

Local Mock and demo builds enable the assistant by default. Sign in as an administrator and select **AI assistant** under **Workspace** to filter users or prepare an account draft. The toolbar, command palette and `Cmd / Ctrl + J` open the same conversation. Review the draft and save it in the regular user form. Passwords stay in the credential dialog.

Real builds default to off. Set `VITE_AI_ENABLED=true` at build time and enable `APP_EXTENSIONS=ai` on Gnester Lite with server-side provider credentials. Use `--with-ai` on `gen:module` to register a permission-aware, read-only list tool. See the [setup guide](docs/guides/getting-started.md#接入-ai-助手).

## Development and builds

Use `init:project` to set the brand and `gen:module` to generate a CRUD module. For real API development, run [Gnester Lite](https://github.com/guoxk-me/gnester-lite) and start the frontend with `VITE_API_MODE=real VITE_API_TARGET=http://127.0.0.1:3000 vp run dev`. Build with `VITE_API_MODE=real vp run build` for a site with a same-origin API, or `vp run build:mock` for the standalone demo.

Run `vp run verify:all` for static checks, unit tests, a production build, bundle checks and browser tests. In paired checkouts, run `node scripts/check-api-contract.mjs --strict` and `node --test scripts/init-project.test.mjs scripts/scaffold.test.mjs` to verify the backend contract and generated modules.

[License](LICENSE)
