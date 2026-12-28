# WorkBot Site

The public landing page for WorkBot. It says what the product is in one sentence and shows three capabilities.

## What it is

- A small, static Next.js app in its own pnpm workspace package, `workbot-site`.
- Public: anyone can read every page without signing in.
- Self-contained: it builds and runs with no environment variables, secrets, database or network API.
- Built from Server Components. The landing page is `src/app/page.tsx`.

## What it is not

- Not the WorkBot product. Requests, policies, admin and the API live in the root app (`../src`).
- Not a place for company data. Do not show real requests, policy contents or anything internal.
- Not a client of the root app. Do not import from `../src` or call its API. In this package, `@/*` means `site/src/*`.
- Not a place for secrets. If a change needs a secret, it belongs in the root app.
- Not ahead of the product. Only describe capabilities the root app has today.

## Commands

Run from the repository root:

- **Development**: `pnpm --filter workbot-site dev` (port 3001; the root app uses 3000)
- **Complete pipeline**: `pnpm --filter workbot-site check` (lint, type check and build)

Formatting is checked by the root `pnpm run format:check`. The root `pnpm run check` runs this package's `check` last.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
