import { Suspense } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Container } from '@/components/container';
import { RequestDetail } from '@/components/request-detail';
import { StatusButtons } from '@/components/status-buttons';
import { getRequest } from '@/lib/requests';

interface RequestPageProps {
  params: Promise<{ id: string }>;
}

async function RequestContent({ params }: RequestPageProps) {
  const { id } = await params;
  const request = await getRequest(id);

  if (!request) {
    notFound();
  }

  return (
    <>
      <RequestDetail request={request} />
      <div className="mt-8">
        <StatusButtons request={request} />
      </div>
    </>
  );
}

export default function RequestPage({ params }: RequestPageProps) {
  return (
    <Container className="py-16">
      <Link
        href="/requests"
        className="mb-6 inline-block text-sm text-muted-foreground hover:underline"
      >
        Back to requests
      </Link>
      <Suspense
        fallback={
          <p className="text-sm text-muted-foreground">Loading request...</p>
        }
      >
        <RequestContent params={params} />
      </Suspense>
    </Container>
  );
}
