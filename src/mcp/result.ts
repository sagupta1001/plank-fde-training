import type { CallToolResult } from '@modelcontextprotocol/server';

export function toJson(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

/** Says why a call failed, with the hint that Postgres adds to some errors. */
function describeError(error: unknown): string {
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

/**
 * Runs a tool and returns its value: a string as it is, anything else as JSON.
 * An error is returned as a result too, not thrown, so that the model can read
 * the reason and try again.
 */
export async function toResult(
  run: () => Promise<unknown>
): Promise<CallToolResult> {
  try {
    const value = await run();
    const text = typeof value === 'string' ? value : toJson(value);
    return { content: [{ type: 'text', text }] };
  } catch (error) {
    return {
      isError: true,
      content: [{ type: 'text', text: describeError(error) }],
    };
  }
}
