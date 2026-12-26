# Writing company policies

Follow this guide when you add or edit a policy in this folder. Use `customer-refunds.md` as the model for structure and tone.

## One policy per file

- Each Markdown file holds exactly one policy. This file is the only exception.
- Before adding a file, check whether an existing policy already covers the topic. If it does, edit that policy.
- If a draft covers two topics, or its rules belong to two owners, split it into two files.
- Name the file after the title, in lowercase with hyphens: "Customer refunds" is `customer-refunds.md`. The file name is also the URL, `/policies/customer-refunds`.

## Front matter

Start every file with these three fields. All are required, and any other field fails the build.

| Field     | Value                                                                     |
| --------- | ------------------------------------------------------------------------- |
| `title`   | The topic in sentence case, without the word "policy": `Customer refunds` |
| `owner`   | The team responsible: `Finance`, `IT`, `Operations` or `Support`          |
| `updated` | The date the rules last changed, as `YYYY-MM-DD`                          |

`src/lib/policies.ts` validates the fields. Change `PolicyMetadataSchema` there only when asked to add a field or an owner.

## Get the facts first

Take every amount, deadline, approver and exception from the request or from the owning team. If one is missing, ask for it. Never make one up, and never copy a limit from another policy because it seems similar.

## Structure

```markdown
---
title: Customer refunds
owner: Support
updated: 2026-06-30
---

Customers can return most items within 30 days of delivery. Support agents resolve refunds themselves within the limits below; anything outside them goes to the support lead.

## What agents can approve

- Refunds up to $200 per order, to the original payment method
- Store credit up to $300 per order

## Needs the support lead

- Refunds over $200, or a second refund on the same order
- Returns after 30 days
```

1. **Opening paragraph:** one or two sentences, with no heading, giving the main rule and who handles what falls outside it.
2. **What is allowed:** what people can do without asking, with the limits.
3. **What needs approval:** the cases that go to someone else, and who that is.
4. **Special cases:** what to do when something goes wrong or does not fit.

Leave out a part that does not apply, and name each section for its content. Keep the whole policy to about one screen of text.

## Style

- Use `##` for sections. Do not add a `#` title; the page shows `title` above the body.
- Write short, direct sentences that say who does what: "File the carrier claim the same day."
- Give exact numbers: "within 30 days", not "promptly".
- Use bullets for rules, without a full stop at the end. Use numbered steps when order matters, and a table when items have two or more values to compare.
- State each rule in one policy only. Elsewhere, link to it: `[Customer refunds policy](/policies/customer-refunds)`.
- Use Markdown only. Raw HTML is not rendered.

## Before you finish

1. If the rules changed, set `updated` to today's date. Leave it alone for typo fixes.
2. If you added, removed or renamed a file, update the expected list in `src/lib/policies.test.ts` and any links to it.
3. Run `pnpm run check`. An invalid policy fails with an error that names the file.
