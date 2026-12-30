# Project Overview

Plank FDE course for learning.

# Commands

Use `pnpm` to execute the following commands:

- **Development**: `pnpm run dev`
- **Production build**: `pnpm run build`
- **Linting**: `pnpm run lint`
- **Formatting checks**: `pnpm run format:check`
- **Type checking**: `pnpm run type:check`
- **Complete pipeline**: `pnpm run check` (runs lint, format, type, and build)
- **Live API tests**: `pnpm test:live`. Run it after changing `src/lib/providers.ts` or upgrading an AI SDK. It calls the real API, so it needs `ANTHROPIC_API_KEY` in `.env.local` and costs a little; `pnpm run check` leaves it out.

# Development Conventions

- **File organization**:
  - Routes must be defined in `src/app/`.
  - Reusable components belong in `src/components/`.
  - Shared utilities belong in `src/lib/`.
  - Company policies belong in `content/policies/`, one per file. Read `content/policies/CLAUDE.md` before adding or editing one.
  - Avoid unnecessary duplication of logic or files.
- **Server Components**: Use React Server Components by default. A Server Component renders on the server and sends no JavaScript to the browser for that component. Add `"use client"` only when client-side interactivity or specific browser APIs (e.g., `useState`, `useEffect`) are strictly necessary.
- **Environment variables**: **Exactly one module** (`src/lib/env.ts`) is permitted to read `process.env`. All other application modules must import environment configuration through this module.
- **Security**: Never expose private environment variables to client components.
- **Code quality**: Follow established TypeScript conventions and keep components small, focused, and reusable.

# Verification

- **Enabled Skills/Agents/Hooks**: `pr-review` (bug-hunter, performance-reviewer, security-reviewer), and a `PostToolUse` hook for auto-formatting edits.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
