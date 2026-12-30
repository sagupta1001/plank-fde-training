import { expect, it } from 'vitest';
import { SYSTEM_PROMPT } from './system-prompt';

it('has four parts and stays under 200 words', () => {
  expect(SYSTEM_PROMPT.split('\n\n')).toHaveLength(4);
  expect(SYSTEM_PROMPT.split(/\s+/).length).toBeLessThan(200);
});
