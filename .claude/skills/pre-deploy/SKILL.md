---
name: pre-deploy
description: Runs pre-deploy checks and outputs a pass/fail table and verdict.
disable-model-invocation: true
---

## Invocation
`/pre-deploy`

## Logic (4 Inline Commands)
When invoked, the skill executes the following inline commands in order:

1. **Typecheck**: `pnpm run type:check`
   - Equivalent to: `tsc --noEmit`
   - Purpose: Verify TypeScript compilation succeeds.

2. **Test Suite**: `pnpm run test`
   - Equivalent to: `vitest run`
   - Purpose: Ensure all tests pass.

3. **Console Scan**: `grep -rn "console.log" src/`
   - Purpose: Detect any stray `console.log` statements in the source that should be removed before deployment.

4. **Env Validation**: `node -e "const fs=require('fs'); const env=fs.readFileSync('.env.local','utf8').split('\n').filter(l=>l.includes('=')).map(l=>l.split('=')[0].trim()).filter(l=>l); const example=fs.readFileSync('.env.example','utf8').split('\n').filter(l=>l&&!l.startsWith('#')).map(l=>l.trim()).filter(l=>l); const missing=example.filter(e=>!env.includes(e)); console.log('Missing from process.env:', missing.length ? missing.join(', ') : 'None'); process.exit(missing.length > 0 ? 1 : 0)"`
   - Purpose: Compare variable names declared in `.env.example` against those present in `.env.local`. Report which are missing.

## Output
The skill outputs a **pass/fail table** and a final **verdict**:

| Check | Status | Details |
|-------|--------|---------|
| Typecheck | PASS / FAIL | `tsc --noEmit` exit code |
| Tests | PASS / FAIL | `vitest run` exit code |
| Console Logs | PASS / FAIL | No `console.log` found in `src/` |
| Env Vars | PASS / FAIL | All `.env.example` vars present in `.env.local` |

**Verdict**:
- **PASS**: All 4 checks pass. The deployment can proceed.
- **FAIL**: One or more checks failed. Review the details above and fix the reported issues before deploying.