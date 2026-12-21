import Link from 'next/link';
import { Button } from '@/components/ui/button';

export function Header() {
  return (
    <header className="flex items-center justify-between p-6 border-b border-zinc-200 dark:border-zinc-800">
      <Link
        href="/"
        className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50"
      >
        WorkBot
      </Link>
      <nav>
        <Button
          variant="ghost"
          className="hover:text-zinc-950 dark:hover:text-zinc-50"
        >
          <Link href="/settings" className="hover:text-inherit">
            Settings
          </Link>
        </Button>
      </nav>
    </header>
  );
}
