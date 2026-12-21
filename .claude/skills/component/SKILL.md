---
name: component
description: Generates a component and colocated test from templates.
---

## Invocation

`/component <ComponentName>`

## Logic

When invoked, follow these steps:

1. **Calculate**:
   - `ComponentName` = Argument (e.g., "SiteHeader")
   - `kebabName` = `ComponentName.replace(/([a-z0-9]|(?=[A-Z]))([A-Z])/g, '$1-$2').toLowerCase()`

2. **Template**:
   - Read `.claude/skills/component/templates/component.tsx.template`
   - Read `.claude/skills/component/templates/test.tsx.template`
   - Replace all `{{ComponentName}}` with the argument name.
   - Replace all `{{kebabName}}` with the calculated kebab-case name.

3. **Output**:
   - Write to `src/components/<kebabName>.tsx`
   - Write to `src/components/<kebabName>.test.tsx`

## References

- Implementation pattern: `src/components/header.tsx`
- Test pattern: `src/components/header.test.tsx`
