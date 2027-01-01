import Link from 'next/link';
import { Container } from '@/components/container';
import { buttonVariants } from '@/components/ui/button';

const navLinks = [
  { href: '/chat', label: 'Chat' },
  { href: '/requests', label: 'Requests' },
  { href: '/policies', label: 'Policies' },
  { href: '/dashboards', label: 'Dashboards' },
  { href: '/admin', label: 'Admin' },
  { href: '/settings', label: 'Settings' },
];

export function Header() {
  return (
    <header className="border-b">
      <Container className="flex h-14 items-center justify-between gap-4">
        <Link href="/" className="font-semibold tracking-tight">
          WorkBot
        </Link>
        <nav className="flex min-w-0 items-center gap-1 overflow-x-auto">
          {navLinks.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              className={buttonVariants({ variant: 'ghost', size: 'sm' })}
            >
              {label}
            </Link>
          ))}
        </nav>
      </Container>
    </header>
  );
}
