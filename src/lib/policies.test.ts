import { readdirSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { getPolicy, listPolicies, parsePolicy } from './policies';

vi.mock('node:fs', async (importOriginal) => {
  const fs = await importOriginal<typeof import('node:fs')>();
  return { ...fs, readdirSync: vi.fn(fs.readdirSync) };
});

const valid = `---
title: Expenses
owner: Finance
updated: 2026-01-01
---

## Limits

Some text.
`;

describe('parsePolicy', () => {
  it('returns the metadata, slug and body', () => {
    expect(parsePolicy('expenses.md', valid)).toEqual({
      slug: 'expenses',
      title: 'Expenses',
      owner: 'Finance',
      updated: '2026-01-01',
      content: '## Limits\n\nSome text.',
    });
  });

  it.each([
    ['no front matter', '## Limits', 'missing front matter'],
    ['a missing field', valid.replace(/^title.*\n/m, ''), 'title'],
    ['an unknown field', valid.replace('owner:', 'team: x\nowner:'), 'team'],
    [
      'an unknown owner',
      valid.replace('owner: Finance', 'owner: Other'),
      'owner',
    ],
    [
      'an impossible date',
      valid.replace('2026-01-01', '2026-02-30'),
      'updated',
    ],
    ['an empty body', valid.split('## Limits')[0], 'content'],
  ])('rejects %s and names the file', (_, source, reason) => {
    const parseSource = () => parsePolicy('broken.md', source);
    expect(parseSource).toThrow('Invalid policy broken.md');
    expect(parseSource).toThrow(reason);
  });

  it('rejects a file name that is not a valid slug', () => {
    expect(() => parsePolicy('Time Off.md', valid)).toThrow('slug');
  });
});

describe('policy files', () => {
  it('has eight valid policies, ordered by title', async () => {
    expect((await listPolicies()).map((policy) => policy.slug)).toEqual([
      'customer-refunds',
      'data-retention',
      'expense-reimbursement',
      'incident-response',
      'remote-work',
      'support-response-times',
      'travel-booking',
      'vendor-onboarding',
    ]);
  });

  it('only links to policies that exist', async () => {
    const slugs = (await listPolicies()).flatMap(({ content }) =>
      [...content.matchAll(/\]\(\/policies\/([^)]+)\)/g)].map(
        ([, slug]) => slug
      )
    );
    expect(slugs.length).toBeGreaterThan(0);
    for (const slug of slugs) expect(await getPolicy(slug)).toBeDefined();
  });

  it('returns undefined for an unknown slug', async () => {
    expect(await getPolicy('unknown')).toBeUndefined();
  });

  it.each(['../package', '../../README', 'CLAUDE', ''])(
    'refuses %j before reading any file',
    async (slug) => {
      const readDir = vi.mocked(readdirSync);
      readDir.mockClear();
      expect(await getPolicy(slug)).toBeUndefined();
      expect(readDir).not.toHaveBeenCalled();
    }
  );
});
