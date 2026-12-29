/**
 * Serves the PostHog MCP server on stdio. .mcp.json has the command. Only MCP
 * messages may be written to stdout: log with console.error.
 */
import { setDefaultAutoSelectFamilyAttemptTimeout } from 'node:net';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { env } from '../src/lib/env.ts';
import { posthogServer } from '../src/mcp/posthog.ts';

const projectId = env.POSTHOG_PROJECT_ID;
const personalKey = env.POSTHOG_PERSONAL_KEY;
if (!projectId || !personalKey) {
  console.error('Set POSTHOG_PROJECT_ID and POSTHOG_PERSONAL_KEY.');
  process.exit(1);
}

// Node's default of 250 ms for each address is too short for a distant host.
// See src/lib/analytics.tsx.
setDefaultAutoSelectFamilyAttemptTimeout(1_000);

const host = env.POSTHOG_HOST || 'https://us.posthog.com';

serveStdio(() => posthogServer({ host, projectId, personalKey }), {
  onerror: (error) => console.error(error),
});
