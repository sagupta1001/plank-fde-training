import { describe, expect, it } from 'vitest';
import { calculate } from './calculator';

describe('calculate', () => {
  it.each([
    ['1234 * 5678', 7006652],
    ['2 + 3 * 4', 14],
    ['(2 + 3) * 4', 20],
    ['10 - 4 - 3', 3],
    ['100 / 10 / 5', 2],
    ['20 / 2 * 5', 50],
    ['1 + 17 % 5', 3],
    ['2 * 3 ^ 2', 18],
    ['2 ^ 3 ^ 2', 512],
    ['-2 ^ 2', -4],
    ['(-2) ^ 2', 4],
    ['2 ^ -1', 0.5],
    ['3 - -2', 5],
    ['  .5 + 1.5e3 ', 1500.5],
  ])('works out %s', (expression, result) => {
    expect(calculate(expression)).toBe(result);
  });

  it.each([
    ['2 + x', 'Cannot read "x"'],
    ['1,234 + 1', 'Cannot read ","'],
    ['process.exit()', 'Cannot read "p"'],
    ['1.2.3', 'Unexpected ".3"'],
    ['2 ** 3', 'Unexpected "*"'],
    ['2 3', 'Unexpected "3"'],
    ['2 + 3)', 'Unexpected ")"'],
    ['(2 + 3', 'ends too early'],
    ['2 +', 'ends too early'],
    ['   ', 'ends too early'],
  ])('refuses %j', (expression, message) => {
    expect(() => calculate(expression)).toThrow(message);
  });

  it.each(['1 / 0', '0 / 0', '5 % 0', '10 ^ 400', '(-8) ^ 0.5'])(
    'refuses %s, which has no finite result',
    (expression) => {
      expect(() => calculate(expression)).toThrow('not a finite number');
    }
  );

  it('limits the length, and nests as deep as the limit allows', () => {
    const nested = '('.repeat(499) + '1' + ')'.repeat(499);
    expect(calculate(nested)).toBe(1);
    expect(() => calculate('('.repeat(1_001))).toThrow('over 1000 characters');
  });
});
