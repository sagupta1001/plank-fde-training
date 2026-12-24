import { env } from './env';

export const config = {
  environment: env.VERCEL_ENV || 'development',
  commit: env.VERCEL_GIT_COMMIT_SHA?.substring(0, 7) || '0000000',
  NEXT_PUBLIC_BASE_URL: env.NEXT_PUBLIC_BASE_URL || '',
};
