import { Suspense } from 'react';
import Link from 'next/link';
import { connection } from 'next/server';
import { PageTitle } from '@/components/page-title';
import { RequestsTable } from '@/components/requests-table';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { listNewestRequests, RequestSchema } from '@/lib/requests';

const statuses = RequestSchema.shape.status.unwrap().options;

async function OverviewContent() {
  // Read requests per visit; otherwise the counts are frozen at build time.
  await connection();
  const requests = listNewestRequests();

  return (
    <>
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        {statuses.map((status) => (
          <Card key={status}>
            <CardContent>
              <p className="text-muted-foreground">{status}</p>
              <p className="mt-1 text-3xl font-semibold tracking-tight">
                {requests.filter((r) => r.status === status).length}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="mt-10 mb-3 flex items-center justify-between">
        <h2 className="text-sm font-medium text-muted-foreground">
          Latest requests
        </h2>
        <Link
          href="/requests"
          className={buttonVariants({ variant: 'ghost', size: 'sm' })}
        >
          All requests
        </Link>
      </div>
      <RequestsTable requests={requests.slice(0, 5)} />
    </>
  );
}

export default function AdminOverviewPage() {
  return (
    <>
      <PageTitle>Overview</PageTitle>
      <Suspense
        fallback={
          <p className="mt-8 text-sm text-muted-foreground">
            Loading overview...
          </p>
        }
      >
        <OverviewContent />
      </Suspense>
    </>
  );
}
