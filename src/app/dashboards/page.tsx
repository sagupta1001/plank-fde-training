import type { Metadata } from 'next';
import { Container } from '@/components/container';
import { Generator } from '@/components/generator';
import { PageTitle } from '@/components/page-title';

const description =
  'Describe a dashboard, a form or a timeline, and WorkBot builds it from the live request data.';

export const metadata: Metadata = { title: 'Dashboards', description };

export default function DashboardsPage() {
  return (
    <Container className="py-16">
      <PageTitle>Dashboards</PageTitle>
      <p className="mt-2 mb-8 text-sm text-muted-foreground">{description}</p>
      <Generator />
    </Container>
  );
}
