import Link from 'next/link';

export function Footer() {
  return (
    <footer className="border-t border-zinc-200 dark:border-zinc-800 py-8 bg-zinc-50 dark:bg-zinc-900">
      <div className="max-w-7xl mx-auto px-6">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="text-xl font-bold text-zinc-950 dark:text-zinc-50">
              WorkBot
            </span>
          </div>
          <nav>
            <ul className="flex gap-8 text-sm text-zinc-600 dark:text-zinc-400">
              <li>
                <Link
                  href="/settings"
                  className="hover:text-zinc-950 dark:hover:text-zinc-50"
                >
                  Settings
                </Link>
              </li>
              <li>
                <Link
                  href="/api/health"
                  className="hover:text-zinc-950 dark:hover:text-zinc-50"
                >
                  Health Check
                </Link>
              </li>
            </ul>
          </nav>
        </div>
        <div className="mt-4 text-sm text-zinc-500 dark:text-zinc-400">
          © 2026 WorkBot. All rights reserved.
        </div>
      </div>
    </footer>
  );
}
