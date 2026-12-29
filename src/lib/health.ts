import { query } from './db';

/** Shorter than the driver's 30 seconds, so that monitors get an answer. */
const TIMEOUT_MS = 5_000;

/** Whether the database answers a trivial query in time. Never throws. */
export async function isDatabaseReachable(): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`No answer within ${TIMEOUT_MS} ms`)),
      TIMEOUT_MS
    );
  });

  try {
    await Promise.race([query('SELECT 1'), timeout]);
    return true;
  } catch (error) {
    console.error('Database health check failed', error);
    return false;
  } finally {
    clearTimeout(timer);
  }
}
