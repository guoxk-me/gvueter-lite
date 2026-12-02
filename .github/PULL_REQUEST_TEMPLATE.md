## Change

Describe the user-facing outcome and link the related issue.

## Verification

List commands run, results and any checks that need a reviewer’s environment.

- [ ] `vp run verify && vp run test`
- [ ] `vp run build && vp run check:production`
- [ ] For API changes, check the paired backend snapshot with `pnpm run check:contract -- --strict`.
