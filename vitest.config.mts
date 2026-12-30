import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    alias: { '@/': new URL('./src/', import.meta.url).pathname },
    // Keeps tests away from any real database, PostHog project or search key.
    env: { DATABASE_URL: 'memory://', POSTHOG_KEY: '', TAVILY_API_KEY: '' },
    // These call the real APIs. vitest.live.config.ts runs them.
    exclude: [...configDefaults.exclude, '**/*.live.test.ts'],
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
  },
});
