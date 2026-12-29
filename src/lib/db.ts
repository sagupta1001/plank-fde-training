import { mkdir } from 'node:fs/promises';
import postgres from 'postgres';
import { env } from './env';
import { schema } from './schema';

type Row = Record<string, unknown>;
type RunQuery = (text: string, params: unknown[]) => Promise<Row[]>;

const MEMORY_URL = 'memory://';
const LOCAL_DATA_DIR = '.data/pg';

/** Any fixed number works, as long as every instance of the app uses it. */
const SCHEMA_LOCK_ID = 7_265_001;

// Kept on globalThis because route bundles do not share module instances, and
// hot reloads create new ones. An embedded database can only be open once, and
// only in one process.
declare global {
  var __database__: Promise<RunQuery> | undefined;
}

async function openPostgres(url: string): Promise<RunQuery> {
  // Without onnotice, every "already exists, skipping" notice is logged.
  const sql = postgres(url, { onnotice: () => {} });
  try {
    await sql.begin(async (tx) => {
      // Concurrent CREATE ... IF NOT EXISTS statements can fail, so instances
      // that start together take turns. The lock ends with the transaction.
      await tx`SELECT pg_advisory_xact_lock(${SCHEMA_LOCK_ID})`;
      for (const statement of schema) await tx.unsafe(statement);
    });
  } catch (error) {
    await sql.end({ timeout: 0 });
    throw error;
  }

  return async (text, params) => [
    // simple: false refuses several statements in one string, as PGlite does.
    ...(await sql.unsafe<Row[]>(
      text,
      params as postgres.ParameterOrJSON<never>[],
      {
        simple: false,
      }
    )),
  ];
}

async function openPGlite(dataDir: string): Promise<RunQuery> {
  // Imported here so that it is never loaded when a Postgres URL is set.
  const { PGlite, types } = await import('@electric-sql/pglite');
  if (dataDir !== MEMORY_URL) await mkdir(dataDir, { recursive: true });

  const db = await PGlite.create(dataDir, {
    // postgres.js returns bigint, such as count(*), as a string. Match it.
    parsers: { [types.INT8]: (value) => value },
  });
  try {
    await db.transaction(async (tx) => {
      for (const statement of schema) await tx.query(statement);
    });
  } catch (error) {
    await db.close();
    throw error;
  }

  return async (text, params) => (await db.query<Row>(text, params)).rows;
}

async function open(url: string | undefined): Promise<RunQuery> {
  if (!url) return openPGlite(LOCAL_DATA_DIR);
  if (url === MEMORY_URL) return openPGlite(MEMORY_URL);
  if (/^postgres(ql)?:\/\//.test(url)) return openPostgres(url);
  // Leaves the URL out of the message, because it can contain a password.
  throw new Error('DATABASE_URL must start with postgres:// or be memory://');
}

/**
 * Runs one SQL statement and returns its rows. Pass values in `params`, as $1
 * to $n, and never build them into `text`. The first call opens the database
 * and runs the schema.
 */
export async function query(
  text: string,
  params: unknown[] = []
): Promise<Row[]> {
  globalThis.__database__ ??= open(env.DATABASE_URL).catch((error) => {
    // Lets the next call try again, for example once the server is back.
    globalThis.__database__ = undefined;
    throw error;
  });
  const run = await globalThis.__database__;
  return run(text, params);
}
