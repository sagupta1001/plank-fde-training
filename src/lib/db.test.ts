import { beforeEach, describe, expect, it } from 'vitest';
import { closeDatabase, query } from './db';
import { env } from './env';
import { schema } from './schema';

// vitest.config.mts sets DATABASE_URL to memory://.
describe('query', () => {
  beforeEach(async () => {
    await query('DELETE FROM requests');
  });

  it('runs the schema first and returns rows as objects', async () => {
    const id = crypto.randomUUID();
    const title = "Robert'); DROP TABLE requests;--";
    const inserted = await query(
      'INSERT INTO requests (id, title, details) VALUES ($1, $2, $3) RETURNING id, title, team',
      [id, title, 'x']
    );

    expect(inserted).toEqual([{ id, title, team: 'General' }]);
    expect(await query('SELECT id FROM requests WHERE id = $1', [id])).toEqual([
      { id },
    ]);
  });

  it('returns an empty list when nothing matches', async () => {
    expect(await query('SELECT * FROM requests')).toEqual([]);
  });

  it('returns bigint values as strings, as postgres.js does', async () => {
    expect(await query('SELECT count(*) FROM requests')).toEqual([
      { count: '0' },
    ]);
  });

  it('refuses more than one statement', async () => {
    await expect(query('SELECT 1; SELECT 2')).rejects.toThrow(
      'multiple commands'
    );
  });

  it('has a schema that is safe to run again', async () => {
    for (const statement of schema) {
      await expect(query(statement)).resolves.toEqual([]);
    }
  });
});

describe('opening the database', () => {
  it('rejects an unsupported URL without revealing it, then retries', async () => {
    const { DATABASE_URL } = env;
    globalThis.__database__ = undefined;
    env.DATABASE_URL = 'mysql://user:secret@host/db';
    try {
      const error = await query('SELECT 1').catch((e: Error) => e);
      expect(String(error)).toContain('DATABASE_URL must start with');
      expect(String(error)).not.toContain('secret');
    } finally {
      env.DATABASE_URL = DATABASE_URL;
    }
    expect(await query('SELECT 1 AS one')).toEqual([{ one: 1 }]);
  });
});

describe('closeDatabase', () => {
  it('closes an open database, and the next query opens a new one', async () => {
    await query("INSERT INTO requests (title, details) VALUES ('a', 'b')");
    await closeDatabase();
    // Does nothing the second time.
    await closeDatabase();
    // The test database is in memory, so a new one is empty.
    expect(await query('SELECT * FROM requests')).toEqual([]);
  });
});
