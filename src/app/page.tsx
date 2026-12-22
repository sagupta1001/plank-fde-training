import Link from 'next/link';
import { Header } from '@/components/header';

export const metadata = {
  title: 'WorkBot | AI Assistant & Workflow Engine',
  description:
    'WorkBot is an AI assistant and workflow engine that helps operations, finance, and support teams work with company knowledge, policies, and business processes. It connects people with information and business systems through conversational interfaces.',
  openGraph: {
    title: 'WorkBot',
    description:
      'WorkBot is an AI assistant and workflow engine that helps operations, finance, and support teams work with company knowledge, policies, and business processes.',
    url: 'https://example.com', // Update with your production domain
    images: [
      {
        url: 'https://example.com/og-image.jpg', // Update with actual image
        alt: 'WorkBot Logo',
        width: 1200,
        height: 630,
      },
    ],
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'WorkBot',
    description:
      'WorkBot is an AI assistant and workflow engine that helps operations, finance, and support teams work with company knowledge, policies, and business processes.',
  },
};

export default function Home() {
  return (
    <div className="flex flex-col min-h-screen bg-white dark:bg-black">
      <Header />
      <main className="flex flex-col flex-1 items-center justify-center p-6 text-center">
        <h1 className="text-4xl font-extrabold tracking-tight text-zinc-950 dark:text-zinc-50 mb-6">
          Welcome to WorkBot
        </h1>
        <p className="max-w-2xl text-lg leading-8 text-zinc-600 dark:text-zinc-400 mb-10">
          WorkBot is an AI assistant and workflow engine that helps operations,
          finance, and support teams work with company knowledge, policies, and
          business processes. It connects people with information and business
          systems through conversational interfaces.
        </p>
        <div className="flex flex-col sm:flex-row gap-6">
          <Link
            href="/settings"
            className="rounded bg-zinc-950 px-6 py-3 text-base font-medium text-zinc-100 hover:bg-zinc-800 dark:bg-zinc-900 dark:hover:bg-zinc-700 transition-colors"
          >
            Settings
          </Link>
          <Link
            href="/api/health"
            className="rounded border border-zinc-300 dark:border-zinc-700 px-6 py-3 text-base font-medium text-zinc-950 dark:text-zinc-100 hover:bg-zinc-800 dark:hover:bg-zinc-700 transition-colors"
          >
            Health Check
          </Link>
        </div>
      </main>
    </div>
  );
}
