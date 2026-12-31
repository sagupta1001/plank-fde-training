import type { Spec } from '@json-render/core';
import { describe, expect, it } from 'vitest';
import { createPatchFixer } from './patch-lines';

const page: Spec = {
  root: 'form',
  elements: {
    form: { type: 'Form', props: {}, children: ['title', 'details', 'send'] },
  },
};
const CHILDREN = '/elements/form/children';
const line = (patch: object) => JSON.stringify(patch);
const replace = (...value: string[]) =>
  line({ op: 'replace', path: CHILDREN, value });

describe('createPatchFixer', () => {
  it('keeps the item at the index of an insert, also the next time', () => {
    const fix = createPatchFixer(page);
    expect(fix(line({ op: 'add', path: `${CHILDREN}/1`, value: 'a' }))).toBe(
      replace('title', 'a', 'details', 'send')
    );
    expect(fix(line({ op: 'add', path: `${CHILDREN}/1`, value: 'b' }))).toBe(
      replace('title', 'b', 'a', 'details', 'send')
    );
    expect(page.elements.form.children).toHaveLength(3);
  });

  it('moves an item without losing another', () => {
    const from = `${CHILDREN}/2`;
    expect(
      createPatchFixer(page)(line({ op: 'move', from, path: `${CHILDREN}/0` }))
    ).toBe(
      `${line({ op: 'remove', path: from })}\n${replace('send', 'title', 'details')}`
    );
  });

  it.each([
    line({ op: 'add', path: '/root', value: 'form' }),
    line({ op: 'add', path: `${CHILDREN}/3`, value: 'end' }),
    line({ op: 'add', path: `${CHILDREN}/-`, value: 'end' }),
    line({ op: 'replace', path: `${CHILDREN}/0`, value: 'other' }),
    line({ op: 'add', path: '/state/items/0', value: {} }),
    line({ op: 'test', path: '/root', value: 'other' }),
    'not a patch',
    '',
  ])('leaves %s as it is', (each) => {
    expect(createPatchFixer(page)(each)).toBe(each);
  });
});
