import { Suspense } from 'react';
import Link from 'next/link';
import { connection } from 'next/server';
import { Container } from '@/components/container';
import { PageTitle } from '@/components/page-title';
import { RequestsTable } from '@/components/requests-table';
import { buttonVariants } from '@/components/ui/button';
import { listNewestRequests } from '@/lib/requests';

async function RequestsList() {
  // Read requests per visit; otherwise the list is frozen at build time.
  await connection();
  return <RequestsTable requests={listNewestRequests()} />;
}

export default function RequestsPage() {
  return (
    <Container className="py-16">
      <div className="mb-8 flex items-center justify-between">
        <PageTitle>Requests</PageTitle>
        <Link href="/requests/new" className={buttonVariants()}>
          New request
        </Link>
      </div>
      <Suspense
        fallback={
          <p className="text-sm text-muted-foreground">Loading requests...</p>
        }
      >
        <RequestsList />
      </Suspense>
    </Container>
  );
}
