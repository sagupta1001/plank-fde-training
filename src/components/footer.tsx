import Link from 'next/link';
import { Container } from '@/components/container';

export function Footer() {
  return (
    <footer className="border-t text-sm text-muted-foreground">
      <Container className="flex flex-col items-center justify-between gap-3 py-6 sm:flex-row">
        <p>© 2026 WorkBot</p>
        <nav aria-label="Footer" className="flex gap-6">
          <Link
            href="/admin/settings"
            className="transition-colors hover:text-foreground"
          >
            Settings
          </Link>
          <Link
            href="/api/health"
            prefetch={false}
            className="transition-colors hover:text-foreground"
          >
            Health check
          </Link>
        </nav>
      </Container>
    </footer>
  );
}
