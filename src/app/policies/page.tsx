import type { Metadata } from 'next';
import { Container } from '@/components/container';
import { PageTitle } from '@/components/page-title';
import { PoliciesTable } from '@/components/policies-table';
import { listPolicies } from '@/lib/policies';

const description = 'The rules the company runs on, each owned by a team.';

export const metadata: Metadata = { title: 'Policies', description };

export default async function PoliciesPage() {
  return (
    <Container className="py-16">
      <PageTitle>Policies</PageTitle>
      <p className="mt-2 mb-8 text-sm text-muted-foreground">{description}</p>
      <PoliciesTable policies={await listPolicies()} />
    </Container>
  );
}
