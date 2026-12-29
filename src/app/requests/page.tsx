import { Suspense } from 'react';
import Link from 'next/link';
import { Container } from '@/components/container';
import { PageTitle } from '@/components/page-title';
import { RequestFilterLinks } from '@/components/request-filter-links';
import { RequestsTable } from '@/components/requests-table';
import { buttonVariants } from '@/components/ui/button';
import { Track } from '@/lib/analytics';
import { RequestFiltersSchema } from '@/lib/request-model';
import { listNewestRequests } from '@/lib/requests';

interface RequestsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

async function RequestsList({ searchParams }: RequestsPageProps) {
  const filters = RequestFiltersSchema.parse(await searchParams);

  return (
    <>
      <Track event="request_list_viewed" properties={filters} />
      <RequestFilterLinks filters={filters} />
      <RequestsTable requests={await listNewestRequests(filters)} />
    </>
  );
}

export default function RequestsPage({ searchParams }: RequestsPageProps) {
  return (
    <Container className="py-16">
      <div className="mb-6 flex items-center justify-between">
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
        <RequestsList searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}
