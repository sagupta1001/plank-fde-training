import { existsSync, readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

/** Reads KEY=value lines, and drops quotes around a value. */
function readEnv(file: string): Record<string, string> {
  if (!existsSync(file)) return {};
  const lines = readFileSync(file, 'utf8').matchAll(/^(\w+)=(.*)$/gm);
  const unquote = (value: string) =>
    value.trim().replace(/^(['"])(.*)\1$/, '$2');
  return Object.fromEntries([...lines].map(([, k, v]) => [k, unquote(v)]));
}

// These tests call the real APIs, so they need keys and cost money.
export default defineConfig({
  test: {
    alias: { '@/': new URL('./src/', import.meta.url).pathname },
    include: ['src/**/*.live.test.ts'],
    env: {
      ...readEnv('.env.local'),
      // Keeps the chat route's message count out of the real database.
      DATABASE_URL: 'memory://',
      // The small model keeps the chat route's test cheap.
      CHAT_PROVIDER: 'anthropic',
      CHAT_MODEL: 'claude-haiku-5-5',
    },
    // The SDKs refuse to run in jsdom, which looks like a browser.
    environment: 'node',
    testTimeout: 180_000,
  },
});
