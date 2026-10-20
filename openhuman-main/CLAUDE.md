# OpenHuman — Claude Code Instructions

Use `AGENTS.md` and `CONTRIBUTING.md` as supplementary repository references. Inspect the current implementation, nearby tests, package scripts, and `git status` before editing; treat source and manifests as authoritative when docs disagree.

## Stack and architecture

- `app/`: React 19 + TypeScript + Vite frontend; Redux Toolkit state, Vitest tests, and the Tauri v2 desktop host in `app/src-tauri/`.
- `src/`: Rust `openhuman` core library and `openhuman-core` CLI. Business logic belongs in domain modules under `src/openhuman/`; the frontend calls the core through the existing JSON-RPC/Tauri bridge.
- `tests/`: Rust integration tests. `docs/` and `gitbooks/`: project and architecture documentation.
- Preserve these boundaries and follow adjacent files’ patterns, types, formatting, error handling, and localization. Prefer focused changes over rewrites.

## Change and verification requirements

- Preserve existing behavior unless the requested change explicitly requires a behavior change. Inspect before editing and review the final diff.
- Add regression tests for verified bug fixes and tests for new behavior. Run applicable focused tests, then relevant broader checks: `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm format:check`; use `pnpm test:rust` and `pnpm rust:check` when Rust changes warrant them.
- Report the exact commands run and their actual results. Explicitly identify commands that failed, could not run, or remain unverified; never claim a check passed without its output.
- Update relevant documentation when behavior or setup changes.
- Protect credentials and local environment files (`.env*`, tokens, local secrets); never expose or commit them. Do not run destructive Git operations or push changes without explicit approval. Preserve unrelated worktree changes and inspect the diff before declaring completion.

## Verified package commands

- `pnpm dev` — Vite frontend development server.
- `pnpm --filter openhuman-app dev:app` — Tauri desktop development entry point.
- `pnpm test` — Vitest; `pnpm test:rust` — repository Rust test wrapper.
- `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm format:check` — app quality checks.
