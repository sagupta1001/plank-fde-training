import { Badge } from '@/components/ui/badge';
import { PRIORITY_LABELS, type WorkRequest } from '@/lib/request-model';

const priorityVariants = {
  Low: 'outline',
  Medium: 'secondary',
  High: 'destructive',
} as const;

const statusVariants = {
  Open: 'default',
  'In Progress': 'secondary',
  Done: 'outline',
} as const;

export function TeamBadge({ team }: Pick<WorkRequest, 'team'>) {
  return (
    <Badge variant="outline" className="capitalize">
      {team}
    </Badge>
  );
}

export function PriorityBadge({ priority }: Pick<WorkRequest, 'priority'>) {
  return (
    <Badge variant={priorityVariants[priority]}>
      {PRIORITY_LABELS[priority]}
    </Badge>
  );
}

export function StatusBadge({ status }: Pick<WorkRequest, 'status'>) {
  return <Badge variant={statusVariants[status]}>{status}</Badge>;
}
