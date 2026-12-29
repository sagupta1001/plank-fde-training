/**
 * Serves the database MCP server on stdio, over a read-only connection:
 *
 *   node --env-file=.env.local mcp/database.ts
 *
 * Node runs this file directly, so its imports need their .ts extension and
 * can't use the @/ alias. Only MCP messages may be written to stdout: log with
 * console.error.
 */
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import postgres from 'postgres';
import { env } from '../src/lib/env.ts';
import { databaseServer } from '../src/mcp/database.ts';

type Row = Record<string, unknown>;

const url = env.DATABASE_URL;
if (!url || !/^postgres(ql)?:\/\//.test(url)) {
  // The embedded database can only be open in one process, which is the app.
  console.error('DATABASE_URL must be a postgres:// URL.');
  process.exit(1);
}

const sql = postgres(url, {
  max: 2,
  onnotice: () => {},
  connection: {
    application_name: 'workbot-mcp',
    default_transaction_read_only: true,
    statement_timeout: 10_000,
  },
});

/** Runs one statement in its own read-only transaction. */
async function query(text: string, params: unknown[] = []): Promise<Row[]> {
  // A statement can turn off the connection's read-only default for those after
  // it, so each transaction is made read-only explicitly.
  return sql.begin('read only', async (tx) => [
    // simple: false refuses several statements in one string.
    ...(await tx.unsafe<Row[]>(
      text,
      params as postgres.ParameterOrJSON<never>[],
      {
        simple: false,
      }
    )),
  ]);
}

serveStdio(() => databaseServer(query), {
  onerror: (error) => console.error(error),
});

// An open connection would keep the process alive after the client has gone.
process.stdin.once('close', () => void sql.end({ timeout: 0 }));
