/** Says why a call failed, with the hint that Postgres adds to some errors. */
export function describeError(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  // When localhost refuses both IPv4 and IPv6, Node throws an AggregateError
  // that has no message of its own.
  if (error instanceof AggregateError && !error.message) {
    return error.errors.map(describeError).join('; ');
  }
  const message = error.message || error.name;
  if ('hint' in error && error.hint) return `${message}\nHint: ${error.hint}`;
  // fetch only says "fetch failed", and keeps the reason in the cause.
  return error.cause ? `${message}: ${describeError(error.cause)}` : message;
}
