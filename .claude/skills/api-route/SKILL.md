---
name: api-route
description: Generates Zod-validated Next.js API route (types, route, test).
---

## Invocation

`/api-route <name> [methods]`

## Logic

1. **Prepare**:
   - `Name` = Argument (e.g., "User")
   - `name` = Argument (e.g., "user")

2. **Template**:
   - Replace `{{Name}}` with PascalCase name.
   - Replace `{{name}}` with lowercase name.
   - Read/write templates from `templates/` to `src/app/api/<name>/`.

3. **Output**:
   - Write `src/app/api/<name>/types.ts`
   - Write `src/app/api/<name>/route.ts`
   - Write `src/app/api/<name>/route.test.ts`

You can now create these directories and files manually. If you want to use Zod in this project, ensure it is installed (pnpm add zod).
