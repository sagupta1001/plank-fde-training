/** Longer input is refused, so that deep nesting cannot exhaust the stack. */
const MAX_LENGTH = 1_000;
/** Numbers with more digits than this are rounded, to keep the work small. */
const MAX_DIGITS = 3_000;
/** Past this, a number is outside the range of floating point. */
const MAX_EXPONENT = 1_400;
const ROUNDED_DIGITS = 15;

const TOKEN =
  /\s*(?:(\d+(?:\.\d+)?(?:e[+-]?\d+)?|\.\d+(?:e[+-]?\d+)?)|([-+*/%^()]))/iy;

/**
 * A number held as a fraction, because floating point gets 0.1 + 0.2 and large
 * integers wrong. The bottom is always positive, and the two share no factor.
 */
type Fraction = {
  top: bigint;
  bottom: bigint;
  /** False once a step had to round, as the square root of 2 does. */
  exact: boolean;
};

function notFinite(): Error {
  return new Error(
    'The result is not a finite number. Check for a division by zero or a number that is too large.'
  );
}

const digits = (value: bigint) => value.toString().replace('-', '').length;

function fraction(top: bigint, bottom: bigint, exact: boolean): Fraction {
  if (bottom === 0n) throw notFinite();
  // Checked first, because reducing a very large fraction is slow.
  if (digits(top) > MAX_DIGITS || digits(bottom) > MAX_DIGITS) {
    return rounded(toNumber({ top, bottom, exact }));
  }
  let [a, b] = [top < 0n ? -top : top, bottom < 0n ? -bottom : bottom];
  while (b > 0n) [a, b] = [b, a % b];
  const divisor = bottom < 0n ? -a : a;
  return { top: top / divisor, bottom: bottom / divisor, exact };
}

/** Reads a number as it is written, such as 12, .5 or 1.5e-3. */
function parseNumber(text: string, exact = true): Fraction {
  const [, sign, whole, decimals = '', exponent = '0'] =
    /^(-?)(\d*)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(text) ?? [];
  const shift = Number(exponent) - decimals.length;
  if (Math.abs(shift) > MAX_EXPONENT) throw notFinite();
  const value = BigInt(`${sign}${whole}${decimals}`);
  const scale = 10n ** BigInt(Math.abs(shift));
  return shift >= 0
    ? fraction(value * scale, 1n, exact)
    : fraction(value, scale, exact);
}

function rounded(value: number): Fraction {
  if (!Number.isFinite(value)) throw notFinite();
  return parseNumber(String(value), false);
}

function toNumber({ top, bottom }: Fraction): number {
  // Dividing two converted numbers would fail when both are over 1e308.
  const shift = Math.max(0, digits(bottom) - digits(top) + 20);
  return Number(`${(top * 10n ** BigInt(shift)) / bottom}e-${shift}`);
}

function power(base: Fraction, exponent: Fraction): Fraction {
  const times = exponent.top < 0n ? -exponent.top : exponent.top;
  const size = BigInt(Math.max(digits(base.top), digits(base.bottom)));
  if (exponent.bottom !== 1n || size * times > BigInt(MAX_DIGITS)) {
    return rounded(toNumber(base) ** toNumber(exponent));
  }
  const exact = base.exact && exponent.exact;
  // Powers of a reduced fraction are reduced too, so this skips fraction().
  const [top, bottom] = [base.top ** times, base.bottom ** times];
  if (exponent.top >= 0n) return { top, bottom, exact };
  if (top === 0n) throw notFinite();
  return top < 0n
    ? { top: -bottom, bottom: -top, exact }
    : { top: bottom, bottom: top, exact };
}

function format(value: Fraction): string {
  const number = toNumber(value);
  if (!Number.isFinite(number)) throw notFinite();
  if (value.exact && value.bottom === 1n) return value.top.toString();
  return String(Number(number.toPrecision(ROUNDED_DIGITS)));
}

function tokenise(expression: string): string[] {
  const text = expression.trimEnd();
  const tokens: string[] = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < text.length) {
    const start = TOKEN.lastIndex;
    const match = TOKEN.exec(text);
    if (!match) {
      const [character] = text.slice(start).trimStart();
      throw new Error(
        `Cannot read "${character}". Use only numbers, + - * / % ^ and parentheses, with no thousands separators.`
      );
    }
    tokens.push(match[1] ?? match[2]);
  }
  return tokens;
}

/**
 * Works out an arithmetic expression. Each function below handles one level of
 * precedence and calls the next, from sum, the loosest, to atom, the tightest.
 *
 * Returns text, because a JavaScript number would lose digits: a whole number
 * is exact, and anything else is rounded to 15 significant digits.
 */
export function calculate(expression: string): string {
  if (expression.length > MAX_LENGTH) {
    throw new Error(`The expression is over ${MAX_LENGTH} characters`);
  }
  const tokens = tokenise(expression);
  let position = 0;

  /** Consumes the next token if it is one of these operators. */
  function take(...operators: string[]): string | undefined {
    const token = tokens[position];
    if (!operators.includes(token)) return undefined;
    position += 1;
    return token;
  }

  function unexpected(): Error {
    const token = tokens[position];
    return new Error(
      token === undefined
        ? 'The expression ends too early'
        : `Unexpected "${token}" in the expression`
    );
  }

  function sum(): Fraction {
    let left = product();
    let operator: string | undefined;
    while ((operator = take('+', '-'))) {
      const right = product();
      const added = right.top * left.bottom;
      left = fraction(
        left.top * right.bottom + (operator === '+' ? added : -added),
        left.bottom * right.bottom,
        left.exact && right.exact
      );
    }
    return left;
  }

  function product(): Fraction {
    let left = sign();
    let operator: string | undefined;
    while ((operator = take('*', '/', '%'))) {
      const right = sign();
      const exact = left.exact && right.exact;
      const [a, b] = [left.top * right.bottom, right.top * left.bottom];
      if (operator === '*') {
        left = fraction(
          left.top * right.top,
          left.bottom * right.bottom,
          exact
        );
      } else if (operator === '/') {
        left = fraction(a, b, exact);
      } else {
        if (b === 0n) throw notFinite();
        left = fraction(a % b, left.bottom * right.bottom, exact);
      }
    }
    return left;
  }

  /** Looser than ^, so -2^2 is -4, as in written maths. */
  function sign(): Fraction {
    const operator = take('+', '-');
    if (!operator) return exponent();
    const value = sign();
    return operator === '-' ? { ...value, top: -value.top } : value;
  }

  function exponent(): Fraction {
    const base = atom();
    // Calling back up to sign makes ^ group from the right, and allows 2^-1.
    return take('^') ? power(base, sign()) : base;
  }

  function atom(): Fraction {
    if (take('(')) {
      const value = sum();
      if (!take(')')) throw unexpected();
      return value;
    }
    const token = tokens[position];
    if (token === undefined || !/^[\d.]/.test(token)) throw unexpected();
    position += 1;
    return parseNumber(token);
  }

  const result = sum();
  if (position < tokens.length) throw unexpected();
  return format(result);
}
