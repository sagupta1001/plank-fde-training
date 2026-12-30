/** Longer input is refused, so that deep nesting cannot exhaust the stack. */
const MAX_LENGTH = 1_000;

const TOKEN =
  /\s*(?:(\d+(?:\.\d+)?(?:e[+-]?\d+)?|\.\d+(?:e[+-]?\d+)?)|([-+*/%^()]))/iy;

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
 */
export function calculate(expression: string): number {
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

  function sum(): number {
    let value = product();
    let operator: string | undefined;
    while ((operator = take('+', '-'))) {
      const right = product();
      value = operator === '+' ? value + right : value - right;
    }
    return value;
  }

  function product(): number {
    let value = sign();
    let operator: string | undefined;
    while ((operator = take('*', '/', '%'))) {
      const right = sign();
      if (operator === '*') value *= right;
      else if (operator === '/') value /= right;
      else value %= right;
    }
    return value;
  }

  /** Looser than ^, so -2^2 is -4, as in written maths. */
  function sign(): number {
    const operator = take('+', '-');
    if (!operator) return power();
    return operator === '-' ? -sign() : sign();
  }

  function power(): number {
    const base = atom();
    // Calling back up to sign makes ^ group from the right, and allows 2^-1.
    return take('^') ? base ** sign() : base;
  }

  function atom(): number {
    if (take('(')) {
      const value = sum();
      if (!take(')')) throw unexpected();
      return value;
    }
    const token = tokens[position];
    if (token === undefined || !/^[\d.]/.test(token)) throw unexpected();
    position += 1;
    return Number(token);
  }

  const result = sum();
  if (position < tokens.length) throw unexpected();
  if (!Number.isFinite(result)) {
    throw new Error(
      'The result is not a finite number. Check for a division by zero or a number that is too large.'
    );
  }
  return result;
}
