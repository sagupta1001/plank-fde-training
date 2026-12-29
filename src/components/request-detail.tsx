import { PageTitle } from '@/components/page-title';
import { StatusBadge, TeamBadge } from '@/components/request-badges';
import { Badge } from '@/components/ui/badge';
import { PRIORITY_LABELS, type WorkRequest } from '@/lib/request-model';

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeZone: 'UTC',
});

export interface RequestDetailProps {
  request: WorkRequest;
}

export function RequestDetail({ request }: RequestDetailProps) {
  return (
    <article className="wrap-anywhere">
      <div className="mb-4 flex flex-wrap gap-2">
        <TeamBadge team={request.team} />
        <Badge variant="secondary">
          {PRIORITY_LABELS[request.priority]} priority
        </Badge>
        <StatusBadge status={request.status} />
      </div>
      <PageTitle>{request.title}</PageTitle>
      <p className="mt-2 text-sm text-muted-foreground">
        Filed{' '}
        <time dateTime={request.createdAt}>
          {dateFormat.format(new Date(request.createdAt))}
        </time>
      </p>
      <p className="mt-6 max-w-2xl text-sm leading-relaxed whitespace-pre-wrap">
        {request.details}
      </p>
    </article>
  );
}
