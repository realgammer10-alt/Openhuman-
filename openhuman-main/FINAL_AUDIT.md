# OpenHuman Main — Final Repair Audit

**Date:** 2026-10-20  
**Scope:** Repair of the suite-scale Conversations test failures and verified
run-command documentation. No commit, push, or deployment was performed.

## Repair made

`app/src/test/setup.ts` called `vi.resetModules()` before every test. The
Conversations render suite dynamically imports a large component tree inside its
test helper, so clearing the entire module cache forced expensive reloads and
caused render tests to exceed the configured 30-second timeout. The resulting
empty render caused cascading missing-element failures.

Removed the global module-cache reset while retaining the explicit
`resetRequestCallCount()` rate-limiter reset and the existing daemon/mock cleanup.
After the change, the Conversations suite passed alone (51/51), and the complete
configured suite passed. README and contributor setup notes now distinguish
web-only startup from the platform-specific desktop commands.

## Verification results

| Check | Result | Evidence |
| --- | --- | --- |
| Full configured frontend suite | **PASS** | `pnpm --dir openhuman-main test -- --reporter=dot` — 520 files passed, 1 skipped; 5,328 tests passed, 6 skipped (5,334 total); 3,077.80 seconds. |
| Focused repair and rate-limiter tests | **PASS** | `pnpm --dir openhuman-main test -- --run src/pages/__tests__/Conversations.render.test.tsx src/lib/mcp/rateLimiter.test.ts` — 2 files passed, 65 tests passed. |
| Project and health-monitoring tests | **PASS** | `pnpm --dir openhuman-main test -- --run src/lib/mcp/rateLimiter.test.ts src/services/projectsApi.test.ts src/pages/Projects.test.tsx src/AppRoutes.test.tsx src/services/__tests__/backendHealthMonitor.test.ts src/components/dashboard/SystemHealthPanel.test.tsx` — 6 files, 56 tests passed. |
| Frontend lint | **PASS** | `pnpm --dir openhuman-main lint` exited 0; it reports existing warnings. `pnpm --dir openhuman-main/app exec eslint src/test/setup.ts` also exited 0 after the final setup-file edit. |
| Type checking | **PASS** | `pnpm --dir openhuman-main typecheck` (`tsc --noEmit`) exited 0 after the final setup-file edit. |
| Production frontend build | **PASS** | `pnpm --dir openhuman-main build` exited 0; Vite transformed 2,703 modules. |
| Formatting of modified test setup | **PASS** | `pnpm --dir openhuman-main/app exec prettier --check src/test/setup.ts` passed. |
| Full formatting check | **FAIL** | `pnpm --dir openhuman-main format:check` reports 18 other files needing Prettier. Because Prettier fails first, the Rust formatting check did not run. |
| Rust check | **BLOCKED** | `pnpm --dir openhuman-main rust:check` cannot start because `cargo` is not installed/on PATH. |
| Rust tests | **BLOCKED** | `pnpm --dir openhuman-main test:rust` reaches the repository wrapper, which reports `cargo: command not found`. |
| Web startup and primary screen | **PARTIAL PASS** | `pnpm --dir openhuman-main dev -- --host 127.0.0.1` started Vite at port 1420. `/` and `/main.tsx` returned HTTP 200. The integrated browser rendered the “Connect to Your Runtime” screen; its empty-URL connection check displayed “Please enter a runtime URL.” |
| Runtime connection / desktop workflows | **NOT VERIFIED** | No local core was listening on `127.0.0.1:7788`; the browser reported connection-refused requests. No runtime URL or token was supplied. Desktop startup was not possible without the Rust toolchain. |
| Diff whitespace | **PASS** | `git -C openhuman-main diff --check` exited 0. |
| Environment-file tracking | **PASS** | Tracked environment-related files are `.env.example`, `app/.env.example`, and `scripts/ci-secrets.example.json`. No secret values were read. |

## Remaining formatting failures

The full Prettier check still flags these files:

- `app/src/AppRoutesIOS.tsx`
- `app/src/components/__tests__/BottomTabBar.test.tsx`
- `app/src/features/daemon/store.ts`
- `app/src/lib/i18n/bn.ts`
- `app/src/lib/i18n/de.ts`
- `app/src/lib/i18n/es.ts`
- `app/src/lib/i18n/fr.ts`
- `app/src/lib/i18n/hi.ts`
- `app/src/lib/i18n/it.ts`
- `app/src/lib/i18n/pl.ts`
- `app/src/lib/i18n/pt.ts`
- `app/src/lib/i18n/ru.ts`
- `app/src/pages/onboarding/__tests__/OnboardingLayout.test.tsx`
- `app/src/pages/Projects.test.tsx`
- `app/src/pages/Projects.tsx`
- `app/src/services/__tests__/rpcMethods.test.ts`
- `app/src/services/projectsApi.test.ts`
- `app/src/services/projectsApi.ts`

These files are part of the broader already-dirty worktree. They were not
rewritten as part of this repair to avoid unrelated formatting churn.

## Known warnings and limitations

- The build reports stale Browserslist data, a deprecated `esbuild` option from
  `vite-plugin-node-polyfills`, and a 9.29 MB minified main JavaScript chunk
  (2.41 MB gzip), above Vite's 500 kB warning threshold.
- The configured Rust toolchain is pinned to 1.93.0, but `cargo`/`rustc` are
  unavailable in this environment. Rust changes in the worktree therefore
  remain unverified.
- The web UI can display and validate the runtime-connection form, but a live
  runtime connection, authenticated workflows, and the native desktop app were
  not exercised.
- The integrated browser could not interact with the “Continue” button because
  its click tool reported the button outside the viewport. The page itself
  loaded and the “Test Connection” validation interaction succeeded.
- The worktree contains many pre-existing modifications and a tracked
  `openhuman-main.zip` deletion. This audit did not review every unrelated
  change; preserve and review those separately before committing.

## Setup/run documentation

`README.md` and `CONTRIBUTING.md` now document:

- `pnpm dev` for web-only Vite development.
- `pnpm --filter openhuman-app dev:app` for macOS/Linux desktop development.
- `pnpm dev:app:win` for Windows desktop development.

The web command was started and its page/entry module were verified locally.
Desktop commands are confirmed in the package scripts but could not be executed
without the required Rust/native toolchain.
