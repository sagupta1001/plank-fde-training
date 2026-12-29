import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    alias: { '@/': new URL('./src/', import.meta.url).pathname },
    // Keeps tests away from any real database or PostHog project.
    env: { DATABASE_URL: 'memory://', POSTHOG_KEY: '' },
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
  },
});
