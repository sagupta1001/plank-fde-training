import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { query } from '@/lib/db';
import { createRequest } from '@/lib/requests';
import { databaseServer } from './database';

describe('databaseServer', () => {
  const runQuery = vi.fn(query);
  let client: Client;

  beforeEach(async () => {
    await query('DELETE FROM requests');
    client = new Client({ name: 'test', version: '1.0.0' });
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    runQuery.mockClear();
    await databaseServer(runQuery).connect(serverSide);
    await client.connect(clientSide);
  });

  afterEach(async () => {
    await client.close();
  });

  async function call(name: string, args: Record<string, unknown> = {}) {
    const { content, isError } = await client.callTool({
      name,
      arguments: args,
    });
    const [block] = content;
    if (block.type !== 'text') throw new Error('Expected a text result');
    return { text: block.text, isError: isError ?? false };
  }

  async function callJson(name: string, args?: Record<string, unknown>) {
    const { text, isError } = await call(name, args);
    expect(isError, text).toBe(false);
    return JSON.parse(text);
  }

  it('lists three read-only tools and the tables resource', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual([
      'describe-table',
      'query',
      'schema',
    ]);
    expect(tools.every((tool) => tool.annotations?.readOnlyHint)).toBe(true);

    const { resources } = await client.listResources();
    expect(resources.map(({ uri }) => uri)).toEqual(['db://tables']);
  });

  it('query returns the rows of one statement', async () => {
    await createRequest({ title: 'Laptop', details: 'x', team: 'finance' });

    expect(
      await callJson('query', { sql: 'SELECT title, team FROM requests' })
    ).toEqual({
      rows: [{ title: 'Laptop', team: 'finance' }],
      truncated: false,
    });
  });

  it.each([
    [100, false],
    [101, true],
  ])('query limits %i rows to 100', async (count, truncated) => {
    const result = await callJson('query', {
      sql: `SELECT generate_series(1, ${count}) AS n`,
    });
    expect(result.rows).toHaveLength(100);
    expect(result.truncated).toBe(truncated);
  });

  it.each([
    ['SELECT 1; SELECT 2', 'syntax error'],
    ['SHOW work_mem; SELECT 2', 'multiple commands'],
    ['SELECT nope FROM requests', 'nope'],
  ])('query reports the error of %j', async (sql, reason) => {
    const { text, isError } = await call('query', { sql });
    expect(isError).toBe(true);
    expect(text).toContain(reason);
  });

  it('query never loads more than one row over the limit', async () => {
    await callJson('query', { sql: 'SELECT generate_series(1, 5000) AS n' });

    const rows = await runQuery.mock.results[0].value;
    expect(rows).toHaveLength(101);
  });

  it.each([
    ['a trailing semicolon', 'SELECT 1 AS n ;\n'],
    ['a trailing comment', 'SELECT 1 AS n -- one'],
    ['a WITH clause', 'with t AS (SELECT 1 AS n) SELECT n FROM t'],
    [
      'its own order and limit',
      'SELECT n FROM (VALUES (2), (1)) t(n) ORDER BY n LIMIT 1',
    ],
  ])('query accepts a statement with %s', async (_, sql) => {
    expect((await callJson('query', { sql })).rows).toEqual([{ n: 1 }]);
  });

  it.each(['EXPLAIN SELECT 1', 'SHOW work_mem;'])(
    'query runs %j, which cannot be a subquery',
    async (sql) => {
      expect((await callJson('query', { sql })).rows).toHaveLength(1);
    }
  );

  it('schema returns columns and constraints', async () => {
    const { columns, constraints } = await callJson('schema');

    expect(columns).toContainEqual({
      table_name: 'requests',
      column_name: 'title',
      data_type: 'text',
      is_nullable: 'NO',
      column_default: null,
    });
    expect(constraints).toContainEqual({
      table_name: 'requests',
      constraint_name: 'requests_pkey',
      definition: 'PRIMARY KEY (id)',
    });
  });

  it('describe-table returns columns, the row count and five rows', async () => {
    for (let n = 1; n <= 6; n++) {
      await createRequest({ title: `Request ${n}`, details: 'x' });
    }

    const result = await callJson('describe-table', { table: 'requests' });

    expect(result.columns[0]).toMatchObject({ column_name: 'id' });
    expect(result.rowCount).toBe(6);
    expect(result.sampleRows).toHaveLength(5);
    expect(result.sampleRows[0]).toHaveProperty('title');
  });

  it('describe-table quotes unusual names', async () => {
    const table = 'Odd "name"; --';
    await query('CREATE TABLE "Odd ""name""; --" (n int)');
    try {
      expect(await callJson('describe-table', { table })).toMatchObject({
        rowCount: 0,
        sampleRows: [],
      });
    } finally {
      await query('DROP TABLE "Odd ""name""; --"');
    }
  });

  it.each([
    'nope',
    'Requests',
    'pg_class',
    'public.requests',
    'requests; DROP TABLE requests',
    'requests" WHERE false; --',
  ])('describe-table keeps the unlisted name %j out of SQL', async (table) => {
    const { text, isError } = await call('describe-table', { table });

    expect(isError).toBe(true);
    expect(text).toContain(`No table named ${table}`);
    // The only statement is the one that lists the tables.
    expect(runQuery).toHaveBeenCalledOnce();
    expect(runQuery.mock.calls[0][0]).toContain('information_schema.tables');
  });

  it.each([
    ['query', { sql: 'SELECT 1' }],
    ['schema', {}],
    ['describe-table', { table: 'requests' }],
  ])('%s returns a failed connection as a result', async (name, args) => {
    // What Node throws when localhost refuses both IPv6 and IPv4.
    const refused = new AggregateError([
      new Error('connect ECONNREFUSED ::1:5432'),
      new Error('connect ECONNREFUSED 127.0.0.1:5432'),
    ]);
    runQuery.mockRejectedValueOnce(refused);

    expect(await call(name, args)).toEqual({
      isError: true,
      text: 'connect ECONNREFUSED ::1:5432; connect ECONNREFUSED 127.0.0.1:5432',
    });
  });

  it('returns invalid arguments as a result', async () => {
    const { text, isError } = await call('query', {});
    expect(isError).toBe(true);
    expect(text).toContain('sql');
  });

  it('includes the hint from Postgres, and accepts a corrected call', async () => {
    const failed = await call('query', { sql: 'SELECT titel FROM requests' });
    expect(failed.isError).toBe(true);
    expect(failed.text).toContain('column "titel" does not exist');
    expect(failed.text).toMatch(/Hint: .*title/);

    const sql = 'SELECT title FROM requests';
    expect((await callJson('query', { sql })).rows).toEqual([]);
  });

  it('db://tables lists the tables', async () => {
    const { contents } = await client.readResource({ uri: 'db://tables' });
    const [content] = contents;
    expect('text' in content && JSON.parse(content.text)).toEqual([
      { name: 'chat_usage', type: 'BASE TABLE' },
      { name: 'memories', type: 'BASE TABLE' },
      { name: 'memory_resets', type: 'BASE TABLE' },
      { name: 'notes', type: 'BASE TABLE' },
      { name: 'requests', type: 'BASE TABLE' },
    ]);
  });
});
