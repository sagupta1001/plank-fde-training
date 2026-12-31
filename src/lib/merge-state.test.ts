import { expect, it } from 'vitest';
import { mergeState } from './merge-state';

it.each([
  [
    'keeps an entered value next to a new one',
    { form: { title: 'Typed' } },
    { form: { title: '' } },
    { form: { title: '', team: 'finance' } },
    { form: { title: 'Typed', team: 'finance' } },
  ],
  [
    'takes a value that the model changed',
    { title: 'Typed' },
    { title: '' },
    { title: 'New' },
    { title: 'New' },
  ],
  [
    'keeps an entered value in a list that grows',
    { items: [{ done: true }] },
    { items: [{ done: false }] },
    { items: [{ done: false }, { done: false }] },
    { items: [{ done: true }, { done: false }] },
  ],
  [
    'removes what the model removed, and keeps what only the page has',
    { old: 1, own: 2 },
    { old: 1 },
    {},
    { own: 2 },
  ],
])('%s', (_, current, before, after, merged) => {
  expect(mergeState(current, before, after)).toEqual(merged);
});
