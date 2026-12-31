type State = Record<string, unknown>;

const isObject = (value: unknown): value is State =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isSame = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

/**
 * Brings what the model changed, from `before` to `after`, into the state on
 * screen. Whatever the model left alone keeps what the user entered.
 */
export function mergeState(
  current: unknown,
  before: unknown,
  after: unknown
): unknown {
  if (isSame(before, after)) return current;
  if (isObject(current) && isObject(before) && isObject(after)) {
    const merged = { ...current };
    for (const key of Object.keys(before)) {
      if (!Object.hasOwn(after, key)) delete merged[key];
    }
    for (const [key, value] of Object.entries(after)) {
      merged[key] = mergeState(current[key], before[key], value);
    }
    return merged;
  }
  // Items can only be matched while the user has not added or removed any.
  if (
    Array.isArray(current) &&
    Array.isArray(before) &&
    Array.isArray(after) &&
    current.length === before.length
  ) {
    return after.map((value, index) =>
      index < before.length
        ? mergeState(current[index], before[index], value)
        : value
    );
  }
  return after;
}
