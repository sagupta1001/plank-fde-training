import Link from 'next/link';

export function Header() {
  return (
    <header className="flex items-center justify-between p-6 border-b border-zinc-200 dark:border-zinc-800">
      <Link
        href="/"
        className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50"
      >
        WorkBot
      </Link>
      <nav className="flex items-center gap-6">
        <Link
          href="/requests"
          className="text-sm font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-50"
        >
          Requests
        </Link>
        <Link
          href="/admin"
          className="text-sm font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-50"
        >
          Admin
        </Link>
        <Link
          href="/settings"
          className="text-sm font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-50"
        >
          Settings
        </Link>
      </nav>
    </header>
  );
}
