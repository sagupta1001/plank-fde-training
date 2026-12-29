'use client';

import Link from 'next/link';
import { Container } from '@/components/container';
import { PageTitle } from '@/components/page-title';
import { Button, buttonVariants } from '@/components/ui/button';

interface ErrorPageProps {
  /** Whatever was thrown, which may not be an Error. */
  error: unknown;
  /** Fetches and renders the failed page again. */
  retry: () => void;
}

/** Identifies a server error in the logs. Its message is never shown. */
function getDigest(error: unknown): string | undefined {
  return error instanceof Error && 'digest' in error
    ? String(error.digest)
    : undefined;
}

export default function ErrorPage({ error, retry }: ErrorPageProps) {
  const digest = getDigest(error);

  return (
    <Container className="py-16">
      <div role="alert">
        <PageTitle>Something went wrong</PageTitle>
        <p className="mt-2 text-muted-foreground">
          This page could not be loaded. Try again in a moment.
        </p>
        {digest && (
          <p className="mt-2 text-sm text-muted-foreground">
            Error reference: {digest}
          </p>
        )}
      </div>
      <div className="mt-6 flex gap-2">
        <Button onClick={() => retry()}>Try again</Button>
        <Link href="/" className={buttonVariants({ variant: 'outline' })}>
          Back to home
        </Link>
      </div>
    </Container>
  );
}
