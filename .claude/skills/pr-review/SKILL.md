---
name: pr-review
description: Reviews a pull request or the current branch with three subagents. Use when asked to review a PR or a diff.
argument-hint: '[pr-number]'
---

PR number: $ARGUMENTS

1. Choose the diff command:
   - If a PR number is given above: `gh pr diff <number>`
   - Else, if `git branch --show-current` prints a branch other than `main`: `git diff main...HEAD`
   - Else (on `main`): `git diff origin/main`, which covers unpushed commits and uncommitted changes
   - On `main`, if that diff is empty: `git diff HEAD~1`, which reviews the last commit

   State which command you used. If the diff is still empty, say there is nothing to review and stop.

2. Start these subagents in parallel: `bug-hunter`, `performance-reviewer` and `security-reviewer`. Tell each one the exact diff command. Each runs it itself; do not paste the diff into the prompt. Ask each to label every finding High, Medium or Low.

3. Write one review:
   - Group findings under High, Medium and Low. Omit empty groups.
   - Merge findings with the same cause. Keep the highest severity and name every agent that found it.
   - For each: `path:line - problem - Fix: one-line fix (found by: agent)`
   - If an agent fails, say so. Do not treat it as no findings.

4. End with one verdict:
   - **Block**: any High finding, or an agent failed
   - **Approve with changes**: only Medium or Low findings
   - **Approve**: no findings
