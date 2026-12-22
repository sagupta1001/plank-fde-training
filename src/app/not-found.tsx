import Link from 'next/link';
import { Header } from '@/components/header';

export const metadata = {
  title: 'WorkBot | 404 Page Not Found',
  description: 'The page you are looking for does not exist or has been moved.',
  openGraph: {
    title: 'WorkBot | 404 Page Not Found',
    description:
      'The page you are looking for does not exist or has been moved.',
    url: 'https://example.com/404',
    images: [
      {
        url: 'https://example.com/og-image.jpg',
        alt: 'WorkBot 404',
        width: 1200,
        height: 630,
      },
    ],
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: 'WorkBot | 404 Page Not Found',
    description:
      'The page you are looking for does not exist or has been moved.',
  },
};

export default function NotFound() {
  return (
    <div className="flex flex-col min-h-screen bg-white dark:bg-black">
      <Header />
      <main className="flex flex-col flex-1 items-center justify-center p-6 text-center">
        <h1 className="text-6xl font-extrabold tracking-tight text-zinc-950 dark:text-zinc-50 mb-6">
          404
        </h1>
        <h2 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100 mb-4">
          Page Not Found
        </h2>
        <p className="max-w-md text-lg text-zinc-600 dark:text-zinc-400 mb-10">
          The page you are looking for does not exist or has been moved.
        </p>
        <Link
          href="/"
          className="rounded bg-zinc-950 px-6 py-3 text-base font-medium text-zinc-100 hover:bg-zinc-800 dark:bg-zinc-900 dark:hover:bg-zinc-700 transition-colors"
        >
          Back to Home
        </Link>
      </main>
    </div>
  );
}
