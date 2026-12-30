// @vitest-environment node
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { closeDatabase, query } from './db';
import { allowMessage } from './rate-limit';

beforeEach(async () => {
  await query('DELETE FROM chat_usage');
});

afterAll(closeDatabase);

async function send(address: string, times: number) {
  let allowed = true;
  for (let sent = 0; sent < times; sent += 1) {
    allowed = await allowMessage(address);
  }
  return allowed;
}

describe('allowMessage', () => {
  it('limits one address without limiting another', async () => {
    expect(await send('a', 30)).toBe(true);
    expect(await send('a', 1)).toBe(false);
    expect(await send('b', 1)).toBe(true);
  });

  it('starts again once the time is over, and forgets the address', async () => {
    await send('a', 31);
    await query(
      "UPDATE chat_usage SET expires_at = now() - interval '1 second'"
    );
    expect(await send('b', 1)).toBe(true);
    const rows = await query('SELECT key FROM chat_usage ORDER BY key');
    expect(rows.map(({ key }) => key)).toEqual(['address:b', 'everyone']);
    expect(await send('a', 1)).toBe(true);
  });

  it('limits everyone together', async () => {
    await send('a', 1);
    await query("UPDATE chat_usage SET count = 200 WHERE key = 'everyone'");
    expect(await send('b', 1)).toBe(false);
  });
});
