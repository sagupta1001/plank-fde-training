import { expect, it } from 'vitest';
import { toPlainText } from './plain-text';

it('drops control characters, but keeps line breaks, tabs and other text', () => {
  expect(toPlainText('a\x1b[2Jb\x07\x9b1m\r\n\tcafé 🎉')).toBe(
    'a[2Jb1m\n\tcafé 🎉'
  );
});
