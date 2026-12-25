'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const isOverviewActive = pathname === '/admin';
  const isSettingsActive = pathname.startsWith('/admin/settings');

  return (
    <div className="flex min-h-full flex-col md:flex-row">
      <aside className="w-full border-b border-zinc-200 p-6 md:w-64 md:border-r md:border-b-0 dark:border-zinc-800">
        <h2 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider mb-4">
          Admin
        </h2>
        <nav className="flex flex-col gap-2">
          <Link
            href="/admin"
            className={`text-sm font-medium ${
              isOverviewActive
                ? 'text-zinc-950 dark:text-zinc-50 hover:bg-zinc-100 dark:hover:bg-zinc-900 p-2 rounded'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-50 hover:bg-zinc-100 dark:hover:bg-zinc-900 p-2 rounded'
            }`}
          >
            Overview
          </Link>
          <Link
            href="/admin/settings"
            className={`text-sm font-medium ${
              isSettingsActive
                ? 'text-zinc-950 dark:text-zinc-50 hover:bg-zinc-100 dark:hover:bg-zinc-900 p-2 rounded'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-50 hover:bg-zinc-100 dark:hover:bg-zinc-900 p-2 rounded'
            }`}
          >
            Settings
          </Link>
        </nav>
      </aside>
      <main className="min-w-0 flex-1 p-8">{children}</main>
    </div>
  );
}
