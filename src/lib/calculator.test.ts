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
    expect(calculate(expression)).toBe(String(result));
  });

  it.each([
    ['123456789 * 987654321', '121932631112635269'],
    ['2 ^ 64 + 1', '18446744073709551617'],
    ['2 ^ 60 % 7', '1'],
    ['0.1 + 0.2', '0.3'],
    ['0.3 - 0.1 * 3', '0'],
    ['0.3 % 0.1', '0'],
    ['1 / 3 * 3', '1'],
    ['1 / 3', '0.333333333333333'],
    ['-7 % 3', '-1'],
    ['2 ^ 0.5', '1.4142135623731'],
    ['0 ^ 0', '1'],
    ['(-2 / 3) ^ -3', '-3.375'],
    ['1000 * 1.0041667 ^ 360', '4467.79770479573'],
    ['1e-7 / 4', '2.5e-8'],
  ])('gives %s without rounding errors', (expression, result) => {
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

  it.each([
    '1 / 0',
    '0 / 0',
    '5 % 0',
    '10 ^ 400',
    '(-8) ^ 0.5',
    '0 ^ -1',
    '9 ^ 9 ^ 9',
    '1e999999999',
  ])('refuses %s, which has no finite result', (expression) => {
    expect(() => calculate(expression)).toThrow('not a finite number');
  });

  it('stays fast when the numbers grow large', () => {
    const start = performance.now();
    calculate('1.0000001 ^ 400' + ' + 1.0000003 ^ 399 / 7'.repeat(40));
    expect(performance.now() - start).toBeLessThan(3_000);
  });

  it('limits the length, and nests as deep as the limit allows', () => {
    const nested = '('.repeat(499) + '1' + ')'.repeat(499);
    expect(calculate(nested)).toBe('1');
    expect(() => calculate('('.repeat(1_001))).toThrow('over 1000 characters');
  });
});
