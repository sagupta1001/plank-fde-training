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

# Development Conventions

- **File organization**:
  - Routes must be defined in `src/app/`.
  - Reusable components belong in `src/components/`.
  - Shared utilities belong in `src/lib/`.
  - Avoid unnecessary duplication of logic or files.
- **Server Components**: Use React Server Components by default. A Server Component renders on the server and sends no JavaScript to the browser for that component. Add `"use client"` only when client-side interactivity or specific browser APIs (e.g., `useState`, `useEffect`) are strictly necessary.
- **Environment variables**: **Exactly one module** (`src/lib/env.ts`) is permitted to read `process.env`. All other application modules must import environment configuration through this module.
- **Security**: Never expose private environment variables to client components.
- **Code quality**: Follow established TypeScript conventions and keep components small, focused, and reusable.

# Verification

- **Enabled Skills/Agents/Hooks**: `pr-review` (bug-hunter, performance-reviewer, security-reviewer), and a `PostToolUse` hook for auto-formatting edits.
