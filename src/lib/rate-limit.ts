import { z } from 'zod';
import { query } from './db';

/** Every message costs money, and the app has no accounts to tie them to. */
const LIMITS = {
  address: { messages: 30, window: '1 hour' },
  everyone: { messages: 200, window: '1 day' },
} as const;

const CountSchema = z.object({ count: z.number() });

/** Counts one message, and says whether it is within the limit. */
async function count(key: string, limit: keyof typeof LIMITS) {
  const { messages, window } = LIMITS[limit];
  const [row] = await query(
    `INSERT INTO chat_usage (key, count, expires_at)
     VALUES ($1, 1, now() + $2::interval)
     ON CONFLICT (key) DO UPDATE SET
       count = CASE WHEN chat_usage.expires_at <= now()
         THEN 1 ELSE chat_usage.count + 1 END,
       expires_at = CASE WHEN chat_usage.expires_at <= now()
         THEN excluded.expires_at ELSE chat_usage.expires_at END
     RETURNING count`,
    [key, window]
  );
  return CountSchema.parse(row).count <= messages;
}

/**
 * Counts a chat message from this address, and says whether to answer it. The
 * limit for everyone caps what the chat can cost, even from many addresses.
 */
export async function allowMessage(address: string): Promise<boolean> {
  // Addresses are personal data, so they go once they are no longer needed.
  await query('DELETE FROM chat_usage WHERE expires_at <= now()');
  if (!(await count(`address:${address}`, 'address'))) return false;
  return count('everyone', 'everyone');
}
