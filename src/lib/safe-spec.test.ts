import type { Spec } from '@json-render/core';
import { expect, it } from 'vitest';
import { safeSpec } from './safe-spec';

it('drops watchers and repairs broken elements', () => {
  const spec = {
    root: 'page',
    elements: {
      page: {
        type: 'Page',
        props: { title: 'x' },
        children: ['a'],
        watch: { '/form': { action: 'submit_request' } },
      },
      a: { type: 'Text', children: {} },
      gone: null,
      untyped: { props: {} },
    },
    state: { form: {} },
  } as unknown as Spec;

  expect(safeSpec(spec)).toEqual({
    root: 'page',
    elements: {
      page: { type: 'Page', props: { title: 'x' }, children: ['a'] },
      a: { type: 'Text', props: {}, children: [] },
    },
    state: { form: {} },
  });
  expect(spec.elements.page.watch).toBeDefined();
});
