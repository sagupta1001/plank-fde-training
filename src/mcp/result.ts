import type { CallToolResult } from '@modelcontextprotocol/server';
import { describeError } from '../lib/describe-error.ts';

export function toJson(value: unknown): string {
  return JSON.stringify(value, null, 2);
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
