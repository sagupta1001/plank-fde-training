import Link from 'next/link';
import { Container } from '@/components/container';
import { PageTitle } from '@/components/page-title';
import { RequestsTable } from '@/components/requests-table';
import { buttonVariants } from '@/components/ui/button';
import { listNewestRequests } from '@/lib/requests';

export default function RequestsPage() {
  return (
    <Container className="py-16">
      <div className="mb-8 flex items-center justify-between">
        <PageTitle>Requests</PageTitle>
        <Link href="/requests/new" className={buttonVariants()}>
          New request
        </Link>
      </div>
      <RequestsTable requests={listNewestRequests()} />
    </Container>
  );
}
