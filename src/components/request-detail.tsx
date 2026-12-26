import { PageTitle } from '@/components/page-title';
import {
  PriorityBadge,
  StatusBadge,
  TeamBadge,
} from '@/components/request-badges';
import type { WorkRequest } from '@/lib/requests';

const dateFormat = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'UTC',
});

export interface RequestDetailProps {
  request: WorkRequest;
}

export function RequestDetail({ request }: RequestDetailProps) {
  return (
    <article className="wrap-anywhere">
      <PageTitle>{request.title}</PageTitle>
      <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-4 text-sm">
        <div className="space-y-1">
          <dt className="text-muted-foreground">Team</dt>
          <dd>
            <TeamBadge team={request.team} />
          </dd>
        </div>
        <div className="space-y-1">
          <dt className="text-muted-foreground">Priority</dt>
          <dd>
            <PriorityBadge priority={request.priority} />
          </dd>
        </div>
        <div className="space-y-1">
          <dt className="text-muted-foreground">Status</dt>
          <dd>
            <StatusBadge status={request.status} />
          </dd>
        </div>
        <div className="space-y-1">
          <dt className="text-muted-foreground">Created</dt>
          <dd>
            <time dateTime={request.createdAt}>
              {dateFormat.format(new Date(request.createdAt))} UTC
            </time>
          </dd>
        </div>
      </dl>
      <h2 className="mt-8 mb-2 font-medium">Details</h2>
      <p className="text-sm whitespace-pre-wrap">{request.details}</p>
    </article>
  );
}
