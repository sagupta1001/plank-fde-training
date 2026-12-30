import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    alias: { '@/': new URL('./src/', import.meta.url).pathname },
    // Keeps tests away from any real database or PostHog project.
    env: { DATABASE_URL: 'memory://', POSTHOG_KEY: '' },
    // These call the real APIs. vitest.live.config.ts runs them.
    exclude: [...configDefaults.exclude, '**/*.live.test.ts'],
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
  },
});
