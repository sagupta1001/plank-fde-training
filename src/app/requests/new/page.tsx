import { Container } from '@/components/container';
import { PageTitle } from '@/components/page-title';
import { RequestForm } from '@/components/request-form';
import { Track } from '@/lib/analytics';
import { PRIORITY_LABELS, RequestSchema, TEAMS } from '@/lib/request-model';

const priorities = RequestSchema.shape.priority
  .unwrap()
  .options.map((value) => ({
    value,
    label: PRIORITY_LABELS[value].toLowerCase(),
  }));

export default function NewRequestPage() {
  return (
    <Container className="py-16">
      <Track event="request_form_viewed" />
      <PageTitle>New request</PageTitle>
      <p className="mt-2 mb-8 text-sm text-muted-foreground">
        Describe what you need and which team should pick it up.
      </p>
      <RequestForm
        teams={TEAMS}
        priorities={priorities}
        defaultPriority="Medium"
      />
    </Container>
  );
}
