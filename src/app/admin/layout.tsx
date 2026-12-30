'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { Container } from '@/components/container';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const navLinks = [
  { href: '/admin', label: 'Overview' },
  { href: '/admin/assistant', label: 'Assistant' },
  { href: '/admin/settings', label: 'Settings' },
];

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  return (
    <Container className="flex flex-col gap-8 py-16 md:flex-row">
      <aside className="w-full shrink-0 md:w-48">
        <h2 className="px-2.5 text-xs text-muted-foreground uppercase">
          Admin
        </h2>
        <nav className="mt-3 flex flex-col gap-1">
          {navLinks.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname === href ? 'page' : undefined}
              className={cn(
                buttonVariants({ variant: 'ghost' }),
                'justify-start'
              )}
            >
              {label}
            </Link>
          ))}
        </nav>
      </aside>
      <div className="min-w-0 flex-1">{children}</div>
    </Container>
  );
}
